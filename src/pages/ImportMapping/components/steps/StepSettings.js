import React, { useMemo, useState } from "react";
import { Alert, Button, Form } from "react-bootstrap";
import {
  attrDisplayName,
  generatedAttributes,
  isGeneratedAttribute,
} from "../../importMappingUtils";
import ApiErrorAlert from "../ApiErrorAlert";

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
      setLocalError("Template name is required");
      return;
    }
    if (
      template.patientIdentity?.type === "ATTRIBUTE" &&
      !template.patientIdentity?.attribute
    ) {
      setLocalError("Choose the unique attribute for patient identity");
      return;
    }
    const badRandom = randomEntries.find(
      (row) => row.uid && isGeneratedAttribute(
        (programMeta?.attributes || []).find((a) => a.id === row.uid)
      )
    );
    if (badRandom) {
      setLocalError("Random values cannot use auto-generated attributes");
      return;
    }
    setLocalError("");
    onSave();
  };

  return (
    <div className="im-step">
      <h5 className="mb-3">Settings &amp; save template</h5>

      {(localError || apiError) && (
        <>
          {localError && <Alert variant="danger">{localError}</Alert>}
          <ApiErrorAlert
            error={apiError?.error}
            details={apiError?.details}
            onClose={onClearError}
          />
        </>
      )}

      <Form.Group className="mb-3">
        <Form.Label>Template name *</Form.Label>
        <Form.Control
          disabled={busy}
          value={template.name || ""}
          onChange={(e) => onChange({ ...template, name: e.target.value })}
        />
      </Form.Group>

      <Form.Group className="mb-3">
        <Form.Label>Description</Form.Label>
        <Form.Control
          as="textarea"
          rows={2}
          disabled={busy}
          value={template.description || ""}
          onChange={(e) => onChange({ ...template, description: e.target.value })}
        />
      </Form.Group>

      <Form.Group className="mb-3">
        <Form.Label>Patient identity</Form.Label>
        <Form.Check
          type="radio"
          name="patientIdentity"
          id="identity-client-uid"
          disabled={busy}
          label="Client UID"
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
          label="Unique attribute"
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
          label="Row key (file only)"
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
          {IDENTITY_HELP[template.patientIdentity?.type || "ROW_KEY"]}
        </Form.Text>
        {template.patientIdentity?.type === "ROW_KEY" && (
          <Alert variant="warning" className="mt-2 mb-0">
            Re-uploading the same file will create duplicate patients.
          </Alert>
        )}
        {template.patientIdentity?.type === "ATTRIBUTE" && (
          <Form.Select
            className="mt-2"
            disabled={busy}
            value={template.patientIdentity?.attribute || ""}
            onChange={(e) =>
              onChange({
                ...template,
                patientIdentity: {
                  type: "ATTRIBUTE",
                  attribute: e.target.value,
                },
              })
            }
          >
            <option value="">Select attribute</option>
            {uniqueAttrs.map((a) => (
              <option key={a.id} value={a.id}>
                {attrDisplayName(a)}
                {a.unique ? " (unique)" : ""}
              </option>
            ))}
          </Form.Select>
        )}
      </Form.Group>

      <Form.Group className="mb-3">
        <Form.Label>Default event status</Form.Label>
        <Form.Select
          disabled={busy}
          value={template.defaults?.eventStatus || "COMPLETED"}
          onChange={(e) =>
            onChange({
              ...template,
              defaults: {
                ...(template.defaults || {}),
                eventStatus: e.target.value,
              },
            })
          }
        >
          <option value="COMPLETED">COMPLETED</option>
          <option value="ACTIVE">ACTIVE</option>
        </Form.Select>
        <Form.Text muted>Used when no Event status column is mapped.</Form.Text>
      </Form.Group>

      <Form.Group className="mb-3">
        <Form.Label>Extra date formats (optional, one per line)</Form.Label>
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
          label="Auto-generate values for new patients"
        />
        {generatedAttrs.length > 0 ? (
          <Form.Text muted className="d-block mt-1">
            New patients without a value in the file get a value generated by DHIS2 on import (not
            during the dry run):{" "}
            <strong>{generatedAttrs.map(attrDisplayName).join(", ")}</strong>
            {generatedAttrs.some((a) => a.pattern) ? (
              <>
                {" "}
                (pattern:{" "}
                {generatedAttrs
                  .filter((a) => a.pattern)
                  .map((a) => `${attrDisplayName(a)} → ${a.pattern}`)
                  .join("; ")}
                )
              </>
            ) : null}
            . Unchecked = values must come from the file.
          </Form.Text>
        ) : (
          <Form.Text muted className="d-block mt-1">
            This program has no auto-generated attributes.
          </Form.Text>
        )}
      </Form.Group>

      <Form.Group className="mb-3">
        <Form.Label>Random values (optional)</Form.Label>
        <Form.Text muted className="d-block mb-2">
          New patients without a value get <code>prefix + 8 random characters</code>. For CDIC use
          the QR code attribute with prefix <code>dureProg_</code>.
        </Form.Text>
        {randomEntries.map((row, index) => (
          <div className="im-random-row" key={`rand-${index}`}>
            <Form.Select
              size="sm"
              disabled={busy}
              value={row.uid}
              onChange={(e) => {
                const next = [...randomEntries];
                next[index] = { ...next[index], uid: e.target.value };
                setRandomEntries(next);
              }}
            >
              <option value="">Select attribute</option>
              {randomableAttrs.map((a) => (
                <option key={a.id} value={a.id}>
                  {attrDisplayName(a)}
                </option>
              ))}
            </Form.Select>
            <Form.Control
              size="sm"
              disabled={busy}
              placeholder="Prefix"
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
              Remove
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
          Add random value
        </Button>
      </Form.Group>

      <div className="im-step__actions">
        <Button variant="outline-secondary" disabled={busy} onClick={onBack}>
          Back
        </Button>
        <Button variant="outline-primary" disabled={busy} onClick={onValidateWithoutSaving}>
          Validate without saving
        </Button>
        <Button className="nextbtn" disabled={busy} onClick={save}>
          {isEditing ? "Update template" : "Save template"}
        </Button>
      </div>
    </div>
  );
};

export default StepSettings;
