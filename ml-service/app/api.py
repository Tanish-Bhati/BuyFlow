from __future__ import annotations

import logging
import os
from typing import Annotated, Any

import psycopg2
from fastapi import FastAPI, HTTPException, Path, Query
import uvicorn

from .data_loader import load_project_environment
from .recommend import (
    MODEL_NAME,
    ModelArtifactError,
    UnknownUserError,
    get_model_status,
    get_user_recommendations,
)

logger = logging.getLogger("buyflow.ml")
app = FastAPI(title="BUYFLOW Recommendation Service", version="1.0.0")


@app.get("/health")
def health() -> dict[str, Any]:
    model_status = get_model_status()
    artifact_available = model_status["model_available"]
    return {
        "success": True,
        "service": "buyflow-ml-service",
        "model": MODEL_NAME,
        "model_artifact_available": artifact_available,
        "sparse_data_mode": not artifact_available,
    }


@app.get("/status")
def status() -> dict[str, Any]:
    return get_model_status()


@app.get("/recommendations/{user_id}")
def recommendations(
    user_id: Annotated[int, Path(gt=0)],
    top_k: Annotated[int, Query(ge=1, le=50)] = 10,
) -> dict[str, Any]:
    try:
        return get_user_recommendations(user_id, top_k)
    except UnknownUserError as error:
        raise HTTPException(status_code=404, detail="User not found.") from error
    except (ModelArtifactError, psycopg2.Error, RuntimeError, ValueError) as error:
        logger.error(
            "Recommendation request failed (%s).",
            type(error).__name__,
        )
        raise HTTPException(
            status_code=503,
            detail="Recommendation service is temporarily unavailable.",
        ) from error


def main() -> None:
    load_project_environment()
    host = os.environ.get("ML_SERVICE_HOST", "127.0.0.1")
    port = int(os.environ.get("ML_SERVICE_PORT", "8000"))
    uvicorn.run(app, host=host, port=port)


if __name__ == "__main__":
    main()
