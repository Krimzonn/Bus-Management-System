import { useCallback, useEffect, useRef, useState } from "react";
import {
  getUnreadCount,
  listNotifications,
  markNotificationRead,
} from "./notificationsApi.js";
import {
  PAGE_SIZE,
  dedupe,
  mergePage,
  notificationErrorMessage,
} from "./notificationModel.js";

const INITIAL = {
  status: "idle", // idle | loading | refreshing | ready | error
  items: [],
  total: 0,
  error: "",
  exhausted: false,
  more: "idle", // idle | loading | error
  moreError: "",
};

// State and actions for the notification bell. The server is authoritative:
// an item is only shown as read after the backend confirmed it, and the unread
// count is re-read from the server after every change.
export default function useNotifications() {
  const [count, setCount] = useState(null);
  const [list, setList] = useState(INITIAL);
  const [pending, setPending] = useState(() => new Set());
  const [itemErrors, setItemErrors] = useState({});

  const alive = useRef(true);
  const countSeq = useRef(0);
  const listSeq = useRef(0);
  const pageRef = useRef(1);
  const moreBusy = useRef(false);
  const pendingRef = useRef(new Set());

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  // Only the latest count request may update the state.
  const loadCount = useCallback(() => {
    countSeq.current += 1;
    const seq = countSeq.current;
    getUnreadCount()
      .then((data) => {
        if (!alive.current || seq !== countSeq.current) return;
        const value = Number(data?.count);
        if (Number.isFinite(value)) setCount(Math.max(0, value));
      })
      .catch(() => {
        // Keep the last known count; the panel shows its own errors.
      });
  }, []);

  // Count when the shell is ready, and again when the tab becomes visible.
  useEffect(() => {
    loadCount();
    function onVisible() {
      if (document.visibilityState === "visible") loadCount();
    }
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [loadCount]);

  // Loads page 1. Items already shown stay visible while it runs.
  const refresh = useCallback(() => {
    listSeq.current += 1;
    const seq = listSeq.current;
    setList((current) => ({
      ...current,
      status: current.items.length ? "refreshing" : "loading",
      error: "",
      more: "idle",
      moreError: "",
    }));
    listNotifications({ page: "1", limit: String(PAGE_SIZE) })
      .then((data) => {
        if (!alive.current || seq !== listSeq.current) return;
        const items = Array.isArray(data?.items) ? data.items : [];
        pageRef.current = 1;
        setList({
          status: "ready",
          items: dedupe(items),
          total: Number(data?.total) || 0,
          error: "",
          exhausted: items.length === 0,
          more: "idle",
          moreError: "",
        });
      })
      .catch((err) => {
        if (!alive.current || seq !== listSeq.current) return;
        setList((current) => ({
          ...current,
          status: "error",
          error: notificationErrorMessage(err),
        }));
      });
    loadCount();
  }, [loadCount]);

  const loadMore = useCallback(() => {
    if (moreBusy.current) return;
    moreBusy.current = true;
    const seq = listSeq.current;
    const next = pageRef.current + 1;
    setList((current) => ({ ...current, more: "loading", moreError: "" }));
    listNotifications({ page: String(next), limit: String(PAGE_SIZE) })
      .then((data) => {
        if (!alive.current || seq !== listSeq.current) return;
        const items = Array.isArray(data?.items) ? data.items : [];
        pageRef.current = next;
        setList((current) => ({
          ...current,
          items: mergePage(current.items, items),
          total: Number(data?.total) || current.total,
          exhausted: items.length === 0,
          more: "idle",
        }));
      })
      .catch((err) => {
        if (!alive.current || seq !== listSeq.current) return;
        setList((current) => ({
          ...current,
          more: "error",
          moreError: notificationErrorMessage(err),
        }));
      })
      .finally(() => {
        moreBusy.current = false;
      });
  }, []);

  const markRead = useCallback(
    (id) => {
      if (pendingRef.current.has(id)) return; // no duplicate requests
      pendingRef.current.add(id);
      setPending(new Set(pendingRef.current));
      setItemErrors((current) => {
        const next = { ...current };
        delete next[id];
        return next;
      });

      markNotificationRead(id)
        .then((updated) => {
          if (!alive.current) return;
          const fields = updated && typeof updated === "object" ? updated : {};
          setList((current) => ({
            ...current,
            items: current.items.map((item) =>
              item.id === id ? { ...item, ...fields, isRead: true } : item,
            ),
          }));
          setCount((current) =>
            current === null ? current : Math.max(0, current - 1),
          );
          loadCount(); // re-sync with the server
        })
        .catch((err) => {
          if (!alive.current) return;
          setItemErrors((current) => ({
            ...current,
            [id]: notificationErrorMessage(err),
          }));
        })
        .finally(() => {
          pendingRef.current.delete(id);
          if (alive.current) setPending(new Set(pendingRef.current));
        });
    },
    [loadCount],
  );

  return {
    count,
    list,
    hasMore: !list.exhausted && list.items.length < list.total,
    pending,
    itemErrors,
    refresh,
    loadMore,
    markRead,
  };
}
