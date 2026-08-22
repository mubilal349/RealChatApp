import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import BroadcastPanel from "./BroadCastPanel";
import "./styles.css";

const API_URL = "http://localhost:8000/api";

export default function Login() {
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // ==========================================
  // VALIDATION
  // ==========================================

  function validate() {
    const next = {};

    if (!email.trim()) {
      next.email = "Enter your email.";
    } else if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      next.email = "Enter a valid email.";
    }

    if (!password) {
      next.password = "Enter your password.";
    }

    return next;
  }

  // ==========================================
  // LOGIN
  // ==========================================

  async function handleSubmit(e) {
    e.preventDefault();

    setStatus("");

    const next = validate();
    setErrors(next);

    if (Object.keys(next).length > 0) {
      return;
    }

    setSubmitting(true);
    setStatus("Signing in...");

    try {
      const response = await fetch(`${API_URL}/auth/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          password,
        }),
      });

      const data = await response.json();

      console.log("Login status:", response.status);
      console.log("Login response:", data);

      if (!response.ok) {
        throw new Error(
          data.message || data.error || "Invalid email or password.",
        );
      }

      // ==========================================
      // MAKE SURE SERVER RETURNED TOKEN
      // ==========================================

      if (!data.token) {
        throw new Error(
          "Login successful, but authentication token was not returned.",
        );
      }

      // ==========================================
      // SAVE TOKEN
      // ==========================================

      localStorage.setItem("token", data.token);

      // ==========================================
      // SAVE USER
      // ==========================================

      if (data.user) {
        localStorage.setItem("user", JSON.stringify(data.user));
      }

      // ==========================================
      // VERIFY STORAGE
      // ==========================================

      console.log("TOKEN SAVED:", localStorage.getItem("token"));

      console.log("USER SAVED:", localStorage.getItem("user"));

      setStatus("Login successful!");

      // ==========================================
      // REDIRECT
      // ==========================================

      setTimeout(() => {
        navigate("/chat");
      }, 500);
    } catch (error) {
      console.error("Login error:", error);

      setStatus(error.message || "Couldn't sign in. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  // ==========================================
  // INPUT HANDLERS
  // ==========================================

  function handleEmailChange(e) {
    setEmail(e.target.value);
    setStatus("");

    if (errors.email) {
      setErrors((prev) => ({
        ...prev,
        email: "",
      }));
    }
  }

  function handlePasswordChange(e) {
    setPassword(e.target.value);
    setStatus("");

    if (errors.password) {
      setErrors((prev) => ({
        ...prev,
        password: "",
      }));
    }
  }

  // ==========================================
  // REGISTER
  // ==========================================

  function handleRegister(e) {
    e.preventDefault();

    navigate("/register");
  }

  // ==========================================
  // UI
  // ==========================================

  return (
    <div className="auth-screen">
      <BroadcastPanel
        eyebrow="Frequency 087.6"
        headline="Pick up right where the conversation left off."
        sub="Every message here travels clean — no static, no delay. Sign in to keep listening."
      />

      <div className="auth-form-panel">
        <div className="auth-card">
          <p className="auth-eyebrow">Welcome back</p>

          <h1 className="auth-title">Sign in</h1>

          <form onSubmit={handleSubmit} noValidate>
            {/* EMAIL */}

            <div className="field-group">
              <label className="field-label" htmlFor="login-email">
                Email
              </label>

              <input
                id="login-email"
                type="email"
                className={`field-input ${errors.email ? "has-error" : ""}`}
                placeholder="you@example.com"
                value={email}
                onChange={handleEmailChange}
                autoComplete="email"
                disabled={submitting}
              />

              {errors.email && (
                <div className="field-error">{errors.email}</div>
              )}
            </div>

            {/* PASSWORD */}

            <div className="field-group">
              <label className="field-label" htmlFor="login-password">
                Password
              </label>

              <input
                id="login-password"
                type="password"
                className={`field-input ${errors.password ? "has-error" : ""}`}
                placeholder="••••••••"
                value={password}
                onChange={handlePasswordChange}
                autoComplete="current-password"
                disabled={submitting}
              />

              {errors.password && (
                <div className="field-error">{errors.password}</div>
              )}
            </div>

            {/* REMEMBER ME */}

            <div className="field-row">
              <label className="checkbox-label">
                <input type="checkbox" disabled={submitting} />
                Remember me
              </label>

              <a href="#forgot">Forgot password?</a>
            </div>

            {/* LOGIN */}

            <button className="btn-primary" type="submit" disabled={submitting}>
              {submitting ? "Signing in..." : "Sign in"}
            </button>

            {/* STATUS */}

            {status && <div className="auth-status">{status}</div>}
          </form>

          {/* REGISTER */}

          <div className="auth-footer">
            Don't have an account?{" "}
            <a href="/register" onClick={handleRegister}>
              Create one
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
