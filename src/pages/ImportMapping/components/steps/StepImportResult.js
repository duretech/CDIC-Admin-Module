import React, { useMemo, useState } from "react";
import { Alert, Badge, Button, Form, Table } from "react-bootstrap";
import {
  countIgnoredGeneratedErrors,
  filterImportErrors,
  formatGeneratedValuesSummary,
  resolveErrorColumn,
  resolveUidsInText,
} from "../../importMappingUtils";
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
  const [sheetFilter, setSheetFilter] = useState("");

  const visibleErrors = useMemo(
    () => filterImportErrors(result?.errors || [], programMeta, template),
    [result, programMeta, template]
  );
  const ignoredGeneratedCount = useMemo(
    () => countIgnoredGeneratedErrors(result?.errors || [], programMeta, template),
    [result, programMeta, template]
  );
  const generatedSummary = useMemo(
    () => formatGeneratedValuesSummary(result?.generatedValues),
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
          <Button className="nextbtn" disabled={busy} onClick={onNewImport}>
            New import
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

  return (
    <div className="im-step">
      <h5 className="mb-3">Import result</h5>

      <ApiErrorAlert
        error={apiError?.error}
        details={apiError?.details}
        onClose={onClearError}
      />

      <Alert variant={statusVariant(result.status)} className="d-flex align-items-center gap-2">
        <Badge bg={statusVariant(result.status)}>{result.status}</Badge>
        <span>
          Mode {result.mode || "IMPORT"} — {result.rowsRead ?? 0} rows read,{" "}
          {result.rowsWithErrors ?? 0} with errors
        </span>
      </Alert>

      {generatedSummary && (
        <Alert variant="info" className="mb-3">
          {generatedSummary}.
        </Alert>
      )}

      {ignoredGeneratedCount > 0 && (
        <Alert variant="info" className="mb-3">
          {ignoredGeneratedCount} auto-generate / random-value message
          {ignoredGeneratedCount === 1 ? "" : "s"} hidden.
        </Alert>
      )}

      <div className="im-summary-grid">
        <div className="im-summary-card">
          <div className="im-summary-card__label">Patients</div>
          <div className="im-summary-card__value">
            {patients.new ?? 0} new / {patients.existing ?? 0} existing /{" "}
            {patients.rejected ?? 0} rejected
          </div>
        </div>
        <div className="im-summary-card">
          <div className="im-summary-card__label">Events</div>
          <div className="im-summary-card__value">
            {events.valid ?? 0} valid / {events.rejected ?? 0} rejected
          </div>
        </div>
      </div>

      <h6 className="mt-3">DHIS2 counts</h6>
      <div className="table-responsive mb-3">
        <Table size="sm" bordered className="mb-0">
          <thead>
            <tr>
              <th>Type</th>
              <th>Created</th>
              <th>Updated</th>
              <th>Ignored</th>
            </tr>
          </thead>
          <tbody>
            {["TRACKED_ENTITY", "ENROLLMENT", "EVENT"].map((type) => {
              const row = dhis2[type] || {};
              return (
                <tr key={type}>
                  <td>{type}</td>
                  <td>{row.created ?? 0}</td>
                  <td>{row.updated ?? 0}</td>
                  <td>{row.ignored ?? 0}</td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      </div>

      {result.dataset && <DatasetPanel dataset={result.dataset} />}

      <div className="d-flex flex-wrap gap-2 align-items-end mb-2 mt-3">
        <Form.Group className="mb-0">
          <Form.Label className="small mb-1">Filter by sheet</Form.Label>
          <Form.Select
            size="sm"
            value={sheetFilter}
            onChange={(e) => setSheetFilter(e.target.value)}
          >
            <option value="">All sheets</option>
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
            Download error file
          </a>
        )}
      </div>

      {truncated && (
        <div className="text-muted small mb-2">
          Showing {(result.errors || []).length} of {result.errorCount} errors
        </div>
      )}

      <div className="table-responsive im-errors-table">
        <Table size="sm" bordered hover className="mb-0">
          <thead>
            <tr>
              <th>Sheet</th>
              <th>Row</th>
              <th>Column</th>
              <th>Value</th>
              <th>Message</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={5} className="text-muted">
                  No errors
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

      <div className="im-step__actions">
        <Button className="nextbtn" disabled={busy} onClick={onNewImport}>
          New import
        </Button>
      </div>
    </div>
  );
};

export default StepImportResult;
