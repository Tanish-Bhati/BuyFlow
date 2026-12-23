const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { pool } = require("../config/db");
const {
  COOKIE_NAME,
  JWT_ISSUER,
  getJwtSecret,
} = require("../middleware/auth");

const PASSWORD_ROUNDS = 12;
const DEFAULT_SESSION_SECONDS = 7 * 24 * 60 * 60;


function setSessionCookie(response, userId, expiresInSeconds) {
  const token = jwt.sign(
    { sub: String(userId) },
    getJwtSecret(),
    { expiresIn: expiresInSeconds, issuer: JWT_ISSUER }
  );

  const isProduction = process.env.NODE_ENV === "production";
  const sameSite = isProduction ? "None" : "Lax";
  const secure = isProduction ? "; Secure" : "";

  response.setHeader(
    "Set-Cookie",
    `${COOKIE_NAME}=${token}; HttpOnly; Path=/; SameSite=${sameSite}; Max-Age=${expiresInSeconds}${secure}`
  );
}

function clearSessionCookie(response) {
  const isProduction = process.env.NODE_ENV === "production";
  const sameSite = isProduction ? "None" : "Lax";
  const secure = isProduction ? "; Secure" : "";

  response.setHeader(
    "Set-Cookie",
    `${COOKIE_NAME}=; HttpOnly; Path=/; SameSite=${sameSite}; Max-Age=0${secure}`
  );
}


function clearSessionCookie(response) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";

  response.setHeader(
    "Set-Cookie",
    `${COOKIE_NAME}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0${secure}`
  );
}

function isValidEmail(email) {
  return (
    typeof email === "string" &&
    email.length <= 150 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  );
}

function isStrongPassword(password) {
  return (
    typeof password === "string" &&
    Buffer.byteLength(password, "utf8") >= 8 &&
    Buffer.byteLength(password, "utf8") <= 72 &&
    /[A-Za-z]/.test(password) &&
    /\d/.test(password)
  );
}

function safeUser(row) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    created_at: row.created_at,
  };
}

async function register(request, response) {
  const { name, email, password } = request.body ?? {};
  const normalizedName = typeof name === "string" ? name.trim() : "";
  const normalizedEmail =
    typeof email === "string" ? email.trim().toLowerCase() : "";

  if (!normalizedName || normalizedName.length > 100) {
    return response.status(400).json({
      success: false,
      message: "Name is required and must be 100 characters or fewer.",
    });
  }

  if (!isValidEmail(normalizedEmail)) {
    return response.status(400).json({
      success: false,
      message: "Enter a valid email address.",
    });
  }

  if (!isStrongPassword(password)) {
    return response.status(400).json({
      success: false,
      message: "Password must be 8–72 bytes and include a letter and a number.",
    });
  }

  try {
    getJwtSecret();
  } catch {
    return response.status(503).json({
      success: false,
      message: "Authentication is not configured on this server.",
    });
  }

  try {
    const passwordHash = await bcrypt.hash(password, PASSWORD_ROUNDS);
    const result = await pool.query(
      `INSERT INTO users (name, email, password_hash)
       VALUES ($1, $2, $3)
       RETURNING id, name, email, created_at`,
      [normalizedName, normalizedEmail, passwordHash]
    );
    const user = result.rows[0];

    setSessionCookie(response, user.id, DEFAULT_SESSION_SECONDS);
    return response.status(201).json({
      success: true,
      message: "Account created successfully.",
      data: { user: safeUser(user) },
    });
  } catch (error) {
    if (error.code === "23505") {
      return response.status(409).json({
        success: false,
        message: "An account with this email already exists.",
      });
    }

    console.error("Failed to register user:", error.message);
    return response.status(500).json({
      success: false,
      message: "Unable to create your account right now.",
    });
  }
}

async function login(request, response) {
  const { email, password, rememberMe = false } = request.body ?? {};
  const normalizedEmail =
    typeof email === "string" ? email.trim().toLowerCase() : "";

  if (
    !isValidEmail(normalizedEmail) ||
    typeof password !== "string" ||
    Buffer.byteLength(password, "utf8") > 72
  ) {
    return response.status(400).json({
      success: false,
      message: "Enter a valid email address and password.",
    });
  }

  if (typeof rememberMe !== "boolean") {
    return response.status(400).json({
      success: false,
      message: "rememberMe must be a boolean.",
    });
  }

  try {
    getJwtSecret();
  } catch {
    return response.status(503).json({
      success: false,
      message: "Authentication is not configured on this server.",
    });
  }

  try {
    const result = await pool.query(
      `SELECT id, name, email, password_hash, created_at
       FROM users
       WHERE email = $1`,
      [normalizedEmail]
    );
    const user = result.rows[0];
    const passwordMatches =
      user && (await bcrypt.compare(password, user.password_hash));

    if (!passwordMatches) {
      return response.status(401).json({
        success: false,
        message: "Invalid email or password.",
      });
    }

    const expiresInSeconds = rememberMe ? 30 * 24 * 60 * 60 : 12 * 60 * 60;
    setSessionCookie(response, user.id, expiresInSeconds);
    return response.status(200).json({
      success: true,
      message: "Signed in successfully.",
      data: { user: safeUser(user) },
    });
  } catch (error) {
    console.error("Failed to sign in:", error.message);
    return response.status(500).json({
      success: false,
      message: "Unable to sign in right now.",
    });
  }
}

