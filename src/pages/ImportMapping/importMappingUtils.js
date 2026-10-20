export const STEP = {
  LIST: "list",
  UPLOAD: "upload",
  SHEETS: "sheets",
  COLUMNS: "columns",
  VALUES: "values",
  SETTINGS: "settings",
  VALIDATE: "validate",
  RESULT: "result",
};

export const WIZARD_STEPS = [
  { id: STEP.UPLOAD, label: "Upload" },
  { id: STEP.SHEETS, label: "Sheets" },
  { id: STEP.COLUMNS, label: "Columns" },
  { id: STEP.VALUES, label: "Values" },
  { id: STEP.SETTINGS, label: "Settings" },
  { id: STEP.VALIDATE, label: "Validate" },
  { id: STEP.RESULT, label: "Import" },
];

export const readUserProgramUid = () => {
  try {
    return JSON.parse(sessionStorage.getItem("userData"))?.programuid || "";
  } catch (e) {
    return "";
  }
};

export const isImportMappingAdmin = () => {
  try {
    const user = JSON.parse(sessionStorage.getItem("userData") || "{}");
    const roles = [
      ...(user.userRoles || []),
      ...(user.userCredentials?.userRoles || []),
    ];
    // Dashboard navigation is already admin-gated; if roles are missing, allow access.
    if (!roles.length) return true;
    return roles.some((role) => {
      const name = (role?.name || role?.displayName || "").toLowerCase();
      return name === "appadmin" || name === "superuser" || name.includes("admin");
    });
  } catch (e) {
    return true;
  }
};

export const emptyTemplate = (programUid, fingerprint = "") => ({
  name: "",
  description: "",
  programUid: programUid || "",
  headerFingerprint: fingerprint || "",
  patientIdentity: { type: "ROW_KEY" },
  defaults: { eventStatus: "COMPLETED", dateFormats: [], autoGenerate: true },
  randomValues: {},
  sheets: [],
});

export const ensureTemplateDefaults = (template) => {
  const next = template && typeof template === "object" ? template : emptyTemplate();
  return {
    ...emptyTemplate(next.programUid, next.headerFingerprint),
    ...next,
    defaults: {
      eventStatus: "COMPLETED",
      dateFormats: [],
      autoGenerate: true,
      ...(next.defaults || {}),
    },
    randomValues:
      next.randomValues && typeof next.randomValues === "object"
        ? next.randomValues
        : {},
  };
};

export const generatedAttributes = (programMeta) =>
  (programMeta?.attributes || []).filter((a) => a && a.generated === true);

export const attrDisplayName = (attr) =>
  attr?.formName || attr?.name || attr?.shortName || attr?.id || "Attribute";

/** Attribute is filled by DHIS2 generation when autoGenerate is on. */
export const isGeneratedAttribute = (attr) => Boolean(attr?.generated);

/** Attribute is covered by template.randomValues. */
export const isRandomValueAttribute = (attrId, template) =>
  Boolean(attrId && template?.randomValues && template.randomValues[attrId] != null);

/** Skip mandatory-not-mapped warning for generated (autoGenerate on) or randomValues attrs. */
export const isCoveredWithoutMapping = (attr, template) => {
  if (!attr) return false;
  const autoGenerate = template?.defaults?.autoGenerate !== false;
  if (autoGenerate && isGeneratedAttribute(attr)) return true;
  if (isRandomValueAttribute(attr.id, template)) return true;
  return false;
};

export const attributeFillBadge = (attr, template) => {
  if (!attr) return null;
  const autoGenerate = template?.defaults?.autoGenerate !== false;
  if (autoGenerate && isGeneratedAttribute(attr)) return "auto-generated";
  if (isRandomValueAttribute(attr.id, template)) return "random value";
  return null;
};

const translate = (t, key) => (typeof t === "function" ? t(key) : key);

export const cloneTemplateForDuplicate = (template, t) => {
  const copy = JSON.parse(JSON.stringify(template || {}));
  delete copy.key;
  delete copy.createdAt;
  delete copy.createdBy;
  delete copy.updatedAt;
  delete copy.updatedBy;
  const base = copy.name || translate(t, "Template");
  copy.name = `${base} (${translate(t, "copy")})`;
  return copy;
};

export const normalizeSheetName = (name) =>
  String(name || "")
    .toLowerCase()
    .replace(/[\s_\-./\\]+/g, "");

