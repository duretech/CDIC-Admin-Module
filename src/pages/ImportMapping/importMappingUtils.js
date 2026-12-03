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

/** Sheet has Registration and/or stages assigned (included in import). */
export const isSheetUsed = (sheet) =>
  Boolean(sheet?.registration) ||
  (Array.isArray(sheet?.stages) && sheet.stages.filter(Boolean).length > 0);

/** Sheet shown in the "to import" list (used, or pending after Use sheet). */
export const isSheetActive = (sheet) => Boolean(sheet?.include) || isSheetUsed(sheet);

export const sheetStageUids = (sheet) =>
  Array.isArray(sheet?.stages) ? sheet.stages.filter(Boolean) : [];

/**
 * Stages in `programmeta.stages` order. Do not sort by name or by selection order.
 * Ids missing from program meta stay at the end, in their existing order.
 */
export const stagesInProgramOrder = (programMeta, stagesOrIds) => {
  const incoming = (stagesOrIds || [])
    .map((stage) => (stage && typeof stage === "object" ? stage : { id: stage }))
    .filter((stage) => stage?.id);
  const rank = new Map(
    (programMeta?.stages || []).map((stage, index) => [stage.id, index])
  );
  return incoming
    .map((stage, index) => ({ stage, index }))
    .sort((a, b) => {
      const ar = rank.has(a.stage.id) ? rank.get(a.stage.id) : Number.MAX_SAFE_INTEGER;
      const br = rank.has(b.stage.id) ? rank.get(b.stage.id) : Number.MAX_SAFE_INTEGER;
      if (ar !== br) return ar - br;
      return a.index - b.index;
    })
    .map(({ stage }) => {
      const fromMeta = (programMeta?.stages || []).find((s) => s.id === stage.id);
      return fromMeta || stage;
    });
};

export const orderStageIds = (programMeta, stageIds) =>
  stagesInProgramOrder(programMeta, stageIds).map((stage) => stage.id);

const EVENT_SYSTEM_FIELDS = new Set(["EVENT_DATE", "EVENT_ID", "EVENT_STATUS"]);

const migrateSheet = (sheet) => {
  const next = { ...(sheet || {}) };

  if (next.role != null || (next.stageUid != null && !Array.isArray(next.stages))) {
    const role = next.role || "IGNORE";
    if (role === "REGISTRATION") {
      next.registration = true;
      next.stages = [];
    } else if (role === "STAGE") {
      next.registration = false;
      next.stages = next.stageUid ? [next.stageUid] : [];
    } else if (role === "IGNORE") {
      next.registration = false;
      next.stages = [];
    } else {
      next.registration = Boolean(next.registration);
      next.stages = Array.isArray(next.stages)
        ? next.stages.filter(Boolean)
        : next.stageUid
          ? [next.stageUid]
          : [];
    }
  } else {
    next.registration = Boolean(next.registration);
    next.stages = Array.isArray(next.stages) ? next.stages.filter(Boolean) : [];
  }

  delete next.role;
  delete next.stageUid;

  const stages = sheetStageUids(next);
  if (stages.length === 1) {
    const stageUid = stages[0];
    next.columns = (next.columns || []).map((col) => {
      const t = col?.target;
      if (!t || t.type === "IGNORE") return col;
      if (t.type === "DATA_ELEMENT" && !t.stageUid) {
        return { ...col, target: { ...t, stageUid } };
      }
      if (t.type === "SYSTEM" && EVENT_SYSTEM_FIELDS.has(t.field) && !t.stageUid) {
        return { ...col, target: { ...t, stageUid } };
      }
      return col;
    });
  }

  return next;
};

/** Convert legacy role/stageUid templates and normalise new fields. */
export const migrateTemplateFormat = (template) => {
  const next = template && typeof template === "object" ? { ...template } : {};
  next.sheets = (next.sheets || []).map(migrateSheet);

  // Default: take org unit from a sheet column (Settings first option).
  if (!next.orgUnitSource) {
    next.orgUnitSource = "COLUMN";
  }

  return next;
};

/** A pattern that is only the year, such as YYYY. Full dates like yyyy-MM-dd stay valid. */
export const isYearOnlyDateFormat = (pattern) =>
  /^y{4}$/i.test(String(pattern || "").trim());

export const withoutYearOnlyDateFormats = (formats) =>
  (Array.isArray(formats) ? formats : [])
    .map((pattern) => String(pattern || "").trim())
    .filter((pattern) => pattern && !isYearOnlyDateFormat(pattern));

const stripYearOnlyColumnFormats = (sheets) =>
  (sheets || []).map((sheet) => ({
    ...sheet,
    columns: (sheet.columns || []).map((col) => {
      if (!col?.dateFormat || !isYearOnlyDateFormat(col.dateFormat)) return col;
      const next = { ...col };
      delete next.dateFormat;
      return next;
    }),
  }));

export const emptyTemplate = (programUid, fingerprint = "") => ({
  name: "",
  description: "",
  programUid: programUid || "",
  headerFingerprint: fingerprint || "",
  orgUnitSource: "COLUMN",
  patientIdentity: { type: "ROW_KEY" },
  defaults: { eventStatus: "COMPLETED", dateFormats: [], autoGenerate: true },
  randomValues: {},
  sheets: [],
});

