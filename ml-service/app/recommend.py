from __future__ import annotations

import math
import os
import pickle
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
from scipy.sparse import csr_matrix
from sklearn.metrics.pairwise import cosine_similarity

from .data_loader import (
    ML_ROOT,
    get_database_connection,
    load_project_environment,
    load_user_interactions,
    load_user_purchased_product_ids,
    user_exists,
)

MODEL_NAME = "item_based_collaborative_filtering"
ARTIFACT_VERSION = 1
MAX_TOP_K = 50


class UnknownUserError(LookupError):
    """Raised when a recommendation request refers to no BUYFLOW user."""


class ModelArtifactError(RuntimeError):
    """Raised when a trained model artifact cannot be used."""


def get_artifact_path() -> Path:
    load_project_environment()
    configured_path = os.environ.get(
        "ML_ARTIFACT_PATH", "artifacts/item_similarity.joblib"
    )
    path = Path(configured_path)
    return path if path.is_absolute() else ML_ROOT / path


def build_item_similarity_model(
    interactions: pd.DataFrame,
    training_report: dict[str, Any] | None = None,
) -> dict[str, Any]:
    required_columns = {"user_id", "product_id", "interaction_score"}
    if not required_columns.issubset(interactions.columns):
        raise ValueError("Interaction data is missing required columns.")
    if interactions.empty:
        raise ValueError("At least one real interaction is required to train.")

    user_item = (
        interactions.pivot_table(
            index="user_id",
            columns="product_id",
            values="interaction_score",
            aggfunc="sum",
            fill_value=0,
        )
        .sort_index(axis=0)
        .sort_index(axis=1)
    )
    product_ids = [int(str(value)) for value in user_item.columns]
    item_user_matrix = csr_matrix(
        user_item.to_numpy(dtype=np.float64).T
    )
    similarities = csr_matrix(
        cosine_similarity(item_user_matrix, dense_output=False)
    )

    return {
        "artifact_version": ARTIFACT_VERSION,
        "model": MODEL_NAME,
        "product_ids": product_ids,
        "user_ids": [int(str(value)) for value in user_item.index],
        "item_similarity": similarities,
        "trained_at": pd.Timestamp.now(tz="UTC").isoformat(),
        "training_report": training_report or {},
    }
def recommend_from_artifact(
    user_id: int,
    user_interactions: pd.DataFrame,
    purchased_product_ids: set[int],
    artifact: dict[str, Any],
    top_k: int = 10,
) -> list[dict[str, int | float | str]]:
    if not 1 <= top_k <= MAX_TOP_K:
        raise ValueError(f"top_k must be between 1 and {MAX_TOP_K}.")
    if artifact.get("artifact_version") != ARTIFACT_VERSION:
        raise ModelArtifactError("Unsupported model artifact version.")
    product_ids = artifact.get("product_ids")
    similarities = artifact.get("item_similarity")
    if (
        not isinstance(product_ids, list)
        or similarities is None
        or not hasattr(similarities, "shape")
        or similarities.shape != (len(product_ids), len(product_ids))
    ):
        raise ModelArtifactError("Model artifact has an invalid item matrix.")

    product_ids = [int(str(product_id)) for product_id in product_ids]
    product_index = {
        product_id: index for index, product_id in enumerate(product_ids)
    }
    user_vector = np.zeros(len(product_ids), dtype=np.float64)
    interacted_product_ids: set[int] = set()
    history = user_interactions[user_interactions["user_id"] == user_id]
    for row in history.itertuples(index=False):
        product_id = int(str(row.product_id))
        column = product_index.get(product_id)
        if column is None:
            continue
        interaction_score = float(str(row.interaction_score))
        if math.isfinite(interaction_score) and interaction_score > 0:
            user_vector[column] += interaction_score
            interacted_product_ids.add(product_id)

    if not interacted_product_ids:
        return []

    sparse_scores = csr_matrix(
        csr_matrix(user_vector.reshape(1, -1)) @ similarities
    )
    score_by_index = {
        int(index): float(score)
        for index, score in zip(
            sparse_scores.indices,
            sparse_scores.data,
            strict=True,
        )
    }
    ranked: list[tuple[int, float]] = []
    for index, product_id in enumerate(product_ids):
        score = score_by_index.get(index, 0.0)
        if (
            product_id in interacted_product_ids
            or product_id in purchased_product_ids
            or not math.isfinite(float(score))
            or score <= 0
        ):
            continue
        ranked.append((product_id, float(score)))

    ranked.sort(key=lambda result: (-result[1], result[0]))
    if not ranked:
        return []

    maximum_score = ranked[0][1]
    return [
        {
            "product_id": product_id,
            "score": round(score / maximum_score, 6),
            "rank": rank,
            "reason": (
                "Recommended from items with similar customer interaction patterns."
            ),
        }
        for rank, (product_id, score) in enumerate(ranked[:top_k], start=1)
    ]


