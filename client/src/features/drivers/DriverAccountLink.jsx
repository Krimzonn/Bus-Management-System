import { useEffect, useId, useState } from "react";
import { listAccounts } from "../../services/api.js";
import DriverDialog from "./DriverDialog.jsx";
import DriverIcon from "./DriverIcon.jsx";
import {
  getDriverAccountLink,
  setDriverAccountLink,
} from "./driverAccountApi.js";
import {
  accountLabel,
  driverAccountErrorMessage,
  eligibleAccounts,
} from "./driverAccountModel.js";
import "./driverAccount.css";

// Admin-only section of the driver profile. Rendered only when the caller passes
// canLinkAccounts (a UI hint): the backend checks the capability on every request.
// The profile is keyed by driver id, so this component remounts per driver.
export default function DriverAccountLink({ driver }) {
  const uid = useId();
  const [reloadKey, setReloadKey] = useState(0);
  const [settled, setSettled] = useState({
    key: -1,
    link: null,
    accounts: [],
    error: "",
  });
  const [choice, setChoice] = useState("");
  const [confirming, setConfirming] = useState(null); // "unlink" | "replace"
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState(null); // { type: "success" | "error", text }

  useEffect(() => {
    let cancelled = false;
    Promise.all([getDriverAccountLink(driver.id), listAccounts()])
      .then(([link, accounts]) => {
        if (cancelled) return;
        setSettled({
          key: reloadKey,
          link,
          accounts: Array.isArray(accounts) ? accounts : [],
          error: "",
        });
      })
      .catch((err) => {
        if (cancelled) return;
        setSettled({
          key: reloadKey,
          link: null,
          accounts: [],
          error: driverAccountErrorMessage(err),
        });
      });
    return () => {
      cancelled = true;
    };
  }, [driver.id, reloadKey]);

  const loading = settled.key !== reloadKey;
  const failed = !loading && Boolean(settled.error);
  const linkedId = settled.link?.userId ?? null;
  const linkedAccount = linkedId
    ? settled.accounts.find((account) => account.id === linkedId)
    : null;
  const options = eligibleAccounts(settled.accounts, linkedId);
  const chosen = options.find((account) => account.id === choice) ?? null;
  const canAssign = !driver.isArchived;

  async function apply(userId, successText) {
    setBusy(true);
    setFeedback(null);
    try {
      const result = await setDriverAccountLink(driver.id, userId);
      setSettled((current) => ({ ...current, link: result }));
      setChoice("");
      setFeedback({ type: "success", text: successText });
    } catch (err) {
      setFeedback({ type: "error", text: driverAccountErrorMessage(err) });
    } finally {
      setConfirming(null);
      setBusy(false);
    }
  }

  function submit(event) {
    event.preventDefault();
    if (!chosen || busy) return;
    if (linkedId) {
      setConfirming("replace");
    } else {
      void apply(
        chosen.id,
        `${chosen.email} is now linked to ${driver.fullName}.`,
      );
    }
  }

  function confirm() {
    if (confirming === "unlink") {
      void apply(null, `The account link for ${driver.fullName} was removed.`);
    } else if (chosen) {
      void apply(
        chosen.id,
        `${driver.fullName} is now linked to ${chosen.email}.`,
      );
    }
  }

  const selectId = `${uid}-select`;
  const confirmTitleId = `${uid}-confirm-title`;
  const confirmTextId = `${uid}-confirm-text`;
  const currentName = linkedAccount
    ? linkedAccount.email
    : `account #${linkedId}`;

  return (
    <section className="dr-acct" aria-labelledby={`${uid}-title`}>
      <h3 className="dr-section-title" id={`${uid}-title`}>
        Driver account
      </h3>

      {loading && (
        <p className="dr-acct-note" role="status">
          Loading account link…
        </p>
      )}

      {failed && (
        <div className="dr-acct-error">
          <p className="bm-alert bm-alert-error" role="alert">
            {settled.error}
          </p>
          <button
            type="button"
            className="bm-btn bm-btn-sm"
            onClick={() => setReloadKey((k) => k + 1)}
          >
            <DriverIcon name="refresh" /> Try again
          </button>
        </div>
      )}

      {!loading && !failed && (
        <>
          <div
            className={`dr-acct-status ${linkedId ? "is-linked" : "is-unlinked"}`}
          >
            <span className="dr-acct-status-label">
              <DriverIcon name={linkedId ? "check" : "alert"} size={15} />
              {linkedId ? "Linked" : "Not linked"}
            </span>
            {linkedId ? (
              <dl className="dr-acct-info">
                <div>
                  <dt>Email</dt>
                  <dd>
                    {linkedAccount
                      ? linkedAccount.email
                      : "Details unavailable"}
                  </dd>
                </div>
                <div>
                  <dt>Account ID</dt>
                  <dd>{linkedId}</dd>
                </div>
                {linkedAccount && (
                  <>
                    <div>
                      <dt>Account status</dt>
                      <dd>{linkedAccount.isActive ? "Active" : "Inactive"}</dd>
                    </div>
                    {linkedAccount.role !== "driver" && (
                      <div>
                        <dt>Role</dt>
                        <dd>{linkedAccount.role ?? "No role assigned"}</dd>
                      </div>
                    )}
                  </>
                )}
              </dl>
            ) : (
              <p className="dr-acct-note">
                This driver cannot sign in to see trips until a login account is
                linked.
              </p>
            )}
          </div>

          {feedback && (
            <p
              className={`bm-alert ${feedback.type === "error" ? "bm-alert-error" : "bm-alert-info"}`}
              role={feedback.type === "error" ? "alert" : "status"}
            >
              {feedback.text}
            </p>
          )}

          {!canAssign && (
            <p className="dr-acct-note">
              This driver is archived. A new account cannot be linked, but an
              existing link can be removed.
            </p>
          )}

          {canAssign &&
            (options.length === 0 ? (
              <p className="dr-acct-note">
                No other active account with the Driver role is available.
                Create one in Accounts and assign the Driver role, then use
                Refresh.
              </p>
            ) : (
              <form className="dr-acct-form" onSubmit={submit}>
                <label className="dr-label" htmlFor={selectId}>
                  {linkedId ? "Replace with another account" : "Login account"}
                </label>
                <div className="dr-acct-row">
                  <select
                    id={selectId}
                    className="dr-input dr-select"
                    value={choice}
                    onChange={(e) => setChoice(e.target.value)}
                    disabled={busy}
                  >
                    <option value="">Select an account…</option>
                    {options.map((account) => (
                      <option key={account.id} value={account.id}>
                        {accountLabel(account)}
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    className="bm-btn bm-btn-primary"
                    disabled={busy || !chosen}
                  >
                    {busy && !confirming
                      ? "Saving…"
                      : linkedId
                        ? "Replace account"
                        : "Link account"}
                  </button>
                </div>
                <p className="dr-field-hint">
                  Only active accounts with the Driver role are listed. An
                  account can belong to one driver record only.
                </p>
              </form>
            ))}

          {linkedId && (
            <div className="dr-acct-unlink">
              <button
                type="button"
                className="bm-btn dr-btn-danger"
                onClick={() => setConfirming("unlink")}
                disabled={busy}
              >
                Unlink account
              </button>
            </div>
          )}
        </>
      )}

      {confirming && (
        <DriverDialog
          variant="confirm"
          labelledBy={confirmTitleId}
          describedBy={confirmTextId}
          onClose={() => setConfirming(null)}
          dismissible={!busy}
        >
          {(close) => (
            <div className="dr-confirm">
              <h2 className="dr-dialog-title" id={confirmTitleId}>
                {confirming === "unlink"
                  ? "Unlink this account?"
                  : "Replace the linked account?"}
              </h2>
              <p className="dr-confirm-text" id={confirmTextId}>
                {confirming === "unlink"
                  ? `${currentName} will no longer be linked to ${driver.fullName}. The driver will not be able to see or operate trips until another account is linked.`
                  : `${driver.fullName} is linked to ${currentName}. That account will lose access to this driver's trips, and ${chosen ? chosen.email : "the selected account"} will gain it.`}
              </p>
              <div className="dr-confirm-actions">
                <button
                  type="button"
                  className="bm-btn"
                  onClick={close}
                  disabled={busy}
                  data-autofocus=""
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className={`bm-btn ${confirming === "unlink" ? "dr-btn-danger-solid" : "bm-btn-primary"}`}
                  onClick={confirm}
                  disabled={busy}
                >
                  {busy
                    ? "Saving…"
                    : confirming === "unlink"
                      ? "Unlink account"
                      : "Replace account"}
                </button>
              </div>
            </div>
          )}
        </DriverDialog>
      )}
    </section>
  );
}