async function getCurrentUser(request, response) {
  try {
    const result = await pool.query(
      `SELECT id, name, email, created_at
       FROM users
       WHERE id = $1`,
      [request.user.id]
    );

    if (result.rowCount === 0) {
      clearSessionCookie(response);
      return response.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    return response.status(200).json({
      success: true,
      data: { user: safeUser(result.rows[0]) },
    });
  } catch (error) {
    console.error("Failed to fetch current user:", error.message);
    return response.status(500).json({
      success: false,
      message: "Unable to load your account right now.",
    });
  }
}

async function updateProfile(request, response) {
  const body = request.body ?? {};
  const allowedFields = new Set(["name", "email"]);
  const hasName = Object.hasOwn(body, "name");
  const hasEmail = Object.hasOwn(body, "email");
  const hasUnknownFields = Object.keys(body).some(
    (field) => !allowedFields.has(field)
  );

  if (hasUnknownFields || (!hasName && !hasEmail)) {
    return response.status(400).json({
      success: false,
      message: "Only name and email can be updated.",
    });
  }

  let name = null;
  if (hasName) {
    name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name || name.length > 100) {
      return response.status(400).json({
        success: false,
        message: "Name is required and must be 100 characters or fewer.",
      });
    }
  }

  let email = null;
  if (hasEmail) {
    email =
      typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    if (!isValidEmail(email)) {
      return response.status(400).json({
        success: false,
        message: "Enter a valid email address.",
      });
    }
  }

  try {
    const result = await pool.query(
      `UPDATE users
       SET name = COALESCE($1, name),
           email = COALESCE($2, email),
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $3
       RETURNING id, name, email, created_at`,
      [name, email, request.user.id]
    );

    if (result.rowCount === 0) {
      clearSessionCookie(response);
      return response.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    return response.status(200).json({
      success: true,
      message: "Profile updated successfully.",
      data: { user: safeUser(result.rows[0]) },
    });
  } catch (error) {
    if (error.code === "23505") {
      return response.status(409).json({
        success: false,
        message: "An account with this email already exists.",
      });
    }

    console.error("Failed to update user profile:", error.message);
    return response.status(500).json({
      success: false,
      message: "Unable to update your profile right now.",
    });
  }
}

async function changePassword(request, response) {
  const body = request.body ?? {};
  const allowedFields = new Set(["currentPassword", "newPassword"]);
  const hasUnknownFields = Object.keys(body).some(
    (field) => !allowedFields.has(field)
  );
  const { currentPassword, newPassword } = body;

  if (
    hasUnknownFields ||
    typeof currentPassword !== "string" ||
    Buffer.byteLength(currentPassword, "utf8") > 72
  ) {
    return response.status(400).json({
      success: false,
      message: "Enter your current password.",
    });
  }

  if (!isStrongPassword(newPassword)) {
    return response.status(400).json({
      success: false,
      message: "New password must be 8–72 bytes and include a letter and a number.",
    });
  }

  if (currentPassword === newPassword) {
    return response.status(400).json({
      success: false,
      message: "Choose a new password different from your current password.",
    });
  }

  try {
    const userResult = await pool.query(
      "SELECT password_hash FROM users WHERE id = $1",
      [request.user.id]
    );

    if (userResult.rowCount === 0) {
      clearSessionCookie(response);
      return response.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    const passwordMatches = await bcrypt.compare(
      currentPassword,
      userResult.rows[0].password_hash
    );
    if (!passwordMatches) {
      return response.status(400).json({
        success: false,
        message: "Current password is incorrect.",
      });
    }

    const passwordHash = await bcrypt.hash(newPassword, PASSWORD_ROUNDS);
    const updateResult = await pool.query(
      `UPDATE users
       SET password_hash = $1, updated_at = CURRENT_TIMESTAMP
       WHERE id = $2`,
      [passwordHash, request.user.id]
    );

    if (updateResult.rowCount === 0) {
      clearSessionCookie(response);
      return response.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    return response.status(200).json({
      success: true,
      message: "Password updated successfully.",
    });
  } catch (error) {
    console.error("Failed to update user password:", error.message);
    return response.status(500).json({
      success: false,
      message: "Unable to update your password right now.",
    });
  }
}

function logout(_request, response) {
  clearSessionCookie(response);
  return response.status(200).json({
    success: true,
    message: "Signed out successfully.",
  });
}

module.exports = {
  register,
  login,
  getCurrentUser,
  updateProfile,
  changePassword,
  logout,
};
