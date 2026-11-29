import { useEffect, useMemo, useState } from "react";
import { CAPABILITIES, can } from "../utils/permissions.js";
import ReportIcon from "../features/reports/ReportIcon.jsx";
import {
  downloadReportCsv,
  getReport,
} from "../features/reports/reportsApi.js";
import useReportLookups from "../features/reports/useReportLookups.js";
import {
  MAX_DATE,
  MIN_DATE,
  NUMERIC_KEYS,
  PAGE_SIZE,
  availableReports,
  buildSummary,
  canExportReports,
  defaultFilters,
  formatCell,
  isDefaultFilters,
  lookupOptions,
  reportErrorMessage,
  validateFilters,
} from "../features/reports/reportModel.js";
import "../features/reports/reports.css";

function NoAccess() {
  return (
    <div className="rpt-page">
      <section className="rpt-panel">
        <div className="rpt-state">
          <span className="rpt-state-icon">
            <ReportIcon name="lock" size={22} />
          </span>
          <h2 className="rpt-state-title">Reports are not available</h2>
          <p className="rpt-state-text">
            Your role does not include access to reports. Ask an Admin if you
            think this is a mistake.
          </p>
        </div>
      </section>
    </div>
  );
}

function SkeletonRows() {
  return (
    <div className="rpt-skel-list" aria-hidden="true">
      {Array.from({ length: 6 }, (_, i) => (
        <div className="rpt-skel-row" key={i}>
          <span className="rpt-skel" />
          <span className="rpt-skel" />
          <span className="rpt-skel" />
          <span className="rpt-skel" />
        </div>
      ))}
    </div>
  );
}

