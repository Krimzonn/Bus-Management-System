import { useId, useState } from "react";
import AuthLayout from "../../layouts/AuthLayout.jsx";
import PasswordField from "../../components/PasswordField.jsx";
import { registerApplicant, errorMessage, login } from "../../services/api.js";

// Which input a backend error code belongs to. Used ONLY to link the alert to
// the relevant input (aria-invalid / aria-describedby). The message text is
// unchanged and still comes from errorMessage(). Any other error (for example
// INVALID_CREDENTIALS from the automatic login) is general and links to no field.
const FIELD_FOR_CODE = {
  INVALID_EMAIL: "email",
  ACCOUNT_ALREADY_EXISTS: "email",
  INVALID_PASSWORD: "password",
};

export default function RegisterPage({ onBack, onLoggedIn }) {
  const uid = useId();
  const ids = {
    email: `${uid}-email`,
    password: `${uid}-password`,
    error: `${uid}-error`,
  };

  const [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [error, setError] = useState(""),
    [errorField, setErrorField] = useState(""),
    [busy, setBusy] = useState(false),
    [registered, setRegistered] = useState(false);

  // Registration state machine (unchanged):
  //   1. not registered yet: registerApplicant(), then mark registered
  //   2. login() with the same credentials
  //   If login fails after registration, `registered` stays true, the email is
  //   locked and the button becomes "Sign in" so the user can retry the login.
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setErrorField("");
    try {
      if (!registered) {
        await registerApplicant({ email, password });
        setRegistered(true);
      }
      const user = await login(email, password);
      setPassword("");
      onLoggedIn(user);
    } catch (err) {
      setError(errorMessage(err));
      setErrorField(FIELD_FOR_CODE[err?.code] ?? "");
    } finally {
      setBusy(false);
    }
  }

  const emailInvalid = errorField === "email";
  const passwordInvalid = errorField === "password";

  return (
    <AuthLayout
      title="Applicant registration"
      subtitle="Create an account to apply for a driver position."
    >
      <form className="au-form" onSubmit={submit}>
        {error && (
          <p id={ids.error} role="alert" className="bm-alert bm-alert-error">
            {error}
          </p>
        )}
        {registered && (
          <p role="status" className="bm-alert bm-alert-success">
            Account created. Sign in to continue.
          </p>
        )}

        <div className="au-field">
          <label className="bm-label" htmlFor={ids.email}>
            Email
          </label>
          <input
            id={ids.email}
            className="bm-input"
            type="email"
            autoComplete="username"
            required
            maxLength={255}
            value={email}
            disabled={busy || registered}
            onChange={(e) => {
              setEmail(e.target.value);
              if (emailInvalid) setErrorField("");
            }}
            aria-invalid={emailInvalid ? true : undefined}
            aria-describedby={emailInvalid ? ids.error : undefined}
          />
        </div>

        <PasswordField
          id={ids.password}
          label="Password"
          hint="Use 12 to 128 characters."
          autoComplete="new-password"
          required
          minLength={12}
          maxLength={128}
          value={password}
          disabled={busy}
          onChange={(value) => {
            setPassword(value);
            if (passwordInvalid) setErrorField("");
          }}
          invalid={passwordInvalid}
          describedBy={passwordInvalid ? ids.error : undefined}
        />

        <div className="au-actions">
          <button
            type="submit"
            className="bm-btn bm-btn-primary"
            disabled={busy}
          >
            {busy
              ? "Please wait…"
              : registered
                ? "Sign in"
                : "Create applicant account"}
          </button>
          <button
            type="button"
            className="bm-btn"
            onClick={onBack}
            disabled={busy}
          >
            Back to sign in
          </button>
        </div>
      </form>
    </AuthLayout>
  );
}
