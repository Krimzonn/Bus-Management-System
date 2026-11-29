import { useEffect, useState } from "react";
import NotificationIcon from "./NotificationIcon.jsx";
import {
  displayMessage,
  displayTitle,
  eventMeta,
  formatFullDateTime,
  formatRelativeTime,
} from "./notificationModel.js";

function ItemBody({ item, meta, now, unread }) {
  const when = formatRelativeTime(item.createdAt, now);
  return (
    <>
      <span className={`ntf-item-icon ntf-tone-${meta.tone}`}>
        <NotificationIcon name={meta.icon} size={18} />
      </span>
      <span className="ntf-item-main">
        <span className="ntf-item-top">
          <span className="ntf-item-label">{meta.label}</span>
          {unread && <span className="ntf-new">New</span>}
          <time
            className="ntf-item-time"
            dateTime={item.createdAt}
            title={formatFullDateTime(item.createdAt)}
          >
            {when}
          </time>
        </span>
        <span className="ntf-item-title">{displayTitle(item)}</span>
        <span className="ntf-item-message">{displayMessage(item)}</span>
        <span className="ntf-sr">
          {unread ? "Unread. Select to mark as read." : "Read."}
        </span>
      </span>
    </>
  );
}

function NotificationItem({ item, index, now, busy, error, onMarkRead }) {
  const meta = eventMeta(item.eventType);
  const unread = item.isRead === false;
  const style = { "--ntf-i": Math.min(index, 8) };

  return (
    <li
      className={`ntf-item${unread ? " is-unread" : " is-read"}`}
      style={style}
    >
      {unread ? (
        <button
          type="button"
          className="ntf-item-btn"
          aria-disabled={busy}
          aria-busy={busy}
          onClick={() => {
            if (!busy) onMarkRead(item.id);
          }}
        >
          <ItemBody item={item} meta={meta} now={now} unread />
        </button>
      ) : (
        <div className="ntf-item-btn">
          <ItemBody item={item} meta={meta} now={now} unread={false} />
        </div>
      )}
      {busy && (
        <p className="ntf-item-note" role="status">
          Marking as read…
        </p>
      )}
      {error && !busy && (
        <p className="ntf-item-note ntf-item-error" role="alert">
          {error} Select the notification to try again.
        </p>
      )}
    </li>
  );
}

function Skeleton() {
  return (
    <ul className="ntf-list" aria-hidden="true">
      {Array.from({ length: 4 }, (_, i) => (
        <li className="ntf-skel-row" key={i}>
          <span className="ntf-skel ntf-skel-icon" />
          <span className="ntf-skel-lines">
            <span className="ntf-skel ntf-skel-short" />
            <span className="ntf-skel" />
            <span className="ntf-skel" />
          </span>
        </li>
      ))}
    </ul>
  );
}

export default function NotificationPanel({
  id,
  panelRef,
  state,
  notifications,
  onClose,
}) {
  const {
    count,
    list,
    hasMore,
    pending,
    itemErrors,
    refresh,
    loadMore,
    markRead,
  } = notifications;
  const titleId = `${id}-title`;

  // "Now" for relative times. The panel mounts on each open, so it starts fresh.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  // Move focus into the panel when it opens.
  useEffect(() => {
    panelRef.current?.focus({ preventScroll: true });
  }, [panelRef]);

  const { items, status } = list;
  const loadingFirst = status === "loading" && items.length === 0;
  const errorFirst = status === "error" && items.length === 0;
  const errorWithItems = status === "error" && items.length > 0;
  const empty = status === "ready" && items.length === 0;
  const refreshing = status === "loading" || status === "refreshing";

  return (
    <div
      id={id}
      ref={panelRef}
      className="ntf-panel"
      data-state={state}
      role="dialog"
      aria-modal="false"
      aria-labelledby={titleId}
      tabIndex={-1}
    >
      <header className="ntf-head">
        <div className="ntf-head-text">
          <h2 className="ntf-title" id={titleId}>
            Notifications
          </h2>
          {count > 0 && (
            <span className="ntf-count">
              {count > 99 ? "99+" : count} unread
            </span>
          )}
        </div>
        <div className="ntf-head-actions">
          <button
            type="button"
            className="ntf-icon-btn"
            onClick={refresh}
            disabled={refreshing}
            aria-label="Refresh notifications"
          >
            <NotificationIcon
              name="refresh"
              size={16}
              className={refreshing ? "ntf-spin" : ""}
            />
          </button>
          <button
            type="button"
            className="ntf-icon-btn"
            onClick={onClose}
            aria-label="Close notifications"
          >
            <NotificationIcon name="x" size={18} />
          </button>
        </div>
      </header>

      <div className="ntf-body" aria-busy={refreshing}>
        {loadingFirst && <Skeleton />}

        {errorFirst && (
          <div className="ntf-state">
            <span className="ntf-state-icon ntf-state-icon-red">
              <NotificationIcon name="alert" size={22} />
            </span>
            <h3 className="ntf-state-title">Couldn’t load notifications</h3>
            <p className="ntf-state-text" role="alert">
              {list.error}
            </p>
            <button type="button" className="ntf-btn" onClick={refresh}>
              <NotificationIcon name="refresh" /> Try again
            </button>
          </div>
        )}

        {empty && (
          <div className="ntf-state">
            <span className="ntf-state-icon">
              <NotificationIcon name="inbox" size={22} />
            </span>
            <h3 className="ntf-state-title">You’re all caught up</h3>
            <p className="ntf-state-text">
              Updates about your trips, licenses, maintenance and applications
              will appear here.
            </p>
          </div>
        )}

        {errorWithItems && (
          <div className="ntf-banner" role="alert">
            <span>{list.error}</span>
            <button
              type="button"
              className="ntf-btn ntf-btn-sm"
              onClick={refresh}
            >
              Retry
            </button>
          </div>
        )}

        {items.length > 0 && (
          <>
            <ul
              className="ntf-list"
              aria-label="Notification history, newest first"
            >
              {items.map((item, index) => (
                <NotificationItem
                  key={item.id}
                  item={item}
                  index={index}
                  now={now}
                  busy={pending.has(item.id)}
                  error={itemErrors[item.id]}
                  onMarkRead={markRead}
                />
              ))}
            </ul>

            <div className="ntf-foot">
              {list.more === "error" && (
                <p className="ntf-foot-error" role="alert">
                  {list.moreError}
                </p>
              )}
              {hasMore ? (
                <button
                  type="button"
                  className="ntf-btn"
                  onClick={loadMore}
                  disabled={list.more === "loading"}
                >
                  {list.more === "loading"
                    ? "Loading…"
                    : list.more === "error"
                      ? "Try again"
                      : "Load more"}
                </button>
              ) : (
                <p className="ntf-foot-end">No more notifications.</p>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
