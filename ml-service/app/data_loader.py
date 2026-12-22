from __future__ import annotations

import argparse
import math
import os
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import pandas as pd
import psycopg2
from dotenv import load_dotenv

ML_ROOT = Path(__file__).resolve().parents[1]
EVENT_WEIGHTS = {
    "PRODUCT_VIEWED": 1.0,
    "ADD_TO_CART": 3.0,
    "CHECKOUT_STARTED": 4.0,
    "PURCHASE_COMPLETED": 5.0,
}
BEHAVIOR_EVENT_TYPES = [
    event_type
    for event_type in EVENT_WEIGHTS
    if event_type != "PURCHASE_COMPLETED"
]
COMPLETED_ORDER_STATUS = "completed"
PREFERENCE_HALF_LIFE_DAYS = 90.0
MIN_USERS_FOR_COLLABORATIVE_FILTERING = 10
MIN_PRODUCTS_FOR_COLLABORATIVE_FILTERING = 5
MIN_UNIQUE_USER_PRODUCT_INTERACTIONS = 30
MIN_USERS_WITH_MULTIPLE_PRODUCTS = 3

EVENT_SIGNALS_QUERY = """
WITH event_products AS (
  SELECT ce.user_id, ce.product_id::bigint AS product_id,
         ce.event_type, ce.created_at
  FROM customer_events ce
  WHERE ce.event_type = ANY(%s::text[])
    AND ce.user_id IS NOT NULL
    {direct_user_filter}

  UNION ALL

  SELECT ce.user_id,
         CASE
           WHEN COALESCE(item->>'productId', item->>'product_id')
             ~ '^[1-9][0-9]{{0,9}}$'
           THEN COALESCE(item->>'productId', item->>'product_id')::bigint
         END AS product_id,
         ce.event_type, ce.created_at
  FROM customer_events ce
  CROSS JOIN LATERAL jsonb_array_elements(
    CASE
      WHEN jsonb_typeof(ce.metadata->'items') = 'array'
      THEN ce.metadata->'items'
      ELSE '[]'::jsonb
    END
  ) AS item
  WHERE ce.product_id IS NULL
    AND ce.user_id IS NOT NULL
    AND ce.event_type = 'CHECKOUT_STARTED'
    {metadata_user_filter}
)
SELECT ep.user_id::integer AS user_id,
       ep.product_id::integer AS product_id,
       ep.event_type,
       COUNT(DISTINCT ep.created_at::date)::integer AS interaction_days,
       MAX(ep.created_at) AS last_interaction
FROM event_products ep
JOIN products p ON p.id = ep.product_id
GROUP BY ep.user_id, ep.product_id, ep.event_type
"""

PURCHASE_SIGNALS_QUERY = """
SELECT o.user_id::integer AS user_id,
       oi.product_id::integer AS product_id,
       COUNT(DISTINCT o.id)::integer AS order_count,
       MAX(o.created_at) AS last_purchase
FROM orders o
JOIN order_items oi ON oi.order_id = o.id
JOIN products p ON p.id = oi.product_id
WHERE o.status = %s
  AND o.user_id IS NOT NULL
  {purchase_user_filter}
GROUP BY o.user_id, oi.product_id
"""

DATASET_COUNTS_QUERY = """
SELECT
  (SELECT COUNT(*)::integer FROM users) AS users,
  (SELECT COUNT(*)::integer FROM products) AS products,
  (SELECT COUNT(DISTINCT id)::integer
   FROM orders WHERE status = %s) AS completed_orders,
  (SELECT COUNT(DISTINCT o.user_id)::integer
   FROM orders o
   WHERE o.status = %s AND o.user_id IS NOT NULL) AS users_with_purchases,
  (SELECT COUNT(DISTINCT oi.product_id)::integer
   FROM orders o
   JOIN order_items oi ON oi.order_id = o.id
   WHERE o.status = %s AND oi.product_id IS NOT NULL) AS products_purchased
"""


def load_project_environment() -> None:
    load_dotenv(ML_ROOT / ".env")
    load_dotenv(ML_ROOT.parent / "backend" / ".env")