export const findInspectSheet = (inspect, sheetName) =>
  (inspect?.sheets || []).find(
    (s) => normalizeSheetName(s.name) === normalizeSheetName(sheetName)
  );

export const targetKey = (target) => {
  if (!target || !target.type) return "IGNORE";
  if (target.type === "SYSTEM") return `SYSTEM:${target.field}`;
  if (target.type === "ATTRIBUTE") return `ATTRIBUTE:${target.uid}`;
  if (target.type === "DATA_ELEMENT") return `DATA_ELEMENT:${target.uid}`;
  return "IGNORE";
};

export const isDateTarget = (target, programMeta) => {
  if (!target) return false;
  if (target.type === "SYSTEM") {
    return ["EVENT_DATE", "ENROLLMENT_DATE", "INCIDENT_DATE"].includes(target.field);
  }
  let valueType = "";
  if (target.type === "ATTRIBUTE") {
    valueType = programMeta?.attributes?.find((a) => a.id === target.uid)?.valueType;
  }
  if (target.type === "DATA_ELEMENT") {
    for (const stage of programMeta?.stages || []) {
      const de = stage.dataElements?.find((d) => d.id === target.uid);
      if (de) {
        valueType = de.valueType;
        break;
      }
    }
  }
  return ["DATE", "DATETIME", "AGE"].includes(valueType);
};

export const getTargetMeta = (target, programMeta, stageUid) => {
  if (!target || target.type === "IGNORE") return null;
  if (target.type === "SYSTEM") {
    return programMeta?.systemFields?.find((f) => f.field === target.field) || {
      field: target.field,
      label: target.field,
    };
  }
  if (target.type === "ATTRIBUTE") {
    return programMeta?.attributes?.find((a) => a.id === target.uid) || null;
  }
  if (target.type === "DATA_ELEMENT") {
    const stages = programMeta?.stages || [];
    const stage = stageUid
      ? stages.find((s) => s.id === stageUid)
      : stages.find((s) => s.dataElements?.some((d) => d.id === target.uid));
    return stage?.dataElements?.find((d) => d.id === target.uid) || null;
  }
  return null;
};

export const valueTypeHint = (meta, t) => {
  if (!meta) return "";
  if (meta.optionSet?.options) {
    return `${translate(t, "Option set")} (${meta.optionSet.options.length})`;
  }
  const vt = meta.valueType;
  if (vt === "BOOLEAN" || vt === "TRUE_ONLY") return translate(t, "Yes/No");
  if (vt === "NUMBER" || vt === "INTEGER" || vt === "INTEGER_POSITIVE" || vt === "INTEGER_ZERO_OR_POSITIVE") {
    return translate(t, "Number");
  }
  if (vt === "DATE" || vt === "DATETIME" || vt === "AGE") return translate(t, "Date");
  if (vt === "TEXT" || vt === "LONG_TEXT") return translate(t, "Text");
  return vt || "";
};

export const needsValueMapping = (target, programMeta, stageUid) => {
  const meta = getTargetMeta(target, programMeta, stageUid);
  if (!meta) return false;
  if (meta.optionSet?.options?.length) return true;
  return meta.valueType === "BOOLEAN" || meta.valueType === "TRUE_ONLY";
};

const YES_NO_ALIASES = {
  yes: "true",
  no: "false",
  true: "true",
  false: "false",
  "1": "true",
  "0": "false",
  sim: "true",
  "não": "false",
  nao: "false",
  si: "true",
  oui: "true",
  non: "false",
};

export const suggestValueMapEntry = (fileValue, meta) => {
  const raw = String(fileValue ?? "").trim();
  if (!raw) return undefined;
  const lower = raw.toLowerCase();
  if (meta?.optionSet?.options?.length) {
    const byCode = meta.optionSet.options.find(
      (o) => String(o.code || "").toLowerCase() === lower
    );
    if (byCode) return byCode.code;
    const byName = meta.optionSet.options.find(
      (o) => String(o.name || "").toLowerCase() === lower
    );
    if (byName) return byName.code;
    return undefined;
  }
  if (meta?.valueType === "BOOLEAN" || meta?.valueType === "TRUE_ONLY") {
    return YES_NO_ALIASES[lower];
  }
  return undefined;
};

