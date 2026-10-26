import React, { useEffect, useMemo, useState } from "react";
import { Button, Table } from "react-bootstrap";
import swal from "sweetalert";
import useCaseInsensitiveTranslation from "../../../hooks/useCaseInsensitiveTranslation";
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

const PAGE_SIZES = [10, 50, 100];

const TemplatesList = ({
  programId,
  programName,
  onNewImport,
  onEdit,
  onDuplicate,
  busy,
}) => {
  const { t } = useCaseInsensitiveTranslation();
  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(false);
  const [apiError, setApiError] = useState(null);
  const [pageIndex, setPageIndex] = useState(0);
  const [pageSize, setPageSize] = useState(10);

  const load = () => {
    if (!programId) {
      setTemplates([]);
      return;
    }
    setLoading(true);
    setApiError(null);
    listTemplates(programId)
      .then((rows) => {
        setTemplates(rows);
        setPageIndex(0);
      })
      .catch((err) => setApiError(parseApiError(err)))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [programId]);

  const pageCount = Math.max(1, Math.ceil(templates.length / pageSize) || 1);
  const pageRows = useMemo(() => {
    const start = pageIndex * pageSize;
    return templates.slice(start, start + pageSize);
  }, [templates, pageIndex, pageSize]);

  useEffect(() => {
    if (pageIndex > pageCount - 1) setPageIndex(Math.max(0, pageCount - 1));
  }, [pageIndex, pageCount]);

  const handleDelete = (row) => {
    swal({
      title: t("Delete template?"),
      text: `${t("Delete")} "${t(row.name)}"? ${t("This cannot be undone.")}`,
      icon: "warning",
      buttons: [t("Cancel"), t("Delete")],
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
          <h4 className="mb-1">{t("Import templates")}</h4>
          <p className="text-muted mb-0">
            {t("Save Excel layouts as templates, then validate and import into a tracker program.")}
          </p>
        </div>
        <Button className="nextbtn" disabled={busy || loading || !programId} onClick={onNewImport}>
          {t("New import")}
        </Button>
      </div>

      <div className="im-toolbar">
        <div className="im-toolbar__field mb-0">
          <div className="form-label mb-1">{t("Program")}</div>
          <div className="im-program-label">
            {programName || programId || t("Program not available for this user")}
          </div>
        </div>
        <Button variant="outline-secondary" disabled={busy || loading || !programId} onClick={load}>
          {t("Refresh")}
        </Button>
      </div>

      <ApiErrorAlert
        error={apiError?.error}
        details={apiError?.details}
        onClose={() => setApiError(null)}
      />

      <div className="im-table-scroll">
        <Table hover className="im-table mb-0">
          <thead>
            <tr>
              <th>{t("Name")}</th>
              <th>{t("Program")}</th>
              <th>{t("Sheets")}</th>
              <th>{t("Updated at")}</th>
              <th>{t("Updated by")}</th>
              <th>{t("Actions")}</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={6} className="text-muted">
                  {t("Loading templates…")}
                </td>
              </tr>
            )}
            {!loading && !programId && (
              <tr>
                <td colSpan={6} className="text-muted">
                  {t("Program is not available for this user.")}
                </td>
              </tr>
            )}
            {!loading && programId && templates.length === 0 && (
              <tr>
                <td colSpan={6} className="text-muted">
                  {t("No templates yet. Start a new import to create one.")}
                </td>
              </tr>
            )}
            {!loading &&
              pageRows.map((row) => (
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
                      {t("Edit")}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline-secondary"
                      disabled={busy}
                      onClick={() => onDuplicate(row.key)}
                    >
                      {t("Duplicate")}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline-danger"
                      disabled={busy}
                      onClick={() => handleDelete(row)}
                    >
                      {t("Delete")}
                    </Button>
                  </td>
                </tr>
              ))}
          </tbody>
        </Table>
      </div>

      {!loading && templates.length > 0 && (
        <div className="im-pagination">
          <Button
            size="sm"
            variant="outline-secondary"
            disabled={pageIndex <= 0}
            onClick={() => setPageIndex((p) => Math.max(0, p - 1))}
          >
            {t("Previous")}
          </Button>
          <span>
            {t("Page")} {pageIndex + 1} {t("of")} {pageCount} ({templates.length}{" "}
            {t("templates")})
          </span>
          <Button
            size="sm"
            variant="outline-secondary"
            disabled={pageIndex >= pageCount - 1}
            onClick={() => setPageIndex((p) => Math.min(pageCount - 1, p + 1))}
          >
            {t("Next")}
          </Button>
          <select
            className="form-select form-select-sm"
            style={{ width: "auto" }}
            value={pageSize}
            onChange={(e) => {
              setPageSize(Number(e.target.value));
              setPageIndex(0);
            }}
            aria-label={t("Rows per page")}
          >
            {PAGE_SIZES.map((size) => (
              <option key={size} value={size}>
                {t("Show")} {size}
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  );
};

export default TemplatesList;
