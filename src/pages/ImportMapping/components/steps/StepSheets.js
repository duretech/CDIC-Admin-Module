import React, { useMemo, useState } from "react";
import { Alert, Badge, Button, Form } from "react-bootstrap";
import Select from "react-select";
import useCaseInsensitiveTranslation from "../../../../hooks/useCaseInsensitiveTranslation";
import {
  clearRemovedStageColumnMappings,
  isSheetUsed,
  sheetStageUids,
  validateSheetsStep,
} from "../../importMappingUtils";

const StepSheets = ({ template, programMeta, inspect, onChange, onNext, onBack, busy }) => {
  const { t } = useCaseInsensitiveTranslation();
  const [showIgnored, setShowIgnored] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);

  const stageOptions = useMemo(
    () =>
      (programMeta?.stages || []).map((stage) => ({
        value: stage.id,
        label: `${stage.name}${stage.repeatable ? " (repeatable)" : ""}`,
      })),
    [programMeta]
  );

  const sheetRows = useMemo(() => {
    return (template.sheets || []).map((sheet) => {
      const info = (inspect?.sheets || []).find(
        (s) => s.name?.toLowerCase() === sheet.sheet?.toLowerCase()
      );
      return { sheet, info };
    });
  }, [template, inspect]);

  const usedRows = sheetRows.filter((r) => isSheetUsed(r.sheet));
  const ignoredRows = sheetRows.filter((r) => !isSheetUsed(r.sheet));
  const liveErrors = useMemo(() => validateSheetsStep(template), [template]);
  const ready = liveErrors.length === 0;

  const updateSheet = (sheetName, patch, previousStages) => {
    const sheets = (template.sheets || []).map((s) => {
      if (s.sheet !== sheetName) return s;
      let next = { ...s, ...patch };
      if (patch.stages != null) {
        next = clearRemovedStageColumnMappings(
          next,
          previousStages != null ? previousStages : sheetStageUids(s),
          patch.stages
        );
      }
      return next;
    });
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
    const dataRows = info?.dataRows ?? 0;
    const stages = sheetStageUids(sheet);
    const stageNames = stages
      .map((id) => (programMeta?.stages || []).find((s) => s.id === id)?.name || id)
      .filter(Boolean);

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
          <Button
            size="sm"
            variant="outline-secondary"
            disabled={busy}
            onClick={() =>
              updateSheet(sheet.sheet, { registration: true, stages: sheet.stages || [] })
            }
          >
            Use sheet
          </Button>
        </div>
      );
    }

    return (
      <div className="im-map-block im-map-block--sheet" key={sheet.sheet}>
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
          {sheet.registration && (
            <span className="im-map-block__match">Registration</span>
          )}
          {stageNames.length > 0 && (
            <span className="im-map-block__match">{stageNames.join(", ")}</span>
          )}
        </div>

        <div className="im-sheet-controls im-sheet-controls--multi">
          <div className="im-sheet-control im-sheet-control--check">
            <label htmlFor={`reg-${sheet.sheet}`}>Registration</label>
            <Form.Check
              type="checkbox"
              id={`reg-${sheet.sheet}`}
              disabled={busy}
              label="Each row is a patient"
              checked={Boolean(sheet.registration)}
              onChange={(e) =>
                updateSheet(sheet.sheet, { registration: e.target.checked })
              }
            />
          </div>

          <div className="im-sheet-control im-sheet-control--wide">
            <label>Program stages</label>
            <Select
              isMulti
              isDisabled={busy}
              isSearchable
              classNamePrefix="im-select"
              menuPortalTarget={typeof document !== "undefined" ? document.body : null}
              menuPosition="fixed"
              options={stageOptions}
              value={stageOptions.filter((o) => stages.includes(o.value))}
              onChange={(selected) => {
                const nextStages = (selected || []).map((o) => o.value);
                updateSheet(sheet.sheet, { stages: nextStages }, stages);
              }}
              placeholder="Select one or more stages…"
              styles={{
                menuPortal: (base) => ({ ...base, zIndex: 9999 }),
              }}
            />
          </div>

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
      </div>
    );
  };

  return (
    <div className="im-step">
      <h5 className="mb-1">{t("Sheets")}</h5>
      <p className="text-muted mb-3">
        Registration: each row is a patient. Stages: each row gives one event per selected stage
        that has data in that row. Both can be selected on one sheet.
      </p>

      {ready ? (
        <Alert variant="success" className="im-map-banner">
          <strong>All set.</strong>{" "}
          {usedRows.length} sheet{usedRows.length === 1 ? "" : "s"} will be imported
          {ignoredRows.length ? `; ${ignoredRows.length} ignored` : ""}.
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
        {(usedRows.length ? usedRows : ignoredRows).map((row) =>
          renderSheetRow(row, false)
        )}
      </section>

      {usedRows.length > 0 && ignoredRows.length > 0 && (
        <section className="im-map-section">
          <button
            type="button"
            className="im-map-toggle"
            onClick={() => setShowIgnored((v) => !v)}
          >
            {showIgnored ? "Hide" : "Show"} unused sheets ({ignoredRows.length})
          </button>
          {showIgnored && (
            <div className="im-map-quiet-list">
              <p className="text-muted small mb-2">
                Neither Registration nor stages selected means the sheet is not used. Hidden or
                empty sheets default to unused.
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
