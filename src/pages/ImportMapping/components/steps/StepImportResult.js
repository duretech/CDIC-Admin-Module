import React, { useMemo, useState } from "react";
import { Alert, Badge, Button, Form, Table } from "react-bootstrap";
import Select from "react-select";
import useCaseInsensitiveTranslation from "../../../../hooks/useCaseInsensitiveTranslation";
import {
  countIgnoredGeneratedErrors,
  filterImportErrors,
  formatGeneratedValuesSummary,
  downloadFile,
  formatOrgUnitResult,
} from "../../importMappingUtils";
import { selectMenuProps } from "../../selectMenuProps";
import ApiErrorAlert from "../ApiErrorAlert";
import DatasetPanel from "../DatasetPanel";

const statusVariant = (status) => {
  if (status === "OK") return "success";
  if (status === "WARNING") return "warning";
  return "danger";
};

const StepImportResult = ({
  result,
  programMeta,
  template,
  busy,
  apiError,
  onClearError,
  onNewImport,
}) => {
  const { t } = useCaseInsensitiveTranslation();
  const [sheetFilter, setSheetFilter] = useState("");
  const [showDhis2, setShowDhis2] = useState(false);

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
    return list;
  }, [visibleErrors, sheetFilter]);

  if (!result) {
    return (
      <div className="im-step">
        <ApiErrorAlert
          error={apiError?.error}
          details={apiError?.details}
          onClose={onClearError}
        />
        <div className="im-step__actions">
          <Button className="nextbtn im-btn-field" disabled={busy} onClick={onNewImport}>
            {t("New import")}
          </Button>
        </div>
      </div>
    );
  }

  const patients = result.patients || {};
  const events = result.events || {};
  const dhis2 = result.dhis2 || {};
  const truncated =
    typeof result.errorCount === "number" &&
    result.errorCount > (result.errors || []).length;
  const errorFileHref = result.onlyErrorFileUrl || result.errorFileUrl || null;

  return (
    <div className="im-step">
      <h5 className="mb-3">{t("Import result")}</h5>

      <ApiErrorAlert
        error={apiError?.error}
        details={apiError?.details}
        onClose={onClearError}
      />

      <Alert variant={statusVariant(result.status)} className="d-flex align-items-center gap-2">
        <Badge bg={statusVariant(result.status)}>{t(result.status)}</Badge>
        <span>
          {t("Mode")} {t(result.mode) || t("IMPORT")} — {result.rowsRead ?? 0} {t("rows read")},{" "}
          {result.rowsWithErrors ?? 0} {t("with errors")}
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
          {orgUnitSummary}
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
            ? t("auto-generate / random-value message hidden.")
            : t("auto-generate / random-value messages hidden.")}
        </Alert>
      )}

      <div className="im-summary-grid">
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

      {dhis2 && Object.keys(dhis2).length > 0 && (
        <div className="mt-3 mb-3">
          <button
            type="button"
            className="im-map-toggle"
            onClick={() => setShowDhis2((v) => !v)}
          >
            {showDhis2 ? t("Hide") : t("Show")} {t("DHIS2 details")}
          </button>
          {showDhis2 && (
            <div className="table-responsive mt-2">
              <Table size="sm" bordered className="mb-0">
                <thead>
                  <tr>
                    <th>{t("Type")}</th>
                    <th>{t("Created")}</th>
                    <th>{t("Updated")}</th>
                    <th>{t("Ignored")}</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    ["TRACKED_ENTITY", t("Patients")],
                    ["ENROLLMENT", t("Enrollments")],
                    ["EVENT", t("Events")],
                  ].map(([type, label]) => {
                    const row = dhis2[type] || {};
                    return (
                      <tr key={type}>
                        <td>{label}</td>
                        <td>{row.created ?? 0}</td>
                        <td>{row.updated ?? 0}</td>
                        <td>{row.ignored ?? 0}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </Table>
            </div>
          )}
        </div>
      )}

      {result.dataset && <DatasetPanel dataset={result.dataset} />}

      <div className="d-flex flex-wrap gap-2 align-items-end mb-2 mt-3">
        <Form.Group className="mb-0 im-filter-select">
          <Form.Label className="small mb-1">{t("Filter by sheet")}</Form.Label>
          <Select
            classNamePrefix="im-select"
            isSearchable
            isClearable
            placeholder={t("All sheets")}
            options={sheets.map((s) => ({ value: s, label: s }))}
            value={
              sheetFilter ? { value: sheetFilter, label: sheetFilter } : null
            }
            onChange={(opt) => setSheetFilter(opt?.value || "")}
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
        {errorFileHref && (
          <button
            type="button"
            className="btn btn-outline-secondary btn-sm im-btn-field"
            onClick={() => downloadFile(errorFileHref)}
          >
            {t("Download error file")}
          </button>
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
              <th>{t("Sheet")}</th>
              <th>{t("Row")}</th>
              <th>{t("Column")}</th>
              <th>{t("Value")}</th>
              <th>{t("Message")}</th>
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
                  {err.value === "" || err.value == null ? "—" : t(String(err.value))}
                </td>
                <td>{t(err.message) || "—"}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      </div>

      <div className="im-step__actions">
        <Button className="nextbtn im-btn-field" disabled={busy} onClick={onNewImport}>
          {t("New import")}
        </Button>
      </div>
    </div>
  );
};

export default StepImportResult;
