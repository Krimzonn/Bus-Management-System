import { useCallback, useEffect, useRef, useState } from "react";

// Accessible modal used for the details drawer, the form and confirmations.
// A shared stack means that when dialogs are nested only the top one reacts to
// Escape and Tab. children may be a function receiving close(), which plays a
// short exit animation before calling onClose.
//
// The setup effect runs once, when the dialog mounts. onClose, dismissible and
// the closing flag are read through refs, so a parent re-render (a new inline
// onClose, for example) never re-runs it and never moves focus away from the
// field the user is typing in.

const stack = [];
let savedOverflow = "";
const EXIT_MS = 180;

const FOCUSABLE =
  'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), summary, a[href], [tabindex]:not([tabindex="-1"])';

export default function ScheduleDialog({
  labelledBy,
  describedBy,
  onClose,
  dismissible = true,
  variant = "modal",
  children,
}) {
  const panelRef = useRef(null);
  const onCloseRef = useRef(onClose);
  const dismissibleRef = useRef(dismissible);
  const closingRef = useRef(false);
  const [closing, setClosing] = useState(false);

  // Keep the refs current after every render (declared before the setup effect).
  useEffect(() => {
    onCloseRef.current = onClose;
    dismissibleRef.current = dismissible;
  });

  // Stable: it only reads refs and calls a state setter.
  const requestClose = useCallback(() => {
    if (closingRef.current) return;

    closingRef.current = true;
    setClosing(true);
    setTimeout(() => {
      onCloseRef.current();
    }, EXIT_MS);
  }, []);

  useEffect(() => {
    const token = {};
    const previouslyFocused = document.activeElement;

    if (stack.length === 0) {
      savedOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
    }

    stack.push(token);

    const panel = panelRef.current;
    const initial = panel?.querySelector("[data-autofocus]") ?? panel;
    initial?.focus();

    function handleKeyDown(event) {
      if (stack[stack.length - 1] !== token) return;

      if (event.key === "Escape") {
        event.preventDefault();
        if (dismissibleRef.current) requestClose();
        return;
      }

      if (event.key !== "Tab" || !panelRef.current) return;

      const focusable = panelRef.current.querySelectorAll(FOCUSABLE);
      if (focusable.length === 0) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (!panelRef.current.contains(document.activeElement)) {
        event.preventDefault();
        first.focus();
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);

      const index = stack.indexOf(token);
      if (index !== -1) stack.splice(index, 1);

      if (stack.length === 0) {
        document.body.style.overflow = savedOverflow;
      }

      if (
        previouslyFocused instanceof HTMLElement &&
        document.contains(previouslyFocused)
      ) {
        previouslyFocused.focus();
      }
    };
  }, [requestClose]);

  return (
    <div
      className={`sc-overlay sc-overlay-${variant}${closing ? " is-closing" : ""}`}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && dismissible) {
          requestClose();
        }
      }}
    >
      <div
        className={`sc-dialog sc-dialog-${variant}`}
        role={variant === "confirm" ? "alertdialog" : "dialog"}
        aria-modal="true"
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        ref={panelRef}
        tabIndex={-1}
      >
        {typeof children === "function" ? children(requestClose) : children}
      </div>
    </div>
  );
}
