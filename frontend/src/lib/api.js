export const API_BASE_URL =
  import.meta.env.VITE_API_URL || "http://localhost:5000/api";

export async function apiRequest(path, options = {}) {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(
    `${API_BASE_URL.replace(/\/$/, "")}${path}`,
    {
      ...options,
      headers,
      credentials: "include",
    }
  );

  let result;
  try {
    result = await response.json();
  } catch (parseError) {
    if (parseError.name === "AbortError") {
      throw parseError;
    }

    const error = new Error("The server returned an invalid response.");
    error.status = response.status;
    throw error;
  }

  if (!response.ok || result?.success === false) {
    const error = new Error(result?.message || "The request could not be completed.");
    error.status = response.status;
    throw error;
  }

  return result;
}