def get_database_connection() -> psycopg2.extensions.connection:
    load_project_environment()
    required = ("DB_HOST", "DB_NAME", "DB_USER", "DB_PASSWORD")
    missing = [name for name in required if not os.environ.get(name)]
    if missing:
        raise RuntimeError(
            "Missing PostgreSQL environment variables: " + ", ".join(missing)
        )

    return psycopg2.connect(
        host=os.environ["DB_HOST"],
        port=int(os.environ.get("DB_PORT", "5432")),
        dbname=os.environ["DB_NAME"],
        user=os.environ["DB_USER"],
        password=os.environ["DB_PASSWORD"],
        connect_timeout=5,
    )


def _query_rows(
    connection: psycopg2.extensions.connection,
    query: str,
    parameters: tuple[Any, ...],
) -> list[dict[str, Any]]:
    with connection.cursor() as cursor:
        cursor.execute(query, parameters)
        if cursor.description is None:
            return []
        column_names = [description.name for description in cursor.description]
        return [
            dict(zip(column_names, row, strict=True))
            for row in cursor.fetchall()
        ]


def _signal_queries(
    connection: psycopg2.extensions.connection,
    user_id: int | None = None,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    direct_filter = "AND ce.user_id = %s" if user_id is not None else ""
    metadata_filter = "AND ce.user_id = %s" if user_id is not None else ""
    event_query = EVENT_SIGNALS_QUERY.format(
        direct_user_filter=direct_filter,
        metadata_user_filter=metadata_filter,
    )
    event_parameters: tuple[Any, ...] = (BEHAVIOR_EVENT_TYPES,)
    if user_id is not None:
        event_parameters += (user_id, user_id)

    purchase_filter = "AND o.user_id = %s" if user_id is not None else ""
    purchase_query = PURCHASE_SIGNALS_QUERY.format(
        purchase_user_filter=purchase_filter
    )
    purchase_parameters: tuple[Any, ...] = (COMPLETED_ORDER_STATUS,)
    if user_id is not None:
        purchase_parameters += (user_id,)

    return (
        _query_rows(connection, event_query, event_parameters),
        _query_rows(connection, purchase_query, purchase_parameters),
    )


def _utc_datetime(value: Any) -> datetime | None:
    if value is None or pd.isna(value):
        return None
    timestamp = pd.Timestamp(value)
    if timestamp.tzinfo is None:
        timestamp = timestamp.tz_localize(timezone.utc)
    else:
        timestamp = timestamp.tz_convert(timezone.utc)
    return timestamp.to_pydatetime()


def _recency_multiplier(timestamp: Any, now: datetime) -> float:
    event_time = _utc_datetime(timestamp)
    if event_time is None:
        return 1.0
    now_utc = _utc_datetime(now)
    if now_utc is None:
        return 1.0
    age_days = max(0.0, (now_utc - event_time).total_seconds() / 86_400)
    return 0.5 ** (age_days / PREFERENCE_HALF_LIFE_DAYS)


def build_interaction_frame(
    event_rows: pd.DataFrame,
    purchase_rows: pd.DataFrame,
    now: datetime | None = None,
) -> pd.DataFrame:
    """Aggregate deduplicated event and order signals by user/product."""
    now_utc = now or datetime.now(timezone.utc)
    if now_utc.tzinfo is None:
        now_utc = now_utc.replace(tzinfo=timezone.utc)

    aggregated: dict[tuple[int, int], dict[str, Any]] = {}

    def add_signal(
        user_id: int,
        product_id: int,
        points: float,
        signal_count: int,
        last_interaction: Any,
    ) -> None:
        key = (int(user_id), int(product_id))
        record = aggregated.setdefault(
            key,
            {
                "user_id": key[0],
                "product_id": key[1],
                "interaction_score": 0.0,
                "interaction_count": 0,
                "last_interaction": None,
            },
        )
        record["interaction_score"] += points
        record["interaction_count"] += int(signal_count)
        signal_time = _utc_datetime(last_interaction)
        previous_time = record["last_interaction"]
        if signal_time is not None and (
            previous_time is None or signal_time > previous_time
        ):
            record["last_interaction"] = signal_time

    for row in event_rows.to_dict(orient="records"):
        event_type = str(row.get("event_type"))
        weight = EVENT_WEIGHTS.get(event_type)
        days = max(0, int(row.get("interaction_days") or 0))
        if (
            weight is None
            or event_type == "PURCHASE_COMPLETED"
            or days == 0
        ):
            continue
        points = (
            weight
            * math.sqrt(days)
            * _recency_multiplier(row.get("last_interaction"), now_utc)
        )
        add_signal(
            int(row["user_id"]),
            int(row["product_id"]),
            points,
            days,
            row.get("last_interaction"),
        )

    for row in purchase_rows.to_dict(orient="records"):
        orders = max(0, int(row.get("order_count") or 0))
        if orders == 0:
            continue
        points = (
            EVENT_WEIGHTS["PURCHASE_COMPLETED"]
            * math.sqrt(orders)
            * _recency_multiplier(row.get("last_purchase"), now_utc)
        )
        add_signal(
            int(row["user_id"]),
            int(row["product_id"]),
            points,
            orders,
            row.get("last_purchase"),
        )

    columns = [
        "user_id",
        "product_id",
        "interaction_score",
        "interaction_count",
        "last_interaction",
    ]
    frame = pd.DataFrame.from_records(list(aggregated.values()), columns=columns)
    if frame.empty:
        return frame.astype(
            {
                "user_id": "int64",
                "product_id": "int64",
                "interaction_score": "float64",
                "interaction_count": "int64",
            }
        )
    return frame.sort_values(
        ["user_id", "product_id"], kind="stable"
    ).reset_index(drop=True)


def load_training_interactions(
    connection: psycopg2.extensions.connection | None = None,
) -> pd.DataFrame:
    owns_connection = connection is None
    database = connection or get_database_connection()
    try:
        events, purchases = _signal_queries(database)
        return build_interaction_frame(
            pd.DataFrame.from_records(events),
            pd.DataFrame.from_records(purchases),
        )
    finally:
        if owns_connection:
            database.close()


def load_user_interactions(
    user_id: int,
    connection: psycopg2.extensions.connection | None = None,
) -> pd.DataFrame:
    owns_connection = connection is None
    database = connection or get_database_connection()
    try:
        events, purchases = _signal_queries(database, user_id)
        return build_interaction_frame(
            pd.DataFrame.from_records(events),
            pd.DataFrame.from_records(purchases),
        )
    finally:
        if owns_connection:
            database.close()


def load_user_purchased_product_ids(
    user_id: int,
    connection: psycopg2.extensions.connection | None = None,
) -> set[int]:
    owns_connection = connection is None
    database = connection or get_database_connection()
    try:
        rows = _query_rows(
            database,
            """
            SELECT DISTINCT oi.product_id::integer AS product_id
            FROM orders o
            JOIN order_items oi ON oi.order_id = o.id
            WHERE o.user_id = %s
              AND o.status = %s
              AND oi.product_id IS NOT NULL
            """,
            (user_id, COMPLETED_ORDER_STATUS),
        )
        return {int(row["product_id"]) for row in rows}
    finally:
        if owns_connection:
            database.close()


def user_exists(
    user_id: int,
    connection: psycopg2.extensions.connection,
) -> bool:
    rows = _query_rows(
        connection,
        "SELECT EXISTS(SELECT 1 FROM users WHERE id = %s) AS exists",
        (user_id,),
    )
    return bool(rows[0]["exists"])


def is_dataset_ready(
    *,
    users_with_interactions: int,
    products_with_interactions: int,
    unique_user_product_interactions: int,
    users_with_multiple_products: int,
) -> bool:
    return (
        users_with_interactions >= MIN_USERS_FOR_COLLABORATIVE_FILTERING
        and products_with_interactions >= MIN_PRODUCTS_FOR_COLLABORATIVE_FILTERING
        and unique_user_product_interactions
        >= MIN_UNIQUE_USER_PRODUCT_INTERACTIONS
        and users_with_multiple_products >= MIN_USERS_WITH_MULTIPLE_PRODUCTS
    )


def get_dataset_report(
    connection: psycopg2.extensions.connection,
    interactions: pd.DataFrame,
) -> dict[str, int | float | bool]:
    rows = _query_rows(
        connection,
        DATASET_COUNTS_QUERY,
        (
            COMPLETED_ORDER_STATUS,
            COMPLETED_ORDER_STATUS,
            COMPLETED_ORDER_STATUS,
        ),
    )
    counts = rows[0]
    users_with_interactions = (
        int(interactions["user_id"].nunique()) if not interactions.empty else 0
    )
    products_with_interactions = (
        int(interactions["product_id"].nunique()) if not interactions.empty else 0
    )
    total_interactions = (
        int(interactions["interaction_count"].sum())
        if not interactions.empty
        else 0
    )
    unique_user_product_interactions = len(interactions)
    total_weighted_interactions = (
        float(interactions["interaction_score"].sum())
        if not interactions.empty
        else 0.0
    )
    users_with_multiple_products = (
        int(
            (
                interactions.groupby("user_id")["product_id"].nunique() >= 2
            ).sum()
        )
        if not interactions.empty
        else 0
    )
    user_count = int(counts["users"])
    product_count = int(counts["products"])
    density = (
        unique_user_product_interactions
        / (users_with_interactions * products_with_interactions)
        if users_with_interactions and products_with_interactions
        else 0.0
    )
    sufficient = is_dataset_ready(
        users_with_interactions=users_with_interactions,
        products_with_interactions=products_with_interactions,
        unique_user_product_interactions=unique_user_product_interactions,
        users_with_multiple_products=users_with_multiple_products,
    )
    return {
        "users": user_count,
        "products": product_count,
        "users_with_interactions": users_with_interactions,
        "products_with_interactions": products_with_interactions,
        "total_interactions": total_interactions,
        "unique_user_product_interactions": unique_user_product_interactions,
        "total_weighted_interactions": round(total_weighted_interactions, 6),
        "users_with_multiple_products": users_with_multiple_products,
        "completed_orders": int(counts["completed_orders"]),
        "users_with_purchases": int(counts["users_with_purchases"]),
        "products_purchased": int(counts["products_purchased"]),
        "interaction_matrix_density": density,
        "sufficient_for_collaborative_filtering": sufficient,
    }


def inspect_database() -> dict[str, int | float | bool]:
    connection = get_database_connection()
    try:
        interactions = load_training_interactions(connection)
        return get_dataset_report(connection, interactions)
    finally:
        connection.close()


def format_report(report: dict[str, int | float | bool]) -> str:
    return "\n".join(
        [
            "BUYFLOW PostgreSQL recommendation dataset",
            f"Users: {report['users']}",
            f"Products: {report['products']}",
            f"Users with interactions: {report['users_with_interactions']}",
            f"Products with interactions: {report['products_with_interactions']}",
            f"Total deduplicated interactions: {report['total_interactions']}",
            "Unique user-product interactions: "
            f"{report['unique_user_product_interactions']}",
            "Total weighted interactions: "
            f"{report['total_weighted_interactions']:.4f}",
            "Users with multiple products: "
            f"{report['users_with_multiple_products']}",
            f"Completed orders: {report['completed_orders']}",
            f"Users with purchases: {report['users_with_purchases']}",
            f"Products purchased: {report['products_purchased']}",
            f"Interaction matrix density: {report['interaction_matrix_density']:.4f}",
            "Sparse data mode: "
            + (
                "YES - using the existing Node baseline fallback"
                if not report["sufficient_for_collaborative_filtering"]
                else "NO"
            ),
        ]
    )


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Inspect the real BUYFLOW PostgreSQL recommendation dataset."
    )
    parser.parse_args()
    print(format_report(inspect_database()))


if __name__ == "__main__":
    main()
