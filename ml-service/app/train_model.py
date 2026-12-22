from __future__ import annotations

import os
from typing import Any

import joblib

from .data_loader import (
    get_database_connection,
    get_dataset_report,
    load_training_interactions,
    format_report,
)
from .recommend import build_item_similarity_model, get_artifact_path


def train_model() -> dict[str, Any] | None:
    connection = get_database_connection()
    try:
        interactions = load_training_interactions(connection)
        report = get_dataset_report(connection, interactions)
    finally:
        connection.close()

    print(format_report(report))
    if not report["sufficient_for_collaborative_filtering"]:
        print(
            "Training skipped: the real PostgreSQL dataset is too sparse for "
            "collaborative filtering. No model artifact was created."
        )
        return None

    artifact = build_item_similarity_model(interactions, report)
    artifact_path = get_artifact_path()
    artifact_path.parent.mkdir(parents=True, exist_ok=True)
    temporary_path = artifact_path.with_name(artifact_path.name + ".tmp")
    joblib.dump(artifact, temporary_path)
    os.replace(temporary_path, artifact_path)
    print(f"Trained model artifact saved to {artifact_path}.")
    return artifact


def main() -> None:
    train_model()


if __name__ == "__main__":
    main()
