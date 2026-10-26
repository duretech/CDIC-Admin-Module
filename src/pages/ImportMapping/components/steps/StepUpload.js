import React, { useEffect, useRef, useState } from "react";
import { Alert, Button, Form } from "react-bootstrap";
import Select from "react-select";
import useCaseInsensitiveTranslation from "../../../../hooks/useCaseInsensitiveTranslation";
import { selectMenuProps } from "../../selectMenuProps";
import ApiErrorAlert from "../ApiErrorAlert";

const StepUpload = ({
  programId,
  programName,
  fileName,
  fileId,
  matchingTemplates,
  alignWarnings,
  busy,
  apiError,
  onClearError,
  onSubmitFile,
  onContinueExisting,
  onUseTemplate,
  onMapManually,
  editingTemplateName,
}) => {
  const { t } = useCaseInsensitiveTranslation();
  const inputRef = useRef(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [localName, setLocalName] = useState(fileName || "");
  const [pickedMatch, setPickedMatch] = useState("");

  useEffect(() => {
    if (fileName) setLocalName(fileName);
  }, [fileName]);

  const onFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedFile(file);
    setLocalName(file.name);
  };

  const clearFile = () => {
    setSelectedFile(null);
    setLocalName("");
    if (inputRef.current) inputRef.current.value = "";
  };

  const canContinue = Boolean(programId && (selectedFile || (fileId && localName)));

  const handleContinue = () => {
    if (selectedFile) onSubmitFile(selectedFile);
    else if (fileId && onContinueExisting) onContinueExisting();
  };

  return (
    <div className="im-step">
      <h5 className="mb-3">{t("Upload file")}</h5>
      {editingTemplateName && (
        <Alert variant="info">
          {t("Editing template")} <strong>{editingTemplateName}</strong>.{" "}
          {t("Upload a file with the same layout to continue mapping.")}
        </Alert>
      )}
      <Form.Group className="mb-3">
        <Form.Label>{t("Program")}</Form.Label>
        <div className="im-program-label">
          {programName || programId || t("Program not available for this user")}
        </div>
      </Form.Group>

      <Form.Group className="mb-3">
        <Form.Label>{t("Excel file *")}</Form.Label>
        <div className="im-file-row">
          <Form.Control
            ref={inputRef}
            type="file"
            accept=".xls,.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
            disabled={busy}
            onChange={onFile}
          />
          {(localName || selectedFile) && (
            <Button variant="outline-secondary" disabled={busy} onClick={clearFile}>
              {t("Clear")}
            </Button>
          )}
        </div>
        {localName && (
          <small className="text-muted d-block mt-1">
            {t("Selected")}: {localName}
          </small>
        )}
      </Form.Group>

      <ApiErrorAlert
        error={apiError?.error}
        details={apiError?.details}
        onClose={onClearError}
      />

      {alignWarnings?.length > 0 && (
        <Alert variant="warning">
          <div className="fw-semibold mb-1">{t("Template / file differences")}</div>
          <ul className="mb-0">
            {alignWarnings.map((w, i) => (
              <li key={`${w}-${i}`}>{w}</li>
            ))}
          </ul>
        </Alert>
      )}

      {matchingTemplates?.length > 0 && (
        <Alert variant="success" className="im-match-box">
          <div className="fw-semibold mb-2">{t("This file matches a saved template")}</div>
          {matchingTemplates.length === 1 ? (
            <p className="mb-2">
              {t("Matched template:")} <strong>{matchingTemplates[0].name}</strong>
            </p>
          ) : (
            <Form.Group className="mb-2">
              <Form.Label>{t("Choose template")}</Form.Label>
              <Select
                classNamePrefix="im-select"
                isDisabled={busy}
                isSearchable
                options={matchingTemplates.map((tpl) => ({
                  value: tpl.key,
                  label: tpl.name,
                }))}
                value={
                  matchingTemplates
                    .map((tpl) => ({ value: tpl.key, label: tpl.name }))
                    .find((o) => o.value === (pickedMatch || matchingTemplates[0].key)) || null
                }
                onChange={(opt) => setPickedMatch(opt?.value || "")}
                {...selectMenuProps}
              />
            </Form.Group>
          )}
          <div className="d-flex gap-2 flex-wrap">
            <Button
              className="nextbtn"
              disabled={busy}
              onClick={() =>
                onUseTemplate(pickedMatch || matchingTemplates[0].key)
              }
            >
              {t("Use template")}
            </Button>
            <Button variant="outline-secondary" disabled={busy} onClick={onMapManually}>
              {t("Map manually")}
            </Button>
          </div>
        </Alert>
      )}

      <div className="im-step__actions">
        <Button
          className="nextbtn"
          disabled={busy || !canContinue}
          onClick={handleContinue}
        >
          {t("Continue")}
        </Button>
      </div>
    </div>
  );
};

export default StepUpload;
