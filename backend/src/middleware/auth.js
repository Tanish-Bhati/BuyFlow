const jwt = require("jsonwebtoken");

const COOKIE_NAME = "buyflow_session";
const JWT_ISSUER = "buyflow";

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (
    !secret ||
    secret.length < 32 ||
    secret.startsWith("replace-with-")
  ) {
    throw new Error(
      "JWT_SECRET must be set to a private value of at least 32 characters."
    );
  }

  return secret;
}

function getSessionToken(request) {
  const cookie = (request.headers.cookie ?? "")
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${COOKIE_NAME}=`));

  return cookie?.slice(COOKIE_NAME.length + 1);
}

function requireAuth(request, response, next) {
  const token = getSessionToken(request);

  if (!token) {
    return response.status(401).json({
      success: false,
      message: "Authentication required",
    });
  }

  try {
    const payload = jwt.verify(token, getJwtSecret(), {
      issuer: JWT_ISSUER,
    });
    const userId = Number(payload.sub);

    if (!Number.isSafeInteger(userId) || userId <= 0) {
      return response.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    request.user = { id: userId };
    return next();
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError || error instanceof jwt.TokenExpiredError) {
      return response.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    return next(error);
  }
}

module.exports = {
  COOKIE_NAME,
  JWT_ISSUER,
  getJwtSecret,
  requireAuth,
};
