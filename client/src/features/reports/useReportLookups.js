import { useEffect, useState } from "react";
import {
  fetchAllBuses,
  fetchAllDrivers,
  fetchAllRoutes,
} from "./reportsApi.js";
import { reportErrorMessage } from "./reportModel.js";

const EMPTY = { buses: [], drivers: [], routes: [] };

// Buses, drivers and routes (archived included, so history filters work) for the
// bus / driver / route filter dropdowns. Only users who may view all three can
// load them; for everyone else `enabled` is false and the lists stay empty.
export default function useReportLookups(enabled) {
  const [reloadKey, setReloadKey] = useState(0);
  const [settled, setSettled] = useState({ key: -1, data: EMPTY, error: "" });

  useEffect(() => {
    if (!enabled) return undefined;
    let cancelled = false;
    Promise.all([fetchAllBuses(), fetchAllDrivers(), fetchAllRoutes()])
      .then(([buses, drivers, routes]) => {
        if (!cancelled) {
          setSettled({
            key: reloadKey,
            data: { buses, drivers, routes },
            error: "",
          });
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setSettled({
            key: reloadKey,
            data: EMPTY,
            error: reportErrorMessage(err),
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [enabled, reloadKey]);

  return {
    ...settled.data,
    enabled,
    loading: enabled && settled.key !== reloadKey,
    error: enabled ? settled.error : "",
    reload: () => setReloadKey((key) => key + 1),
  };
}
