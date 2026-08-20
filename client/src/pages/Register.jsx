import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import BroadcastPanel from "./BroadCastPanel";
import "./styles.css";

const API_URL = "http://localhost:8000/api";

export default function Register() {
  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");

  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // ==========================================
  // VALIDATION
  // ==========================================

  function validate() {
    const next = {};

    if (!name.trim()) {
      next.name = "Enter your name.";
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
  }

  // ==========================================
  // REGISTER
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
    setStatus("Creating account...");

    try {
      const response = await fetch(`${API_URL}/auth/register`, {
        method: "POST",

        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },

        body: JSON.stringify({
          name: name.trim(),
          email: email.trim().toLowerCase(),
          password,
        }),
      });

      // Read response as text first
      const rawResponse = await response.text();

      console.log("Registration status:", response.status);

      console.log("Registration response:", rawResponse);

      let data;

      try {
        data = JSON.parse(rawResponse);
      } catch (error) {
        console.error("Invalid JSON from server:", rawResponse);

        throw new Error(
          "Server returned an invalid response. Please check your backend.",
        );
      }

      // ==========================================
      // BACKEND ERROR
      // ==========================================

      if (!response.ok) {
        throw new Error(data.message || data.error || "Registration failed.");
      }

      console.log("Registration successful:", data);

      // ==========================================
      // SAVE TOKEN IF RETURNED
      // ==========================================

      if (data.token) {
        localStorage.setItem("token", data.token);
      }

      // ==========================================
      // SAVE USER IF RETURNED
      // ==========================================

      if (data.user) {
        localStorage.setItem("user", JSON.stringify(data.user));
      }

      setStatus("Account created successfully!");

      // ==========================================
      // GO TO LOGIN
      // ==========================================

      setTimeout(() => {
        navigate("/login");
      }, 800);
    } catch (error) {
      console.error("Registration error:", error);

      setStatus(error.message || "Couldn't create account. Try again.");
    } finally {
      setSubmitting(false);
    }
  }

  // ==========================================
  // INPUT HANDLERS
  // ==========================================

  function handleNameChange(e) {
    setName(e.target.value);
    setStatus("");

    if (errors.name) {
      setErrors((prev) => ({
        ...prev,
        name: "",
      }));
    }
  }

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

  function handleConfirmChange(e) {
    setConfirm(e.target.value);
    setStatus("");

    if (errors.confirm) {
      setErrors((prev) => ({
        ...prev,
        confirm: "",
      }));
    }
  }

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
                onChange={handleNameChange}
                autoComplete="name"
                disabled={submitting}
              />

              {errors.name && <div className="field-error">{errors.name}</div>}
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
              <label className="field-label" htmlFor="reg-password">
                Password
              </label>

              <input
                id="reg-password"
                type="password"
                className={`field-input ${errors.password ? "has-error" : ""}`}
                placeholder="At least 8 characters"
                value={password}
                onChange={handlePasswordChange}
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
                onChange={handleConfirmChange}
                autoComplete="new-password"
                disabled={submitting}
              />

              {errors.confirm && (
                <div className="field-error">{errors.confirm}</div>
              )}
            </div>

            {/* REGISTER BUTTON */}

            <button
              className="btn-primary"
              type="submit"
              disabled={submitting}
              style={{ marginTop: 4 }}
            >
              {submitting ? "Creating account..." : "Create account"}
            </button>

            {/* STATUS */}

            {status && <div className="auth-status">{status}</div>}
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
