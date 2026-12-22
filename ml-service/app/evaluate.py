from __future__ import annotations

import argparse
import math

import pandas as pd

from .data_loader import get_database_connection, load_training_interactions
from .recommend import build_item_similarity_model, recommend_from_artifact


def _as_int(value: object) -> int:
    return int(str(value))


def evaluate_temporal_holdout(
    interactions: pd.DataFrame,
    top_k: int = 10,
) -> dict[str, int | float] | None:
    if interactions.empty or "last_interaction" not in interactions.columns:
        return None

    eligible_users: list[tuple[int, int]] = []
    for user_id, user_rows in interactions.groupby("user_id", sort=True):
        timestamped = user_rows[user_rows["last_interaction"].notna()]
        if len(timestamped) < 2:
            continue
        latest = timestamped.sort_values(
            ["last_interaction", "product_id"], kind="stable"
        ).iloc[-1]
        eligible_users.append(
            (_as_int(user_id), _as_int(latest["product_id"]))
        )

    if not eligible_users:
        return None

    held_out = set(eligible_users)
    training_mask = [
        (_as_int(row.user_id), _as_int(row.product_id)) not in held_out
        for row in interactions.itertuples(index=False)
    ]
    training = interactions.loc[training_mask].copy()
    if training["user_id"].nunique() < 2 or training["product_id"].nunique() < 2:
        return None

    artifact = build_item_similarity_model(training)
    known_products = set(artifact["product_ids"])
    eligible_users = [
        (user_id, target_product_id)
        for user_id, target_product_id in eligible_users
        if target_product_id in known_products
    ]
    if not eligible_users:
        return None

    hits = 0
    discounted_gain = 0.0
    for user_id, target_product_id in eligible_users:
        user_history = training[training["user_id"] == user_id]
        recommendations = recommend_from_artifact(
            user_id,
            user_history,
            set(),
            artifact,
            top_k,
        )
        recommended_ids = [
            int(recommendation["product_id"])
            for recommendation in recommendations
        ]
        if target_product_id in recommended_ids:
            rank = recommended_ids.index(target_product_id) + 1
            hits += 1
            discounted_gain += 1.0 / math.log2(rank + 1)

    evaluated_users = len(eligible_users)
    return {
        "evaluated_users": evaluated_users,
        "holdout_interactions": evaluated_users,
        "recall_at_k": hits / evaluated_users,
        "ndcg_at_k": discounted_gain / evaluated_users,
        "k": top_k,
    }


def run_evaluation(top_k: int = 10) -> dict[str, int | float] | None:
    connection = get_database_connection()
    try:
        interactions = load_training_interactions(connection)
    finally:
        connection.close()
    return evaluate_temporal_holdout(interactions, top_k)


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Evaluate BUYFLOW recommendations with a temporal holdout."
    )
    parser.add_argument("--top-k", type=int, default=10)
    args = parser.parse_args()
    result = run_evaluation(args.top_k)
    if result is None:
        print(
            "Evaluation unavailable: the real dataset does not have enough "
            "per-user history for a temporal holdout."
        )
        return
    print(f"Temporal leave-one-product-out evaluation at k={result['k']}")
    print(f"Evaluated users: {result['evaluated_users']}")
    print(f"Recall@{result['k']}: {result['recall_at_k']:.4f}")
    print(f"NDCG@{result['k']}: {result['ndcg_at_k']:.4f}")


if __name__ == "__main__":
    main()
