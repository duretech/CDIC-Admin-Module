import React, { useMemo, useState } from "react";
import { Alert, Badge, Button, Form } from "react-bootstrap";
import useCaseInsensitiveTranslation from "../../../../hooks/useCaseInsensitiveTranslation";
import {
  attrDisplayName,
  attributeFillBadge,
  findInspectSheet,
  isDateTarget,
  mandatoryMappingWarnings,
  targetKey,
  unmappedCoveredAttributes,
  validateColumnsStep,
  valueTypeHint,
  getTargetMeta,
} from "../../importMappingUtils";

const encodeTarget = (target) => {
  if (!target || target.type === "IGNORE") return "IGNORE";
  if (target.type === "SYSTEM") return `SYSTEM:${target.field}`;
  if (target.type === "ATTRIBUTE") return `ATTRIBUTE:${target.uid}`;
  if (target.type === "DATA_ELEMENT") return `DATA_ELEMENT:${target.uid}`;
  return "IGNORE";
};

const decodeTarget = (value) => {
  if (!value || value === "IGNORE") return { type: "IGNORE" };
  const [type, rest] = value.split(":");
  if (type === "SYSTEM") return { type: "SYSTEM", field: rest };
  if (type === "ATTRIBUTE") return { type: "ATTRIBUTE", uid: rest };
  if (type === "DATA_ELEMENT") return { type: "DATA_ELEMENT", uid: rest };
  return { type: "IGNORE" };
};

const confidenceLabel = (confidence, t) => {
  if (confidence === "UID") return t("Matched by id");
  if (confidence === "NAME") return t("Matched by name");
  return "";
};

