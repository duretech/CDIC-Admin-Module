import React, { useMemo, useState } from "react";
import { Alert, Button, Form } from "react-bootstrap";
import Select from "react-select";
import useCaseInsensitiveTranslation from "../../../../hooks/useCaseInsensitiveTranslation";
import {
  attrDisplayName,
  clearOrgUnitColumnMappings,
  findOrgUnitMappings,
  generatedAttributes,
  isGeneratedAttribute,
  sheetsMissingPatientIdLink,
  validatePatientIdForSettings,
} from "../../importMappingUtils";
import ApiErrorAlert from "../ApiErrorAlert";
import OrgUnitPicker from "../OrgUnitPicker";

const SELECT_MENU_PORTAL = {
  menuPortal: (base) => ({ ...base, zIndex: 9999 }),
};

const IDENTITY_HELP = {
  CLIENT_UID:
    "The Patient ID column contains DHIS2 uids from the source system. Patients and events keep these ids, so re-uploading updates instead of duplicating.",
  ATTRIBUTE:
    "Find existing patients by a unique attribute. The Patient ID column's value is that attribute's value.",
  ROW_KEY:
    "The Patient ID only links rows within this file; every upload creates new patients.",
};

const StepSettings = ({
  template,
  programMeta,
  isEditing,
  busy,
  apiError,
  onClearError,
  onChange,
  onBack,
  onSave,
  onValidateWithoutSaving,
}) => {
  const { t } = useCaseInsensitiveTranslation();
  const [localError, setLocalError] = useState("");
  const [dateFormatsText, setDateFormatsText] = useState(
    (template.defaults?.dateFormats || []).join("\n")
  );

  const uniqueAttrs = [...(programMeta?.attributes || [])].sort((a, b) => {
    if (a.unique === b.unique) {
      return (a.formName || a.name || "").localeCompare(b.formName || b.name || "");
    }
    return a.unique ? -1 : 1;
  });

  const generatedAttrs = useMemo(() => generatedAttributes(programMeta), [programMeta]);
  const randomableAttrs = useMemo(
    () => (programMeta?.attributes || []).filter((a) => a && !isGeneratedAttribute(a)),
    [programMeta]
  );
  const randomEntries = useMemo(() => {
    const map = template.randomValues || {};
    return Object.keys(map).map((uid) => ({ uid, prefix: map[uid] ?? "" }));
  }, [template.randomValues]);

  const autoGenerate = template.defaults?.autoGenerate !== false;
  const orgUnitSource =
    template.orgUnitSource === "SELECTED" ? "SELECTED" : "COLUMN";
  const [columnHint, setColumnHint] = useState(false);
  const clientUidMissingLink = useMemo(
    () =>
      template.patientIdentity?.type === "CLIENT_UID"
        ? sheetsMissingPatientIdLink(template)
        : [],
    [template]
  );

  const setOrgUnitSource = (source) => {
    if (source === orgUnitSource) return;
    if (source === "SELECTED") {
      const mapped = findOrgUnitMappings(template);
      if (mapped.length) {
        const ok = window.confirm(
          `${t("One or more columns are mapped to Org unit")} (${mapped
            .map((m) => `'${m.header}'`)
            .join(", ")}). ${t(
            "Set them to Ignore and select the org unit when uploading?"
          )}`
        );
        if (!ok) return;
      }
      const cleared = clearOrgUnitColumnMappings(template);
      onChange({
        ...cleared,
        orgUnitSource: "SELECTED",
        defaults: { ...(cleared.defaults || {}) },
      });
      setColumnHint(false);
      return;
    }
    const defaults = { ...(template.defaults || {}) };
    delete defaults.orgUnit;
    onChange({
      ...template,
      orgUnitSource: "COLUMN",
      defaults,
    });
    setColumnHint(true);
  };

  const applyDateFormats = (text) => {
    setDateFormatsText(text);
    const dateFormats = text
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    onChange({
      ...template,
      defaults: { ...(template.defaults || {}), dateFormats },
    });
  };

  const setAutoGenerate = (checked) => {
    onChange({
      ...template,
      defaults: { ...(template.defaults || {}), autoGenerate: checked },
    });
  };

  const setRandomEntries = (entries) => {
    const randomValues = {};
    entries.forEach((row) => {
      if (row.uid) randomValues[row.uid] = row.prefix ?? "";
    });
    onChange({ ...template, randomValues });
  };

  const save = () => {
    if (!String(template.name || "").trim()) {
      setLocalError(t("Template name is required"));
      return;
    }
    if (
      template.patientIdentity?.type === "ATTRIBUTE" &&
      !template.patientIdentity?.attribute
    ) {
      setLocalError(t("Choose the unique attribute for patient identity"));
      return;
    }
    const patientIdErrors = validatePatientIdForSettings(template);
    if (patientIdErrors.length) {
      setLocalError(t(patientIdErrors[0]));
      return;
    }
    const badRandom = randomEntries.find(
      (row) => row.uid && isGeneratedAttribute(
        (programMeta?.attributes || []).find((a) => a.id === row.uid)
      )
    );
    if (badRandom) {
      setLocalError(t("Random values cannot use auto-generated attributes"));
      return;
    }
    setLocalError("");
    onSave();
  };

  return (
    <div className="im-step">
      <h5 className="mb-3">{t("Settings & save template")}</h5>

      {(localError || apiError) && (
        <>
          {localError && <Alert variant="danger">{t(localError)}</Alert>}
          <ApiErrorAlert
            error={apiError?.error}
            details={apiError?.details}
            onClose={onClearError}
          />
        </>
      )}

      <Form.Group className="mb-3">
        <Form.Label>{t("Template name *")}</Form.Label>
        <Form.Control
          disabled={busy}
          value={template.name || ""}
          onChange={(e) => onChange({ ...template, name: e.target.value })}
        />
      </Form.Group>

      <Form.Group className="mb-3">
        <Form.Label>{t("Description")}</Form.Label>
        <Form.Control
          as="textarea"
          rows={2}
          disabled={busy}
          value={template.description || ""}
          onChange={(e) => onChange({ ...template, description: e.target.value })}
        />
      </Form.Group>

      <Form.Group className="mb-3">
        <Form.Label>{t("Patient identity")}</Form.Label>
        <Form.Check
          type="radio"
          name="patientIdentity"
          id="identity-client-uid"
          disabled={busy}
          label={t("Client UID")}
          checked={template.patientIdentity?.type === "CLIENT_UID"}
          onChange={() =>
            onChange({
              ...template,
              patientIdentity: { type: "CLIENT_UID" },
            })
          }
        />
        <Form.Check
          type="radio"
          name="patientIdentity"
          id="identity-attribute"
          disabled={busy}
          label={t("Unique attribute")}
          checked={template.patientIdentity?.type === "ATTRIBUTE"}
          onChange={() =>
            onChange({
              ...template,
              patientIdentity: {
                type: "ATTRIBUTE",
                attribute: template.patientIdentity?.attribute || "",
              },
            })
          }
        />
        <Form.Check
          type="radio"
          name="patientIdentity"
          id="identity-row-key"
          disabled={busy}
          label={t("Row key (file only)")}
          checked={
            !template.patientIdentity?.type ||
            template.patientIdentity?.type === "ROW_KEY"
          }
          onChange={() =>
            onChange({
              ...template,
              patientIdentity: { type: "ROW_KEY" },
            })
          }
        />
        <Form.Text muted className="d-block mt-1">
          {t(IDENTITY_HELP[template.patientIdentity?.type || "ROW_KEY"])}
        </Form.Text>
        {template.patientIdentity?.type === "CLIENT_UID" &&
          clientUidMissingLink.length > 0 && (
            <Alert variant="danger" className="mt-2 mb-0">
              {t("Client uid needs a Patient ID column holding the DHIS2 uid")}
              {clientUidMissingLink.length === 1
                ? ` (${t("missing on")} '${clientUidMissingLink[0].sheet}')`
                : ` (${t("missing on")} ${clientUidMissingLink.length} ${t("sheets")})`}
              . {t("Map it in the Columns step before saving.")}
            </Alert>
          )}
        {template.patientIdentity?.type === "ROW_KEY" && (
          <Alert variant="warning" className="mt-2 mb-0">
            {t("Re-uploading the same file will create duplicate patients.")}
          </Alert>
        )}
        {template.patientIdentity?.type === "ATTRIBUTE" && (
          <Select
            className="mt-2 im-settings-select"
            classNamePrefix="im-select"
            isDisabled={busy}
            isSearchable
            isClearable
            menuPortalTarget={typeof document !== "undefined" ? document.body : null}
            menuPosition="fixed"
            placeholder={t("Select attribute…")}
            options={uniqueAttrs.map((a) => ({
              value: a.id,
              label: `${attrDisplayName(a)}${a.unique ? ` (${t("unique")})` : ""}`,
            }))}
            value={
              uniqueAttrs
                .map((a) => ({
                  value: a.id,
                  label: `${attrDisplayName(a)}${a.unique ? ` (${t("unique")})` : ""}`,
                }))
                .find((o) => o.value === template.patientIdentity?.attribute) || null
            }
            onChange={(opt) =>
              onChange({
                ...template,
                patientIdentity: {
                  type: "ATTRIBUTE",
                  attribute: opt?.value || "",
                },
              })
            }
            styles={SELECT_MENU_PORTAL}
          />
        )}
      </Form.Group>

      <Form.Group className="mb-3">
        <Form.Label>{t("Org unit")} *</Form.Label>
        <Form.Check
          type="radio"
          name="orgUnitSource"
          id="org-source-selected"
          disabled={busy}
          label={t("Select the org unit when uploading")}
          checked={orgUnitSource === "SELECTED"}
          onChange={() => setOrgUnitSource("SELECTED")}
        />
        <Form.Check
          type="radio"
          name="orgUnitSource"
          id="org-source-column"
          disabled={busy}
          label={t("Take it from a column in the sheet")}
          checked={orgUnitSource === "COLUMN"}
          onChange={() => setOrgUnitSource("COLUMN")}
        />
        {orgUnitSource === "SELECTED" && (
          <div className="mt-2">
            <OrgUnitPicker
              programUid={template.programUid || programMeta?.id}
              value={template.defaults?.orgUnit || ""}
              disabled={busy}
              label={t("Default org unit (optional)")}
              placeholder={t("Pre-fill on dry run…")}
              onChange={(uid) => {
                const defaults = { ...(template.defaults || {}) };
                if (uid) defaults.orgUnit = uid;
                else delete defaults.orgUnit;
                onChange({ ...template, defaults });
              }}
            />
            <Form.Text muted className="d-block mt-1">
              {t("You can still change the org unit for each upload on the dry run step.")}
            </Form.Text>
          </div>
        )}
        {orgUnitSource === "COLUMN" && columnHint && (
          <Alert variant="info" className="mt-2 mb-0">
            {t("Map a column to Org unit in the Columns step.")}
          </Alert>
        )}
      </Form.Group>

      <Form.Group className="mb-3">
        <Form.Label>{t("Default event status")}</Form.Label>
        <Select
          className="im-settings-select"
          classNamePrefix="im-select"
          isDisabled={busy}
          isSearchable={false}
          menuPortalTarget={typeof document !== "undefined" ? document.body : null}
          menuPosition="fixed"
          options={[
            { value: "COMPLETED", label: "COMPLETED" },
            { value: "ACTIVE", label: "ACTIVE" },
          ]}
          value={{
            value: template.defaults?.eventStatus || "COMPLETED",
            label: template.defaults?.eventStatus || "COMPLETED",
          }}
          onChange={(opt) =>
            onChange({
              ...template,
              defaults: {
                ...(template.defaults || {}),
                eventStatus: opt?.value || "COMPLETED",
              },
            })
          }
          styles={SELECT_MENU_PORTAL}
        />
        <Form.Text muted>{t("Used when no Event status column is mapped.")}</Form.Text>
      </Form.Group>

      <Form.Group className="mb-3">
        <Form.Label>{t("Extra date formats (optional, one per line)")}</Form.Label>
        <Form.Control
          as="textarea"
          rows={3}
          disabled={busy}
          value={dateFormatsText}
          placeholder={"dd/MM/yyyy\nyyyy-MM-dd"}
          onChange={(e) => applyDateFormats(e.target.value)}
        />
      </Form.Group>

      <Form.Group className="mb-3">
        <Form.Check
          type="checkbox"
          id="auto-generate"
          disabled={busy || generatedAttrs.length === 0}
          checked={autoGenerate}
          onChange={(e) => setAutoGenerate(e.target.checked)}
          label={t("Auto-generate values for new patients")}
        />
        {generatedAttrs.length > 0 ? (
          <Form.Text muted className="d-block mt-1">
            {t(
              "New patients without a value in the file get a value generated by DHIS2 on import (not during the dry run):"
            )}{" "}
            {generatedAttrs.map(attrDisplayName).join(", ")}
            {generatedAttrs.some((a) => a.pattern)
              ? ` (${t("pattern")}: ${generatedAttrs
                  .filter((a) => a.pattern)
                  .map((a) => `${attrDisplayName(a)} → ${a.pattern}`)
                  .join("; ")})`
              : ""}
            . {t("Unchecked = values must come from the file.")}
          </Form.Text>
        ) : (
          <Form.Text muted className="d-block mt-1">
            {t("This program has no auto-generated attributes.")}
          </Form.Text>
        )}
      </Form.Group>

      <Form.Group className="mb-3">
        <Form.Label>{t("Random values (optional)")}</Form.Label>
        <Form.Text muted className="d-block mb-2">
          {t("New patients without a value get")} <code>prefix + 8 random characters</code>.{" "}
          {t("For CDIC use the QR code attribute with prefix")} <code>dureProg_</code>.
        </Form.Text>
        {randomEntries.map((row, index) => (
          <div className="im-random-row" key={`rand-${index}`}>
            <Select
              className="im-settings-select"
              classNamePrefix="im-select"
              isDisabled={busy}
              isSearchable
              isClearable
              menuPortalTarget={typeof document !== "undefined" ? document.body : null}
              menuPosition="fixed"
              placeholder={t("Select attribute…")}
              options={randomableAttrs.map((a) => ({
                value: a.id,
                label: attrDisplayName(a),
              }))}
              value={
                randomableAttrs
                  .map((a) => ({ value: a.id, label: attrDisplayName(a) }))
                  .find((o) => o.value === row.uid) || null
              }
              onChange={(opt) => {
                const next = [...randomEntries];
                next[index] = { ...next[index], uid: opt?.value || "" };
                setRandomEntries(next);
              }}
              styles={SELECT_MENU_PORTAL}
            />
            <Form.Control
              size="sm"
              disabled={busy}
              placeholder={t("Prefix")}
              value={row.prefix}
              onChange={(e) => {
                const next = [...randomEntries];
                next[index] = { ...next[index], prefix: e.target.value };
                setRandomEntries(next);
              }}
            />
            <Button
              size="sm"
              variant="outline-danger"
              disabled={busy}
              onClick={() => setRandomEntries(randomEntries.filter((_, i) => i !== index))}
            >
              {t("Remove")}
            </Button>
          </div>
        ))}
        <Button
          size="sm"
          variant="outline-secondary"
          disabled={busy || randomableAttrs.length === 0}
          onClick={() =>
            setRandomEntries([
              ...randomEntries,
              {
                uid: "",
                prefix: "dureProg_",
              },
            ])
          }
        >
          {t("Add random value")}
        </Button>
      </Form.Group>

      <div className="im-step__actions">
        <Button variant="outline-secondary" disabled={busy} onClick={onBack}>
          {t("Back")}
        </Button>
        <Button variant="outline-primary" disabled={busy} onClick={onValidateWithoutSaving}>
          {t("Validate without saving")}
        </Button>
        <Button
          className="nextbtn"
          disabled={busy || clientUidMissingLink.length > 0}
          onClick={save}
        >
          {isEditing ? t("Update template") : t("Save template")}
        </Button>
      </div>
    </div>
  );
};

export default StepSettings;
