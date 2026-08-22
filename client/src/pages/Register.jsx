import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import BroadcastPanel from "./BroadCastPanel";
import "./styles.css";

const API_URL = "http://localhost:8000/api";

export default function Register() {
  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");

  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);

  // ==========================================
  // VALIDATION
  // ==========================================

  const validate = () => {
    const next = {};

    if (!name.trim()) {
      next.name = "Enter your name.";
    }

    if (!username.trim()) {
      next.username = "Choose a username.";
    } else if (username.trim().length < 3) {
      next.username = "Username must be at least 3 characters.";
    }

    if (!email.trim()) {
      next.email = "Enter your email.";
    } else if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      next.email = "Enter a valid email.";
    }

    if (!password) {
      next.password = "Choose a password.";
    } else if (password.length < 8) {
      next.password = "Use at least 8 characters.";
    }

    if (!confirm) {
      next.confirm = "Confirm your password.";
    } else if (confirm !== password) {
      next.confirm = "Passwords don't match.";
    }

    return next;
  };

  // ==========================================
  // REGISTER
  // ==========================================

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (submitting) return;

    setStatus("");
    setSuccess(false);

    const validationErrors = validate();

    setErrors(validationErrors);

    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    setSubmitting(true);

    try {
      const requestBody = {
        name: name.trim(),
        username: username.trim().toLowerCase(),
        email: email.trim().toLowerCase(),
        password,
      };

      console.log("REGISTER REQUEST:", requestBody);

      const response = await fetch(`${API_URL}/auth/register`, {
        method: "POST",

        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },

        body: JSON.stringify(requestBody),
      });

      const data = await response.json();

      console.log("REGISTER STATUS:", response.status);
      console.log("REGISTER RESPONSE:", data);

      if (!response.ok) {
        throw new Error(data.message || "Registration failed.");
      }

      // ==========================================
      // SUCCESS
      // ==========================================

      console.log("USER CREATED:", data.user);

      // Save user information
      if (data.user) {
        localStorage.setItem("user", JSON.stringify(data.user));
      }

      setSuccess(true);

      setStatus("Account created successfully! Please login.");

      // Clear form
      setName("");
      setUsername("");
      setEmail("");
      setPassword("");
      setConfirm("");
      setErrors({});

      // ==========================================
      // REDIRECT TO LOGIN
      // ==========================================

      setTimeout(() => {
        navigate("/login", {
          replace: true,
          state: {
            message: "Account created successfully! Please login.",
            email: data.user?.email || "",
          },
        });
      }, 2000);
    } catch (error) {
      console.error("REGISTRATION ERROR:", error);

      setSuccess(false);
      setStatus(error.message || "Couldn't create account. Try again.");
    } finally {
      setSubmitting(false);
    }
  };

  // ==========================================
  // CLEAR FIELD ERROR
  // ==========================================

  const clearError = (field) => {
    if (errors[field]) {
      setErrors((prev) => ({
        ...prev,
        [field]: "",
      }));
    }

    setStatus("");
  };

  // ==========================================
  // UI
  // ==========================================

  return (
    <div className="auth-screen">
      <div className="auth-form-panel">
        <div className="auth-card">
          <p className="auth-eyebrow">Get started</p>

          <h1 className="auth-title">Create an account</h1>

          <form onSubmit={handleSubmit} noValidate>
            {/* NAME */}

            <div className="field-group">
              <label className="field-label" htmlFor="reg-name">
                Full name
              </label>

              <input
                id="reg-name"
                type="text"
                className={`field-input ${errors.name ? "has-error" : ""}`}
                placeholder="Muhammad Bilal"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  clearError("name");
                }}
                autoComplete="name"
                disabled={submitting}
              />

              {errors.name && <div className="field-error">{errors.name}</div>}
            </div>

            {/* USERNAME */}

            <div className="field-group">
              <label className="field-label" htmlFor="reg-username">
                Username
              </label>

              <input
                id="reg-username"
                type="text"
                className={`field-input ${errors.username ? "has-error" : ""}`}
                placeholder="userbilal"
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value);
                  clearError("username");
                }}
                autoComplete="username"
                disabled={submitting}
              />

              {errors.username && (
                <div className="field-error">{errors.username}</div>
              )}
            </div>

            {/* EMAIL */}

            <div className="field-group">
              <label className="field-label" htmlFor="reg-email">
                Email
              </label>

              <input
                id="reg-email"
                type="email"
                className={`field-input ${errors.email ? "has-error" : ""}`}
                placeholder="you@example.com"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  clearError("email");
                }}
                autoComplete="email"
                disabled={submitting}
              />

              {errors.email && (
                <div className="field-error">{errors.email}</div>
              )}
            </div>

            {/* PASSWORD */}

            <div className="field-group">
              <label className="field-label" htmlFor="reg-password">
                Password
              </label>

              <input
                id="reg-password"
                type="password"
                className={`field-input ${errors.password ? "has-error" : ""}`}
                placeholder="At least 8 characters"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  clearError("password");
                }}
                autoComplete="new-password"
                disabled={submitting}
              />

              {errors.password && (
                <div className="field-error">{errors.password}</div>
              )}
            </div>

            {/* CONFIRM PASSWORD */}

            <div className="field-group">
              <label className="field-label" htmlFor="reg-confirm">
                Confirm password
              </label>

              <input
                id="reg-confirm"
                type="password"
                className={`field-input ${errors.confirm ? "has-error" : ""}`}
                placeholder="Repeat password"
                value={confirm}
                onChange={(e) => {
                  setConfirm(e.target.value);
                  clearError("confirm");
                }}
                autoComplete="new-password"
                disabled={submitting}
              />

              {errors.confirm && (
                <div className="field-error">{errors.confirm}</div>
              )}
            </div>

            {/* BUTTON */}

            <button
              className="btn-primary"
              type="submit"
              disabled={submitting}
              style={{ marginTop: 4 }}
            >
              {submitting ? "Creating account..." : "Create account"}
            </button>

            {/* SUCCESS / ERROR */}

            {status && (
              <div className={`auth-status ${success ? "success" : "error"}`}>
                {status}
              </div>
            )}
          </form>

          {/* LOGIN */}

          <div className="auth-footer">
            Already have an account? <Link to="/login">Sign in</Link>
          </div>
        </div>
      </div>

      <BroadcastPanel
        eyebrow="New signal"
        headline="Get on the air in under a minute."
        sub="Create an account and start broadcasting — your contacts will hear you clearly from the first message."
      />
    </div>
  );
}
