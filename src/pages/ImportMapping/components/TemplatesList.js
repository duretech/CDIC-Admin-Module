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
  const [gotoInput, setGotoInput] = useState("1");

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
        setGotoInput("1");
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
    if (pageIndex > pageCount - 1) {
      const next = Math.max(0, pageCount - 1);
      setPageIndex(next);
      setGotoInput(String(next + 1));
    }
  }, [pageIndex, pageCount]);

  const goToPage = (index) => {
    const clamped = Math.max(0, Math.min(pageCount - 1, index));
    setPageIndex(clamped);
    setGotoInput(String(clamped + 1));
  };

  const handleDelete = (row) => {
    const templateName = row.name || t("this template");
    swal({
      title: t("Delete template?"),
      text: `${t("Do you want to delete the template")} "${templateName}"? ${t("This cannot be undone.")}`,
      icon: "warning",
      buttons: {
        cancel: t("Cancel"),
        confirm: {
          text: t("Delete"),
          value: true,
        },
      },
      dangerMode: true,
    }).then((ok) => {
      if (!ok) return;
      setLoading(true);
      deleteTemplate(row.key)
        .then(() => {
          setLoading(false);
          swal({
            title: t("Success"),
            text: `${t("Template")} "${templateName}" ${t("deleted successfully.")}`,
            icon: "success",
            button: t("OK"),
          });
          load();
        })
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
        <Button
          className="nextbtn im-btn-field"
          disabled={busy || loading || !programId}
          onClick={onNewImport}
        >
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
        <Button
          variant="outline-secondary"
          className="im-btn-field"
          disabled={busy || loading || !programId}
          onClick={load}
        >
          {t("Refresh")}
        </Button>
      </div>

      <ApiErrorAlert
        error={apiError?.error}
        details={apiError?.details}
        onClose={() => setApiError(null)}
      />

      <div className="table-linelist im-templates-linelist">
        {!loading && templates.length > 0 && (
          <div className="pagination">
            <button type="button" disabled={pageIndex <= 0} onClick={() => goToPage(0)}>
              {"<<"}
            </button>{" "}
            <button type="button" disabled={pageIndex <= 0} onClick={() => goToPage(pageIndex - 1)}>
              {"<"}
            </button>{" "}
            <button
              type="button"
              disabled={pageIndex >= pageCount - 1}
              onClick={() => goToPage(pageIndex + 1)}
            >
              {">"}
            </button>{" "}
            <button
              type="button"
              disabled={pageIndex >= pageCount - 1}
              onClick={() => goToPage(pageCount - 1)}
            >
              {">>"}
            </button>{" "}
            <span>
              {t("Page")} {pageIndex + 1} {t("of")} {pageCount}
            </span>
            <span>
              | {t("Go to page")}:{" "}
              <input
                type="number"
                min={1}
                max={pageCount}
                value={gotoInput}
                onChange={(e) => {
                  const raw = e.target.value.replace(/[^0-9]/g, "");
                  setGotoInput(raw);
                  if (raw) goToPage(Number(raw) - 1);
                }}
                onBlur={(e) => {
                  if (!e.target.value || e.target.value === "0") {
                    goToPage(0);
                  }
                }}
                style={{ width: "100px" }}
              />
            </span>{" "}
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                goToPage(0);
              }}
            >
              {PAGE_SIZES.map((size) => (
                <option key={size} value={size}>
                  {t("Show")} {size}
                </option>
              ))}
            </select>
          </div>
        )}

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
                    <td>
                      <div className="im-actions">
                        <Button
                          size="sm"
                          variant="outline-primary"
                          className="im-btn-field"
                          disabled={busy}
                          onClick={() => onEdit(row.key)}
                        >
                          {t("Edit")}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline-secondary"
                          className="im-btn-field"
                          disabled={busy}
                          onClick={() => onDuplicate(row.key)}
                        >
                          {t("Duplicate")}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline-danger"
                          className="im-btn-field"
                          disabled={busy}
                          onClick={() => handleDelete(row)}
                        >
                          {t("Delete")}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
            </tbody>
          </Table>
        </div>
      </div>
    </div>
  );
};

export default TemplatesList;
