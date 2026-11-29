import { useState } from "react";
import AuthLayout from "../layouts/AuthLayout.jsx";
import PasswordField from "../components/PasswordField.jsx";
import { errorMessage, login } from "../services/api.js";

// Same behaviour as before: login(), error text from api.js, session notice.
// onBack (optional) shows a "Back to home" link that returns to the landing page.
// onRegister (optional) shows a button that opens the applicant registration page.
// The error alert is a general authentication message, so it is deliberately
// not linked to any single input.
export default function LoginPage({ notice, onLoggedIn, onBack, onRegister }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const user = await login(email.trim(), password);
      setPassword(""); // do not keep the password around
      onLoggedIn(user);
    } catch (err) {
      setError(errorMessage(err));
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in to continue."
      footer="Internal accounts are created by an Admin."
    >
      <form className="au-form" onSubmit={handleSubmit} noValidate={false}>
        {notice && (
          <p className="bm-alert bm-alert-info" role="status">
            {notice}
          </p>
        )}
        {error && (
          <p className="bm-alert bm-alert-error" role="alert">
            {error}
          </p>
        )}

        <div className="au-field">
          <label className="bm-label" htmlFor="email">
            Email
          </label>
          <input
            id="email"
            className="bm-input"
            type="email"
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            disabled={submitting}
          />
        </div>

        <PasswordField
          id="password"
          label="Password"
          autoComplete="current-password"
          value={password}
          onChange={setPassword}
          required
          disabled={submitting}
        />

        <div className="au-actions">
          <button
            type="submit"
            className="bm-btn bm-btn-primary"
            disabled={submitting}
          >
            {submitting ? "Signing in…" : "Sign in"}
          </button>

          {onRegister && (
            <button
              type="button"
              className="bm-btn"
              onClick={onRegister}
              disabled={submitting}
            >
              Register as an applicant
            </button>
          )}
          {onBack && (
            <button
              type="button"
              className="au-link"
              onClick={onBack}
              disabled={submitting}
            >
              ← Back to home
            </button>
          )}
        </div>
      </form>
    </AuthLayout>
  );
}