export const mergeSuggestOntoInspect = (suggestTemplate, inspect) => {
  const draft = JSON.parse(JSON.stringify(suggestTemplate || emptyTemplate()));
  const inspectSheets = inspect?.sheets || [];
  // Ensure every inspect sheet exists in the draft
  inspectSheets.forEach((sheet) => {
    const existing = draft.sheets.find(
      (s) => normalizeSheetName(s.sheet) === normalizeSheetName(sheet.name)
    );
    if (!existing) {
      draft.sheets.push({
        sheet: sheet.name,
        role: sheet.hidden || !sheet.dataRows ? "IGNORE" : "IGNORE",
        stageUid: "",
        headerRow: sheet.headerRow,
        columns: (sheet.columns || [])
          .filter((c) => c.header)
          .map((c) => ({
            header: c.header,
            index: c.index,
            confidence: "NONE",
            target: { type: "IGNORE" },
          })),
      });
    } else {
      if (existing.headerRow == null) existing.headerRow = sheet.headerRow;
    }
  });
  if (inspect?.fingerprint) draft.headerFingerprint = inspect.fingerprint;
  return draft;
};

export const alignTemplateToInspect = (template, inspect, t) => {
  const aligned = JSON.parse(JSON.stringify(template || emptyTemplate()));
  const warnings = [];
  const inspectSheets = inspect?.sheets || [];

  aligned.sheets.forEach((sheet) => {
    const match = findInspectSheet(inspect, sheet.sheet);
    if (!match) {
      warnings.push(
        `${translate(t, "Sheet")} '${sheet.sheet}' ${translate(t, "is in the template but not in the file")}`
      );
      return;
    }
    const fileHeaders = new Set(
      (match.columns || []).map((c) => String(c.header || "").toLowerCase())
    );
    (sheet.columns || []).forEach((col) => {
      if (col.target?.type === "IGNORE") return;
      const found = [...fileHeaders].some(
        (h) => h.replace(/[*]/g, "").trim() === String(col.header || "").toLowerCase().replace(/[*]/g, "").trim()
      );
      if (!found) {
        warnings.push(
          `${translate(t, "Sheet")} '${sheet.sheet}': ${translate(t, "column")} '${col.header}' ${translate(t, "is in the template but not in the file")}`
        );
      }
    });
  });

  inspectSheets.forEach((sheet) => {
    const existing = aligned.sheets.find(
      (s) => normalizeSheetName(s.sheet) === normalizeSheetName(sheet.name)
    );
    if (!existing) {
      aligned.sheets.push({
        sheet: sheet.name,
        role: "IGNORE",
        stageUid: "",
        headerRow: sheet.headerRow,
        columns: (sheet.columns || [])
          .filter((c) => c.header)
          .map((c) => ({
            header: c.header,
            index: c.index,
            confidence: "NONE",
            target: { type: "IGNORE" },
          })),
      });
    }
  });

  if (inspect?.fingerprint) aligned.headerFingerprint = inspect.fingerprint;
  return { template: aligned, warnings };
};

export const validateSheetsStep = (template, t) => {
  const errors = [];
  const used = (template.sheets || []).filter((s) => s.role !== "IGNORE");
  if (!used.length) {
    errors.push(translate(t, "Select at least one sheet that is not ignored"));
  }
  used.forEach((sheet) => {
    if (sheet.role === "STAGE" && !sheet.stageUid) {
      errors.push(
        `${translate(t, "Sheet")} '${sheet.sheet}': ${translate(t, "choose a program stage")}`
      );
    }
  });
  return errors;
};

export const validateColumnsStep = (template, t) => {
  const errors = [];
  const warnings = [];
  (template.sheets || [])
    .filter((s) => s.role !== "IGNORE")
    .forEach((sheet) => {
      const cols = sheet.columns || [];
      const patientIds = cols.filter(
        (c) => c.target?.type === "SYSTEM" && c.target.field === "PATIENT_ID"
      );
      if (patientIds.length !== 1) {
        errors.push(
          `${translate(t, "Sheet")} '${sheet.sheet}': ${translate(t, "map exactly one column to Patient ID")} (${translate(t, "found")} ${patientIds.length})`
        );
      }
      if (sheet.role === "STAGE") {
        const eventDates = cols.filter(
          (c) => c.target?.type === "SYSTEM" && c.target.field === "EVENT_DATE"
        );
        if (eventDates.length !== 1) {
          errors.push(
            `${translate(t, "Sheet")} '${sheet.sheet}': ${translate(t, "map exactly one column to Event date")} (${translate(t, "found")} ${eventDates.length})`
          );
        }
      }
      const systemCounts = {};
      cols.forEach((c) => {
        if (c.target?.type === "SYSTEM") {
          const key = c.target.field;
          systemCounts[key] = (systemCounts[key] || 0) + 1;
        }
      });
      Object.entries(systemCounts).forEach(([field, count]) => {
        if (count > 1) {
          errors.push(
            `${translate(t, "Sheet")} '${sheet.sheet}': ${translate(t, "system field")} ${field} ${translate(t, "is mapped more than once")}`
          );
        }
      });
      const otherCounts = {};
      cols.forEach((c) => {
        if (c.target?.type === "ATTRIBUTE" || c.target?.type === "DATA_ELEMENT") {
          const key = targetKey(c.target);
          otherCounts[key] = (otherCounts[key] || 0) + 1;
        }
      });
      Object.entries(otherCounts).forEach(([key, count]) => {
        if (count > 1) {
          warnings.push(
            `${translate(t, "Sheet")} '${sheet.sheet}': ${key} ${translate(t, "is mapped more than once")}`
          );
        }
      });
    });
  return { errors, warnings };
};

