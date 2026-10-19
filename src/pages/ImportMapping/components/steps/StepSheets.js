import React, { useMemo, useState } from "react";
import { Alert, Badge, Button, Form } from "react-bootstrap";
import { validateSheetsStep } from "../../importMappingUtils";

const StepSheets = ({ template, programMeta, inspect, onChange, onNext, onBack, busy }) => {
  const [showIgnored, setShowIgnored] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);

  const sheetRows = useMemo(() => {
    return (template.sheets || []).map((sheet) => {
      const info = (inspect?.sheets || []).find(
        (s) => s.name?.toLowerCase() === sheet.sheet?.toLowerCase()
      );
      return { sheet, info };
    });
  }, [template, inspect]);

  const usedRows = sheetRows.filter((r) => r.sheet.role && r.sheet.role !== "IGNORE");
  const ignoredRows = sheetRows.filter((r) => !r.sheet.role || r.sheet.role === "IGNORE");
  const liveErrors = useMemo(() => validateSheetsStep(template), [template]);
  const ready = liveErrors.length === 0;

  const updateSheet = (sheetName, patch) => {
    const sheets = (template.sheets || []).map((s) =>
      s.sheet === sheetName ? { ...s, ...patch } : s
    );
    onChange({ ...template, sheets });
  };

  const continueNext = () => {
    if (!liveErrors.length) onNext();
  };

  const renderSheetRow = (row, compactIgnored = false) => {
    const { sheet, info } = row;
    const needsStage = sheet.role === "STAGE" && !sheet.stageUid;
    const stageName = (programMeta?.stages || []).find((s) => s.id === sheet.stageUid)?.name;

    if (compactIgnored) {
      return (
        <div className="im-sheet-quiet-row" key={sheet.sheet}>
          <div>
            <strong>{sheet.sheet}</strong>
            <span className="text-muted">
              {" "}
              · {info?.dataRows ?? 0} rows
              {info?.hidden ? " · hidden" : ""}
            </span>
          </div>
          <Form.Select
            size="sm"
            disabled={busy}
            value={sheet.role || "IGNORE"}
            onChange={(e) => {
              const role = e.target.value;
              updateSheet(sheet.sheet, {
                role,
                stageUid: role === "STAGE" ? sheet.stageUid || "" : "",
              });
            }}
          >
            <option value="IGNORE">Ignore</option>
            <option value="REGISTRATION">Registration</option>
            <option value="STAGE">Program stage</option>
          </Form.Select>
        </div>
      );
    }

    return (
      <div
        className={`im-map-block ${needsStage ? "im-map-block--warn" : ""}`}
        key={sheet.sheet}
      >
        <div className="im-map-block__label">
          <span className="im-map-block__field">{sheet.sheet}</span>
          <span className="im-map-block__target">
            {info?.dataRows ?? 0} data row{(info?.dataRows ?? 0) === 1 ? "" : "s"}
          </span>
          {info?.hidden && (
            <Badge bg="secondary" className="ms-1">
              Hidden
            </Badge>
          )}
          {sheet.role === "STAGE" && stageName && (
            <span className="im-map-block__match">{stageName}</span>
          )}
        </div>

        <div className="im-sheet-controls">
          <div className="im-sheet-control">
            <label>Use as</label>
            <Form.Select
              size="sm"
              disabled={busy}
              value={sheet.role || "IGNORE"}
              onChange={(e) => {
                const role = e.target.value;
                updateSheet(sheet.sheet, {
                  role,
                  stageUid: role === "STAGE" ? sheet.stageUid || "" : "",
                });
              }}
            >
              <option value="REGISTRATION">Registration</option>
              <option value="STAGE">Program stage</option>
              <option value="IGNORE">Ignore</option>
            </Form.Select>
          </div>

          {sheet.role === "STAGE" && (
            <div className="im-sheet-control">
              <label>Stage *</label>
              <Form.Select
                size="sm"
                disabled={busy}
                value={sheet.stageUid || ""}
                onChange={(e) => updateSheet(sheet.sheet, { stageUid: e.target.value })}
              >
                <option value="">Select stage</option>
                {(programMeta?.stages || []).map((stage) => (
                  <option key={stage.id} value={stage.id}>
                    {stage.name}
                    {stage.repeatable ? " (repeatable)" : ""}
                  </option>
                ))}
              </Form.Select>
            </div>
          )}

          {showAdvanced && (
            <div className="im-sheet-control im-sheet-control--narrow">
              <label>Header row</label>
              <Form.Control
                type="number"
                min={1}
                size="sm"
                disabled={busy}
                value={(sheet.headerRow ?? info?.headerRow ?? 0) + 1}
                onChange={(e) => {
                  const ui = Number(e.target.value);
                  updateSheet(sheet.sheet, {
                    headerRow: Number.isFinite(ui) ? Math.max(0, ui - 1) : 0,
                  });
                }}
              />
            </div>
          )}
        </div>
        {needsStage && (
          <div className="text-danger small mt-2">Choose which program stage this sheet belongs to.</div>
        )}
      </div>
    );
  };

  return (
    <div className="im-step">
      <h5 className="mb-1">Sheets</h5>
      <p className="text-muted mb-3">
        Tell us which sheets hold patients (Registration) or events (Program stage). Everything else
        can stay ignored. Several sheets may use the same stage.
      </p>

      {ready ? (
        <Alert variant="success" className="im-map-banner">
          <strong>All set.</strong>{" "}
          {usedRows.length} sheet{usedRows.length === 1 ? "" : "s"} will be imported
          {ignoredRows.length
            ? `; ${ignoredRows.length} ignored`
            : ""}
          .
        </Alert>
      ) : (
        <Alert variant="warning" className="im-map-banner">
          <strong>Still needed:</strong>
          <ul className="mb-0 mt-2">
            {liveErrors.map((e, i) => (
              <li key={`${e}-${i}`}>{e}</li>
            ))}
          </ul>
        </Alert>
      )}

      <section className="im-map-section">
        <div className="im-sheet-section-head">
          <h6 className="im-map-section__title mb-0">Sheets to import</h6>
          <button
            type="button"
            className="im-map-toggle mb-0"
            onClick={() => setShowAdvanced((v) => !v)}
          >
            {showAdvanced ? "Hide" : "Show"} header row options
          </button>
        </div>
        {usedRows.length === 0 ? (
          <div className="im-map-quiet-list">
            No sheets selected yet. Change an ignored sheet to Registration or Program stage below.
          </div>
        ) : (
          usedRows.map((row) => renderSheetRow(row, false))
        )}
      </section>

      {ignoredRows.length > 0 && (
        <section className="im-map-section">
          <button
            type="button"
            className="im-map-toggle"
            onClick={() => setShowIgnored((v) => !v)}
          >
            {showIgnored ? "Hide" : "Show"} ignored sheets ({ignoredRows.length})
          </button>
          {showIgnored && (
            <div className="im-map-quiet-list">
              <p className="text-muted small mb-2">
                Hidden or empty sheets default to Ignore. Change the role only if you need one of
                these.
              </p>
              {ignoredRows.map((row) => renderSheetRow(row, true))}
            </div>
          )}
        </section>
      )}

      <div className="im-step__actions">
        <Button variant="outline-secondary" disabled={busy} onClick={onBack}>
          Back
        </Button>
        <Button className="nextbtn" disabled={busy} onClick={continueNext}>
          {ready ? (
            <>
              Next
              <Badge bg="light" text="dark" className="ms-2">
                Ready
              </Badge>
            </>
          ) : (
            "Next"
          )}
        </Button>
      </div>
    </div>
  );
};

export default StepSheets;
