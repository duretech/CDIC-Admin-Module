import React, { useMemo, useState } from "react";
import { Alert, Badge, Button, Form } from "react-bootstrap";
import Select from "react-select";
import useCaseInsensitiveTranslation from "../../../../hooks/useCaseInsensitiveTranslation";
import {
  clearRemovedStageColumnMappings,
  focusFirstValidationIssue,
  formStagesForMapping,
  isSheetActive,
  isSheetUsed,
  orderStageIds,
  sheetStageUids,
  stagesInProgramOrder,
  validateSheetsStep,
} from "../../importMappingUtils";
import { selectMenuProps } from "../../selectMenuProps";

const REG_OPTION_VALUE = "__registration__";

const StepSheets = ({ template, programMeta, inspect, onChange, onNext, onBack, busy }) => {
  const { t } = useCaseInsensitiveTranslation();
  const [showIgnored, setShowIgnored] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);

  const stageOptions = useMemo(
    () =>
      formStagesForMapping(programMeta).map((stage) => ({
        value: stage.id,
        label: t(stage.name) || t(stage.displayName) || stage.id,
      })),
    [programMeta]
  );

  const programRoleOptions = useMemo(
    () => [{ value: REG_OPTION_VALUE, label: t("Registration") }, ...stageOptions],
    [stageOptions, t]
  );

  const sheetRows = useMemo(() => {
    return (template.sheets || []).map((sheet) => {
      const info = (inspect?.sheets || []).find(
        (s) => s.name?.toLowerCase() === sheet.sheet?.toLowerCase()
      );
      return { sheet, info };
    });
  }, [template, inspect]);

  const usedRows = sheetRows.filter((r) => isSheetActive(r.sheet));
  const configuredRows = sheetRows.filter((r) => isSheetUsed(r.sheet));
  const ignoredRows = sheetRows.filter((r) => !isSheetActive(r.sheet));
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
      const hasRoles =
        Boolean(next.registration) ||
        (Array.isArray(next.stages) && next.stages.filter(Boolean).length > 0);
      if (patch.include === true) {
        next.include = true;
      } else if (hasRoles) {
        next.include = true;
      } else if (patch.include === false || patch.registration === false || patch.stages) {
        next.include = false;
      }
      return next;
    });
    onChange({ ...template, sheets });
  };

  const continueNext = () => {
    if (!liveErrors.length) {
      onNext();
      return;
    }
    focusFirstValidationIssue();
  };

  const importSummary = () => {
    const sheetLabel =
      configuredRows.length === 1
        ? t("sheet will be imported")
        : t("sheets will be imported");
    if (ignoredRows.length) {
      return `${configuredRows.length} ${sheetLabel}; ${ignoredRows.length} ${t("ignored")}.`;
    }
    return `${configuredRows.length} ${sheetLabel}.`;
  };

  const renderSheetRow = (row, compactIgnored = false) => {
    const { sheet, info } = row;
    const dataRows = info?.dataRows ?? 0;
    const stages = sheetStageUids(sheet);
    const orderedStages = stagesInProgramOrder(programMeta, stages);
    const stageNames = orderedStages
      .map((stage) => stage.name || stage.displayName || stage.id)
      .filter(Boolean);
    const selectedRoles = [
      ...(sheet.registration
        ? [{ value: REG_OPTION_VALUE, label: t("Registration") }]
        : []),
      ...stageOptions.filter((o) => stages.includes(o.value)),
    ];

    if (compactIgnored) {
      return (
        <div className="im-sheet-quiet-row" key={sheet.sheet}>
          <div>
            <strong>{t(sheet.sheet)}</strong>
            <span className="text-muted">
              {" "}
              · {dataRows} {dataRows === 1 ? t("row") : t("rows")}
              {info?.hidden ? ` · ${t("hidden")}` : ""}
            </span>
          </div>
          <Button
            size="sm"
            variant="outline-secondary"
            className="im-btn-field"
            disabled={busy}
            onClick={() =>
              updateSheet(sheet.sheet, {
                include: true,
                registration: false,
                stages: [],
              })
            }
          >
            {t("Use sheet")}
          </Button>
        </div>
      );
    }

    return (
      <div className="im-map-block im-map-block--sheet" key={sheet.sheet}>
        <div className="im-map-block__label">
          <span className="im-map-block__field">{t(sheet.sheet)}</span>
          <span className="im-map-block__target">
            {dataRows} {dataRows === 1 ? t("data row") : t("data rows")}
          </span>
          {info?.hidden && (
            <Badge bg="secondary" className="ms-1">
              {t("Hidden")}
            </Badge>
          )}
          {sheet.registration && (
            <span className="im-map-block__match">{t("Registration")}</span>
          )}
          {stageNames.length > 0 && (
            <span className="im-map-block__match">{t(stageNames.join(", "))}</span>
          )}
        </div>

        <div className="im-sheet-controls im-sheet-controls--multi">
          <div className="im-sheet-control im-sheet-control--wide">
            <label>{t("Program stages")}</label>
            <Select
              isMulti
              isDisabled={busy}
              isSearchable
              classNamePrefix="im-select"
              options={programRoleOptions}
              value={selectedRoles}
              onChange={(selected) => {
                const registration = (selected || []).some(
                  (o) => o.value === REG_OPTION_VALUE
                );
                const picked = (selected || [])
                  .filter((o) => o.value !== REG_OPTION_VALUE)
                  .map((o) => o.value);
                const nextStages = orderStageIds(programMeta, picked);
                updateSheet(
                  sheet.sheet,
                  {
                    registration,
                    stages: nextStages,
                    include: registration || nextStages.length > 0,
                  },
                  stages
                );
              }}
              placeholder={t("Select Registration and/or stages…")}
              {...selectMenuProps}
            />
            <Form.Text muted className="d-block mt-1">
              {t(
                "Registration can be selected on multiple sheets so patient fields can come from more than one sheet."
              )}
            </Form.Text>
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

  const displayUsed = usedRows.length ? usedRows : ignoredRows;

  return (
    <div className="im-step">
      <h5 className="mb-1">{t("Sheets")}</h5>
      <p className="text-muted mb-3">
        {t(
          "Registration: each row is a patient. Stages: each row gives one event per selected stage that has data in that row. Both can be selected on one sheet."
        )}
      </p>

      {ready ? (
        <Alert variant="success" className="im-map-banner">
          <strong>{t("All set.")}</strong> {importSummary()}
        </Alert>
      ) : (
        <Alert variant="warning" className="im-map-banner" data-im-invalid>
          <strong>{t("Still needed")}:</strong>
          <ul className="mb-0 mt-2">
            {liveErrors.map((e, i) => (
              <li key={`${e}-${i}`}>{t(e)}</li>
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
        <div className="im-two-col">
          {displayUsed.map((row) => renderSheetRow(row, false))}
        </div>
      </section>

      {usedRows.length > 0 && ignoredRows.length > 0 && (
        <section className="im-map-section">
          <button
            type="button"
            className="im-map-toggle"
            onClick={() => setShowIgnored((v) => !v)}
          >
            {showIgnored ? t("Hide") : t("Show")} {t("unused sheets")} ({ignoredRows.length})
          </button>
          {showIgnored && (
            <div className="im-map-quiet-list">
              <p className="text-muted small mb-2">
                {t(
                  "Neither Registration nor stages selected means the sheet is not used. Hidden or empty sheets default to unused."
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
