from datetime import datetime, timezone
import unittest

import pandas as pd

from app.data_loader import build_interaction_frame, is_dataset_ready


class BuildInteractionFrameTests(unittest.TestCase):
    def test_weights_deduplicate_by_day_and_use_completed_orders_once(self) -> None:
        now = datetime(2026, 6, 1, tzinfo=timezone.utc)
        event_rows = pd.DataFrame(
            [
                {
                    "user_id": 7,
                    "product_id": 12,
                    "event_type": "PRODUCT_VIEWED",
                    "interaction_days": 4,
                    "last_interaction": now,
                },
                {
                    "user_id": 7,
                    "product_id": 12,
                    "event_type": "ADD_TO_CART",
                    "interaction_days": 1,
                    "last_interaction": now,
                },
                {
                    "user_id": 7,
                    "product_id": 12,
                    "event_type": "PURCHASE_COMPLETED",
                    "interaction_days": 20,
                    "last_interaction": now,
                },
            ]
        )
        purchase_rows = pd.DataFrame(
            [
                {
                    "user_id": 7,
                    "product_id": 12,
                    "order_count": 2,
                    "last_purchase": now,
                }
            ]
        )

        result = build_interaction_frame(event_rows, purchase_rows, now)

        self.assertEqual(len(result), 1)
        self.assertEqual(int(result.iloc[0]["interaction_count"]), 7)
        self.assertAlmostEqual(
            float(result.iloc[0]["interaction_score"]),
            2 + 3 + 5 * (2**0.5),
        )


class DatasetReadinessTests(unittest.TestCase):
    def test_dataset_is_ready_at_each_unique_interaction_threshold(self) -> None:
        self.assertTrue(
            is_dataset_ready(
                users_with_interactions=10,
                products_with_interactions=5,
                unique_user_product_interactions=30,
                users_with_multiple_products=3,
            )
        )

    def test_repeated_events_cannot_replace_unique_user_product_pairs(self) -> None:
        self.assertFalse(
            is_dataset_ready(
                users_with_interactions=1,
                products_with_interactions=1,
                unique_user_product_interactions=1,
                users_with_multiple_products=0,
            )
        )

    def test_each_readiness_dimension_is_required(self) -> None:
        self.assertFalse(
            is_dataset_ready(
                users_with_interactions=10,
                products_with_interactions=5,
                unique_user_product_interactions=30,
                users_with_multiple_products=2,
            )
        )


if __name__ == "__main__":
    unittest.main()
