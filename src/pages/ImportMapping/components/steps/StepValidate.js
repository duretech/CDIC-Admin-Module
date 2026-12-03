import React, { useMemo, useState } from "react";
import { Alert, Badge, Button, Form, Table } from "react-bootstrap";
import Select from "react-select";
import useCaseInsensitiveTranslation from "../../../../hooks/useCaseInsensitiveTranslation";
import {
  canImportFromResult,
  countIgnoredGeneratedErrors,
  filterImportErrors,
  formatGeneratedValuesSummary,
  downloadFile,
  formatOrgUnitResult,
  orgUnitColumnHeader,
} from "../../importMappingUtils";
import { selectMenuProps } from "../../selectMenuProps";
import ApiErrorAlert from "../ApiErrorAlert";
import OrgUnitPicker from "../OrgUnitPicker";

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
  onValidate,
  onImport,
  selectedOrgUnit,
  onSelectedOrgUnit,
  orgUnitNeedsRevalidate,
}) => {
  const { t } = useCaseInsensitiveTranslation();
  const [sheetFilter, setSheetFilter] = useState("");
  const [sortKey, setSortKey] = useState("row");
  const [sortDir, setSortDir] = useState("asc");

  const orgSelected = template?.orgUnitSource === "SELECTED";
  const orgColumnHeader = orgUnitColumnHeader(template);
  const orgUnitReady = !orgSelected || Boolean(selectedOrgUnit);
  const needsValidate = !result || orgUnitNeedsRevalidate;

  // Show column + message exactly as the API returns them (round-2 backend).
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
  const orgUnitSummary = useMemo(
    () => formatOrgUnitResult(result?.orgUnit),
    [result]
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

  const patients = result?.patients || {};
  const events = result?.events || {};
  const truncated =
    result &&
    typeof result.errorCount === "number" &&
    result.errorCount > (result.errors || []).length;
  const displayStatus =
    result &&
    visibleErrors.length === 0 &&
    (ignoredGeneratedCount > 0 || (result.generatedValues || []).length > 0) &&
    result.status === "ERROR"
      ? "WARNING"
      : result?.status;

  return (
    <div className="im-step">
      <h5 className="mb-3">{t("Dry run (validate)")}</h5>

      <ApiErrorAlert
        error={apiError?.error}
        details={apiError?.details}
        onClose={onClearError}
      />

      {orgSelected ? (
        <Form.Group className="mb-3">
          <OrgUnitPicker
            programUid={template?.programUid || programMeta?.id}
            value={selectedOrgUnit || ""}
            required
            disabled={busy}
            label={t("Org unit for this upload")}
            onChange={onSelectedOrgUnit}
          />
          {!selectedOrgUnit && (
            <Form.Text className="text-danger d-block mt-1">
              {t("Select an org unit before validating or importing.")}
            </Form.Text>
          )}
          {orgUnitNeedsRevalidate && result && (
            <Alert variant="warning" className="mt-2 mb-0">
              {t("Org unit changed — run the dry run again before importing.")}
            </Alert>
          )}
        </Form.Group>
      ) : (
        <Alert variant="info" className="mb-3">
          {t("Org units are taken from column")}{" "}
          <strong>{t(orgColumnHeader) || t("Org unit")}</strong>.
        </Alert>
      )}

      {needsValidate && (
        <div className="im-step__actions mb-3">
          <Button variant="outline-secondary" disabled={busy} onClick={onBackToMapping}>
            {t("Back to mapping")}
          </Button>
          <Button
            className="nextbtn"
            disabled={busy || !orgUnitReady}
            onClick={onValidate}
          >
            {t("Validate")}
          </Button>
        </div>
      )}

      {!result && !needsValidate && (
        <Alert variant="secondary">{t("Run validation to see results here.")}</Alert>
      )}

      {result && !orgUnitNeedsRevalidate && (
        <>
          <Alert variant={statusVariant(displayStatus)} className="d-flex align-items-center gap-2">
            <Badge bg={statusVariant(displayStatus)}>{t(displayStatus)}</Badge>
            <span>
              {t("Mode")} {t(result.mode) || t("VALIDATE")} — {result.rowsRead ?? 0}{" "}
              {t("rows read")}, {result.rowsWithErrors ?? 0} {t("with errors")}
            </span>
          </Alert>

          {((patients.rejected ?? 0) > 0 ||
            (result.rowsWithErrors ?? 0) > 0 ||
            visibleErrors.length > 0) && (
            <Alert variant="info" className="mb-3">
              {t(
                "Clients with any error are not imported. Fix the rows in the error file and upload them again."
              )}
            </Alert>
          )}

          {orgUnitSummary && (
            <Alert variant="secondary" className="mb-3">
              {t(orgUnitSummary)}
            </Alert>
          )}

          {generatedSummary && (
            <Alert variant="info" className="mb-3">
              {t(generatedSummary)}.
            </Alert>
          )}

          {ignoredGeneratedCount > 0 && (
            <Alert variant="info" className="mb-3">
              {ignoredGeneratedCount}{" "}
              {ignoredGeneratedCount === 1
                ? t("auto-generate / random-value message hidden — those attributes are filled for new patients on import.")
                : t("auto-generate / random-value messages hidden — those attributes are filled for new patients on import.")}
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
                {patients.new ?? 0} {t("New")} / {patients.existing ?? 0} {t("Existing")} /{" "}
                {patients.rejected ?? 0} {t("Rejected")}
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
            <Form.Group className="mb-0 im-filter-select">
              <Form.Label className="small mb-1">{t("Filter by sheet")}</Form.Label>
              <Select
                classNamePrefix="im-select"
                isSearchable
                isClearable
                placeholder={t("All sheets")}
                options={sheets.map((s) => ({ value: s, label: t(s) }))}
                value={
                  sheetFilter
                    ? { value: sheetFilter, label: t(sheetFilter) }
                    : null
                }
                onChange={(opt) => setSheetFilter(opt?.value || "")}
                noOptionsMessage={() => t("No options")}
                {...selectMenuProps}
                styles={{
                  ...selectMenuProps.styles,
                  control: (base) => ({ ...base, minWidth: 200 }),
                }}
              />
            </Form.Group>
            {result.responseFileUrl && (
              <button
                type="button"
                className="btn btn-outline-secondary btn-sm im-btn-field"
                onClick={() => downloadFile(result.responseFileUrl)}
              >
                {t("Download response file")}
              </button>
            )}
            {(result.onlyErrorFileUrl || result.errorFileUrl) && (
              <button
                type="button"
                className="btn btn-outline-secondary btn-sm im-btn-field"
                onClick={() =>
                  downloadFile(result.onlyErrorFileUrl || result.errorFileUrl)
                }
              >
                {t("Download error file")}
              </button>
            )}
          </div>

          {truncated && (
            <div className="text-muted small mb-2">
              {t("Showing")} {(result.errors || []).length} {t("of")} {result.errorCount}{" "}
              {t("errors")}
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
                    <td>{t(err.sheet) || "—"}</td>
                    <td>{err.row ?? "—"}</td>
                    <td>{t(err.columnLabel) || t(err.column) || "—"}</td>
                    <td>
                      {err.value === "" || err.value == null
                        ? "—"
                        : t(String(err.value))}
                    </td>
                    <td>{t(err.message) || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </div>

          <div className="im-step__actions">
            <Button
              variant="outline-secondary"
              className="im-btn-field"
              disabled={busy}
              onClick={onBackToMapping}
            >
              {t("Back to mapping")}
            </Button>
            <Button
              variant="outline-primary"
              className="im-btn-field"
              disabled={busy || !orgUnitReady}
              onClick={onValidate}
            >
              {t("Re-validate")}
            </Button>
            <Button
              className="nextbtn im-btn-field"
              disabled={busy || !orgUnitReady || !canImportFromResult(result)}
              onClick={onImport}
            >
              {t("Import")}
            </Button>
          </div>
        </>
      )}
    </div>
  );
};

export default StepValidate;