const StepColumns = ({
  template,
  programMeta,
  inspect,
  onChange,
  onNext,
  onBack,
  busy,
}) => {
  const { t } = useCaseInsensitiveTranslation();
  const usedSheets = useMemo(
    () => (template.sheets || []).filter((s) => s.role !== "IGNORE"),
    [template]
  );
  const [showMapped, setShowMapped] = useState(false);
  const [showIgnored, setShowIgnored] = useState(false);
  const [showLiveWarnings, setShowLiveWarnings] = useState(true);

  const flatColumns = useMemo(() => {
    const rows = [];
    usedSheets.forEach((sheet) => {
      const inspectSheet = findInspectSheet(inspect, sheet.sheet);
      const stage = (programMeta?.stages || []).find((s) => s.id === sheet.stageUid);
      const counts = {};
      (sheet.columns || []).forEach((c) => {
        const key = targetKey(c.target);
        if (key !== "IGNORE") counts[key] = (counts[key] || 0) + 1;
      });
      (sheet.columns || []).forEach((col) => {
        const inspectCol = (inspectSheet?.columns || []).find((c) => c.header === col.header);
        const mapped = col.target && col.target.type !== "IGNORE";
        rows.push({
          sheet,
          stage,
          col,
          inspectCol,
          mapped,
          duplicate: mapped && counts[targetKey(col.target)] > 1,
          samples: (inspectCol?.samples || []).slice(0, 3).join(", "),
        });
      });
    });
    return rows;
  }, [usedSheets, inspect, programMeta]);

  const { mappedRows, ignoredRows, problemRows } = useMemo(() => {
    const mapped = [];
    const ignored = [];
    const problems = [];
    flatColumns.forEach((row) => {
      if (row.duplicate) problems.push(row);
      else if (row.mapped) mapped.push(row);
      else ignored.push(row);
    });
    return { mappedRows: mapped, ignoredRows: ignored, problemRows: problems };
  }, [flatColumns]);

  const liveCheck = useMemo(() => {
    const { errors: nextErrors, warnings: nextWarnings } = validateColumnsStep(template, t);
    const mandatory = mandatoryMappingWarnings(template, programMeta, t);
    return {
      errors: nextErrors,
      warnings: [...nextWarnings, ...mandatory],
    };
  }, [template, programMeta, t]);

  const coveredAttrs = useMemo(
    () => unmappedCoveredAttributes(template, programMeta),
    [template, programMeta]
  );

  const updateColumn = (sheetName, header, nextCol) => {
    const sheets = (template.sheets || []).map((sheet) => {
      if (sheet.sheet !== sheetName) return sheet;
      return {
        ...sheet,
        columns: (sheet.columns || []).map((col) =>
          col.header === header ? nextCol : col
        ),
      };
    });
    onChange({ ...template, sheets });
  };

  const applyTarget = (row, value) => {
    const target = decodeTarget(value);
    const next = { ...row.col, target };
    if (!(target.type === "SYSTEM" && target.field === "ORG_UNIT")) {
      delete next.matchBy;
    } else if (!next.matchBy) {
      next.matchBy = "AUTO";
    }
    if (!isDateTarget(target, programMeta)) {
      delete next.dateFormat;
    }
    updateColumn(row.sheet.sheet, row.col.header, next);
  };

  const continueNext = () => {
    if (!liveCheck.errors.length) onNext();
  };

  const renderColumnBlock = (row) => {
    const { sheet, stage, col, samples, duplicate } = row;
    const meta = getTargetMeta(col.target, programMeta, sheet.stageUid);
    const hint = valueTypeHint(meta, t);
    const encoded = encodeTarget(col.target);
    const dateField = isDateTarget(col.target, programMeta);
    const isOrg = col.target?.type === "SYSTEM" && col.target.field === "ORG_UNIT";
    const systemOptions = (programMeta?.systemFields || []).filter(
      (f) => !(sheet.role === "REGISTRATION" && f.stageOnly)
    );
    const matched = confidenceLabel(col.confidence, t);

    return (
      <div
        className={`im-map-block ${duplicate ? "im-map-block--warn" : ""}`}
        key={`${sheet.sheet}-${col.header}`}
      >
        <div className="im-map-block__label">
          <span className="im-map-block__field">{col.header}</span>
          {matched && <span className="im-map-block__match">{matched}</span>}
          <span className="im-map-block__sheet">{sheet.sheet}</span>
        </div>
        {samples && (
          <div className="im-map-block__hint">
            {t("Sample")}: {samples}
          </div>
        )}
        <div className="im-map-pair im-map-pair--column">
          <label className="im-map-pair__from">{t("Maps to")}</label>
          <Form.Select
            size="sm"
            disabled={busy}
            value={encoded}
            onChange={(e) => applyTarget(row, e.target.value)}
          >
            <option value="IGNORE">{t("Ignore")}</option>
            <optgroup label={t("System fields")}>
              {systemOptions.map((f) => (
                <option key={f.field} value={`SYSTEM:${f.field}`}>
                  {f.label ? t(f.label) : ""}
                  {f.required ? " *" : ""}
                </option>
              ))}
            </optgroup>
            <optgroup label={t("Attributes")}>
              {(programMeta?.attributes || []).map((a) => {
                const fill = attributeFillBadge(a, template);
                return (
                  <option key={a.id} value={`ATTRIBUTE:${a.id}`}>
                    {t(attrDisplayName(a))}
                    {a.mandatory && !fill ? " *" : ""}
                    {fill ? ` (${t(fill)})` : ""}
                  </option>
                );
              })}
            </optgroup>
            {sheet.role === "STAGE" && (
              <optgroup label={t("Data elements")}>
                {(stage?.dataElements || []).map((d) => (
                  <option key={d.id} value={`DATA_ELEMENT:${d.id}`}>
                    {d.formName || d.name}
                    {d.compulsory ? " *" : ""}
                  </option>
                ))}
              </optgroup>
            )}
          </Form.Select>
        </div>
        {hint && <div className="im-map-block__hint mt-2 mb-0">{hint}</div>}
        {duplicate && (
          <div className="text-danger small mt-2">
            {t("This target is mapped more than once on this sheet.")}
          </div>
        )}
        {isOrg && (
          <Form.Select
            size="sm"
            className="mt-2"
            disabled={busy}
            value={col.matchBy || "AUTO"}
            onChange={(e) =>
              updateColumn(sheet.sheet, col.header, {
                ...col,
                matchBy: e.target.value,
              })
            }
          >
            <option value="AUTO">{t("Org unit match: Auto")}</option>
            <option value="UID">{t("Org unit match: UID")}</option>
            <option value="CODE">{t("Org unit match: Code")}</option>
            <option value="NAME">{t("Org unit match: Name")}</option>
          </Form.Select>
        )}
        {dateField && (
          <Form.Control
            size="sm"
            className="mt-2"
            placeholder={t("Date format (optional), e.g. dd/MM/yyyy")}
            disabled={busy}
            value={col.dateFormat || ""}
            onChange={(e) =>
              updateColumn(sheet.sheet, col.header, {
                ...col,
                dateFormat: e.target.value,
              })
            }
          />
        )}
      </div>
    );
  };

  const ready = !liveCheck.errors.length;
  const mappedSummary = () => {
    const tail = t("You can continue, or review the mappings below.");
    if (!mappedRows.length) {
      return `${t("Required columns are mapped.")} ${tail}`;
    }
    const columnLabel = mappedRows.length === 1 ? t("column") : t("columns");
    return `${t("Required columns are mapped")} (${mappedRows.length} ${columnLabel}). ${tail}`;
  };

  return (
    <div className="im-step">
      <h5 className="mb-1">{t("Column mapping")}</h5>
      <p className="text-muted mb-3">
        {t(
          "Suggested matches are filled in for you. Every used sheet needs a Patient ID column; every stage sheet also needs an Event date."
        )}
      </p>

      {ready ? (
        <Alert variant="success" className="im-map-banner">
          <strong>{t("All set.")}</strong> {mappedSummary()}
        </Alert>
      ) : (
        <Alert variant="warning" className="im-map-banner">
          <strong>{t("Still needed")}:</strong>
          <ul className="mb-0 mt-2">
            {liveCheck.errors.map((e, i) => (
              <li key={`live-${i}`}>{e}</li>
            ))}
          </ul>
        </Alert>
      )}

      {coveredAttrs.length > 0 && (
        <Alert variant="info" className="mb-3">
          {coveredAttrs.map((a) => {
            const badge = attributeFillBadge(a, template);
            return (
              <span key={a.id} className="im-fill-badge me-2">
                {t(attrDisplayName(a))}
                <Badge bg="secondary" className="ms-1">
                  {badge ? t(badge) : ""}
                </Badge>
              </span>
            );
          })}
          <div className="small mt-1 mb-0">
            {template.defaults?.autoGenerate !== false
              ? t(
                  "These mandatory attributes are not mapped; new patients get values automatically (DHIS2 generate on import and/or random prefix)."
                )
              : t(
                  "These mandatory attributes are not mapped; new patients get values automatically (random prefix)."
                )}
          </div>
        </Alert>
      )}

      {showLiveWarnings && liveCheck.warnings.length > 0 && (
        <Alert variant="warning" dismissible onClose={() => setShowLiveWarnings(false)}>
          <ul className="mb-0">
            {liveCheck.warnings.map((w, i) => (
              <li key={`warn-${i}`}>{w}</li>
            ))}
          </ul>
        </Alert>
      )}

      {problemRows.length > 0 && (
        <section className="im-map-section">
          <h6 className="im-map-section__title">{t("Needs your attention")}</h6>
          {problemRows.map(renderColumnBlock)}
        </section>
      )}

      {!ready && ignoredRows.length > 0 && (
        <section className="im-map-section">
          <h6 className="im-map-section__title">{t("Unmapped columns")}</h6>
          <p className="text-muted small">
            {t(
              "Pick the Patient ID / Event date columns from this list, or open mapped columns below to change a suggestion."
            )}
          </p>
          {ignoredRows.map(renderColumnBlock)}
        </section>
      )}

      {mappedRows.length > 0 && (
        <section className="im-map-section">
          <button
            type="button"
            className="im-map-toggle"
            onClick={() => setShowMapped((v) => !v)}
          >
            {showMapped ? t("Hide") : t("Show")} {t("mapped columns")} ({mappedRows.length})
          </button>
          {showMapped && mappedRows.map(renderColumnBlock)}
        </section>
      )}

      {ready && ignoredRows.length > 0 && (
        <section className="im-map-section">
          <button
            type="button"
            className="im-map-toggle"
            onClick={() => setShowIgnored((v) => !v)}
          >
            {showIgnored ? t("Hide") : t("Show")} {t("ignored columns")} ({ignoredRows.length})
          </button>
          {showIgnored && (
            <div className="im-map-quiet-list">
              <p className="text-muted small mb-2">
                {t(
                  "These Excel columns will not be imported. Expand a row below only if you want to map one of them."
                )}
              </p>
              {ignoredRows.map(renderColumnBlock)}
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

export default StepColumns;
