import React, { useMemo, useState } from "react";
import { Alert, Badge, Button, Form, Table } from "react-bootstrap";
import useCaseInsensitiveTranslation from "../../../../hooks/useCaseInsensitiveTranslation";
import {
  canImportFromResult,
  countIgnoredGeneratedErrors,
  filterImportErrors,
  formatGeneratedValuesSummary,
  resolveErrorColumn,
  resolveUidsInText,
} from "../../importMappingUtils";
import ApiErrorAlert from "../ApiErrorAlert";

const statusVariant = (status) => {
  if (status === "OK") return "success";
  if (status === "WARNING") return "warning";
  return "danger";
};

const StepValidate = ({
  result,
  programMeta,
  template,
  busy,
  apiError,
  onClearError,
  onBackToMapping,
  onImport,
  pushDataset,
  onPushDataset,
}) => {
  const { t } = useCaseInsensitiveTranslation();
  const [sheetFilter, setSheetFilter] = useState("");
  const [sortKey, setSortKey] = useState("row");
  const [sortDir, setSortDir] = useState("asc");

  const visibleErrors = useMemo(
    () => filterImportErrors(result?.errors || [], programMeta, template),
    [result, programMeta, template]
  );
  const ignoredGeneratedCount = useMemo(
    () => countIgnoredGeneratedErrors(result?.errors || [], programMeta, template),
    [result, programMeta, template]
  );
  const generatedSummary = useMemo(
    () => formatGeneratedValuesSummary(result?.generatedValues, t),
    [result, t]
  );

  const sheets = useMemo(() => {
    const set = new Set(visibleErrors.map((e) => e.sheet).filter(Boolean));
    return [...set].sort();
  }, [visibleErrors]);

  const rows = useMemo(() => {
    let list = [...visibleErrors];
    if (sheetFilter) list = list.filter((e) => e.sheet === sheetFilter);
    list.sort((a, b) => {
      const av = a?.[sortKey];
      const bv = b?.[sortKey];
      if (av == null && bv == null) return 0;
      if (av == null) return 1;
      if (bv == null) return -1;
      if (typeof av === "number" && typeof bv === "number") {
        return sortDir === "asc" ? av - bv : bv - av;
      }
      const cmp = String(av).localeCompare(String(bv));
      return sortDir === "asc" ? cmp : -cmp;
    });
    return list;
  }, [visibleErrors, sheetFilter, sortKey, sortDir]);

  const toggleSort = (key) => {
    if (sortKey === key) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortKey(key);
      setSortDir("asc");
    }
  };

  if (!result) {
    return (
      <div className="im-step">
        <ApiErrorAlert
          error={apiError?.error}
          details={apiError?.details}
          onClose={onClearError}
        />
        <Alert variant="secondary">{t("Run validation to see results here.")}</Alert>
        <div className="im-step__actions">
          <Button variant="outline-secondary" disabled={busy} onClick={onBackToMapping}>
            {t("Back to mapping")}
          </Button>
        </div>
      </div>
    );
  }

  const patients = result.patients || {};
  const events = result.events || {};
  const truncated =
    typeof result.errorCount === "number" &&
    result.errorCount > (result.errors || []).length;
  const displayStatus =
    visibleErrors.length === 0 &&
    (ignoredGeneratedCount > 0 || (result.generatedValues || []).length > 0) &&
    result.status === "ERROR"
      ? "WARNING"
      : result.status;

  return (
    <div className="im-step">
      <h5 className="mb-3">{t("Dry run (validate)")}</h5>

      <ApiErrorAlert
        error={apiError?.error}
        details={apiError?.details}
        onClose={onClearError}
      />

      <Alert variant={statusVariant(displayStatus)} className="d-flex align-items-center gap-2">
        <Badge bg={statusVariant(displayStatus)}>{displayStatus}</Badge>
        <span>
          {t("Mode")} {result.mode || "VALIDATE"} — {result.rowsRead ?? 0} {t("rows read")},{" "}
          {result.rowsWithErrors ?? 0} {t("with errors")}
        </span>
      </Alert>

      {generatedSummary && (
        <Alert variant="info" className="mb-3">
          {generatedSummary}.
        </Alert>
      )}

      {ignoredGeneratedCount > 0 && (
        <Alert variant="info" className="mb-3">
          {ignoredGeneratedCount}{" "}
          {ignoredGeneratedCount === 1
            ? t("auto-generate / random-value message hidden")
            : t("auto-generate / random-value messages hidden")}
          {" — "}
          {t("those attributes are filled for new patients on import.")}
        </Alert>
      )}

      <div className="im-summary-grid">
        <div className="im-summary-card">
          <div className="im-summary-card__label">{t("Rows read")}</div>
          <div className="im-summary-card__value">{result.rowsRead ?? 0}</div>
        </div>
        <div className="im-summary-card">
          <div className="im-summary-card__label">{t("Rows with errors")}</div>
          <div className="im-summary-card__value">{result.rowsWithErrors ?? 0}</div>
        </div>
        <div className="im-summary-card">
          <div className="im-summary-card__label">{t("Patients")}</div>
          <div className="im-summary-card__value">
            {patients.new ?? 0} {t("new")} / {patients.existing ?? 0} {t("existing")} /{" "}
            {patients.rejected ?? 0} {t("rejected")}
          </div>
        </div>
        <div className="im-summary-card">
          <div className="im-summary-card__label">{t("Events")}</div>
          <div className="im-summary-card__value">
            {events.valid ?? 0} {t("valid")} / {events.rejected ?? 0} {t("rejected")}
          </div>
        </div>
      </div>

      <div className="d-flex flex-wrap gap-2 align-items-end mb-2 mt-3">
        <Form.Group className="mb-0">
          <Form.Label className="small mb-1">{t("Filter by sheet")}</Form.Label>
          <Form.Select
            size="sm"
            value={sheetFilter}
            onChange={(e) => setSheetFilter(e.target.value)}
          >
            <option value="">{t("All sheets")}</option>
            {sheets.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </Form.Select>
        </Form.Group>
        {result.errorFileUrl && (
          <a
            className="btn btn-outline-secondary btn-sm"
            href={result.errorFileUrl}
            target="_blank"
            rel="noreferrer"
          >
            {t("Download error file")}
          </a>
        )}
      </div>

      {truncated && (
        <div className="text-muted small mb-2">
          {t("Showing")} {(result.errors || []).length} {t("of")} {result.errorCount} {t("errors")}
        </div>
      )}

      <div className="table-responsive im-errors-table">
        <Table size="sm" bordered hover className="mb-0">
          <thead>
            <tr>
              {[
                ["sheet", t("Sheet")],
                ["row", t("Row")],
                ["column", t("Column")],
                ["value", t("Value")],
                ["message", t("Message")],
              ].map(([key, label]) => (
                <th key={key}>
                  <button type="button" className="im-sort-btn" onClick={() => toggleSort(key)}>
                    {label}
                    {sortKey === key ? (sortDir === "asc" ? " ↑" : " ↓") : ""}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={5} className="text-muted">
                  {t("No errors")}
                </td>
              </tr>
            )}
            {rows.map((err, index) => (
              <tr key={`${err.sheet}-${err.row}-${index}`}>
                <td>{err.sheet}</td>
                <td>{err.row}</td>
                <td>{resolveErrorColumn(err.column, programMeta)}</td>
                <td>{err.value ?? "—"}</td>
                <td>{resolveUidsInText(err.message, programMeta)}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      </div>

      <Form.Check
        className="mt-3"
        type="checkbox"
        id="push-dataset"
        disabled={busy}
        checked={Boolean(pushDataset)}
        onChange={(e) => onPushDataset(e.target.checked)}
        label={t("Also update dataset")}
      />

      <div className="im-step__actions">
        <Button variant="outline-secondary" disabled={busy} onClick={onBackToMapping}>
          {t("Back to mapping")}
        </Button>
        <Button
          className="nextbtn"
          disabled={busy || !canImportFromResult(result)}
          onClick={onImport}
        >
          {t("Import")}
        </Button>
      </div>
    </div>
  );
};

export default StepValidate;