export const ensureTemplateDefaults = (template) => {
  const migrated = migrateTemplateFormat(
    template && typeof template === "object" ? template : emptyTemplate()
  );
  const identity =
    migrated.patientIdentity && typeof migrated.patientIdentity === "object"
      ? { ...migrated.patientIdentity }
      : { type: "ROW_KEY" };
  if (identity.type === "CLIENT_UID") {
    identity.type = "ROW_KEY";
  }
  const next = {
    ...emptyTemplate(migrated.programUid, migrated.headerFingerprint),
    ...migrated,
    patientIdentity: identity,
    defaults: {
      eventStatus: "COMPLETED",
      dateFormats: [],
      ...(migrated.defaults || {}),
      // Always on: new patients get generated values when a column is not mapped.
      autoGenerate: true,
    },
    randomValues: {},
    orgUnitSource:
      migrated.orgUnitSource === "SELECTED" || migrated.orgUnitSource === "COLUMN"
        ? migrated.orgUnitSource
        : "COLUMN",
    sheets: (migrated.sheets || []).map(migrateSheet),
  };

  if (next.orgUnitSource !== "SELECTED" && next.defaults) {
    const { orgUnit, ...restDefaults } = next.defaults;
    next.defaults = restDefaults;
  }

  next.defaults = {
    ...(next.defaults || {}),
    dateFormats: withoutYearOnlyDateFormats(next.defaults?.dateFormats),
  };
  next.sheets = stripYearOnlyColumnFormats(next.sheets);

  return next;
};

export const generatedAttributes = (programMeta) =>
  (programMeta?.attributes || []).filter((a) => a && a.generated === true);

/** Strip UI noise from labels: trailing "(…)" stage context and mandatory "*". */
export const cleanDisplayLabel = (value) => {
  const raw = String(value ?? "");
  const stripped = raw
    .replace(/\s*\([^)]*\)\s*$/u, "")
    .replace(/\s*\*+\s*/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return stripped || raw.trim();
};

/**
 * Prefer programmeta `label`, then classic name fields.
 * Backend labels often append stage/section context in parentheses
 * (e.g. "Prefix (Mortality of Parents…)"); strip that for UI — stage grouping
 * already provides the context in the Maps-to dropdown.
 */
export const fieldDisplayLabel = (field) => {
  const raw =
    field?.label ||
    field?.formName ||
    field?.name ||
    field?.displayName ||
    field?.shortName ||
    field?.id ||
    "";
  return cleanDisplayLabel(raw) || String(raw);
};

export const attrDisplayName = (attr) => fieldDisplayLabel(attr) || "Attribute";

/** Attribute is filled by DHIS2 generation when autoGenerate is on. */
export const isGeneratedAttribute = (attr) => Boolean(attr?.generated);

