import React, { useMemo, useState } from "react";
import { Alert, Badge, Button, Form } from "react-bootstrap";
import Select from "react-select";
import useCaseInsensitiveTranslation from "../../../../hooks/useCaseInsensitiveTranslation";
import {
  attrDisplayName,
  attributeFillBadge,
  decodeTargetValue,
  encodeTargetValue,
  cleanDisplayLabel,
  fieldDisplayLabel,
  findInspectSheet,
  focusFirstValidationIssue,
  formStagesForMapping,
  getTargetMeta,
  isDateTarget,
  isPatientIdLinkRequired,
  isSheetUsed,
  isYearOnlyDateFormat,
  mappedTargetKeys,
  sheetStageUids,
  showNoLinkColumnHint,
  stagesInProgramOrder,
  targetKey,
  stagesMissingEventDate,
  unmappedCoveredAttributes,
  unmappedMandatoryFields,
  validateColumnsStep,
  valueTypeHint,
} from "../../importMappingUtils";
import { afterSelectClose, selectMenuProps } from "../../selectMenuProps";
import ApiErrorAlert from "../ApiErrorAlert";

const confidenceLabel = (confidence, t) => {
  if (confidence === "UID") return t("Matched by id");
  if (confidence === "NAME") return t("Matched by name");
  return "";
};

const patientIdOptionLabel = (programMeta, t) => {
  const fromMeta = programMeta?.systemFields?.find((f) => f.field === "PATIENT_ID")?.label;
  if (fromMeta && /link/i.test(fromMeta)) return fromMeta;
  return t("Patient ID (link column)");
};

const systemLabel = (programMeta, field, t) => {
  if (field === "PATIENT_ID") return patientIdOptionLabel(programMeta, t);

  const label =
    programMeta?.systemFields?.find((f) => f.field === field)?.label || field;

  return t(label);
};

const columnOptionValue = (sheetName, header, columnIndex) =>
  `${sheetName}\u0001${header}\u0001${columnIndex}`;

const parseColumnOptionValue = (value) => {
  const [sheetName, header, indexPart] = String(value || "").split("\u0001");
  const columnIndex = Number(indexPart);
  return {
    sheetName,
    header,
    columnIndex: Number.isFinite(columnIndex) ? columnIndex : null,
  };
};

const findSelectOption = (options, value) => {
  for (const opt of options || []) {
    if (opt.options) {
      const nested = opt.options.find((o) => o.value === value);
      if (nested) return nested;
    } else if (opt.value === value) {
      return opt;
    }
  }
  return null;
};

