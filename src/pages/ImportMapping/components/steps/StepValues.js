import React, { useEffect, useMemo, useState } from "react";
import { Alert, Badge, Button } from "react-bootstrap";
import Select from "react-select";
import useCaseInsensitiveTranslation from "../../../../hooks/useCaseInsensitiveTranslation";
import {
  columnsNeedingValues,
  expandValueMapAliases,
  fieldDisplayLabel,
  focusFirstValidationIssue,
  normalizeValueMapKey,
  optionStoredValue,
  suggestValueMapEntry,
} from "../../importMappingUtils";
import { selectMenuProps } from "../../selectMenuProps";

const lookupMapped = (valueMap, fileValue) => {
  if (!valueMap) return undefined;
  if (valueMap[fileValue] !== undefined) return valueMap[fileValue];
  const normalized = normalizeValueMapKey(fileValue);
  if (normalized !== fileValue && valueMap[normalized] !== undefined) {
    return valueMap[normalized];
  }
  if (normalized.startsWith("+") && valueMap[normalized.slice(1)] !== undefined) {
    return valueMap[normalized.slice(1)];
  }
  if (/^\d+$/.test(normalized) && valueMap[`+${normalized}`] !== undefined) {
    return valueMap[`+${normalized}`];
  }
  return undefined;
};

const selectValue = (valueMap, fileValue) => {
  const mapped = lookupMapped(valueMap, fileValue);
  if (mapped === undefined) return "__unset__";
  if (mapped === "") return "__skip__";
  return mapped;
};

const isMappedValue = (valueMap, fileValue) =>
  lookupMapped(valueMap, fileValue) !== undefined;

const columnNeedsAction = (row) => {
  const values = row.distinctValues || [];
  if (!values.length) return false;
  const valueMap = row.column.valueMap || {};
  return values.some((v) => lookupMapped(valueMap, v) === undefined);
};

