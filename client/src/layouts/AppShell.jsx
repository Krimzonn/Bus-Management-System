import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import Icon from "../components/Icon.jsx";
import NotificationBell from "../features/notifications/NotificationBell.jsx";
import useScrollableRegions from "../hooks/useScrollableRegions.js";
import { roleLabel } from "../services/api.js";
import { CAPABILITIES, can } from "../utils/permissions.js";
import "./appShell.css";

// Sidebar + top bar. Which nav items exist is decided by the caller (App.jsx),
// which uses the same capability checks as before. This component only renders
// them, grouped as Workspace and Administration.
//
// Above 900px the sidebar is fixed and can be collapsed to icons. At 900px and
// below it is an off-canvas drawer (never icon-only). Collapse state is plain
// React state: it is not persisted and resets on refresh.
//
// Structure note: the sidebar, scrim and skip link are siblings of the main
// column. Only the main column (and the skip link) are made inert while the
// drawer is open, so the drawer itself is never inside an inert subtree.
// The notification bell is a UI hint (shown for roles that may view their own
// notifications); the backend checks every request.
//
// Phase 5.4: when the page changes, the new page is announced in a polite live
// region, focus moves to <main>, and the document title follows the page.

const DRAWER_QUERY = "(max-width: 900px)";
const ADMIN_KEYS = new Set(["accounts", "audit"]);
const BASE_TITLE = "Al-Medinah Travels | Transport Management";
const TITLE_SUFFIX = "Al-Medinah Travels";
const FOCUSABLE =
  'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';

const ICON_PATHS = {
  panel: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <line x1="9" y1="4" x2="9" y2="20" />
    </>
  ),
  chevronLeft: <polyline points="15 18 9 12 15 6" />,
  chevronRight: <polyline points="9 18 15 12 9 6" />,
};

// Icons used only by the shell, drawn inline so components/Icon.jsx is untouched.
function ShellIcon({ name, size = 18 }) {
  return (
    <svg
      className="bm-icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {ICON_PATHS[name]}
    </svg>
  );
}

