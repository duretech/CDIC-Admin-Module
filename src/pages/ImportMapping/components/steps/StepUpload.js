import React, { useRef, useState } from "react";
import { Alert, Button, Form } from "react-bootstrap";
import ApiErrorAlert from "../ApiErrorAlert";

const StepUpload = ({
  programId,
  programName,
  fileName,
  matchingTemplates,
  alignWarnings,
  busy,
  apiError,
  onClearError,
  onSubmitFile,
  onUseTemplate,
  onMapManually,
  editingTemplateName,
}) => {
  const inputRef = useRef(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [localName, setLocalName] = useState(fileName || "");
  const [pickedMatch, setPickedMatch] = useState("");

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

  return (
    <div className="im-step">
      <h5 className="mb-3">Upload file</h5>
      {editingTemplateName && (
        <Alert variant="info">
          Editing template <strong>{editingTemplateName}</strong>. Upload a file with the same
          layout to continue mapping.
        </Alert>
      )}
      <Form.Group className="mb-3">
        <Form.Label>Program</Form.Label>
        <div className="im-program-label">
          {programName || programId || "Program not available for this user"}
        </div>
      </Form.Group>

      <Form.Group className="mb-3">
        <Form.Label>Excel file *</Form.Label>
        <div className="im-file-row">
          <Form.Control
            ref={inputRef}
            type="file"
            accept=".xls,.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
            disabled={busy}
            onChange={onFile}
          />
          {localName && (
            <Button variant="outline-secondary" size="sm" disabled={busy} onClick={clearFile}>
              Clear
            </Button>
          )}
        </div>
        {localName && <small className="text-muted">Selected: {localName}</small>}
      </Form.Group>

      <ApiErrorAlert
        error={apiError?.error}
        details={apiError?.details}
        onClose={onClearError}
      />

      {alignWarnings?.length > 0 && (
        <Alert variant="warning">
          <div className="fw-semibold mb-1">Template / file differences</div>
          <ul className="mb-0">
            {alignWarnings.map((w, i) => (
              <li key={`${w}-${i}`}>{w}</li>
            ))}
          </ul>
        </Alert>
      )}

      {matchingTemplates?.length > 0 && (
        <Alert variant="success" className="im-match-box">
          <div className="fw-semibold mb-2">This file matches a saved template</div>
          {matchingTemplates.length === 1 ? (
            <p className="mb-2">
              Matched template: <strong>{matchingTemplates[0].name}</strong>
            </p>
          ) : (
            <Form.Group className="mb-2">
              <Form.Label>Choose template</Form.Label>
              <Form.Select
                value={pickedMatch || matchingTemplates[0].key}
                onChange={(e) => setPickedMatch(e.target.value)}
                disabled={busy}
              >
                {matchingTemplates.map((t) => (
                  <option key={t.key} value={t.key}>
                    {t.name}
                  </option>
                ))}
              </Form.Select>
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
              Use template
            </Button>
            <Button variant="outline-secondary" disabled={busy} onClick={onMapManually}>
              Map manually
            </Button>
          </div>
        </Alert>
      )}

      <div className="im-step__actions">
        <Button
          className="nextbtn"
          disabled={busy || !programId || !selectedFile}
          onClick={() => onSubmitFile(selectedFile)}
        >
          Continue
        </Button>
      </div>
    </div>
  );
};

export default StepUpload;