export const mandatoryMappingWarnings = (template, programMeta, t) => {
  const warnings = [];
  if (!programMeta) return warnings;
  const mappedAttr = new Set();
  const mappedDeByStage = {};
  const usedStages = new Set();

  (template.sheets || [])
    .filter((s) => s.role !== "IGNORE")
    .forEach((sheet) => {
      if (sheet.role === "STAGE" && sheet.stageUid) usedStages.add(sheet.stageUid);
      (sheet.columns || []).forEach((col) => {
        if (col.target?.type === "ATTRIBUTE") mappedAttr.add(col.target.uid);
        if (col.target?.type === "DATA_ELEMENT" && sheet.stageUid) {
          mappedDeByStage[sheet.stageUid] = mappedDeByStage[sheet.stageUid] || new Set();
          mappedDeByStage[sheet.stageUid].add(col.target.uid);
        }
      });
    });

  (programMeta.attributes || [])
    .filter((a) => a.mandatory && !isCoveredWithoutMapping(a, template))
    .forEach((a) => {
      if (!mappedAttr.has(a.id)) {
        warnings.push(
          `${translate(t, "Mandatory attribute")} '${translate(t,attrDisplayName(a))}' ${translate(t, "is not mapped")}`
        );
      }
    });

  usedStages.forEach((stageUid) => {
    const stage = (programMeta.stages || []).find((s) => s.id === stageUid);
    (stage?.dataElements || [])
      .filter((d) => d.compulsory)
      .forEach((d) => {
        if (!mappedDeByStage[stageUid]?.has(d.id)) {
          warnings.push(
            `${translate(t, "Compulsory data element")} '${d.formName || d.name}' ${translate(t, "on stage")} '${stage.name}' ${translate(t, "is not mapped")}`
          );
        }
      });
  });

  return warnings;
};

/** Unmapped attributes that are auto-filled (for badges / info lists). */
export const unmappedCoveredAttributes = (template, programMeta) => {
  const mappedAttr = new Set();
  (template.sheets || [])
    .filter((s) => s.role !== "IGNORE")
    .forEach((sheet) => {
      (sheet.columns || []).forEach((col) => {
        if (col.target?.type === "ATTRIBUTE") mappedAttr.add(col.target.uid);
      });
    });
  return (programMeta?.attributes || []).filter(
    (a) => a.mandatory && !mappedAttr.has(a.id) && isCoveredWithoutMapping(a, template)
  );
};

export const columnsNeedingValues = (template, programMeta, inspect) => {
  const rows = [];
  (template.sheets || [])
    .filter((s) => s.role !== "IGNORE")
    .forEach((sheet) => {
      const inspectSheet = findInspectSheet(inspect, sheet.sheet);
      (sheet.columns || []).forEach((col) => {
        if (!needsValueMapping(col.target, programMeta, sheet.stageUid)) return;
        const inspectCol = (inspectSheet?.columns || []).find(
          (c) =>
            String(c.header || "").toLowerCase().replace(/[*]/g, "").trim() ===
            String(col.header || "").toLowerCase().replace(/[*]/g, "").trim()
        );
        rows.push({
          sheet: sheet.sheet,
          stageUid: sheet.stageUid,
          column: col,
          distinctValues: inspectCol?.distinctValues || [],
          moreValues: Boolean(inspectCol?.moreValues),
          meta: getTargetMeta(col.target, programMeta, sheet.stageUid),
        });
      });
    });
  return rows;
};

