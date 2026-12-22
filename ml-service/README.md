# BUYFLOW recommendation ML service

The Python service adds item-based collaborative filtering alongside the
existing PostgreSQL-backed Node recommendation engine. It reads real customer
events and completed order lines; it does not load sample or generated
production interactions.

## Setup

From `ml-service` in PowerShell:

```powershell
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
Copy-Item .env.example .env
```

Set the PostgreSQL values in `.env` to the same database used by the backend.
The service also fills any missing settings from `backend/.env`.
The existing project virtual environment may be reused rather than creating a
second environment.

## Inspect, train, and evaluate

```powershell
python -m app.data_loader
python -m app.train_model
python -m app.evaluate
python -m unittest discover -s tests -v
```

Training requires at least 10 users with interactions, five products with
interactions, 30 unique user-product interactions, and three users with
interactions across multiple products. Repeated events from the same
user-product pair cannot satisfy the unique-interaction threshold. These
thresholds avoid presenting a tiny dataset as a meaningful
collaborative-filtering model.
When the live database is below those thresholds, training is skipped, no
artifact is written, and the Node endpoint uses its existing baseline
recommendations. Evaluation reports unavailable when the real data cannot
support a temporal per-user holdout; it does not fabricate metrics.

After adding genuine user activity, rerun training to create the ignored
`artifacts/item_similarity.joblib` file. Retrain after meaningful new activity
to refresh product similarities. Recommendation interactions are aggregated
from real customer events and completed order lines; repeated event types for a
product are deduplicated by activity day and recent activity receives more
weight. Purchase-completion events are recorded by the backend in the same
transaction as the order and cannot be submitted through the general event API.

## Run the internal API

Start from `ml-service`:

```powershell
.\.venv\Scripts\Activate.ps1
python -m app.api
```

The API is intentionally bound to loopback and is not an authentication
authority. Do not expose it publicly. The authenticated Node endpoint derives
the user ID from `req.user.id` and calls the internal service:

- `GET /health`
- `GET /status`
- `GET /recommendations/{user_id}?top_k=10`
- `GET /api/recommendations/ml` (authenticated Node endpoint with baseline
  fallback)
- `GET /api/recommendations/ml/status` (authenticated Node status with real
  PostgreSQL dataset readiness and model availability)

Set `ML_SERVICE_URL` and `ML_SERVICE_TIMEOUT_MS` in `backend/.env`. The existing
`GET /api/recommendations` route and Recommendations UI remain unchanged.
