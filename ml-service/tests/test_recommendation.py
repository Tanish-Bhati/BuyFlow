from datetime import datetime, timezone
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import joblib
import pandas as pd

from app.evaluate import evaluate_temporal_holdout
from app.recommend import (
    ARTIFACT_VERSION,
    MODEL_NAME,
    build_item_similarity_model,
    get_model_status,
    recommend_from_artifact,
)


def interaction(user_id: int, product_id: int, day: int) -> dict[str, object]:
    return {
        "user_id": user_id,
        "product_id": product_id,
        "interaction_score": 1.0,
        "interaction_count": 1,
        "last_interaction": datetime(2026, 5, day, tzinfo=timezone.utc),
    }


class RecommendationTests(unittest.TestCase):
    def setUp(self) -> None:
        self.interactions = pd.DataFrame(
            [
                interaction(1, 1, 1),
                interaction(2, 1, 1),
                interaction(2, 2, 2),
                interaction(3, 1, 1),
                interaction(3, 2, 2),
                interaction(3, 3, 3),
                interaction(4, 2, 1),
                interaction(4, 3, 2),
            ]
        )
        self.artifact = build_item_similarity_model(self.interactions)

    def test_recommends_similar_unseen_items_and_excludes_purchased_items(self) -> None:
        history = self.interactions[self.interactions["user_id"] == 1]

        recommendations = recommend_from_artifact(
            1,
            history,
            {2},
            self.artifact,
            top_k=5,
        )

        self.assertEqual(
            [recommendation["product_id"] for recommendation in recommendations],
            [3],
        )
        self.assertEqual(recommendations[0]["rank"], 1)
        self.assertGreater(recommendations[0]["score"], 0)
        self.assertTrue(recommendations[0]["reason"])

    def test_unseen_training_products_and_cold_start_do_not_crash(self) -> None:
        history = pd.concat(
            [
                self.interactions[self.interactions["user_id"] == 1],
                pd.DataFrame(
                    [
                        {
                            "user_id": 1,
                            "product_id": 999,
                            "interaction_score": 100.0,
                            "interaction_count": 1,
                            "last_interaction": None,
                        }
                    ]
                ),
            ],
            ignore_index=True,
        )

        recommendations = recommend_from_artifact(
            1, history, set(), self.artifact
        )
        cold_start = recommend_from_artifact(
            10,
            self.interactions.iloc[0:0],
            set(),
            self.artifact,
        )

        self.assertEqual(
            [recommendation["product_id"] for recommendation in recommendations],
            [2, 3],
        )
        self.assertEqual(cold_start, [])

    def test_temporal_holdout_returns_metrics_from_eligible_users(self) -> None:
        evaluation_data = pd.DataFrame(
            [
                interaction(user_id, product_id, day)
                for user_id, history in {
                    1: ((1, 1), (2, 2), (3, 3)),
                    2: ((1, 1), (3, 2), (2, 3)),
                    3: ((2, 1), (3, 2), (1, 3)),
                    4: ((2, 1), (1, 2), (3, 3)),
                }.items()
                for product_id, day in history
            ]
        )

        metrics = evaluate_temporal_holdout(evaluation_data, top_k=2)

        self.assertIsNotNone(metrics)
        assert metrics is not None
        self.assertEqual(metrics["evaluated_users"], 4)
        self.assertGreaterEqual(metrics["recall_at_k"], 0)
        self.assertLessEqual(metrics["recall_at_k"], 1)
        self.assertGreaterEqual(metrics["ndcg_at_k"], 0)
        self.assertLessEqual(metrics["ndcg_at_k"], 1)


class ModelStatusTests(unittest.TestCase):
    def test_missing_model_artifact_reports_unavailable(self) -> None:
        with tempfile.TemporaryDirectory() as temporary_directory:
            missing_path = Path(temporary_directory) / "missing.joblib"
            with patch("app.recommend.get_artifact_path", return_value=missing_path):
                result = get_model_status()

        self.assertFalse(result["model_available"])
        self.assertEqual(result["reason"], "model_not_trained")

    def test_valid_trained_artifact_reports_available(self) -> None:
        with tempfile.TemporaryDirectory() as temporary_directory:
            artifact_path = Path(temporary_directory) / "model.joblib"
            joblib.dump(
                {
                    "artifact_version": ARTIFACT_VERSION,
                    "model": MODEL_NAME,
                    "training_report": {
                        "sufficient_for_collaborative_filtering": True
                    },
                },
                artifact_path,
            )
            with patch(
                "app.recommend.get_artifact_path",
                return_value=artifact_path,
            ):
                result = get_model_status()

        self.assertTrue(result["model_available"])
        self.assertNotIn("reason", result)

    def test_insufficient_training_report_is_not_marked_available(self) -> None:
        with tempfile.TemporaryDirectory() as temporary_directory:
            artifact_path = Path(temporary_directory) / "model.joblib"
            joblib.dump(
                {
                    "artifact_version": ARTIFACT_VERSION,
                    "model": MODEL_NAME,
                    "training_report": {
                        "sufficient_for_collaborative_filtering": False
                    },
                },
                artifact_path,
            )
            with patch(
                "app.recommend.get_artifact_path",
                return_value=artifact_path,
            ):
                result = get_model_status()

        self.assertFalse(result["model_available"])
        self.assertEqual(result["reason"], "insufficient_training_data")


if __name__ == "__main__":
    unittest.main()