const StepValues = ({
  template,
  programMeta,
  inspect,
  onChange,
  onNext,
  onBack,
  busy,
}) => {
  const { t } = useCaseInsensitiveTranslation();
  const rows = useMemo(
    () => columnsNeedingValues(template, programMeta, inspect),
    [template, programMeta, inspect]
  );
  const [showDone, setShowDone] = useState(false);
  const [showNoSamples, setShowNoSamples] = useState(false);
  const [collapsedStages, setCollapsedStages] = useState({});

  useEffect(() => {
    let changed = false;
    const sheets = (template.sheets || []).map((sheet) => {
      const columns = (sheet.columns || []).map((col) => {
        const need = rows.find(
          (r) => r.sheet === sheet.sheet && r.column.header === col.header
        );
        if (!need) return col;
        const valueMap = { ...(col.valueMap || {}) };
        let localChanged = false;
        need.distinctValues.forEach((value) => {
          if (lookupMapped(valueMap, value) !== undefined) return;
          const suggested = suggestValueMapEntry(value, need.meta);
          if (suggested !== undefined) {
            const key = normalizeValueMapKey(value) || String(value ?? "");
            valueMap[value] = suggested;
            valueMap[key] = suggested;
            localChanged = true;
          }
        });
        if (!localChanged) return col;
        changed = true;
        return { ...col, valueMap: expandValueMapAliases(valueMap) };
      });
      return { ...sheet, columns };
    });
    if (changed) onChange({ ...template, sheets });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const { needsAction, done, noSamples } = useMemo(() => {
    const needsActionRows = [];
    const doneRows = [];
    const noSampleRows = [];
    rows.forEach((row) => {
      if (!(row.distinctValues || []).length) noSampleRows.push(row);
      else if (columnNeedsAction(row)) needsActionRows.push(row);
      else doneRows.push(row);
    });
    return { needsAction: needsActionRows, done: doneRows, noSamples: noSampleRows };
  }, [rows]);

  const sheetNames = useMemo(() => {
    const set = new Set(rows.map((r) => r.sheet).filter(Boolean));
    return set.size > 1;
  }, [rows]);

  const setMapValue = (sheetName, header, fileValue, mapped) => {
    const sheets = (template.sheets || []).map((sheet) => {
      if (sheet.sheet !== sheetName) return sheet;
      return {
        ...sheet,
        columns: (sheet.columns || []).map((col) => {
          if (col.header !== header) return col;
          let valueMap = { ...(col.valueMap || {}) };
          const key = normalizeValueMapKey(fileValue) || String(fileValue ?? "");
          if (mapped === undefined) {
            delete valueMap[fileValue];
            delete valueMap[key];
          } else {
            valueMap[fileValue] = mapped;
            valueMap[key] = mapped;
            valueMap = expandValueMapAliases(valueMap);
          }
          return { ...col, valueMap };
        }),
      };
    });
    onChange({ ...template, sheets });
  };

  const mappedSummary = () => {
    const tail = t("You can continue, or review the mappings below.");
    if (!done.length) {
      return `${t("Every value found in the file is mapped.")} ${tail}`;
    }
    const columnLabel = done.length === 1 ? t("column") : t("columns");
    return `${t("Every value found in the file is mapped")} (${done.length} ${columnLabel}). ${tail}`;
  };

  const groupRowsBySheetAndStage = (list) => {
    const sheetGroups = [];
    const sheetIndex = new Map();
    list.forEach((row) => {
      const sheetName = row.sheet || "";
      if (!sheetIndex.has(sheetName)) {
        sheetIndex.set(sheetName, sheetGroups.length);
        sheetGroups.push({ sheetName, stages: [] });
      }
      const sheetGroup = sheetGroups[sheetIndex.get(sheetName)];
      const stageKey = row.stageUid || row.stageName || "__registration__";
      const stageLabel =
        row.stageName ||
        (row.column?.target?.type === "ATTRIBUTE"
          ? t("Registration / attributes")
          : t("Fields"));
      let stageGroup = sheetGroup.stages.find((s) => s.stageKey === stageKey);
      if (!stageGroup) {
        stageGroup = { stageKey, stageLabel, rows: [] };
        sheetGroup.stages.push(stageGroup);
      }
      stageGroup.rows.push(row);
    });
    sheetGroups.forEach((sheetGroup) => {
      const rank = new Map(
        (programMeta?.stages || []).map((stage, index) => [stage.id, index])
      );
      sheetGroup.stages.sort((a, b) => {
        const ar = rank.has(a.stageKey) ? rank.get(a.stageKey) : -1;
        const br = rank.has(b.stageKey) ? rank.get(b.stageKey) : -1;
        if (ar !== br) return ar - br;
        return 0;
      });
    });
    return sheetGroups;
  };

  const toggleStage = (collapseKey) => {
    setCollapsedStages((prev) => ({ ...prev, [collapseKey]: !prev[collapseKey] }));
  };

  const renderMappingBlock = (row, editable) => {
    const isBool =
      row.meta?.valueType === "BOOLEAN" || row.meta?.valueType === "TRUE_ONLY";
    const options = row.meta?.optionSet?.options || [];
    const valueMap = row.column.valueMap || {};
    const targetLabel = fieldDisplayLabel(row.meta) || t("Target");

    return (
      <div
        className="im-map-block"
        key={`${row.sheet}-${row.column.header}-${row.meta?.id || ""}`}
      >
        <div className="im-map-block__label">
          <span className="im-map-block__field">
            {t(targetLabel)}
          </span>
          <span className="im-map-block__target">
            {t("Excel column")}: {row.column.header}
          </span>
          {!sheetNames && row.sheet && (
            <span className="im-map-block__sheet">{row.sheet}</span>
          )}
        </div>
        {row.moreValues && (
          <div className="im-map-block__hint">
            {t("Showing first 50 values; others match by option code/name.")}
          </div>
        )}
        <div className="im-map-list">
          {row.distinctValues.map((value) => {
            const mapped = isMappedValue(valueMap, value);
            if (!editable && mapped) {
              const code = valueMap[value];
              const matchedOption =
                options.find((o) => optionStoredValue(o) === code) ||
                options.find((o) => o.code === code);
              const optName =
                code === ""
                  ? t("skipped")
                  : isBool
                    ? code === "true"
                      ? t("Yes")
                      : t("No")
                    : matchedOption?.name
                      ? t(matchedOption.name)
                      : code;
              return (
                <div className="im-map-pair im-map-pair--done" key={`${row.column.header}-${value}`}>
                  <span className="im-map-pair__from">{t(String(value))}</span>
                  <span className="im-map-pair__to">{optName}</span>
                </div>
              );
            }
            const valueOptions = [
              { value: "__unset__", label: t("Choose…") },
              { value: "__skip__", label: t("Skip this value") },
              ...(isBool
                ? [
                    { value: "true", label: t("Yes") },
                    { value: "false", label: t("No") },
                  ]
                : options.map((opt) => ({
                    value: optionStoredValue(opt),
                    label: t(opt.name) || t(optionStoredValue(opt)),
                  }))),
            ];
            const current = selectValue(valueMap, value);
            const selected = valueOptions.find((o) => o.value === current) || valueOptions[0];
            const needsChoice = lookupMapped(valueMap, value) === undefined;
            return (
              <div
                className={`im-map-pair${needsChoice ? " im-map-pair--needs" : ""}`}
                key={`${row.column.header}-${String(value)}`}
                {...(needsChoice ? { "data-im-invalid": "true" } : {})}
              >
                <label className="im-map-pair__from">
                  {value === "" || value == null ? t("(blank)") : t(String(value))}
                </label>
                <Select
                  className="im-column-select"
                  classNamePrefix="im-select"
                  isDisabled={busy || !editable}
                  isSearchable
                  options={valueOptions}
                  value={selected}
                  onChange={(opt) => {
                    const v = opt?.value ?? "__unset__";
                    if (v === "__unset__") {
                      setMapValue(row.sheet, row.column.header, value, undefined);
                    } else if (v === "__skip__") {
                      setMapValue(row.sheet, row.column.header, value, "");
                    } else {
                      setMapValue(row.sheet, row.column.header, value, v);
                    }
                  }}
                  {...selectMenuProps}
                />
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const renderGrouped = (list, editable) =>
    groupRowsBySheetAndStage(list).map((sheetGroup) => (
      <div className="im-sheet-group" key={sheetGroup.sheetName || "sheet"}>
        {sheetNames && (
          <h6 className="im-sheet-group__title">{t(sheetGroup.sheetName)}</h6>
        )}
        {sheetGroup.stages.map((stageGroup) => {
          const collapseKey = `${sheetGroup.sheetName}::${stageGroup.stageKey}`;
          const collapsed = Boolean(collapsedStages[collapseKey]);
          return (
            <div className="im-stage-group" key={collapseKey}>
              <button
                type="button"
                className="im-stage-group__toggle"
                onClick={() => toggleStage(collapseKey)}
                aria-expanded={!collapsed}
              >
                <span className="im-stage-group__chevron" aria-hidden>
                  {collapsed ? "▸" : "▾"}
                </span>
                <span className="im-stage-group__name">{t(stageGroup.stageLabel)}</span>
                <span className="im-stage-group__count">
                  ({stageGroup.rows.length})
                </span>
              </button>
              {!collapsed && (
                <div className="im-two-col">
                  {stageGroup.rows.map((row) => renderMappingBlock(row, editable))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    ));

  const continueNext = () => {
    if (needsAction.length) {
      focusFirstValidationIssue();
      return;
    }
    onNext();
  };

  if (!rows.length) {
    return (
      <div className="im-step">
        <h5 className="mb-2">{t("Value mapping")}</h5>
        <Alert variant="success" className="mb-0">
          {t("Nothing to map here. No option-set or Yes/No columns were used.")}
        </Alert>
        <div className="im-step__actions">
          <Button variant="outline-secondary" disabled={busy} onClick={onBack}>
            {t("Back")}
          </Button>
          <Button className="nextbtn" disabled={busy} onClick={onNext}>
            {t("Next")}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="im-step">
      <h5 className="mb-1">{t("Value mapping")}</h5>
      <p className="text-muted mb-3">
        {t(
          "Match Excel values to the program's options. Suggested matches are filled in for you — only change what looks wrong."
        )}
      </p>

      {needsAction.length === 0 ? (
        <Alert variant="success" className="im-map-banner">
          <strong>{t("All set.")}</strong> {mappedSummary()}
        </Alert>
      ) : (
        <Alert variant="warning" className="im-map-banner" data-im-invalid>
          <strong>
            {needsAction.length} {needsAction.length === 1 ? t("column") : t("columns")}
          </strong>{" "}
          {needsAction.length === 1
            ? t("still needs a choice for one or more values.")
            : t("still need a choice for one or more values.")}
        </Alert>
      )}

      {needsAction.length > 0 && (
        <section className="im-map-section">
          <h6 className="im-map-section__title">{t("Needs your attention")}</h6>
          {renderGrouped(needsAction, true)}
        </section>
      )}

      {done.length > 0 && (
        <section className="im-map-section">
          <button
            type="button"
            className="im-map-toggle"
            onClick={() => setShowDone((v) => !v)}
          >
            {showDone ? t("Hide") : t("Show")} {t("auto-mapped columns")} ({done.length})
          </button>
          {showDone && renderGrouped(done, true)}
        </section>
      )}

      {noSamples.length > 0 && (
        <section className="im-map-section">
          <button
            type="button"
            className="im-map-toggle"
            onClick={() => setShowNoSamples((v) => !v)}
          >
            {showNoSamples ? t("Hide") : t("Show")} {t("columns with no sample values")} (
            {noSamples.length})
          </button>
          {showNoSamples && (
            <div className="im-map-quiet-list">
              <p className="text-muted small mb-2">
                {t(
                  "These columns had no values in the uploaded file. At import time they will match by option code or name automatically."
                )}
              </p>
              <ul className="mb-0">
                {noSamples.map((row) => (
                  <li key={`${row.sheet}-${row.column.header}`}>
                    {console.log(row)}
                    <strong>{t(fieldDisplayLabel(row.meta)) || t(row.column.header)}</strong>
                    <span className="text-muted">
                      {" "}
                      ← {t(row.column.header)}
                      {row.sheet ? ` · ${t(row.sheet)}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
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
          {needsAction.length === 0 && done.length + noSamples.length > 0 ? (
            <Badge bg="light" text="dark" className="ms-2">
              {t("Ready")}
            </Badge>
          ) : null}
        </Button>
      </div>
    </div>
  );
};

export default StepValues;
