import React, { useMemo, useState } from "react";
import { Alert, Badge, Button, Form } from "react-bootstrap";
import useCaseInsensitiveTranslation from "../../../../hooks/useCaseInsensitiveTranslation";
import { validateSheetsStep } from "../../importMappingUtils";

const StepSheets = ({ template, programMeta, inspect, onChange, onNext, onBack, busy }) => {
  const { t } = useCaseInsensitiveTranslation();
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
  const liveErrors = useMemo(() => validateSheetsStep(template, t), [template, t]);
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

  const importSummary = () => {
    const sheetLabel =
      usedRows.length === 1 ? t("sheet will be imported") : t("sheets will be imported");
    if (ignoredRows.length) {
      return `${usedRows.length} ${sheetLabel}; ${ignoredRows.length} ${t("ignored")}.`;
    }
    return `${usedRows.length} ${sheetLabel}.`;
  };

  const renderSheetRow = (row, compactIgnored = false) => {
    const { sheet, info } = row;
    const needsStage = sheet.role === "STAGE" && !sheet.stageUid;
    const stageName = (programMeta?.stages || []).find((s) => s.id === sheet.stageUid)?.name;
    const dataRows = info?.dataRows ?? 0;

    if (compactIgnored) {
      return (
        <div className="im-sheet-quiet-row" key={sheet.sheet}>
          <div>
            <strong>{sheet.sheet}</strong>
            <span className="text-muted">
              {" "}
              · {dataRows} {dataRows === 1 ? t("row") : t("rows")}
              {info?.hidden ? ` · ${t("hidden")}` : ""}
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
            <option value="IGNORE">{t("Ignore")}</option>
            <option value="REGISTRATION">{t("Registration")}</option>
            <option value="STAGE">{t("Program stage")}</option>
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
            {dataRows} {dataRows === 1 ? t("data row") : t("data rows")}
          </span>
          {info?.hidden && (
            <Badge bg="secondary" className="ms-1">
              {t("Hidden")}
            </Badge>
          )}
          {sheet.role === "STAGE" && stageName && (
            <span className="im-map-block__match">{stageName}</span>
          )}
        </div>

        <div className="im-sheet-controls">
          <div className="im-sheet-control">
            <label>{t("Use as")}</label>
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
              <option value="REGISTRATION">{t("Registration")}</option>
              <option value="STAGE">{t("Program stage")}</option>
              <option value="IGNORE">{t("Ignore")}</option>
            </Form.Select>
          </div>

          {sheet.role === "STAGE" && (
            <div className="im-sheet-control">
              <label>{t("Stage")} *</label>
              <Form.Select
                size="sm"
                disabled={busy}
                value={sheet.stageUid || ""}
                onChange={(e) => updateSheet(sheet.sheet, { stageUid: e.target.value })}
              >
                <option value="">{t("Select stage")}</option>
                {(programMeta?.stages || []).map((stage) => (
                  <option key={stage.id} value={stage.id}>
                    {stage.name}
                    {stage.repeatable ? ` (${t("repeatable")})` : ""}
                  </option>
                ))}
              </Form.Select>
            </div>
          )}

          {showAdvanced && (
            <div className="im-sheet-control im-sheet-control--narrow">
              <label>{t("Header row")}</label>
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
          <div className="text-danger small mt-2">
            {t("Choose which program stage this sheet belongs to.")}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="im-step">
      <h5 className="mb-1">{t("Sheets")}</h5>
      <p className="text-muted mb-3">
        {t(
          "Tell us which sheets hold patients (Registration) or events (Program stage). Everything else can stay ignored. Several sheets may use the same stage."
        )}
      </p>

      {ready ? (
        <Alert variant="success" className="im-map-banner">
          <strong>{t("All set.")}</strong> {importSummary()}
        </Alert>
      ) : (
        <Alert variant="warning" className="im-map-banner">
          <strong>{t("Still needed")}:</strong>
          <ul className="mb-0 mt-2">
            {liveErrors.map((e, i) => (
              <li key={`${e}-${i}`}>{e}</li>
            ))}
          </ul>
        </Alert>
      )}

      <section className="im-map-section">
        <div className="im-sheet-section-head">
          <h6 className="im-map-section__title mb-0">{t("Sheets to import")}</h6>
          <button
            type="button"
            className="im-map-toggle mb-0"
            onClick={() => setShowAdvanced((v) => !v)}
          >
            {showAdvanced ? t("Hide header row options") : t("Show header row options")}
          </button>
        </div>
        {usedRows.length === 0 ? (
          <div className="im-map-quiet-list">
            {t("No sheets selected yet. Change an ignored sheet to Registration or Program stage below.")}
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
            {showIgnored ? t("Hide") : t("Show")} {t("ignored sheets")} ({ignoredRows.length})
          </button>
          {showIgnored && (
            <div className="im-map-quiet-list">
              <p className="text-muted small mb-2">
                {t(
                  "Hidden or empty sheets default to Ignore. Change the role only if you need one of these."
                )}
              </p>
              {ignoredRows.map((row) => renderSheetRow(row, true))}
            </div>
          )}
        </section>
      )}

      <div className="im-step__actions">
        <Button variant="outline-secondary" disabled={busy} onClick={onBack}>
          {t("Back")}
        </Button>
        <Button className="nextbtn" disabled={busy} onClick={continueNext}>
          {t("Next")}
          {ready && (
            <Badge bg="light" text="dark" className="ms-2">
              {t("Ready")}
            </Badge>
          )}
        </Button>
      </div>
    </div>
  );
};

export default StepSheets;
