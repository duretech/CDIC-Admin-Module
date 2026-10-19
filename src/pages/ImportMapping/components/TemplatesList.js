import React, { useEffect, useState } from "react";
import { Button, Table } from "react-bootstrap";
import swal from "sweetalert";
import { deleteTemplate, listTemplates, parseApiError } from "../importMappingApi";
import ApiErrorAlert from "./ApiErrorAlert";

const formatWhen = (value) => {
  if (!value) return "—";
  try {
    return new Date(value).toLocaleString();
  } catch (e) {
    return value;
  }
};

const TemplatesList = ({
  programId,
  programName,
  onNewImport,
  onEdit,
  onDuplicate,
  busy,
}) => {
  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(false);
  const [apiError, setApiError] = useState(null);

  const load = () => {
    if (!programId) {
      setTemplates([]);
      return;
    }
    setLoading(true);
    setApiError(null);
    listTemplates(programId)
      .then((rows) => setTemplates(rows))
      .catch((err) => setApiError(parseApiError(err)))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [programId]);

  const handleDelete = (row) => {
    swal({
      title: "Delete template?",
      text: `Delete "${row.name}"? This cannot be undone.`,
      icon: "warning",
      buttons: ["Cancel", "Delete"],
      dangerMode: true,
    }).then((ok) => {
      if (!ok) return;
      setLoading(true);
      deleteTemplate(row.key)
        .then(() => load())
        .catch((err) => {
          setApiError(parseApiError(err));
          setLoading(false);
        });
    });
  };

  return (
    <div className="im-panel">
      <div className="im-panel__header">
        <div>
          <h4 className="mb-1">Import templates</h4>
          <p className="text-muted mb-0">
            Save Excel layouts as templates, then validate and import into a tracker program.
          </p>
        </div>
        <Button className="nextbtn" disabled={busy || loading || !programId} onClick={onNewImport}>
          New import
        </Button>
      </div>

      <div className="im-toolbar">
        <div className="im-toolbar__field mb-0">
          <div className="form-label mb-1">Program</div>
          <div className="im-program-label">
            {programName || programId || "Program not available for this user"}
          </div>
        </div>
        <Button variant="outline-secondary" disabled={busy || loading || !programId} onClick={load}>
          Refresh
        </Button>
      </div>

      <ApiErrorAlert
        error={apiError?.error}
        details={apiError?.details}
        onClose={() => setApiError(null)}
      />

      <div className="table-responsive">
        <Table hover className="im-table mb-0">
          <thead>
            <tr>
              <th>Name</th>
              <th>Program</th>
              <th>Sheets</th>
              <th>Updated at</th>
              <th>Updated by</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={6} className="text-muted">
                  Loading templates…
                </td>
              </tr>
            )}
            {!loading && !programId && (
              <tr>
                <td colSpan={6} className="text-muted">
                  Program is not available for this user.
                </td>
              </tr>
            )}
            {!loading && programId && templates.length === 0 && (
              <tr>
                <td colSpan={6} className="text-muted">
                  No templates yet. Start a new import to create one.
                </td>
              </tr>
            )}
            {!loading &&
              templates.map((row) => (
                <tr key={row.key}>
                  <td>
                    <div className="fw-semibold">{row.name}</div>
                    {row.description && (
                      <div className="text-muted small">{row.description}</div>
                    )}
                  </td>
                  <td>{programName || row.programUid || "—"}</td>
                  <td>{row.sheetCount ?? "—"}</td>
                  <td>{formatWhen(row.updatedAt)}</td>
                  <td>{row.updatedBy || "—"}</td>
                  <td className="im-actions">
                    <Button
                      size="sm"
                      variant="outline-primary"
                      disabled={busy}
                      onClick={() => onEdit(row.key)}
                    >
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="outline-secondary"
                      disabled={busy}
                      onClick={() => onDuplicate(row.key)}
                    >
                      Duplicate
                    </Button>
                    <Button
                      size="sm"
                      variant="outline-danger"
                      disabled={busy}
                      onClick={() => handleDelete(row)}
                    >
                      Delete
                    </Button>
                  </td>
                </tr>
              ))}
          </tbody>
        </Table>
      </div>
    </div>
  );
};

export default TemplatesList;
