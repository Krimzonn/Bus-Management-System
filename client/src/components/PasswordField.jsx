import { useId, useState } from "react";
import Icon from "./Icon.jsx";

// UI-only password input with a show/hide control. It never submits the form
// (the toggle is type="button") and does not touch authentication: it only
// passes the typed value to onChange(value) and forwards the native
// constraints (required, minLength, maxLength, autoComplete) to the <input>.
//
// hint        optional help text, linked with aria-describedby
// invalid     sets aria-invalid (only pass true for a password-specific error)
// describedBy extra element id(s) to link, for example a field-specific error
export default function PasswordField({
  id,
  label,
  value,
  onChange,
  autoComplete,
  required = false,
  minLength,
  maxLength,
  disabled = false,
  hint,
  invalid = false,
  describedBy,
}) {
  const [visible, setVisible] = useState(false);
  const uid = useId();
  const hintId = `${uid}-hint`;

  const describedByIds =
    [hint ? hintId : null, describedBy].filter(Boolean).join(" ") || undefined;

  return (
    <div className="au-field">
      <label className="bm-label" htmlFor={id}>
        {label}
      </label>
      <div className="au-password">
        <input
          id={id}
          className="bm-input"
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          required={required}
          minLength={minLength}
          maxLength={maxLength}
          disabled={disabled}
          aria-invalid={invalid ? true : undefined}
          aria-describedby={describedByIds}
        />
        <button
          type="button"
          className="au-password-toggle"
          onClick={() => setVisible((current) => !current)}
          aria-label="Show password"
          aria-pressed={visible}
          aria-controls={id}
          disabled={disabled}
        >
          <Icon name={visible ? "eyeOff" : "eye"} size={18} />
        </button>
      </div>
      {hint && (
        <p className="au-hint" id={hintId}>
          {hint}
        </p>
      )}
    </div>
  );
}