/** UIC / Unique ID is always generated for new patients when the column is not mapped. */
export const isUicAttribute = (attr) => {
  if (!attr) return false;
  const values = [
    attr.label,
    attr.formName,
    attr.name,
    attr.displayName,
    attr.shortName,
    attr.code,
    attrDisplayName(attr),
  ];
  return values.some((value) => {
    const compact = String(value || "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "");
    return compact === "uic" || compact === "uniqueid" || compact === "patientuniqueid";
  });
};

/** Attribute is covered by template.randomValues. */
export const isRandomValueAttribute = (attrId, template) =>
  Boolean(attrId && template?.randomValues && template.randomValues[attrId] != null);

/** Skip mandatory-not-mapped warning for UIC, generated, or randomValues attrs. */
export const isCoveredWithoutMapping = (attr, template) => {
  if (!attr) return false;
  if (isUicAttribute(attr)) return true;
  const autoGenerate = template?.defaults?.autoGenerate !== false;
  if (autoGenerate && isGeneratedAttribute(attr)) return true;
  if (isRandomValueAttribute(attr.id, template)) return true;
  return false;
};

export const attributeFillBadge = (attr, template) => {
  if (!attr) return null;
  if (isUicAttribute(attr)) return "auto-generated";
  const autoGenerate = template?.defaults?.autoGenerate !== false;
  if (autoGenerate && isGeneratedAttribute(attr)) return "auto-generated";
  if (isRandomValueAttribute(attr.id, template)) return "random value";
  return null;
};

const translate = (t, key) => (typeof t === "function" ? t(key) : key);

export const cloneTemplateForDuplicate = (template, t) => {
  const copy = JSON.parse(JSON.stringify(ensureTemplateDefaults(template || {})));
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
  if (target.type === "SYSTEM") {
    return target.stageUid
      ? `SYSTEM:${target.field}:${target.stageUid}`
      : `SYSTEM:${target.field}`;
  }
  if (target.type === "ATTRIBUTE") return `ATTRIBUTE:${target.uid}`;
  if (target.type === "DATA_ELEMENT") {
    return target.stageUid
      ? `DATA_ELEMENT:${target.uid}:${target.stageUid}`
      : `DATA_ELEMENT:${target.uid}`;
  }
  return "IGNORE";
};

export const encodeTargetValue = (target) => targetKey(target);

export const decodeTargetValue = (value) => {
  if (!value || value === "IGNORE") return { type: "IGNORE" };
  const parts = String(value).split(":");
  const type = parts[0];
  if (type === "SYSTEM") {
    const field = parts[1];
    const stageUid = parts[2];
    if (!field) return { type: "IGNORE" };
    return stageUid
      ? { type: "SYSTEM", field, stageUid }
      : { type: "SYSTEM", field };
  }
  if (type === "ATTRIBUTE") {
    return parts[1] ? { type: "ATTRIBUTE", uid: parts[1] } : { type: "IGNORE" };
  }
  if (type === "DATA_ELEMENT") {
    if (!parts[1]) return { type: "IGNORE" };
    return parts[2]
      ? { type: "DATA_ELEMENT", uid: parts[1], stageUid: parts[2] }
      : { type: "DATA_ELEMENT", uid: parts[1] };
  }
  return { type: "IGNORE" };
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
    const preferred = target.stageUid || stageUid;
    const stage = preferred
      ? stages.find((s) => s.id === preferred)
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

const normalizeOptionToken = (value) =>
  String(value ?? "")
    .trim()
    .replace(/^\+/, "")
    .toLowerCase();

/** Prefer option code; fall back to name/id when code is blank. */
export const optionStoredValue = (opt) => {
  if (!opt) return "";
  if (opt.code != null && String(opt.code).trim() !== "") return String(opt.code);
  if (opt.name != null && String(opt.name).trim() !== "") return String(opt.name);
  return opt.id != null ? String(opt.id) : "";
};

const GENDER_ALIASES = {
  m: ["m", "male", "man", "boy"],
  f: ["f", "female", "woman", "girl"],
  male: ["m", "male", "man", "boy"],
  female: ["f", "female", "woman", "girl"],
};

export const suggestValueMapEntry = (fileValue, meta) => {
  const raw = String(fileValue ?? "").trim();
  if (!raw) return undefined;
  const lower = raw.toLowerCase();
  const normalized = normalizeOptionToken(raw);
  if (meta?.optionSet?.options?.length) {
    const options = meta.optionSet.options;
    const stored = (o) => optionStoredValue(o);

    const byCode = options.find((o) => String(o.code || "").toLowerCase() === lower);
    if (byCode) return stored(byCode);
    const byCodeLoose = options.find(
      (o) => normalizeOptionToken(o.code) === normalized
    );
    if (byCodeLoose) return stored(byCodeLoose);
    const byName = options.find((o) => String(o.name || "").toLowerCase() === lower);
    if (byName) return stored(byName);
    const byNameLoose = options.find(
      (o) => normalizeOptionToken(o.name) === normalized
    );
    if (byNameLoose) return stored(byNameLoose);

    // Gender-style shortcuts: M → Male, F → Female (match code or name).
    const aliases = GENDER_ALIASES[normalized];
    if (aliases) {
      const byAlias = options.find((o) => {
        const tokens = [
          normalizeOptionToken(o.code),
          normalizeOptionToken(o.name),
        ];
        return tokens.some((tok) => aliases.includes(tok));
      });
      if (byAlias) return stored(byAlias);
    }

    // Single-letter → option whose name/code starts with that letter (unique).
    if (normalized.length === 1) {
      const starts = options.filter((o) => {
        const name = normalizeOptionToken(o.name);
        const code = normalizeOptionToken(o.code);
        return name.startsWith(normalized) || code.startsWith(normalized);
      });
      if (starts.length === 1) return stored(starts[0]);
    }
    return undefined;
  }
  if (meta?.valueType === "BOOLEAN" || meta?.valueType === "TRUE_ONLY") {
    return YES_NO_ALIASES[lower];
  }
  return undefined;
};

/**
 * Stages for Sheets / Columns / Values — only those flagged for templates.
 * Keep `programmeta.stages` order (server sortOrder). Do not sort by name.
 * Backend: GET importmapping/programmeta → stages[].addStageToTemplate === true.
 */
export const formStagesForMapping = (programMeta) =>
  (programMeta?.stages || []).filter(
    (stage) => stage && stage.addStageToTemplate === true
  );

/** Target keys already mapped on any sheet/column (optionally excluding one column). */
export const mappedTargetKeys = (
  template,
  { exceptSheet, exceptHeader, exceptColumnIndex } = {}
) => {
  const keys = new Set();
  (template?.sheets || []).forEach((sheet) => {
    (sheet.columns || []).forEach((col, i) => {
      if (exceptSheet != null && sheet.sheet === exceptSheet) {
        if (exceptColumnIndex != null && i === exceptColumnIndex) return;
        if (
          exceptColumnIndex == null &&
          exceptHeader != null &&
          col.header === exceptHeader
        ) {
          return;
        }
      }
      const key = targetKey(col.target);
      if (key && key !== "IGNORE") keys.add(key);
    });
  });
  return keys;
};

const emptyInspectSheet = (sheet) => ({
  sheet: sheet.name,
  registration: false,
  stages: [],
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

export const mergeSuggestOntoInspect = (suggestTemplate, inspect) => {
  const draft = ensureTemplateDefaults(
    JSON.parse(JSON.stringify(suggestTemplate || emptyTemplate()))
  );
  const inspectSheets = inspect?.sheets || [];
  inspectSheets.forEach((sheet) => {
    const existing = draft.sheets.find(
      (s) => normalizeSheetName(s.sheet) === normalizeSheetName(sheet.name)
    );
    if (!existing) {
      draft.sheets.push(emptyInspectSheet(sheet));
    } else if (existing.headerRow == null) {
      existing.headerRow = sheet.headerRow;
    }
  });
  if (inspect?.fingerprint) draft.headerFingerprint = inspect.fingerprint;
  return draft;
};

export const alignTemplateToInspect = (template, inspect, t) => {
  const aligned = ensureTemplateDefaults(
    JSON.parse(JSON.stringify(template || emptyTemplate()))
  );
  const warnings = [];
  const inspectSheets = inspect?.sheets || [];

  aligned.sheets.forEach((sheet) => {
    const match = findInspectSheet(inspect, sheet.sheet);
    if (!match) {
      warnings.push(
        `${translate(null, "Sheet")} '${sheet.sheet}' ${translate(null, "is in the template but not in the file")}`
      );
      return;
    }
    const fileHeaders = new Set(
      (match.columns || []).map((c) => String(c.header || "").toLowerCase())
    );
    (sheet.columns || []).forEach((col) => {
      if (col.target?.type === "IGNORE") return;
      const found = [...fileHeaders].some(
        (h) =>
          h.replace(/[*]/g, "").trim() ===
          String(col.header || "")
            .toLowerCase()
            .replace(/[*]/g, "")
            .trim()
      );
      if (!found) {
        warnings.push(
          `${translate(null, "Sheet")} '${sheet.sheet}': ${translate(null, "column")} '${col.header}' ${translate(null, "is in the template but not in the file")}`
        );
      }
    });
  });

  inspectSheets.forEach((sheet) => {
    const existing = aligned.sheets.find(
      (s) => normalizeSheetName(s.sheet) === normalizeSheetName(sheet.name)
    );
    if (!existing) {
      aligned.sheets.push(emptyInspectSheet(sheet));
    }
  });

  if (inspect?.fingerprint) aligned.headerFingerprint = inspect.fingerprint;
  return { template: aligned, warnings };
};

export const findOrgUnitMappings = (template) => {
  const found = [];
  (template?.sheets || []).forEach((sheet) => {
    (sheet.columns || []).forEach((col) => {
      if (col.target?.type === "SYSTEM" && col.target.field === "ORG_UNIT") {
        found.push({ sheet: sheet.sheet, header: col.header });
      }
    });
  });
  return found;
};

export const clearOrgUnitColumnMappings = (template) => ({
  ...template,
  sheets: (template.sheets || []).map((sheet) => ({
    ...sheet,
    columns: (sheet.columns || []).map((col) => {
      if (col.target?.type === "SYSTEM" && col.target.field === "ORG_UNIT") {
        const next = { ...col, target: { type: "IGNORE" } };
        delete next.matchBy;
        return next;
      }
      return col;
    }),
  })),
});

/** Reset columns mapped to removed stage fields / data elements to Ignore. */
export const clearRemovedStageColumnMappings = (sheet, previousStages, nextStages) => {
  const removed = new Set(
    (previousStages || []).filter((id) => !(nextStages || []).includes(id))
  );
  if (!removed.size) return sheet;
  return {
    ...sheet,
    columns: (sheet.columns || []).map((col) => {
      const t = col.target;
      if (!t || t.type === "IGNORE") return col;
      if (t.stageUid && removed.has(t.stageUid)) {
        const next = { ...col, target: { type: "IGNORE" } };
        delete next.matchBy;
        delete next.dateFormat;
        delete next.valueMap;
        return next;
      }
      return col;
    }),
  };
};

export const orgUnitColumnHeader = (template) => {
  const first = findOrgUnitMappings(template)[0];
  return first?.header || "";
};

export const formatOrgUnitResult = (orgUnit) => {
  if (!orgUnit || typeof orgUnit !== "object") return "";
  const source = String(orgUnit.source || "").toUpperCase();
  if (source === "COLUMN") return "Org unit: from the sheet";
  const name = orgUnit.name || orgUnit.id || "";
  if (!name) return "Org unit: selected";
  return `Org unit: ${name} (selected)`;
};

export const validateSheetsStep = (template) => {
  const errors = [];
  const used = (template.sheets || []).filter(isSheetUsed);
  if (!used.length) {
    errors.push("Select at least one sheet (Registration and/or Program stages)");
  }
  return errors;
};

export const usedSheets = (template) => (template?.sheets || []).filter(isSheetUsed);

/** Patient ID link column is required on every used sheet when 2+ sheets or CLIENT_UID. */
export const isPatientIdLinkRequired = (template) => {
  const used = usedSheets(template);
  if (template?.patientIdentity?.type === "CLIENT_UID") return used.length > 0;
  return used.length >= 2;
};

export const sheetPatientIdColumns = (sheet) =>
  (sheet?.columns || []).filter(
    (c) => c.target?.type === "SYSTEM" && c.target.field === "PATIENT_ID"
  );

export const sheetHasPatientIdLink = (sheet) => sheetPatientIdColumns(sheet).length === 1;

export const sheetsMissingPatientIdLink = (template) =>
  usedSheets(template).filter((sheet) => sheetPatientIdColumns(sheet).length === 0);

/** Single used sheet, identity not CLIENT_UID, and no link column → info only. */
export const showNoLinkColumnHint = (template) => {
  const used = usedSheets(template);
  if (used.length !== 1) return false;
  if (template?.patientIdentity?.type === "CLIENT_UID") return false;
  return sheetPatientIdColumns(used[0]).length === 0;
};

export const validateColumnsStep = (template) => {
  const errors = [];
  const warnings = [];
  const orgSource = template.orgUnitSource === "SELECTED" ? "SELECTED" : "COLUMN";
  const used = usedSheets(template);
  const linkRequired = isPatientIdLinkRequired(template);
  let orgUnitSheets = 0;

  used.forEach((sheet) => {
    const cols = sheet.columns || [];
    const stages = sheetStageUids(sheet);

    const patientIds = sheetPatientIdColumns(sheet);
    if (patientIds.length > 1) {
      errors.push(
        `Sheet '${sheet.sheet}': map at most one column to Patient ID (link column)`
      );
    } else if (linkRequired && patientIds.length === 0) {
      errors.push(
        used.length >= 2
          ? `Map a Patient ID (link) column on every sheet so rows of the same patient can be linked (missing on '${sheet.sheet}')`
          : `Sheet '${sheet.sheet}': Client uid needs a Patient ID column holding the DHIS2 uid`
      );
    }

    const orgCols = cols.filter(
      (c) => c.target?.type === "SYSTEM" && c.target.field === "ORG_UNIT"
    );
    if (orgCols.length > 1) {
      errors.push(`Sheet '${sheet.sheet}': map at most one column to Org unit`);
    }
    if (orgCols.length === 1) orgUnitSheets += 1;
    if (orgSource === "SELECTED" && orgCols.length > 0) {
      errors.push(
        `Sheet '${sheet.sheet}': Org unit is selected at upload — set Org unit columns to Ignore`
      );
    }

    const sharedEventDates = cols.filter(
      (c) =>
        c.target?.type === "SYSTEM" &&
        c.target.field === "EVENT_DATE" &&
        !c.target.stageUid
    );
    const sharedEventIds = cols.filter(
      (c) =>
        c.target?.type === "SYSTEM" &&
        c.target.field === "EVENT_ID" &&
        !c.target.stageUid
    );
    const sharedEventStatuses = cols.filter(
      (c) =>
        c.target?.type === "SYSTEM" &&
        c.target.field === "EVENT_STATUS" &&
        !c.target.stageUid
    );

    if (sharedEventDates.length > 1) {
      errors.push(`Sheet '${sheet.sheet}': shared Event date is mapped more than once`);
    }
    if (sharedEventStatuses.length > 1) {
      errors.push(`Sheet '${sheet.sheet}': shared Event status is mapped more than once`);
    }
    if (stages.length >= 2 && sharedEventIds.length > 0) {
      errors.push(
        `Sheet '${sheet.sheet}': Event ID cannot be shared when the sheet has multiple stages`
      );
    }

    stages.forEach((stageUid) => {
      const stageDates = cols.filter(
        (c) =>
          c.target?.type === "SYSTEM" &&
          c.target.field === "EVENT_DATE" &&
          c.target.stageUid === stageUid
      );
      if (stageDates.length > 1) {
        errors.push(
          `Sheet '${sheet.sheet}': Event date for a stage is mapped more than once`
        );
      }
    });

    const systemCounts = {};
    cols.forEach((c) => {
      if (c.target?.type === "SYSTEM") {
        const key = targetKey(c.target);
        systemCounts[key] = (systemCounts[key] || 0) + 1;
      }
    });
    Object.entries(systemCounts).forEach(([key, count]) => {
      if (count > 1) {
        errors.push(
          `Sheet '${sheet.sheet}': system field ${key.replace(/^SYSTEM:/, "")} is mapped more than once`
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
        warnings.push(`Sheet '${sheet.sheet}': ${key} is mapped more than once`);
      }
    });
  });

  if (orgSource === "COLUMN" && orgUnitSheets === 0 && used.length) {
    errors.push("Map at least one column to Org unit (or switch Org unit source in Settings)");
  }

  return { errors, warnings };
};

/**
 * Stages with no own or shared Event date column — events will use today's date.
 * Non-blocking hints for the Columns step.
 */
export const stagesMissingEventDate = (template, programMeta) => {
  const hints = [];
  const stageName = (uid) =>
    (programMeta?.stages || []).find((s) => s.id === uid)?.name || uid;

  usedSheets(template).forEach((sheet) => {
    const cols = sheet.columns || [];
    const hasSharedDate = cols.some(
      (c) =>
        c.target?.type === "SYSTEM" &&
        c.target.field === "EVENT_DATE" &&
        !c.target.stageUid
    );
    sheetStageUids(sheet).forEach((stageUid) => {
      if (hasSharedDate) return;
      const hasOwnDate = cols.some(
        (c) =>
          c.target?.type === "SYSTEM" &&
          c.target.field === "EVENT_DATE" &&
          c.target.stageUid === stageUid
      );
      if (!hasOwnDate) {
        hints.push({
          sheet: sheet.sheet,
          stageUid,
          stageName: stageName(stageUid),
          message: `No event date column for ${stageName(stageUid)}: events will be dated today.`,
        });
      }
    });
  });

  return hints;
};

/** Settings save: CLIENT_UID requires a link column on every used sheet. */
export const validatePatientIdForSettings = (template) => {
  if (template?.patientIdentity?.type !== "CLIENT_UID") return [];
  return sheetsMissingPatientIdLink(template).map(
    (sheet) =>
      `Client uid needs a Patient ID column holding the DHIS2 uid (missing on '${sheet.sheet}')`
  );
};

/** Unmapped mandatory attributes and compulsory data elements (structured for UI). */
export const unmappedMandatoryFields = (template, programMeta) => {
  const attributes = [];
  if (!programMeta) return { attributes, dataElements: [] };

  const mappedAttr = new Set();
  (template.sheets || [])
    .filter(isSheetUsed)
    .forEach((sheet) => {
      (sheet.columns || []).forEach((col) => {
        if (col.target?.type === "ATTRIBUTE") mappedAttr.add(col.target.uid);
      });
    });

  (programMeta.attributes || [])
    .filter((a) => a.mandatory && !isCoveredWithoutMapping(a, template))
    .forEach((a) => {
      if (!mappedAttr.has(a.id)) {
        attributes.push({
          id: a.id,
          name: attrDisplayName(a),
          kind: "attribute",
        });
      }
    });

  return {
    attributes,
    dataElements: compulsoryStageFieldErrors(template, programMeta),
  };
};

/**
 * Compulsory data elements must be mapped on the same sheet that selected the stage.
 * Messages match the server: Sheet '<sheet>': mandatory field <label> of stage '<stage name>' is not mapped to a column
 */
export const compulsoryStageFieldErrors = (template, programMeta) => {
  const errors = [];
  if (!programMeta) return errors;
  (template?.sheets || [])
    .filter(isSheetUsed)
    .forEach((sheet) => {
      const selected = new Set(sheetStageUids(sheet));
      const mappedByStage = {};
      (sheet.columns || []).forEach((col) => {
        if (col.target?.type !== "DATA_ELEMENT" || !col.target.uid) return;
        let stageUid = col.target.stageUid;
        if (!stageUid) {
          const matches = (programMeta.stages || []).filter(
            (stage) =>
              selected.has(stage.id) &&
              (stage.dataElements || []).some((d) => d.id === col.target.uid)
          );
          if (matches.length === 1) stageUid = matches[0].id;
        }
        if (!stageUid || !selected.has(stageUid)) return;
        if (!mappedByStage[stageUid]) mappedByStage[stageUid] = new Set();
        mappedByStage[stageUid].add(col.target.uid);
      });
      (programMeta.stages || []).forEach((stage) => {
        if (!stage?.id || !selected.has(stage.id)) return;
        const stageName = stage.name || stage.displayName || stage.id;
        (stage.dataElements || []).forEach((dataElement) => {
          if (!dataElement?.compulsory) return;
          if (mappedByStage[stage.id]?.has(dataElement.id)) return;
          const label = fieldDisplayLabel(dataElement) || dataElement.id;
          errors.push({
            sheet: sheet.sheet,
            stageUid: stage.id,
            stageName,
            id: dataElement.id,
            name: label,
            kind: "dataElement",
            message: `Sheet '${sheet.sheet}': mandatory field ${label} of stage '${stageName}' is not mapped to a column`,
          });
        });
      });
    });
  return errors;
};

export const mandatoryMappingWarnings = (template, programMeta) => {
  const { attributes } = unmappedMandatoryFields(template, programMeta);
  return [
    ...attributes.map((a) => `Mandatory attribute '${a.name}' is not mapped`),
    ...compulsoryStageFieldErrors(template, programMeta).map((field) => field.message),
  ];
};

/** Unmapped attributes that are auto-filled (for badges / info lists). */
export const unmappedCoveredAttributes = (template, programMeta) => {
  const mappedAttr = new Set();
  (template.sheets || [])
    .filter(isSheetUsed)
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
  const seen = new Set();
  (template.sheets || [])
    .filter(isSheetUsed)
    .forEach((sheet) => {
      const inspectSheet = findInspectSheet(inspect, sheet.sheet);
      const fallbackStage = sheetStageUids(sheet)[0];
      (sheet.columns || []).forEach((col) => {
        const stageUid = col.target?.stageUid || fallbackStage;
        if (!needsValueMapping(col.target, programMeta, stageUid)) return;
        const dedupeKey = `${normalizeSheetName(sheet.sheet)}\0${String(col.header || "")
          .toLowerCase()
          .replace(/[*]/g, "")
          .trim()}`;
        if (seen.has(dedupeKey)) return;
        seen.add(dedupeKey);
        const inspectCol = (inspectSheet?.columns || []).find(
          (c) =>
            String(c.header || "")
              .toLowerCase()
              .replace(/[*]/g, "")
              .trim() ===
            String(col.header || "")
              .toLowerCase()
              .replace(/[*]/g, "")
              .trim()
        );
        const stageMeta = (programMeta?.stages || []).find((s) => s.id === stageUid);
        rows.push({
          sheet: sheet.sheet,
          stageUid,
          stageName: stageMeta?.name || stageMeta?.displayName || "",
          column: col,
          distinctValues: inspectCol?.distinctValues || [],
          moreValues: Boolean(inspectCol?.moreValues),
          meta: getTargetMeta(col.target, programMeta, stageUid),
        });
      });
    });
  return rows;
};

/**
 * Normalize Excel option / Prefix cell text for valueMap keys.
 * Handles spaces, +prefix, and numeric cells like 251 / 251.0.
 */
export const normalizeValueMapKey = (value) => {
  let raw = String(value ?? "").trim();
  if (!raw) return "";
  // Excel often stores numbers as 251 or "251.0"
  if (/^[+-]?\d+(\.0+)?$/.test(raw)) {
    raw = String(parseInt(raw, 10));
  }
  return raw;
};

/** Ensure valueMap keys cover +prefix / plain-digit / trimmed variants Excel may send. */
export const expandValueMapAliases = (valueMap) => {
  if (!valueMap || typeof valueMap !== "object") return valueMap || {};
  const next = { ...valueMap };
  const add = (key, mapped) => {
    if (key === "" || next[key] !== undefined) return;
    next[key] = mapped;
  };
  Object.keys(valueMap).forEach((key) => {
    const mapped = valueMap[key];
    if (mapped === undefined) return;
    const raw = String(key);
    const trimmed = raw.trim();
    const normalized = normalizeValueMapKey(raw);
    add(trimmed, mapped);
    add(normalized, mapped);
    if (normalized.startsWith("+")) {
      add(normalized.slice(1), mapped);
    } else if (/^\d+$/.test(normalized)) {
      add(`+${normalized}`, mapped);
    }
    // Also alias original without spaces / NBSP
    add(raw.replace(/\u00a0/g, " ").trim(), mapped);
  });
  return next;
};

export const templateForSave = (template) => {
  const normalized = ensureTemplateDefaults(template);
  const body = JSON.parse(JSON.stringify(normalized));
  delete body.createdAt;
  delete body.createdBy;
  delete body.updatedAt;
  delete body.updatedBy;
  // UI no longer configures random values; do not persist stale entries.
  delete body.randomValues;
  body.sheets = (body.sheets || []).map((sheet) => {
    const next = { ...sheet };
    delete next.role;
    delete next.stageUid;
    delete next.include;
    next.registration = Boolean(next.registration);
    next.stages = Array.isArray(next.stages) ? next.stages.filter(Boolean) : [];
    next.columns = (next.columns || []).map((col) => {
      if (!col?.valueMap || !Object.keys(col.valueMap).length) return col;
      return { ...col, valueMap: expandValueMapAliases(col.valueMap) };
    });
    return next;
  });
  if (body.orgUnitSource !== "SELECTED" && body.defaults) {
    delete body.defaults.orgUnit;
  }
  if (body.patientIdentity?.type === "CLIENT_UID") {
    body.patientIdentity = { type: "ROW_KEY" };
  }
  return body;
};

/**
 * After save, API may omit column valueMaps. Keep the mappings the user just set.
 */
export const mergeSavedTemplateValueMaps = (saved, previous) => {
  const next = ensureTemplateDefaults(saved);
  const prevSheets = previous?.sheets || [];
  next.sheets = (next.sheets || []).map((sheet) => {
    const prevSheet = prevSheets.find(
      (s) => normalizeSheetName(s.sheet) === normalizeSheetName(sheet.sheet)
    );
    if (!prevSheet) return sheet;
    return {
      ...sheet,
      columns: (sheet.columns || []).map((col) => {
        const hasMap = col.valueMap && Object.keys(col.valueMap).length > 0;
        if (hasMap) return col;
        const prevCol = (prevSheet.columns || []).find(
          (c) =>
            String(c.header || "").toLowerCase() ===
            String(col.header || "").toLowerCase()
        );
        if (prevCol?.valueMap && Object.keys(prevCol.valueMap).length) {
          return {
            ...col,
            valueMap: expandValueMapAliases(prevCol.valueMap),
          };
        }
        return col;
      }),
    };
  });
  return next;
};

/** Scroll/focus the first validation issue on the current wizard step. */
export const focusFirstValidationIssue = (root) => {
  if (typeof document === "undefined") return;
  const scope = root || document.querySelector(".im-step") || document.body;
  const el =
    scope.querySelector?.("[data-im-invalid]") ||
    scope.querySelector?.(".is-invalid") ||
    scope.querySelector?.(".im-map-block--warn") ||
    scope.querySelector?.(".alert-danger") ||
    scope.querySelector?.(".im-map-banner.alert-warning") ||
    scope.querySelector?.(".im-map-section .im-map-block") ||
    scope.querySelector?.(".im-mandatory-row");
  if (!el) return;
  el.scrollIntoView({ behavior: "smooth", block: "center" });
  const focusable =
    el.matches?.("input,select,textarea,button,[href]")
      ? el
      : el.querySelector?.(
          "input:not([type='hidden']), select, textarea, button, .im-select__input, [tabindex]:not([tabindex='-1'])"
        );
  if (focusable && typeof focusable.focus === "function") {
    try {
      focusable.focus({ preventScroll: true });
    } catch (e) {
      focusable.focus();
    }
  }
};

/** Dry-run may still emit E1018 for generated attrs; hide when autoGenerate is on. */
export const isIgnorableGeneratedAttrError = (error, programMeta, template) => {
  const message = String(error?.message || "");
  if (!/E1018/i.test(message) && !/is mandatory/i.test(message)) return false;
  const autoGenerate = template?.defaults?.autoGenerate !== false;
  const attrs = (programMeta?.attributes || []).filter((a) => {
    if (isUicAttribute(a)) return true;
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
      const name = translate(t, item.name) || translate(t, item.attribute) || translate(t, "Attribute");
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
    if (a?.id) map[a.id] = fieldDisplayLabel(a) || a.id;
  });
  (programMeta.stages || []).forEach((stage) => {
    if (stage?.id) map[stage.id] = stage.name || stage.displayName || stage.id;
    (stage.dataElements || []).forEach((d) => {
      if (d?.id) map[d.id] = fieldDisplayLabel(d) || d.id;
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

/** Soften dry-run / import error text for the Validate table. */
export const simplifyImportErrorMessage = (message, programMeta) => {
  let text = resolveUidsInText(message, programMeta);
  if (!text) return "";
  text = text
    .replace(/Data is missing for Column\s*['"]?/gi, "Missing value for ")
    .replace(/Data is missing for\s*/gi, "Missing value for ")
    .replace(/\s{2,}/g, " ")
    .trim()
    .replace(/^['"]+|['"]+$/g, "");
  return text;
};

/** Normalize API error shapes and fix common field mix-ups. */
export const normalizeImportErrorRow = (err) => {
  if (!err || typeof err !== "object") return err;
  const next = {
    sheet: err.sheet ?? err.sheetName ?? err.sheet_name ?? "",
    row: err.row ?? err.rowNumber ?? err.rowIndex ?? err.row_number ?? "",
    column:
      err.column ??
      err.columnName ??
      err.header ??
      err.field ??
      err.column_name ??
      "",
    value: err.value ?? err.cellValue ?? err.rawValue ?? err.cell_value ?? "",
    message: err.message ?? err.error ?? err.detail ?? err.msg ?? "",
  };

  // Column cell wrongly holds the full "Data is missing…" sentence.
  if (/data is missing/i.test(String(next.column)) && !next.message) {
    next.message = String(next.column);
    next.column = "";
  }

  const missingMatch = String(next.message).match(
    /data is missing for column\s+['"]?(.+?)['"]?(?:\.|$)/i
  );
  if (missingMatch) {
    const colName = missingMatch[1].trim();
    if (
      !next.column ||
      next.column === next.sheet ||
      /data is missing/i.test(String(next.column))
    ) {
      next.column = colName;
    }
    next.message = `Missing value for ${colName}`;
  }

  // Value column wrongly shows the sheet name.
  if (
    next.value != null &&
    next.sheet != null &&
    String(next.value).trim() === String(next.sheet).trim()
  ) {
    next.value = "";
  }

  // Value holds the error text; message empty.
  if (
    !next.message &&
    /not a valid|missing|invalid|required/i.test(String(next.value))
  ) {
    next.message = String(next.value);
    next.value = "";
  }

  // Message is only the sheet name — useless; clear if column already set.
  if (
    next.message &&
    next.sheet &&
    String(next.message).trim() === String(next.sheet).trim()
  ) {
    next.message = next.column
      ? `Missing value for ${next.column}`
      : "Validation error";
  }

  next.message = simplifyImportErrorMessage(next.message, null);
  return next;
};

const fileNameFromUrl = (url) => {
  try {
    const path = /^https?:\/\//i.test(url) ? new URL(url).pathname : String(url).split("?")[0];
    const name = decodeURIComponent(path.split("/").filter(Boolean).pop() || "");
    return name || "download";
  } catch {
    return "download";
  }
};

const saveBlob = (blob, fileName) => {
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = fileName || "download";
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(objectUrl);
};

/** Download in the current page. Does not open a new window or tab. */
export const downloadFile = async (url) => {
  if (!url || typeof document === "undefined") return;
  const fallbackName = fileNameFromUrl(url);
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error("download failed");
    const headerName = response.headers.get("content-disposition") || "";
    const match = headerName.match(/filename\*=UTF-8''([^;]+)|filename="?([^";]+)"?/i);
    const fileName = decodeURIComponent((match?.[1] || match?.[2] || fallbackName).trim());
    saveBlob(await response.blob(), fileName);
  } catch {
    const link = document.createElement("a");
    link.href = url;
    link.download = fallbackName;
    document.body.appendChild(link);
    link.click();
    link.remove();
  }
};
