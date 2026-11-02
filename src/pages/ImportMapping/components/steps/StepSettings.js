import React, { useMemo, useState } from "react";
import { Alert, Button, Form } from "react-bootstrap";
import Select from "react-select";
import swal from "sweetalert";
import useCaseInsensitiveTranslation from "../../../../hooks/useCaseInsensitiveTranslation";
import {
  attrDisplayName,
  clearOrgUnitColumnMappings,
  findOrgUnitMappings,
  focusFirstValidationIssue,
  generatedAttributes,
  validatePatientIdForSettings,
} from "../../importMappingUtils";
import { listTemplates } from "../../importMappingApi";
import { selectMenuProps } from "../../selectMenuProps";
import ApiErrorAlert from "../ApiErrorAlert";
import OrgUnitPicker from "../OrgUnitPicker";

const IDENTITY_HELP = {
  ATTRIBUTE:
    "Find existing patients by a unique attribute. The Patient ID column's value is that attribute's value.",
  ROW_KEY:
    "The Patient ID only links rows within this file; every upload creates new patients.",
};

const StepSettings = ({
  template,
  programMeta,
  isEditing,
  templateKey,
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
  const [columnHint, setColumnHint] = useState(false);

  const uniqueAttrs = [...(programMeta?.attributes || [])].sort((a, b) => {
    if (a.unique === b.unique) {
      return (a.formName || a.name || "").localeCompare(b.formName || b.name || "");
    }
    return a.unique ? -1 : 1;
  });

  const generatedAttrs = useMemo(() => generatedAttributes(programMeta), [programMeta]);

  const autoGenerate = template.defaults?.autoGenerate !== false;
  const orgUnitSource =
    template.orgUnitSource === "SELECTED" ? "SELECTED" : "COLUMN";

  const identityType =
    template.patientIdentity?.type === "ATTRIBUTE" ? "ATTRIBUTE" : "ROW_KEY";

  const applySelectedOrgUnitSource = () => {
    const cleared = clearOrgUnitColumnMappings(template);
    onChange({
      ...cleared,
      orgUnitSource: "SELECTED",
      defaults: { ...(cleared.defaults || {}) },
    });
    setColumnHint(false);
    setLocalError("");
  };

  const setOrgUnitSource = (source) => {
    if (source === orgUnitSource) return;
    if (source === "SELECTED") {
      const mapped = findOrgUnitMappings(template);
      if (mapped.length) {
        swal({
          title: t("Org Unit is already mapped"),
          text: t(
            "Org Unit is already mapped. Do you want to ignore these columns and select an Org Unit during upload?"
          ),
          icon: "warning",
          buttons: {
            cancel: t("Cancel"),
            confirm: {
              text: t("Yes, ignore columns"),
              value: true,
            },
          },
          dangerMode: true,
        }).then((ok) => {
          if (ok) applySelectedOrgUnitSource();
        });
        return;
      }
      applySelectedOrgUnitSource();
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
    setLocalError("");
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

  const save = async () => {
    const name = String(template.name || "").trim();
    if (!name) {
      setLocalError(t("Template name is required"));
      focusFirstValidationIssue();
      return;
    }
    if (identityType === "ATTRIBUTE" && !template.patientIdentity?.attribute) {
      setLocalError(t("Choose the unique attribute for patient identity"));
      focusFirstValidationIssue();
      return;
    }
    const patientIdErrors = validatePatientIdForSettings(template);
    if (patientIdErrors.length) {
      setLocalError(t(patientIdErrors[0]));
      focusFirstValidationIssue();
      return;
    }
    if (orgUnitSource === "COLUMN" && findOrgUnitMappings(template).length === 0) {
      setLocalError(t("Map a column to Org unit in the Columns step."));
      setColumnHint(true);
      focusFirstValidationIssue();
      return;
    }

    try {
      const programUid = template.programUid || programMeta?.id;
      const existing = await listTemplates(programUid);
      const duplicate = (existing || []).find(
        (row) =>
          String(row.name || "").trim().toLowerCase() === name.toLowerCase() &&
          (!isEditing || row.key !== templateKey)
      );
      if (duplicate) {
        setLocalError(t("A template with this name already exists. Choose a different name."));
        focusFirstValidationIssue();
        return;
      }
    } catch (e) {
      // If listing fails, still allow save; server may enforce uniqueness.
    }

    setLocalError("");
    onSave();
  };

  return (
    <div className="im-step">
      <h5 className="mb-3">{t("Settings & save template")}</h5>

      {(localError || apiError) && (
        <>
          {localError && (
            <Alert variant="danger" data-im-invalid>
              {t(localError)}
            </Alert>
          )}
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
          className={localError && !String(template.name || "").trim() ? "is-invalid" : ""}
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
          id="identity-attribute"
          disabled={busy}
          label={t("Unique attribute")}
          checked={identityType === "ATTRIBUTE"}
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
          checked={identityType === "ROW_KEY"}
          onChange={() =>
            onChange({
              ...template,
              patientIdentity: { type: "ROW_KEY" },
            })
          }
        />
        <Form.Text muted className="d-block mt-1">
          {t(IDENTITY_HELP[identityType])}
        </Form.Text>
        {identityType === "ROW_KEY" && (
          <Alert variant="warning" className="mt-2 mb-0">
            {t("Re-uploading the same file will create duplicate patients.")}
          </Alert>
        )}
        {identityType === "ATTRIBUTE" && (
          <Select
            className="mt-2 im-settings-select"
            classNamePrefix="im-select"
            isDisabled={busy}
            isSearchable
            isClearable
            placeholder={t("Select attribute…")}
            options={uniqueAttrs.map((a) => ({
              value: a.id,
              label: `${t(attrDisplayName(a))}${a.unique ? ` (${t("unique")})` : ""}`,
            }))}
            value={
              uniqueAttrs
                .map((a) => ({
                  value: a.id,
                  label: `${t(attrDisplayName(a))}${a.unique ? ` (${t("unique")})` : ""}`,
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
            {...selectMenuProps}
          />
        )}
      </Form.Group>

      <Form.Group className="mb-3">
        <Form.Label>{t("Org unit")} *</Form.Label>
        <Form.Check
          type="radio"
          name="orgUnitSource"
          id="org-source-column"
          disabled={busy}
          label={t("Take it from a column in the sheet")}
          checked={orgUnitSource === "COLUMN"}
          onChange={() => setOrgUnitSource("COLUMN")}
        />
        <Form.Check
          type="radio"
          name="orgUnitSource"
          id="org-source-selected"
          disabled={busy}
          label={t("Select the org unit when uploading")}
          checked={orgUnitSource === "SELECTED"}
          onChange={() => setOrgUnitSource("SELECTED")}
        />
        {orgUnitSource === "COLUMN" && (
          <Alert variant={columnHint ? "info" : "secondary"} className="mt-2 mb-0">
            {t("Map a column to Org unit in the Columns step.")}
            {findOrgUnitMappings(template).length > 0 && (
              <div className="mt-1 small">
                {t("Currently mapped")}:{" "}
                {findOrgUnitMappings(template)
                  .map((m) => `'${t(m.header)}' (${t(m.sheet)})`)
                  .join(", ")}
              </div>
            )}
          </Alert>
        )}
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
            {generatedAttrs.map((a) => t(attrDisplayName(a))).join(", ")}
            {generatedAttrs.some((a) => a.pattern)
              ? ` (${t("pattern")}: ${generatedAttrs
                  .filter((a) => a.pattern)
                  .map((a) => `${t(attrDisplayName(a))} → ${t(a.pattern)}`)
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

      <div className="im-step__actions">
        <Button variant="outline-secondary" disabled={busy} onClick={onBack}>
          {t("Back")}
        </Button>
        <Button variant="outline-primary" disabled={busy} onClick={onValidateWithoutSaving}>
          {t("Validate without saving")}
        </Button>
        <Button className="nextbtn" disabled={busy} onClick={save}>
          {isEditing ? t("Update template") : t("Save template")}
        </Button>
      </div>
    </div>
  );
};

export default StepSettings;