function useMediaQuery(query) {
  const subscribe = useCallback(
    (callback) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", callback);
      return () => media.removeEventListener("change", callback);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
}

export default function AppShell({
  user,
  navItems,
  page,
  onNavigate,
  onLogout,
  loggingOut,
  children,
}) {
  const isMobile = useMediaQuery(DRAWER_QUERY);
  const [collapsed, setCollapsed] = useState(false);
  const [open, setOpen] = useState(false);
  const [tip, setTip] = useState(null); // { label, top, left } for the collapsed sidebar
  const [prevMobile, setPrevMobile] = useState(isMobile);
  const [announcedPage, setAnnouncedPage] = useState(page);
  const [announcement, setAnnouncement] = useState("");

  const sidebarRef = useRef(null);
  const closeRef = useRef(null);
  const toggleRef = useRef(null);
  const mainRef = useRef(null);
  const wasOpenRef = useRef(false);
  const focusedPageRef = useRef(page);

  const workspaceId = useId();
  const adminId = useId();

  const current = navItems.find((item) => item.key === page);
  const pageLabel = current?.label ?? "Home";

  // Crossing the breakpoint resets transient state (adjusted during render so
  // no effect has to set state).
  if (prevMobile !== isMobile) {
    setPrevMobile(isMobile);
    setOpen(false);
    setTip(null);
  }

  // A page change is announced to screen readers (also adjusted during render).
  if (announcedPage !== page) {
    setAnnouncedPage(page);
    setAnnouncement(`${pageLabel} page`);
  }

  const drawerOpen = isMobile && open;
  const iconOnly = collapsed && !isMobile;

  // Makes overflowing tables keyboard-scrollable (focusable only when needed).
  useScrollableRegions();

  /* ---- Document title follows the page ---- */
  useEffect(() => {
    document.title = `${pageLabel} | ${TITLE_SUFFIX}`;
  }, [pageLabel]);

  useEffect(
    () => () => {
      document.title = BASE_TITLE;
    },
    [],
  );

  /* ---- Drawer: scroll lock (html and body, previous values restored) ---- */
  useEffect(() => {
    if (!drawerOpen) return undefined;
    const html = document.documentElement;
    const body = document.body;
    const previousHtml = html.style.overflow;
    const previousBody = body.style.overflow;
    html.style.overflow = "hidden";
    body.style.overflow = "hidden";
    return () => {
      html.style.overflow = previousHtml;
      body.style.overflow = previousBody;
    };
  }, [drawerOpen]);

  /* ---- Drawer: move focus in on open, back to the toggle on close ---- */
  useEffect(() => {
    if (drawerOpen) {
      closeRef.current?.focus({ preventScroll: true });
    } else if (wasOpenRef.current) {
      toggleRef.current?.focus({ preventScroll: true });
    }
    wasOpenRef.current = drawerOpen;
  }, [drawerOpen]);

  /* ---- Page change: move focus to <main> ----
     Declared after the drawer effect so that, when navigating from the mobile
     drawer, <main> keeps focus instead of the menu toggle. Nothing happens on
     the first render (the ref starts equal to the page). */
  useEffect(() => {
    if (focusedPageRef.current === page) return;
    focusedPageRef.current = page;
    mainRef.current?.focus({ preventScroll: true });
  }, [page]);

  /* ---- Drawer: Escape closes, Tab stays inside ---- */
  useEffect(() => {
    if (!drawerOpen) return undefined;
    function handleKeyDown(event) {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        return;
      }
      if (event.key !== "Tab") return;
      const panel = sidebarRef.current;
      if (!panel) return;
      const focusable = Array.from(panel.querySelectorAll(FOCUSABLE)).filter(
        (element) => element.getClientRects().length > 0,
      );
      if (focusable.length === 0) {
        event.preventDefault();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!panel.contains(document.activeElement)) {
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
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [drawerOpen]);

  /* ---- Tooltip: Escape dismisses it ---- */
  const tipVisible = iconOnly && tip !== null;
  useEffect(() => {
    if (!tipVisible) return undefined;
    function handleKeyDown(event) {
      if (event.key === "Escape") setTip(null);
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [tipVisible]);

  /* ---- Handlers ---- */
  function showTip(element, label) {
    const rect = element.getBoundingClientRect();
    setTip({ label, top: rect.top + rect.height / 2, left: rect.right + 10 });
  }

  function hideTip() {
    setTip(null);
  }

  // Hover and keyboard-focus handlers; only active while the sidebar is icon-only.
  function tipProps(label) {
    if (!iconOnly) return {};
    return {
      onMouseEnter: (event) => showTip(event.currentTarget, label),
      onMouseLeave: hideTip,
      onFocus: (event) => {
        if (event.currentTarget.matches(":focus-visible")) {
          showTip(event.currentTarget, label);
        }
      },
      onBlur: hideTip,
    };
  }

  function go(key) {
    setOpen(false);
    setTip(null);
    onNavigate(key);
  }

  function toggleCollapsed() {
    setTip(null);
    setCollapsed((value) => !value);
  }

  function handleToggle() {
    if (isMobile) setOpen((value) => !value);
    else toggleCollapsed();
  }

  /* ---- Derived view data ---- */
  const initial = (user.email || "?").charAt(0).toUpperCase();
  const showNotifications = can(user, CAPABILITIES.VIEW_OWN_NOTIFICATIONS);
  const workspaceItems = navItems.filter((item) => !ADMIN_KEYS.has(item.key));
  const adminItems = navItems.filter((item) => ADMIN_KEYS.has(item.key));

  const toggleProps = isMobile
    ? {
        "aria-label": "Open navigation",
        "aria-expanded": drawerOpen,
        "aria-controls": "bm-sidebar",
        "aria-haspopup": "dialog",
      }
    : {
        "aria-label": collapsed ? "Expand sidebar" : "Collapse sidebar",
        "aria-controls": "bm-sidebar",
      };

  function renderGroup(headingId, heading, items) {
    if (items.length === 0) return null;
    return (
      <div className="bm-nav-group" role="group" aria-labelledby={headingId}>
        <span className="bm-nav-heading bm-shell-label" id={headingId}>
          {heading}
        </span>
        <ul className="bm-nav-list" role="list">
          {items.map((item) => {
            const active = page === item.key;
            return (
              <li key={item.key}>
                <button
                  type="button"
                  className={`bm-nav-item${active ? " is-active" : ""}`}
                  aria-current={active ? "page" : undefined}
                  onClick={() => go(item.key)}
                  {...tipProps(item.label)}
                >
                  <Icon name={item.icon} />
                  <span className="bm-shell-label">{item.label}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    );
  }

  const signOutLabel = loggingOut ? "Signing out…" : "Sign out";
  const collapseLabel = collapsed ? "Expand sidebar" : "Collapse sidebar";

  return (
    <div
      className="bm-app"
      data-collapsed={iconOnly ? "true" : "false"}
      data-drawer={drawerOpen ? "open" : "closed"}
    >
      <a
        className="bm-skip"
        href="#bm-main"
        inert={drawerOpen ? true : undefined}
      >
        Skip to content
      </a>

      {/* Announces page changes to screen readers. Outside <main>, so it is
          never inside the inert subtree. */}
      <div
        className="sr-only"
        role="status"
        aria-live="polite"
        aria-atomic="true"
      >
        {announcement}
      </div>

      <div
        className="bm-scrim"
        onClick={() => setOpen(false)}
        aria-hidden="true"
      />

      <div
        id="bm-sidebar"
        ref={sidebarRef}
        className="bm-sidebar"
        role={isMobile ? "dialog" : "complementary"}
        aria-modal={drawerOpen ? "true" : undefined}
        aria-label="Primary navigation"
        inert={isMobile && !drawerOpen ? true : undefined}
      >
        <div className="bm-sidebar-top">
          <div className="bm-logo">
            <span className="bm-logo-mark">
              <Icon name="bus" size={20} />
            </span>
            <span className="bm-logo-name bm-shell-label">Bus Management</span>
          </div>
          <button
            type="button"
            ref={closeRef}
            className="bm-sidebar-close"
            onClick={() => setOpen(false)}
            aria-label="Close navigation"
          >
            <Icon name="x" />
          </button>
        </div>

        <nav className="bm-nav" aria-label="Main" onScroll={hideTip}>
          {renderGroup(workspaceId, "Workspace", workspaceItems)}
          {renderGroup(adminId, "Administration", adminItems)}
        </nav>

        <div className="bm-sidebar-foot">
          <div className="bm-user" title={user.email}>
            <span className="bm-user-avatar" aria-hidden="true">
              {initial}
            </span>
            <span className="bm-user-text bm-shell-label">
              <span className="bm-user-email">{user.email}</span>
              <span className="bm-user-role">{roleLabel(user.role)}</span>
            </span>
          </div>
          <button
            type="button"
            className="bm-nav-item bm-collapse-btn"
            aria-controls="bm-sidebar"
            onClick={toggleCollapsed}
            {...tipProps(collapseLabel)}
          >
            <ShellIcon name={collapsed ? "chevronRight" : "chevronLeft"} />
            <span className="bm-shell-label">{collapseLabel}</span>
          </button>
          <button
            type="button"
            className="bm-nav-item bm-signout"
            onClick={onLogout}
            disabled={loggingOut}
            {...tipProps("Sign out")}
          >
            <Icon name="logout" />
            <span className="bm-shell-label">{signOutLabel}</span>
          </button>
        </div>
      </div>

      <div className="bm-main" inert={drawerOpen ? true : undefined}>
        <header className="bm-topbar">
          <button
            type="button"
            ref={toggleRef}
            className="bm-shell-toggle"
            onClick={handleToggle}
            {...toggleProps}
          >
            {isMobile ? <Icon name="menu" /> : <ShellIcon name="panel" />}
          </button>
          <p className="bm-topbar-title">{pageLabel}</p>
          {showNotifications && <NotificationBell />}
          <span className="bm-role-chip">{roleLabel(user.role)}</span>
        </header>

        <main id="bm-main" ref={mainRef} className="bm-content" tabIndex={-1}>
          {children}
        </main>
      </div>

      {tipVisible && (
        <div
          className="bm-tip"
          aria-hidden="true"
          style={{ top: tip.top, left: tip.left }}
        >
          {tip.label}
        </div>
      )}
    </div>
  );
}