function SummaryCards({ type, summary, loading }) {
  if (!summary && loading) {
    return (
      <ul className="rpt-stats" aria-label="Summary" aria-hidden="true">
        {Array.from({ length: 4 }, (_, i) => (
          <li className="rpt-stat rpt-tone-grey" key={i}>
            <span className="rpt-skel" style={{ width: "60%" }} />
            <span className="rpt-stat-value">
              <span className="rpt-skel rpt-skel-value" />
            </span>
          </li>
        ))}
      </ul>
    );
  }
  if (!summary) return null;

  const { cards, breakdown } = buildSummary(type, summary);
  return (
    <>
      <ul
        className="rpt-stats"
        aria-label="Summary of the whole filtered report"
      >
        {cards.map((item) => (
          <li className={`rpt-stat rpt-tone-${item.tone}`} key={item.label}>
            <span className="rpt-stat-label">{item.label}</span>
            <span className="rpt-stat-value">
              {item.value}
              {item.unit && <span className="rpt-stat-unit">{item.unit}</span>}
            </span>
            <span className="rpt-stat-note">{item.note}</span>
          </li>
        ))}
      </ul>
      {breakdown.length > 0 && (
        <ul className="rpt-breakdown" aria-label="Issues found">
          <li className="rpt-breakdown-title">Issues found</li>
          {breakdown.map((item) => (
            <li className="rpt-chip" key={item.label}>
              {item.label} <strong>{item.value}</strong>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function FilterField({ id, field, value, error, lookups, onChange }) {
  const describedBy = error ? `${id}-error` : undefined;
  let control;

  if (field.kind === "date") {
    control = (
      <input
        id={id}
        type="date"
        className="rpt-input"
        min={MIN_DATE}
        max={MAX_DATE}
        value={value}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy}
        onChange={(e) => onChange(field.key, e.target.value)}
      />
    );
  } else if (field.kind === "text") {
    control = (
      <input
        id={id}
        className="rpt-input"
        placeholder={field.placeholder}
        maxLength={20}
        autoComplete="off"
        value={value}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy}
        onChange={(e) => onChange(field.key, e.target.value)}
      />
    );
  } else {
    const options =
      field.kind === "lookup"
        ? lookupOptions(field.source, lookups)
        : field.options;
    const allowEmpty = field.kind === "lookup" || field.allowEmpty;
    control = (
      <select
        id={id}
        className="rpt-input rpt-select"
        value={value}
        disabled={field.kind === "lookup" && lookups.loading}
        onChange={(e) => onChange(field.key, e.target.value)}
      >
        {allowEmpty && <option value="">{field.allLabel}</option>}
        {options.map((item) => (
          <option key={item.value} value={item.value}>
            {item.label}
          </option>
        ))}
      </select>
    );
  }

  return (
    <div className="rpt-field">
      <label className="rpt-label" htmlFor={id}>
        {field.label}
      </label>
      {control}
      {error && (
        <p className="rpt-field-error" id={`${id}-error`} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

// One report: filters, summary, table, pagination and CSV export. The workspace
// keys this component by report type, so switching reports starts from defaults.
function ReportView({ definition, canExport, lookups }) {
  const [draft, setDraft] = useState(() => defaultFilters(definition));
  const [errors, setErrors] = useState({});
  const [applied, setApplied] = useState(
    () => validateFilters(definition, defaultFilters(definition)).query,
  );
  const [page, setPage] = useState(1);
  const [reloadCount, setReloadCount] = useState(0);
  const [settled, setSettled] = useState({
    request: null,
    data: null,
    error: "",
  });
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");
  const [toast, setToast] = useState(null);

  const request = useMemo(
    () => ({ applied, page, reload: reloadCount }),
    [applied, page, reloadCount],
  );
  const reloadLookups = lookups.reload;

  useEffect(() => {
    let cancelled = false;
    getReport(definition.key, {
      ...request.applied,
      page: String(request.page),
      limit: String(PAGE_SIZE),
    })
      .then((data) => {
        if (!cancelled) setSettled({ request, data, error: "" });
      })
      .catch((err) => {
        if (!cancelled) {
          setSettled({ request, data: null, error: reportErrorMessage(err) });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [definition.key, request]);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(timer);
  }, [toast]);

  const loading = settled.request !== request;
  const data = settled.data;
  const error = settled.error;
  const rows = data?.rows ?? [];

  const showError = !loading && Boolean(error);
  const showSkeleton = loading && !data;
  const showEmpty = !loading && !error && data !== null && rows.length === 0;
  const showTable = data !== null && rows.length > 0 && !showError;

  const hasFilters = !isDefaultFilters(definition, applied);
  const hasDraft = !isDefaultFilters(definition, draft);

  const total = data?.total ?? 0;
  const limit = data?.limit ?? PAGE_SIZE;
  const dataPage = data?.page ?? page;
  const rangeStart = (dataPage - 1) * limit + 1;
  const rangeEnd = rangeStart + rows.length - 1;

  function update(key, value) {
    setDraft((current) => ({ ...current, [key]: value }));
    setErrors((current) => {
      if (!current[key] && !(key === "dateFrom" && current.dateTo)) {
        return current;
      }
      const next = { ...current };
      delete next[key];
      if (key === "dateFrom") delete next.dateTo;
      return next;
    });
  }

  function submit(event) {
    event.preventDefault();
    const result = validateFilters(definition, draft);
    setErrors(result.errors);
    if (Object.keys(result.errors).length > 0) return;
    setApplied(result.query);
    setPage(1);
  }

  function reset() {
    const defaults = defaultFilters(definition);
    setDraft(defaults);
    setErrors({});
    setApplied(validateFilters(definition, defaults).query);
    setPage(1);
  }

  function refresh() {
    setReloadCount((count) => count + 1);
    reloadLookups();
  }

  async function handleExport() {
    if (exporting) return;
    setExporting(true);
    setExportError("");
    try {
      const filename = await downloadReportCsv(definition.key, applied);
      setToast({
        id: Date.now(),
        text: `${filename} downloaded. It contains every row that matches the applied filters.`,
      });
    } catch (err) {
      setExportError(reportErrorMessage(err));
    } finally {
      setExporting(false);
    }
  }

  return (
    <>
      <div className="rpt-report-head">
        <div>
          <h2 className="rpt-report-title">{definition.title}</h2>
          <p className="rpt-report-desc">{definition.description}</p>
          {data?.asOf && <p className="rpt-asof">As of {data.asOf}</p>}
        </div>
        <div className="rpt-header-actions">
          <button
            type="button"
            className="bm-btn"
            onClick={refresh}
            disabled={loading}
          >
            <ReportIcon name="refresh" className={loading ? "rpt-spin" : ""} />
            {loading ? "Refreshing…" : "Refresh"}
          </button>
          {canExport && (
            <button
              type="button"
              className="bm-btn bm-btn-primary"
              onClick={handleExport}
              disabled={exporting || showError}
              title="Exports every row that matches the applied filters"
            >
              <ReportIcon name="download" />
              {exporting ? "Exporting…" : "Export CSV"}
            </button>
          )}
        </div>
      </div>

      <p className="rpt-sr-only" role="status">
        {loading ? "Loading report…" : ""}
      </p>

      {exportError && (
        <p className="bm-alert bm-alert-error" role="alert">
          CSV export failed. {exportError}
        </p>
      )}

      <SummaryCards
        type={definition.key}
        summary={showError ? null : data?.summary}
        loading={loading}
      />

      <section
        className="rpt-panel"
        aria-busy={loading}
        aria-label={definition.title}
      >
        {loading && data && <div className="rpt-progress" aria-hidden="true" />}

        <form className="rpt-filters" onSubmit={submit} noValidate>
          <div className="rpt-filter-grid">
            {definition.fields.map((field) => (
              <FilterField
                key={field.key}
                id={`rpt-${definition.key}-${field.key}`}
                field={field}
                value={draft[field.key]}
                error={errors[field.key]}
                lookups={lookups}
                onChange={update}
              />
            ))}
          </div>

          {lookups.error && (
            <p className="rpt-field-error" role="alert">
              The bus, driver and route filters could not be loaded:{" "}
              {lookups.error}
            </p>
          )}

          <div className="rpt-filter-actions">
            <p className="rpt-filter-note">
              Date ranges include both the start and the end date. CSV export
              uses the applied filters.
            </p>
            <button
              type="button"
              className="bm-btn rpt-btn-ghost"
              onClick={reset}
              disabled={!hasDraft && !hasFilters}
            >
              Reset
            </button>
            <button type="submit" className="bm-btn bm-btn-primary">
              Apply filters
            </button>
          </div>
        </form>

        <div className="rpt-panel-head">
          <h3 className="rpt-panel-title">Results</h3>
          {data && !showError && (
            <p className="rpt-panel-sub">
              {total.toLocaleString()} {total === 1 ? "row" : "rows"}
            </p>
          )}
        </div>

        {showSkeleton && <SkeletonRows />}

        {showError && (
          <div className="rpt-state">
            <span className="rpt-state-icon rpt-state-icon-red">
              <ReportIcon name="alert" size={22} />
            </span>
            <h3 className="rpt-state-title">Couldn’t load the report</h3>
            <p className="rpt-state-text" role="alert">
              {error}
            </p>
            <button type="button" className="bm-btn" onClick={refresh}>
              <ReportIcon name="refresh" /> Try again
            </button>
          </div>
        )}

        {showEmpty && (
          <div className="rpt-state">
            <span className="rpt-state-icon">
              <ReportIcon name="inbox" size={22} />
            </span>
            {page > 1 ? (
              <>
                <h3 className="rpt-state-title">No more rows</h3>
                <p className="rpt-state-text">
                  This page is empty. The previous page holds the last rows.
                </p>
                <button
                  type="button"
                  className="bm-btn"
                  onClick={() => setPage(page - 1)}
                >
                  <ReportIcon name="chevronLeft" /> Previous page
                </button>
              </>
            ) : (
              <>
                <h3 className="rpt-state-title">
                  {hasFilters
                    ? "No rows match your filters"
                    : "Nothing to report yet"}
                </h3>
                <p className="rpt-state-text">
                  {hasFilters
                    ? "Try a wider date range or remove a filter."
                    : "There is no data for this report yet."}
                </p>
                {hasFilters && (
                  <button type="button" className="bm-btn" onClick={reset}>
                    Reset filters
                  </button>
                )}
              </>
            )}
          </div>
        )}

        {showTable && (
          <>
            <div className="rpt-table-scroll">
              <table className="rpt-table">
                <caption className="rpt-sr-only">
                  {data.title}, page {dataPage}
                </caption>
                <thead>
                  <tr>
                    {data.columns.map((column) => (
                      <th
                        scope="col"
                        key={column.key}
                        className={
                          NUMERIC_KEYS.has(column.key) ? "rpt-num" : ""
                        }
                      >
                        {column.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, index) => (
                    <tr key={row[definition.idKey] ?? index}>
                      {data.columns.map((column) => {
                        const cell = formatCell(column.key, row[column.key]);
                        return (
                          <td
                            key={column.key}
                            className={
                              NUMERIC_KEYS.has(column.key) ? "rpt-num" : ""
                            }
                          >
                            {cell.tone ? (
                              <span
                                className={`rpt-badge rpt-tone-${cell.tone}`}
                              >
                                {cell.text}
                              </span>
                            ) : (
                              cell.text
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="rpt-pager">
              <p className="rpt-pager-info">
                Showing{" "}
                <strong>
                  {rangeStart}–{rangeEnd}
                </strong>{" "}
                of <strong>{total.toLocaleString()}</strong> · Page {dataPage}
              </p>
              <div className="rpt-pager-actions">
                <button
                  type="button"
                  className="bm-btn bm-btn-sm"
                  onClick={() => setPage(page - 1)}
                  disabled={loading || page === 1}
                >
                  <ReportIcon name="chevronLeft" size={14} /> Previous
                </button>
                <button
                  type="button"
                  className="bm-btn bm-btn-sm"
                  onClick={() => setPage(page + 1)}
                  disabled={loading || dataPage * limit >= total}
                >
                  Next <ReportIcon name="chevronRight" size={14} />
                </button>
              </div>
            </div>
          </>
        )}
      </section>

      <div className="rpt-toast-region" role="status" aria-live="polite">
        {toast && (
          <div className="rpt-toast" key={toast.id}>
            <ReportIcon name="check" size={16} />
            <span>{toast.text}</span>
            <button
              type="button"
              className="rpt-toast-close"
              onClick={() => setToast(null)}
              aria-label="Dismiss message"
            >
              <ReportIcon name="x" size={14} />
            </button>
          </div>
        )}
      </div>
    </>
  );
}

function ReportsWorkspace({ user, reports }) {
  const [type, setType] = useState(reports[0].key);
  const definition =
    reports.find((report) => report.key === type) ?? reports[0];

  // Bus, driver and route dropdowns need all three lists. UI hint only: the
  // backend checks every request.
  const lookupsEnabled =
    can(user, CAPABILITIES.VIEW_BUSES) &&
    can(user, CAPABILITIES.VIEW_DRIVERS) &&
    can(user, CAPABILITIES.VIEW_ROUTES);
  const lookups = useReportLookups(lookupsEnabled);

  return (
    <div className="rpt-page">
      <header className="rpt-header">
        <div>
          <h1 className="rpt-title">Reports</h1>
          <p className="rpt-subtitle">
            Read-only operational reports. Filter, review the summary, and
            export the matching rows as CSV.
          </p>
        </div>
      </header>

      <div className="rpt-tabs" role="group" aria-label="Reports">
        {reports.map((report) => (
          <button
            key={report.key}
            type="button"
            className={`rpt-tab${definition.key === report.key ? " is-active" : ""}`}
            aria-pressed={definition.key === report.key}
            onClick={() => setType(report.key)}
          >
            {report.label}
          </button>
        ))}
      </div>

      <ReportView
        key={definition.key}
        definition={definition}
        canExport={canExportReports(user)}
        lookups={lookups}
      />
    </div>
  );
}

export default function ReportsPage({ user }) {
  const reports = availableReports(user);
  if (reports.length === 0) return <NoAccess />;
  return <ReportsWorkspace user={user} reports={reports} />;
}
