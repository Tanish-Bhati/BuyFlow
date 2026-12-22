const DEFAULT_TIMEOUT_MS = 2500;
const MAX_RECOMMENDATIONS = 50;

class MlServiceUnavailableError extends Error {
  constructor(code) {
    super("The ML recommendation service is unavailable.");
    this.name = "MlServiceUnavailableError";
    this.code = code;
  }
}

function getTimeoutMs() {
  const configuredTimeout = process.env.ML_SERVICE_TIMEOUT_MS;
  if (!configuredTimeout) {
    return DEFAULT_TIMEOUT_MS;
  }

  const timeoutMs = Number(configuredTimeout);
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 30000) {
    throw new MlServiceUnavailableError("invalid_timeout");
  }
  return timeoutMs;
}

function validateRecommendations(payload) {
  if (
    !payload ||
    payload.success !== true ||
    typeof payload.model !== "string" ||
    !Array.isArray(payload.recommendations)
  ) {
    throw new MlServiceUnavailableError("invalid_response");
  }

  if (payload.sparse_data_mode || payload.recommendations.length === 0) {
    throw new MlServiceUnavailableError("sparse_data");
  }

  const recommendations = payload.recommendations.map((item, index) => {
    if (
      !item ||
      !Number.isSafeInteger(item.product_id) ||
      item.product_id <= 0 ||
      !Number.isFinite(item.score) ||
      item.score < 0 ||
      item.score > 1 ||
      typeof item.reason !== "string" ||
      item.reason.length === 0
    ) {
      throw new MlServiceUnavailableError("invalid_recommendation");
    }

    return {
      product_id: item.product_id,
      score: item.score,
      rank: index + 1,
      reason: item.reason,
    };
  });

  return {
    model: payload.model,
    sparse_data_mode: false,
    recommendations: recommendations.slice(0, MAX_RECOMMENDATIONS),
  };
}

function getServiceEndpoint(path) {
  const serviceUrl = process.env.ML_SERVICE_URL;
  if (!serviceUrl) {
    throw new MlServiceUnavailableError("not_configured");
  }

  let endpoint;
  try {
    const baseUrl = new URL(serviceUrl);
    if (!["http:", "https:"].includes(baseUrl.protocol)) {
      throw new Error("Unsupported ML service protocol.");
    }
    endpoint = new URL(path, baseUrl.origin);
  } catch {
    throw new MlServiceUnavailableError("invalid_service_url");
  }
  return endpoint;
}

async function requestMlService(path) {
  const endpoint = getServiceEndpoint(path);
  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    getTimeoutMs()
  );

  try {
    let response;
    try {
      response = await fetch(endpoint, {
        headers: { Accept: "application/json" },
        signal: controller.signal,
      });
    } catch {
      throw new MlServiceUnavailableError(
        controller.signal.aborted ? "timeout" : "service_unreachable"
      );
    }

    if (!response.ok) {
      throw new MlServiceUnavailableError("service_http_error");
    }

    let payload;
    try {
      payload = await response.json();
    } catch {
      throw new MlServiceUnavailableError("invalid_response");
    }
    return payload;
  } finally {
    clearTimeout(timeout);
  }
}

async function getMlRecommendations(userId) {
  if (!Number.isSafeInteger(userId) || userId <= 0) {
    throw new TypeError("A valid authenticated user ID is required.");
  }

  const payload = await requestMlService(
    `/recommendations/${encodeURIComponent(userId)}?top_k=10`
  );
  return validateRecommendations(payload);
}

async function getMlServiceStatus() {
  const payload = await requestMlService("/status");
  if (
    !payload ||
    payload.success !== true ||
    typeof payload.model !== "string" ||
    typeof payload.model_available !== "boolean" ||
    (payload.reason !== undefined && typeof payload.reason !== "string")
  ) {
    throw new MlServiceUnavailableError("invalid_status");
  }

  return {
    model: payload.model,
    model_available: payload.model_available,
    ...(payload.reason ? { reason: payload.reason } : {}),
  };
}

module.exports = {
  MlServiceUnavailableError,
  getMlRecommendations,
  getMlServiceStatus,
};
