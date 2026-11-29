import { reportError } from "./validation.js";

// Upper bound for one report (and for the lookup lists the conflict report loads).
export const MAX_COLLECT_ROWS = 10000;
const PAGE_SIZE = 100; // the largest page every module list function allows

// Reads every page of a module list function. `fetchPage` receives
// { page, limit } as strings and returns { items, total? , hasMore? }.
// Rows are de-duplicated by id because offset paging over live data can repeat a
// row when something changes between two page requests.
export async function collectAll(
  fetchPage,
  { maxRows = MAX_COLLECT_ROWS } = {},
) {
  const items = [];
  const seen = new Set();
  const maxPages = Math.ceil(maxRows / PAGE_SIZE) + 1;

  for (let page = 1; page <= maxPages; page += 1) {
    const result = await fetchPage({
      page: String(page),
      limit: String(PAGE_SIZE),
    });
    const batch = Array.isArray(result?.items) ? result.items : [];
    if (typeof result?.total === "number" && result.total > maxRows) {
      throw reportError("REPORT_TOO_LARGE", 422);
    }
    for (const item of batch) {
      const key = item?.id === undefined ? null : String(item.id);
      if (key !== null) {
        if (seen.has(key)) continue;
        seen.add(key);
      }
      items.push(item);
    }
    if (items.length > maxRows) throw reportError("REPORT_TOO_LARGE", 422);

    const finished =
      batch.length === 0 ||
      (typeof result.total === "number"
        ? page * PAGE_SIZE >= result.total
        : result.hasMore !== true);
    if (finished) return items;
  }
  throw reportError("REPORT_TOO_LARGE", 422);
}
