# Customer Purchase Journey Analysis and Recommendation System

## Project Goal

Build a full-stack customer purchase journey analysis and recommendation
system for a college project.

## Project Structure

- frontend/ → React + Vite + Tailwind CSS
- backend/ → Node.js + Express.js
- database/ → PostgreSQL schema and database-related files
- ml-service/ → Python + FastAPI + machine learning
- ml-service/data/ → datasets
- ml-service/models/ → trained ML models

## Technology Stack

Frontend:
- React
- Vite
- Tailwind CSS
- Axios
- React Router
- Recharts

Backend:
- Node.js
- Express.js
- PostgreSQL
- JWT authentication
- bcrypt

ML:
- Python
- FastAPI
- pandas
- scikit-learn
- TF-IDF
- cosine similarity
- K-Means

## Database

Use PostgreSQL.

Main tables:
- users
- categories
- products
- orders
- order_items
- customer_events
- recommendations
- customer_segments

## Customer Events

Use these event types:

SEARCH
PRODUCT_VIEW
ADD_TO_CART
REMOVE_FROM_CART
WISHLIST
CHECKOUT
PURCHASE

## ML Features

Customer segmentation should use customer behavioral features
such as spending, order count, average order value, purchase frequency,
product views, cart additions and recency.

Product recommendations should initially use content-based filtering
with TF-IDF and cosine similarity.

## Development Rules

- Do not rewrite the entire project unless explicitly requested.
- Modify only the files required for the current task.
- Do not create duplicate files or duplicate functionality.
- Do not hardcode database data.
- Use environment variables for secrets and credentials.
- Keep frontend, backend, database and ML service separate.
- Reuse existing components and functions whenever possible.
- Before making major architectural changes, explain the change.
- After implementing a feature, check for errors.
- Do not break existing functionality.
- Use clean and understandable code suitable for a college project.

## Important

Work step-by-step.

Do not build the entire application in one response.

Complete one module at a time, verify it, and then move to the next module.