export const templateForSave = (template) => {
  const normalized = ensureTemplateDefaults(template);
  const body = JSON.parse(JSON.stringify(normalized));
  delete body.createdAt;
  delete body.createdBy;
  delete body.updatedAt;
  delete body.updatedBy;
  if (!body.randomValues || !Object.keys(body.randomValues).length) {
    delete body.randomValues;
  }
  return body;
};

/** Dry-run may still emit E1018 for generated attrs; hide when autoGenerate is on. */
export const isIgnorableGeneratedAttrError = (error, programMeta, template) => {
  const message = String(error?.message || "");
  if (!/E1018/i.test(message) && !/is mandatory/i.test(message)) return false;
  const autoGenerate = template?.defaults?.autoGenerate !== false;
  const attrs = (programMeta?.attributes || []).filter((a) => {
    if (autoGenerate && isGeneratedAttribute(a)) return true;
    if (isRandomValueAttribute(a.id, template)) return true;
    return false;
  });
  if (!attrs.length) {
    return /\b(unique id|uic|patient unique id)\b/i.test(message);
  }
  return attrs.some((a) => {
    if (message.includes(a.id)) return true;
    const name = attrDisplayName(a);
    return name && message.toLowerCase().includes(String(name).toLowerCase());
  });
};

export const filterImportErrors = (errors, programMeta, template) =>
  (errors || []).filter(
    (err) => !isIgnorableGeneratedAttrError(err, programMeta, template)
  );

export const countIgnoredGeneratedErrors = (errors, programMeta, template) =>
  (errors || []).filter((err) =>
    isIgnorableGeneratedAttrError(err, programMeta, template)
  ).length;

export const canImportFromResult = (result) => {
  const patients = result?.patients || {};
  return (patients.new || 0) + (patients.existing || 0) > 0;
};

export const formatGeneratedValuesSummary = (generatedValues, t) => {
  const list = Array.isArray(generatedValues) ? generatedValues : [];
  if (!list.length) return "";
  return list
    .map((item) => {
      const name = item.name || item.attribute || translate(t, "Attribute");
      const count = item.count ?? 0;
      if (item.mode === "WILL_BE_GENERATED") {
        const patientLabel =
          count === 1
            ? translate(t, "new patient on import")
            : translate(t, "new patients on import");
        return `${name} ${translate(t, "will be generated for")} ${count} ${patientLabel}`;
      }
      if (item.mode === "GENERATED") {
        const valueLabel =
          count === 1 ? translate(t, "value generated") : translate(t, "values generated");
        return `${name}: ${count} ${valueLabel}`;
      }
      if (item.mode === "RANDOM") {
        const valueLabel =
          count === 1 ? translate(t, "random value") : translate(t, "random values");
        return `${name}: ${count} ${valueLabel}`;
      }
      return `${name}: ${count}`;
    })
    .join("; ");
};

/** DHIS2 UIDs are 11 chars: letter + 10 alphanumeric. */
const UID_RE = /\b([A-Za-z][A-Za-z0-9]{10})\b/g;

export const buildProgramUidLabels = (programMeta) => {
  const map = {};
  if (!programMeta) return map;
  if (programMeta.id) {
    map[programMeta.id] = programMeta.name || programMeta.displayName || programMeta.id;
  }
  (programMeta.attributes || []).forEach((a) => {
    if (a?.id) map[a.id] = a.formName || a.name || a.id;
  });
  (programMeta.stages || []).forEach((stage) => {
    if (stage?.id) map[stage.id] = stage.name || stage.id;
    (stage.dataElements || []).forEach((d) => {
      if (d?.id) map[d.id] = d.formName || d.name || d.id;
    });
  });
  (programMeta.systemFields || []).forEach((f) => {
    if (f?.field) map[f.field] = f.label || f.field;
  });
  return map;
};

/** Replace known UIDs in text with "Name (`uid`)" so messages stay traceable. */
export const resolveUidsInText = (text, programMeta) => {
  if (!text || typeof text !== "string") return text || "";
  const labels = buildProgramUidLabels(programMeta);
  if (!Object.keys(labels).length) return text;
  return text.replace(UID_RE, (match) => {
    const name = labels[match];
    if (!name || name === match) return match;
    return `${name} (${match})`;
  });
};

export const resolveErrorColumn = (column, programMeta) => {
  if (!column) return "—";
  const labels = buildProgramUidLabels(programMeta);
  if (labels[column] && labels[column] !== column) {
    return `${labels[column]} (${column})`;
  }
  return column;
};
