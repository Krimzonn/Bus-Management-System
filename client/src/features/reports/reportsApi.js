// Report API calls (Slice 13). JSON reports go through the shared apiRequest, so
// session, CSRF and 401 handling are unchanged. The CSV download is the one
// exception: apiRequest only reads JSON, so the export makes its own GET request
// (same session cookie, same base URL). Reports are read-only, so no CSRF token
// is needed or sent.
//
//   GET /reports/:type         ?<filters> &page &limit
//        -> { type, title, asOf, filters, columns, summary, rows, page, limit, total }
//   GET /reports/:type/export  ?<filters>   (no page or limit)
//        -> text/csv attachment
//
// :type = fleet | drivers | schedules | fuel | maintenance | recruitment | conflicts

import {
  ApiError,
  apiRequest,
  listBuses,
  listDrivers,
  listRoutes,
} from "../../services/api.js";

const API_BASE_URL = import.meta.env?.VITE_API_BASE_URL || "/api/v1";

function query(filters = {}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== null && value !== "") {
      params.set(key, value);
    }
  }
  const text = params.toString();
  return text ? `?${text}` : "";
}

const typePath = (type) => encodeURIComponent(type);

export const getReport = (type, filters) =>
  apiRequest(`/reports/${typePath(type)}${query(filters)}`);

// Downloads the CSV of every row matching `filters` and saves it through the
// browser. Resolves with the file name. Rejects with ApiError (backend code).
export async function downloadReportCsv(type, filters) {
  let response;
  try {
    response = await fetch(
      `${API_BASE_URL}/reports/${typePath(type)}/export${query(filters)}`,
      { credentials: "include" },
    );
  } catch {
    throw new ApiError("NETWORK_ERROR", 0);
  }

  if (!response.ok) {
    let code = "UNKNOWN";
    try {
      code = (await response.json())?.code || code;
    } catch {
      // Not JSON (for example a proxy error page): keep the generic code.
    }
    throw new ApiError(code, response.status);
  }

  const blob = await response.blob();
  const match = /filename="([^"]+)"/.exec(
    response.headers.get("Content-Disposition") ?? "",
  );
  const filename = match ? match[1] : `${type}-report.csv`;

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return filename;
}

// Reads every page of a list endpoint (the backend caps a page at 100 rows).
export async function fetchAll(list, base = {}) {
  const items = [];
  for (let page = 1; page <= 100; page += 1) {
    const data = await list({ ...base, page: String(page), limit: "100" });
    items.push(...data.items);
    if (items.length >= data.total || data.items.length === 0) break;
  }
  return items;
}

export const fetchAllBuses = () => fetchAll(listBuses, { archived: "all" });
export const fetchAllDrivers = () => fetchAll(listDrivers, { archived: "all" });
export const fetchAllRoutes = () => fetchAll(listRoutes, { archived: "all" });