const StepColumns = ({
  template,
  programMeta,
  inspect,
  apiError,
  onClearError,
  onChange,
  onNext,
  onBack,
  busy,
}) => {
  const { t } = useCaseInsensitiveTranslation();
  const usedSheets = useMemo(
    () => (template.sheets || []).filter(isSheetUsed),
    [template]
  );
  const orgFromColumn = template.orgUnitSource === "COLUMN";
  const linkRequired = useMemo(() => isPatientIdLinkRequired(template), [template]);
  const noLinkHint = useMemo(() => showNoLinkColumnHint(template), [template]);
  const eventDateHints = useMemo(
    () => stagesMissingEventDate(template, programMeta),
    [template, programMeta]
  );
  const [showMapped, setShowMapped] = useState(false);
  const [showIgnored, setShowIgnored] = useState(false);
  const [showOtherUnmapped, setShowOtherUnmapped] = useState(false);
  const [showOtherWarnings, setShowOtherWarnings] = useState(true);
  const [collapsedSheets, setCollapsedSheets] = useState({});

  const flatColumns = useMemo(() => {
    const rows = [];
    usedSheets.forEach((sheet) => {
      const inspectSheet = findInspectSheet(inspect, sheet.sheet);
      const stages = stagesInProgramOrder(programMeta, sheetStageUids(sheet));
      const counts = {};
      (sheet.columns || []).forEach((c) => {
        const key = targetKey(c.target);
        if (key !== "IGNORE") counts[key] = (counts[key] || 0) + 1;
      });
      (sheet.columns || []).forEach((col, columnIndex) => {
        const inspectCol =
          (inspectSheet?.columns || []).find(
            (c) => c.index != null && col.index != null && c.index === col.index
          ) ||
          (inspectSheet?.columns || []).find((c) => c.header === col.header);
        const mapped = col.target && col.target.type !== "IGNORE";
        rows.push({
          sheet,
          columnIndex,
          stages,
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

  const liveCheck = useMemo(() => validateColumnsStep(template), [template]);

  const mandatoryFields = useMemo(
    () => unmappedMandatoryFields(template, programMeta),
    [template, programMeta]
  );
  const hasMandatoryGaps =
    mandatoryFields.attributes.length > 0 || mandatoryFields.dataElements.length > 0;

  const coveredAttrs = useMemo(
    () => unmappedCoveredAttributes(template, programMeta),
    [template, programMeta]
  );

  const columnChoices = useMemo(
    () =>
      ignoredRows.map((row) => ({
        value: columnOptionValue(row.sheet.sheet, row.col.header, row.columnIndex),
        label:
          usedSheets.length > 1
            ? `${t(cleanDisplayLabel(row.col.header))} (${t(row.sheet.sheet)})`
            : t(cleanDisplayLabel(row.col.header)),
        samples: row.samples,
        sheetName: row.sheet.sheet,
        header: row.col.header,
        columnIndex: row.columnIndex,
        stages: sheetStageUids(row.sheet),
      })),
    [ignoredRows, usedSheets.length, t]
  );

  const updateColumn = (sheetName, columnIndex, nextCol) => {
    const sheets = (template.sheets || []).map((sheet) => {
      if (sheet.sheet !== sheetName) return sheet;
      return {
        ...sheet,
        columns: (sheet.columns || []).map((col, i) =>
          i === columnIndex ? nextCol : col
        ),
      };
    });
    onChange({ ...template, sheets });
  };

  const applyTarget = (row, value) => {
    const target = decodeTargetValue(value);
    const next = { ...row.col, target };
    if (target.type === "IGNORE") {
      delete next.valueMap;
      delete next.matchBy;
      delete next.dateFormat;
      next.confidence = "NONE";
      // Card moves from mapped → ignored; expand so the change is visible.
      setShowOtherUnmapped(true);
      setShowIgnored(true);
    } else {
      if (!(target.type === "SYSTEM" && target.field === "ORG_UNIT")) {
        delete next.matchBy;
      } else if (!next.matchBy) {
        next.matchBy = "AUTO";
      }
      if (!isDateTarget(target, programMeta)) {
        delete next.dateFormat;
      }
    }
    updateColumn(row.sheet.sheet, row.columnIndex, next);
  };

  const assignMandatoryField = (target, optionValue) => {
    if (!optionValue) return;
    const { sheetName, header, columnIndex } = parseColumnOptionValue(optionValue);
    if (!sheetName || (columnIndex == null && !header)) return;
    const sheets = (template.sheets || []).map((sheet) => {
      if (sheet.sheet !== sheetName) return sheet;
      return {
        ...sheet,
        columns: (sheet.columns || []).map((col, i) => {
          const match =
            columnIndex != null ? i === columnIndex : col.header === header;
          if (!match) return col;
          const next = { ...col, target: { ...target } };
          if (!isDateTarget(next.target, programMeta)) delete next.dateFormat;
          delete next.matchBy;
          return next;
        }),
      };
    });
    onChange({ ...template, sheets });
  };

  const continueNext = () => {
    if (!liveCheck.errors.length) {
      onNext();
      return;
    }
    focusFirstValidationIssue();
  };

  const groupRowsBySheet = (rows) => {
    const groups = [];
    const indexBySheet = new Map();
    rows.forEach((row) => {
      const name = row.sheet?.sheet || "";
      if (!indexBySheet.has(name)) {
        indexBySheet.set(name, groups.length);
        groups.push({ sheetName: name, rows: [] });
      }
      groups[indexBySheet.get(name)].rows.push(row);
    });
    return groups;
  };

  const toggleSheetCollapse = (sheetName) => {
    setCollapsedSheets((prev) => ({
      ...prev,
      [sheetName]: !prev[sheetName],
    }));
  };

  const renderGroupedBlocks = (rows) =>
    groupRowsBySheet(rows).map((group) => {
      const collapsed = Boolean(collapsedSheets[group.sheetName]);
      return (
        <div className="im-sheet-group" key={group.sheetName || "sheet"}>
          {usedSheets.length > 1 ? (
            <button
              type="button"
              className="im-stage-group__toggle"
              onClick={() => toggleSheetCollapse(group.sheetName)}
              aria-expanded={!collapsed}
            >
              <span className="im-stage-group__chevron" aria-hidden>
                {collapsed ? "▸" : "▾"}
              </span>
              <span className="im-stage-group__name">{t(group.sheetName)}</span>
              <span className="im-stage-group__count">
                ({group.rows.length}{" "}
                {group.rows.length === 1 ? t("column") : t("columns")})
              </span>
            </button>
          ) : null}
          {!collapsed && (
            <div className="im-two-col">{group.rows.map(renderColumnBlock)}</div>
          )}
        </div>
      );
    });

  const targetSelectOptions = (stages, sheetName, columnIndex) => {
    const taken = mappedTargetKeys(template, {
      exceptSheet: sheetName,
      exceptColumnIndex: columnIndex,
    });
    const keep = (value) => value === "IGNORE" || !taken.has(value);

    const patientFields = ["PATIENT_ID", "ENROLLMENT_DATE", "INCIDENT_DATE"];
    if (orgFromColumn) patientFields.push("ORG_UNIT");

    const groups = [
      {
        label: t("Ignore"),
        options: [{ value: "IGNORE", label: t("Ignore") }],
      },
      {
        label: t("Patient"),
        options: patientFields
          .map((field) => ({
            value: `SYSTEM:${field}`,
            label: systemLabel(programMeta, field, t),
          }))
          .filter((o) => keep(o.value)),
      },
      {
        label: t("Attributes"),
        options: (programMeta?.attributes || [])
          .map((a) => {
            const fill = attributeFillBadge(a, template);
            return {
              value: `ATTRIBUTE:${a.id}`,
              label: `${t(attrDisplayName(a))}${fill ? ` (${t(fill)})` : ""}`,
            };
          })
          .filter((o) => keep(o.value)),
      },
    ];

    const stageList =
      stages?.length > 0
        ? stages
        : formStagesForMapping(programMeta);

    stageList.forEach((stage) => {
      const stageOptions = [
        {
          value: `SYSTEM:EVENT_DATE:${stage.id}`,
          label: systemLabel(programMeta, "EVENT_DATE", t),
        },
        {
          value: `SYSTEM:EVENT_ID:${stage.id}`,
          label: systemLabel(programMeta, "EVENT_ID", t),
        },
        {
          value: `SYSTEM:EVENT_STATUS:${stage.id}`,
          label: systemLabel(programMeta, "EVENT_STATUS", t),
        },
        ...(stage.dataElements || []).map((d) => ({
          value: `DATA_ELEMENT:${d.id}:${stage.id}`,
          label: `${t(fieldDisplayLabel(d))}${d.compulsory ? "*" : ""}`,
        })),
      ].filter((o) => keep(o.value));

      if (stageOptions.length) {
        groups.push({
          label: t(stage.name),
          options: stageOptions,
        });
      }
    });

    if (stageList.length >= 2) {
      const shared = [
        {
          value: "SYSTEM:EVENT_DATE",
          label: `${systemLabel(programMeta, "EVENT_DATE", t)} (${t("shared")})`,
        },
        {
          value: "SYSTEM:EVENT_STATUS",
          label: `${systemLabel(programMeta, "EVENT_STATUS", t)} (${t("shared")})`,
        },
      ].filter((o) => keep(o.value));
      if (shared.length) {
        groups.push({
          label: t("All stages of this sheet"),
          options: shared,
        });
      }
    }

    return groups.filter((g) => g.options?.length);
  };

  const matchByOptions = [
    { value: "AUTO", label: t("Org unit match: Auto") },
    { value: "UID", label: t("Org unit match: UID") },
    { value: "CODE", label: t("Org unit match: Code") },
    { value: "NAME", label: t("Org unit match: Name") },
  ];

  const renderColumnBlock = (row) => {
    const { sheet, columnIndex, stages, col, samples, duplicate } = row;
    const stageUid = col.target?.stageUid || stages[0]?.id;
    const meta = getTargetMeta(col.target, programMeta, stageUid);
    const hint = valueTypeHint(meta, t);
    const encoded = encodeTargetValue(col.target);
    const dateField = isDateTarget(col.target, programMeta);
    const isOrg = col.target?.type === "SYSTEM" && col.target.field === "ORG_UNIT";
    const matched = confidenceLabel(col.confidence, t);
    const targetOptions = targetSelectOptions(stages, sheet.sheet, columnIndex);
    const selectedTarget =
      findSelectOption(targetOptions, encoded) ||
      (encoded === "IGNORE"
        ? { value: "IGNORE", label: t("Ignore") }
        : { value: encoded, label: encoded });

    return (
      <div
        className={`im-map-block ${duplicate ? "im-map-block--warn" : ""}`}
        key={`${sheet.sheet}-${columnIndex}-${col.header}`}
      >
        <div className="im-map-block__label">
          <span className="im-map-block__field">
            {t(cleanDisplayLabel(col.header))}
          </span>
          {matched && <span className="im-map-block__match">{t(matched)}</span>}
          {usedSheets.length <= 1 && (
            <span className="im-map-block__sheet">{t(sheet.sheet)}</span>
          )}
        </div>
        {samples && (
          <div className="im-map-block__hint">
            {t("Sample")}: {samples}
          </div>
        )}
        <div className="im-map-pair im-map-pair--column">
          <label className="im-map-pair__from">{t("Maps to")}</label>
          <Select
            className="im-column-select"
            classNamePrefix="im-select"
            isDisabled={busy}
            isSearchable
            options={targetOptions}
            value={selectedTarget}
            placeholder={t("Search target…")}
            onChange={(opt) => {
              const nextValue = opt?.value || "IGNORE";
              // Defer so react-select can close its own portal before options rebuild
              // (Ignore frees a target → every column's Select updates).
              afterSelectClose(() => applyTarget(row, nextValue));
            }}
            {...selectMenuProps}
          />
        </div>
        {hint && <div className="im-map-block__hint mt-2 mb-0">{hint}</div>}
        {duplicate && (
          <div className="text-danger small mt-2">
            {t("This Variables is mapped more than once on this sheet")}
          </div>
        )}
        {isOrg && orgFromColumn && (
          <Select
            className="im-column-select mt-2"
            classNamePrefix="im-select"
            isDisabled={busy}
            isSearchable={false}
            options={matchByOptions}
            value={findSelectOption(matchByOptions, col.matchBy || "AUTO")}
            onChange={(opt) =>
              updateColumn(sheet.sheet, columnIndex, {
                ...col,
                matchBy: opt?.value || "AUTO",
              })
            }
            {...selectMenuProps}
          />
        )}
        {dateField && (
          <Form.Control
            size="sm"
            className="mt-2"
            placeholder={t("Date format (optional), e.g. dd/MM/yyyy")}
            disabled={busy}
            value={col.dateFormat || ""}
            onChange={(e) =>
              updateColumn(sheet.sheet, columnIndex, {
                ...col,
                dateFormat: e.target.value,
              })
            }
            onBlur={(e) => {
              if (!isYearOnlyDateFormat(e.target.value)) return;
              updateColumn(sheet.sheet, columnIndex, {
                ...col,
                dateFormat: "",
              });
            }}
          />
        )}
      </div>
    );
  };

  const selectOptions = (choices) =>
    choices.map((c) => ({ value: c.value, label: c.label }));

  const renderMandatoryAssignRow = (field, target, choices) => (
    <div className="im-mandatory-row" key={`${field.sheet || ""}-${field.id}-${field.stageUid || ""}`}>
      <div className="im-mandatory-row__name">
        <span>{t(field.name)}</span>
        {field.sheet && (
          <span className="im-mandatory-row__stage">{t(field.sheet)}</span>
        )}
        {field.stageName && (
          <span className="im-mandatory-row__stage">{t(field.stageName)}</span>
        )}
        <Badge bg="danger">{t("required")}</Badge>
      </div>
      <Select
        className="im-mandatory-select"
        classNamePrefix="im-select"
        isDisabled={busy || choices.length === 0}
        isClearable={false}
        isSearchable
        options={selectOptions(choices)}
        value={null}
        placeholder={
          choices.length ? t("Search Excel column…") : t("No unmapped columns left")
        }
        noOptionsMessage={() => t("No matching columns")}
        onChange={(opt) => {
          if (opt?.value) assignMandatoryField(target, opt.value);
        }}
        {...selectMenuProps}
      />
    </div>
  );

  const ready = !liveCheck.errors.length;
  const showColumnLists = !ready || hasMandatoryGaps || ignoredRows.length > 0;

  return (
    <div className="im-step">
      <h5 className="mb-1">{t("Column mapping")}</h5>
      <p className="text-muted mb-3">
        {t("Suggested matches are filled in for you. Event date is optional (missing dates use today)")}
        {linkRequired
          ? t("; every used sheet needs a Patient ID (link) column")
          : t("; Patient ID (link column) is optional with a single sheet")}
        {orgFromColumn ? t("; map Org unit from a column") : ""}.
      </p>

      <ApiErrorAlert
        error={apiError?.error}
        details={apiError?.details}
        onClose={onClearError}
      />

      {!ready ? (
        <Alert variant="warning" className="im-map-banner">
          <strong>{t("Still needed")}:</strong>
          <ul className="mb-0 mt-2">
            {liveCheck.errors.map((e, i) => (
              <li key={`live-${i}`}>{t(e)}</li>
            ))}
          </ul>
        </Alert>
      ) : hasMandatoryGaps ? (
        <Alert variant="warning" className="im-map-banner">
          <strong>{t("Map the mandatory fields below")}</strong>{" "}
          {t(
            "before the template can be saved. Every compulsory field of a selected stage must be mapped on that sheet."
          )}
        </Alert>
      ) : (
        <Alert variant="success" className="im-map-banner">
          <strong>{t("All set.")}</strong> {t("Required columns are mapped")}
          {mappedRows.length
            ? ` (${mappedRows.length} ${
                mappedRows.length === 1 ? t("column") : t("columns")
              })`
            : ""}
          . {t("You can continue, or review the mappings below.")}
        </Alert>
      )}

      {noLinkHint && (
        <Alert variant="info" className="mb-3">
          {t(
            "No link column: every row will be created as a new patient. Re-uploading the same file creates duplicates."
          )}
        </Alert>
      )}

      {eventDateHints.length > 0 && (
        <Alert variant="info" className="mb-3">
          <ul className="mb-0">
            {eventDateHints.map((h) => (
              <li key={`${h.sheet}-${h.stageUid}`}>{t(h.message)}</li>
            ))}
          </ul>
        </Alert>    
      )}

      {mandatoryFields.dataElements.length > 0 && (
        <Alert variant="warning" className="mb-3" data-im-invalid>
          <ul className="mb-0">
            {mandatoryFields.dataElements.map((field) => (
              <li key={field.message}>{t(field.message)}</li>
            ))}
          </ul>
        </Alert>
      )}

      {hasMandatoryGaps && (
        <section className="im-map-section im-mandatory-panel">
          <h6 className="im-map-section__title">{t("Mandatory unmapped")}</h6>
          <p className="text-muted small mb-3">
            {t(
              "Pick an Excel column on this sheet for each required field. Save stays blocked until these are mapped."
            )}
          </p>
          <div className="im-mandatory-grid">
            <div className="im-mandatory-group">
              <div className="im-mandatory-group__label">
                {t("Mandatory attributes")} ({mandatoryFields.attributes.length})
              </div>
              {mandatoryFields.attributes.length === 0 ? (
                <div className="text-muted small">
                  {t("All mandatory attributes are mapped.")}
                </div>
              ) : (
                <div className="im-mandatory-rows">
                  {mandatoryFields.attributes.map((a) =>
                    renderMandatoryAssignRow(
                      a,
                      { type: "ATTRIBUTE", uid: a.id },
                      columnChoices
                    )
                  )}
                </div>
              )}
            </div>
            <div className="im-mandatory-group">
              <div className="im-mandatory-group__label">
                {t("Compulsory data elements")} ({mandatoryFields.dataElements.length})
              </div>
              {mandatoryFields.dataElements.length === 0 ? (
                <div className="text-muted small">
                  {t("All compulsory data elements are mapped.")}
                </div>
              ) : (
                <div className="im-mandatory-rows">
                  {mandatoryFields.dataElements.map((d) =>
                    renderMandatoryAssignRow(
                      d,
                      {
                        type: "DATA_ELEMENT",
                        uid: d.id,
                        stageUid: d.stageUid,
                      },
                      columnChoices.filter(
                        (c) =>
                          c.sheetName === d.sheet &&
                          (!d.stageUid || c.stages.includes(d.stageUid))
                      )
                    )
                  )}
                </div>
              )}
            </div>
          </div>
        </section>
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

      {showOtherWarnings && liveCheck.warnings.length > 0 && (
        <Alert variant="warning" dismissible onClose={() => setShowOtherWarnings(false)}>
          <ul className="mb-0">
            {liveCheck.warnings.map((w, i) => (
              <li key={`warn-${i}`}>{t(w)}</li>
            ))}
          </ul>
        </Alert>
      )}

      {problemRows.length > 0 && (
        <section className="im-map-section im-map-section--wide">
          <h6 className="im-map-section__title">{t("Needs your attention")}</h6>
          {renderGroupedBlocks(problemRows)}
        </section>
      )}

      {showColumnLists && (!ready || ignoredRows.length > 0) && (
        <div className="im-columns-split">
          <section className="im-map-section im-map-section--wide">
            <button
              type="button"
              className="im-map-toggle"
              onClick={() => setShowOtherUnmapped((v) => !v)}
            >
              {showOtherUnmapped ? t("Hide") : t("Show")} {t("Other unmapped columns")} (
              {ignoredRows.length})
            </button>
            {showOtherUnmapped && (
              <>
                <p className="text-muted small">
                  {t("Map")}
                  {linkRequired ? ` ${t("Patient ID (link)")},` : ""}
                  {orgFromColumn ? ` ${t("Org unit")},` : ""}{" "}
                  {t("Event date (optional), or any other fields here.")}
                </p>
                {ignoredRows.length === 0 ? (
                  <div className="text-muted small">{t("No unmapped columns left.")}</div>
                ) : (
                  renderGroupedBlocks(ignoredRows)
                )}
              </>
            )}
          </section>

          {mappedRows.length > 0 && (
            <section className="im-map-section im-map-section--wide">
              <button
                type="button"
                className="im-map-toggle"
                onClick={() => setShowMapped((v) => !v)}
              >
                {showMapped ? t("Hide") : t("Show")} {t("mapped columns")} ({mappedRows.length})
              </button>
              {showMapped && renderGroupedBlocks(mappedRows)}
            </section>
          )}
        </div>
      )}

      {ready && !hasMandatoryGaps && ignoredRows.length > 0 && (
        <section className="im-map-section im-map-section--wide">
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
                  "These Excel columns will not be imported. Expand only if you want to map one of them."
                )}
              </p>
              {renderGroupedBlocks(ignoredRows)}
            </div>
          )}
        </section>
      )}

      {ready && !hasMandatoryGaps && mappedRows.length > 0 && ignoredRows.length === 0 && (
        <section className="im-map-section im-map-section--wide">
          <button
            type="button"
            className="im-map-toggle"
            onClick={() => setShowMapped((v) => !v)}
          >
            {showMapped ? t("Hide") : t("Show")} {t("mapped columns")} ({mappedRows.length})
          </button>
          {showMapped && renderGroupedBlocks(mappedRows)}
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
