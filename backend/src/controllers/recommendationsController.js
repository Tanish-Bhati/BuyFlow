const {
  getRecommendationsForUser,
} = require("../services/recommendationService");
const {
  MlServiceUnavailableError,
  getMlRecommendations: requestMlRecommendations,
  getMlServiceStatus,
} = require("../services/mlRecommendationService");
const {
  getRecommendationDatasetReadiness,
} = require("../services/mlReadinessService");

async function getRecommendations(request, response) {
  try {
    const result = await getRecommendationsForUser(request.user.id);
    return response.status(200).json({
      success: true,
      ...result,
    });
  } catch (error) {
    console.error("Failed to generate recommendations:", error.message);
    return response.status(500).json({
      success: false,
      message: "Unable to generate recommendations right now.",
    });
  }
}

function getBaselineFallback(result) {
  const groups = result.profile.mode === "cold_start"
    ? [
        result.recommendations.popular,
        result.recommendations.category_based,
        result.recommendations.personalized,
        result.recommendations.frequently_bought_together,
      ]
    : [
        result.recommendations.personalized,
        result.recommendations.frequently_bought_together,
        result.recommendations.category_based,
        result.recommendations.popular,
      ];
  const uniqueRecommendations = new Map();

  for (const group of groups) {
    for (const recommendation of group) {
      if (!uniqueRecommendations.has(recommendation.product_id)) {
        uniqueRecommendations.set(
          recommendation.product_id,
          recommendation
        );
      }
    }
  }

  return [...uniqueRecommendations.values()]
    .slice(0, 10)
    .map((recommendation, index) => ({
      product_id: recommendation.product_id,
      score: recommendation.score,
      rank: index + 1,
      reason: recommendation.reason,
    }));
}

async function getMLRecommendations(request, response) {
  let fallbackReason = "ml_service_error";
  try {
    const result = await requestMlRecommendations(request.user.id);
    return response.status(200).json({
      success: true,
      ...result,
      fallback: false,
    });
  } catch (error) {
    if (error instanceof MlServiceUnavailableError) {
      fallbackReason = error.code;
    }
    console.warn(
      "ML recommendations unavailable; using baseline fallback:",
      fallbackReason
    );
  }

  try {
    const baseline = await getRecommendationsForUser(request.user.id);
    return response.status(200).json({
      success: true,
      model: "baseline_fallback",
      sparse_data_mode: true,
      fallback: true,
      fallback_reason: fallbackReason,
      recommendations: getBaselineFallback(baseline),
    });
  } catch (error) {
    console.error(
      "Failed to generate baseline fallback recommendations:",
      error.message
    );
    return response.status(503).json({
      success: false,
      message: "Recommendations are temporarily unavailable.",
    });
  }
}

async function getMLStatus(_request, response) {
  let datasetStatus;
  try {
    datasetStatus = await getRecommendationDatasetReadiness();
  } catch (error) {
    console.error("Failed to inspect recommendation dataset:", error.message);
    return response.status(503).json({
      success: false,
      message: "Recommendation readiness is temporarily unavailable.",
    });
  }

  let mlServiceStatus = null;
  try {
    mlServiceStatus = await getMlServiceStatus();
  } catch (error) {
    const reason = error instanceof MlServiceUnavailableError
      ? error.code
      : "ml_service_error";
    console.warn("ML service status unavailable:", reason);
  }

  const mlServiceAvailable = mlServiceStatus !== null;
  const modelAvailable = mlServiceStatus?.model_available === true;
  const mlReady = datasetStatus.dataset_ready && modelAvailable;
  const reason = !mlServiceAvailable
    ? "ml_service_unavailable"
    : !datasetStatus.dataset_ready
      ? "insufficient_training_data"
      : !modelAvailable
        ? mlServiceStatus.reason ?? "model_not_trained"
        : null;
  const status = mlReady
    ? "ready"
    : !mlServiceAvailable
      ? "unavailable"
      : !datasetStatus.dataset_ready
        ? "sparse"
        : "model_not_trained";
  const message = !mlServiceAvailable
    ? "ML service unavailable."
    : !datasetStatus.dataset_ready
      ? "More user-product interactions are required before collaborative filtering can be trained reliably."
      : !modelAvailable
        ? "The dataset is ready; train the Python model to enable ML recommendations."
        : "The ML recommendation model is available.";

  return response.status(200).json({
    success: true,
    status,
    ...datasetStatus,
    model_available: modelAvailable,
    ml_service_available: mlServiceAvailable,
    ml_ready: mlReady,
    reason,
    message,
  });
}

module.exports = {
  getMLRecommendations,
  getMLStatus,
  getRecommendations,
};