def _read_model_artifact(path: Path) -> dict[str, Any]:
    try:
        artifact = joblib.load(path)
    except (
        OSError,
        EOFError,
        ValueError,
        TypeError,
        AttributeError,
        ModuleNotFoundError,
        pickle.UnpicklingError,
    ) as error:
        raise ModelArtifactError(
            f"Unable to load model artifact ({type(error).__name__})."
        ) from error
    if not isinstance(artifact, dict) or artifact.get("model") != MODEL_NAME:
        raise ModelArtifactError("Model artifact is invalid.")
    return artifact


def get_model_status() -> dict[str, Any]:
    artifact_path = get_artifact_path()
    if not artifact_path.is_file():
        return {
            "success": True,
            "model": MODEL_NAME,
            "model_available": False,
            "reason": "model_not_trained",
        }

    try:
        artifact = _read_model_artifact(artifact_path)
    except ModelArtifactError:
        return {
            "success": True,
            "model": MODEL_NAME,
            "model_available": False,
            "reason": "invalid_model_artifact",
        }

    training_report = artifact.get("training_report")
    if (
        artifact.get("artifact_version") != ARTIFACT_VERSION
        or not isinstance(training_report, dict)
        or not training_report.get("sufficient_for_collaborative_filtering")
    ):
        return {
            "success": True,
            "model": MODEL_NAME,
            "model_available": False,
            "reason": "insufficient_training_data",
        }

    return {
        "success": True,
        "model": MODEL_NAME,
        "model_available": True,
    }


def get_user_recommendations(
    user_id: int,
    top_k: int = 10,
) -> dict[str, Any]:
    if not isinstance(user_id, int) or isinstance(user_id, bool) or user_id <= 0:
        raise ValueError("A valid user ID is required.")
    if not 1 <= top_k <= MAX_TOP_K:
        raise ValueError(f"top_k must be between 1 and {MAX_TOP_K}.")

    connection = get_database_connection()
    try:
        if not user_exists(user_id, connection):
            raise UnknownUserError("BUYFLOW user does not exist.")
        interactions = load_user_interactions(user_id, connection)
        purchased_product_ids = load_user_purchased_product_ids(
            user_id, connection
        )
    finally:
        connection.close()

    artifact_path = get_artifact_path()
    if not artifact_path.is_file():
        return {
            "success": True,
            "model": MODEL_NAME,
            "sparse_data_mode": True,
            "reason": "model_not_trained",
            "recommendations": [],
        }

    artifact = _read_model_artifact(artifact_path)
    if not artifact.get("training_report", {}).get(
        "sufficient_for_collaborative_filtering", False
    ):
        return {
            "success": True,
            "model": MODEL_NAME,
            "sparse_data_mode": True,
            "reason": "training_data_insufficient",
            "recommendations": [],
        }

    recommendations = recommend_from_artifact(
        user_id,
        interactions,
        purchased_product_ids,
        artifact,
        top_k,
    )
    if not recommendations:
        reason = (
            "no_interaction_history"
            if interactions.empty
            else "no_similar_unseen_products"
        )
        return {
            "success": True,
            "model": MODEL_NAME,
            "sparse_data_mode": True,
            "reason": reason,
            "recommendations": [],
        }

    return {
        "success": True,
        "model": MODEL_NAME,
        "sparse_data_mode": False,
        "recommendations": recommendations,
    }
