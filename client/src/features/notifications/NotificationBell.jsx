import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import NotificationIcon from "./NotificationIcon.jsx";
import NotificationPanel from "./NotificationPanel.jsx";
import useNotifications from "./useNotifications.js";
import { EXIT_MS, formatBadgeCount } from "./notificationModel.js";
import "./notifications.css";

const prefersReducedMotion = () =>
  Boolean(
    window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );

// Bell button with unread badge, plus the panel it opens. Rendered by AppShell
// only for roles that may view their own notifications (a UI hint: the backend
// checks every request). The panel is portaled to <body> because the sticky top
// bar uses backdrop-filter, which would trap a fixed-position child.
export default function NotificationBell() {
  const notifications = useNotifications();
  const { count, refresh } = notifications;

  const [open, setOpen] = useState(false);
  const [rendered, setRendered] = useState(false); // stays true during the exit animation
  const buttonRef = useRef(null);
  const panelRef = useRef(null);
  const timerRef = useRef(null);
  const panelId = useId();

  useEffect(() => () => clearTimeout(timerRef.current), []);

  const openPanel = useCallback(() => {
    clearTimeout(timerRef.current);
    setRendered(true);
    setOpen(true);
    refresh();
  }, [refresh]);

  const closePanel = useCallback((restoreFocus = true) => {
    setOpen(false);
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(
      () => setRendered(false),
      prefersReducedMotion() ? 0 : EXIT_MS,
    );
    if (restoreFocus) buttonRef.current?.focus();
  }, []);

  // Escape and outside click close the panel; clicks inside it do not.
  useEffect(() => {
    if (!open) return undefined;
    function onKeyDown(event) {
      if (event.key === "Escape") {
        event.preventDefault();
        closePanel(true);
      }
    }
    function onPointerDown(event) {
      const target = event.target;
      if (
        panelRef.current?.contains(target) ||
        buttonRef.current?.contains(target)
      )
        return;
      closePanel(false);
    }
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open, closePanel]);

  const badge = formatBadgeCount(count);
  const label = count > 0 ? `Notifications, ${count} unread` : "Notifications";

  return (
    <>
      <button
        type="button"
        ref={buttonRef}
        className={`ntf-bell${open ? " is-open" : ""}`}
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={rendered ? panelId : undefined}
        onClick={() => (open ? closePanel(true) : openPanel())}
      >
        <NotificationIcon name="bell" size={18} />
        {badge && (
          <span className="ntf-badge" key={badge} aria-hidden="true">
            {badge}
          </span>
        )}
      </button>

      {rendered &&
        createPortal(
          <>
            <div
              className="ntf-scrim"
              data-state={open ? "open" : "closing"}
              aria-hidden="true"
            />
            <NotificationPanel
              id={panelId}
              panelRef={panelRef}
              state={open ? "open" : "closing"}
              notifications={notifications}
              onClose={() => closePanel(true)}
            />
          </>,
          document.body,
        )}
    </>
  );
}
