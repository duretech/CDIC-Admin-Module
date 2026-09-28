import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Breadcrumb, Container } from "react-bootstrap";
//import { useTranslation } from "react-i18next";
import Select from "react-select";
import html2canvas from "html2canvas";
import swal from "sweetalert";
import useCaseInsensitiveTranslation from "../../hooks/useCaseInsensitiveTranslation";
import API from "../../services";
import "./ErrorAnalytics.css";

const PAGE_SIZE_OPTIONS = [10, 50, 100];
const AREA_COLORS = ["#1e3a5f", "#2f5f98", "#4f86c6", "#7aa7d4", "#b8cfe6"];
const FIELD_BAR_COLORS = [
  "#7eb8e0",
  "#5a9fd4",
  "#1e3a5f",
  "#6ba3d0",
  "#4f86c6",
  "#8fc4e8",
  "#3d6fa8",
  "#9aabb8",
  "#2f5f98",
  "#b8cfe6",
];

const selectStyles = {
  control: (base) => ({
    ...base,
    minHeight: 38,
    height: 38,
    borderColor: "#d5dde8",
    boxShadow: "none",
    fontSize: 13,
    "&:hover": { borderColor: "#d5dde8" },
  }),
  valueContainer: (base) => ({ ...base, padding: "0 10px" }),
  indicatorsContainer: (base) => ({ ...base, height: 38 }),
  menu: (base) => ({ ...base, zIndex: 20, fontSize: 13 }),
};

const getUserData = () => {
  try {
    return JSON.parse(sessionStorage.getItem("userData")) || {};
  } catch {
    return {};
  }
};

const buildQuery = (params) => {
  const searchParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      searchParams.append(key, value);
    }
  });
  const qs = searchParams.toString();
  return qs ? `?${qs}` : "";
};

const polarToCartesian = (cx, cy, radius, angleInDegrees) => {
  const angleInRadians = ((angleInDegrees - 90) * Math.PI) / 180;
  return {
    x: cx + radius * Math.cos(angleInRadians),
    y: cy + radius * Math.sin(angleInRadians),
  };
};

const describeArc = (cx, cy, outerR, innerR, startAngle, endAngle) => {
  const sweep = endAngle - startAngle;
  if (sweep <= 0) return "";
  // Full circle special-case
  if (sweep >= 359.99) {
    return [
      `M ${cx} ${cy - outerR}`,
      `A ${outerR} ${outerR} 0 1 1 ${cx} ${cy + outerR}`,
      `A ${outerR} ${outerR} 0 1 1 ${cx} ${cy - outerR}`,
      `M ${cx} ${cy - innerR}`,
      `A ${innerR} ${innerR} 0 1 0 ${cx} ${cy + innerR}`,
      `A ${innerR} ${innerR} 0 1 0 ${cx} ${cy - innerR}`,
      "Z",
    ].join(" ");
  }

  const startOuter = polarToCartesian(cx, cy, outerR, endAngle);
  const endOuter = polarToCartesian(cx, cy, outerR, startAngle);
  const startInner = polarToCartesian(cx, cy, innerR, endAngle);
  const endInner = polarToCartesian(cx, cy, innerR, startAngle);
  const largeArcFlag = sweep > 180 ? 1 : 0;

  return [
    `M ${endOuter.x} ${endOuter.y}`,
    `A ${outerR} ${outerR} 0 ${largeArcFlag} 1 ${startOuter.x} ${startOuter.y}`,
    `L ${startInner.x} ${startInner.y}`,
    `A ${innerR} ${innerR} 0 ${largeArcFlag} 0 ${endInner.x} ${endInner.y}`,
    "Z",
  ].join(" ");
};

const AreaDonut = ({ items, selectedKey, centerValue, centerLabel, onSelect }) => {
  const { t } = useCaseInsensitiveTranslation();
  const total = items.reduce((sum, item) => sum + (Number(item.count) || 0), 0) || 1;
  let cursor = 0;
  const segments = items.map((item, index) => {
    const value = Number(item.count) || 0;
    const sweep = (value / total) * 360;
    const startAngle = cursor;
    const endAngle = cursor + sweep;
    cursor = endAngle;
    return {
      ...item,
      color: AREA_COLORS[index % AREA_COLORS.length],
      startAngle,
      endAngle,
      pct: Math.round((value / total) * 100),
    };
  });

  return (
    <div className="ea-donut-layout">
      <div className="ea-donut-wrap">
        <svg viewBox="0 0 160 160" width="160" height="160" className="ea-donut-svg">
          {segments.map((segment) => (
            <path
              key={segment.key}
              d={describeArc(80, 80, 74, 48, segment.startAngle, segment.endAngle)}
              fill={segment.color}
              className={`ea-donut-segment${
                selectedKey === segment.key ? " active" : ""
              }${selectedKey && selectedKey !== segment.key ? " dimmed" : ""}`}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onSelect(segment.key);
              }}
            >
              <title>{`${t(segment.key)}: ${segment.count} (${segment.pct}%)`}</title>
            </path>
          ))}
        </svg>
        <div className="ea-donut-center">
          <div className="ea-donut-value">{centerValue}</div>
          <div className="ea-donut-label">{centerLabel}</div>
        </div>
      </div>
      <div className="ea-donut-legend">
        {segments.map((item) => (
          <button
            type="button"
            key={item.key}
            className={`ea-donut-legend-item${
              selectedKey === item.key ? " active" : ""
            }`}
            onClick={() => onSelect(item.key)}
          >
            <span className="ea-donut-swatch" style={{ background: item.color }} />
            <span className="ea-donut-legend-name">{t(item?.key?.trim())}</span>
            <span className="ea-donut-legend-pct">{item.pct}%</span>
          </button>
        ))}
      </div>
    </div>
  );
};

const BarList = ({ items, getTitle, getSub, emptyText, colored = false }) => {
  const max = Math.max(...items.map((item) => Number(item.count) || 0), 1);

  if (!items.length) {
    return <div className="ea-empty">{emptyText}</div>;
  }

  return (
    <div className={`ea-bar-list${colored ? " ea-bar-list-fields" : ""}`}>
      {items.map((item, index) => {
        const count = Number(item.count) || 0;
        const width = `${Math.max((count / max) * 100, 6)}%`;
        const fillColor = colored
          ? FIELD_BAR_COLORS[index % FIELD_BAR_COLORS.length]
          : undefined;
        return (
          <div className="ea-bar-row" key={`${getTitle(item)}-${index}`}>
            <div className="ea-bar-meta">
              <div className="ea-bar-title" title={getTitle(item)}>
                {getTitle(item)}
              </div>
              {getSub ? (
                <div className="ea-bar-sub" title={getSub(item)}>
                  {getSub(item)}
                </div>
              ) : null}
            </div>
            <div className="ea-bar-track">
              <div
                className="ea-bar-fill"
                style={{
                  width,
                  ...(fillColor ? { background: fillColor } : null),
                }}
              />
            </div>
            <div className="ea-bar-count">{count}</div>
          </div>
        );
      })}
    </div>
  );
};

const ErrorAnalytics = () => {
  const { t } = useCaseInsensitiveTranslation();
  const userData = useMemo(() => getUserData(), []);
  const programUid = userData.programuid;
  const defaultOrgUnits = useMemo(
    () => userData.organisationUnits || [],
    [userData]
  );
  const defaultOrgId = userData.orguid || defaultOrgUnits[0]?.id || "";

  const [orgUnit, setOrgUnit] = useState(defaultOrgId);
  const [uploadId, setUploadId] = useState("");
  const [uploadSelectValue, setUploadSelectValue] = useState("");
  const [uploadedBy, setUploadedBy] = useState("");
  const [search, setSearch] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [sheetArea, setSheetArea] = useState("");
  const [page, setPage] = useState(1);
  const [pageInput, setPageInput] = useState("1");
  const [pageSize, setPageSize] = useState(10);
  const [exporting, setExporting] = useState(false);

  const [orgOptions, setOrgOptions] = useState(defaultOrgUnits);
  const [uploads, setUploads] = useState([]);
  const [uploaders, setUploaders] = useState([]);

  const [summary, setSummary] = useState({
    errorsInScope: 0,
    patientsAffected: 0,
    rowsRejected: 0,
    uploadErrorRate: 0,
  });
  const [topFields, setTopFields] = useState([]);
  const [topFieldsTotal, setTopFieldsTotal] = useState(0);
  const [byArea, setByArea] = useState([]);
  const [errorTypes, setErrorTypes] = useState([]);
  const [log, setLog] = useState({ items: [], total: 0, page: 1, pageSize: 10 });
  const [loading, setLoading] = useState(false);

  const sharedFilters = useMemo(
    () => ({
      programUid,
      orgUnit: orgUnit || undefined,
      uploadId: uploadId || undefined,
      uploadedBy: uploadedBy || undefined,
      search: search || undefined,
      sheetArea: sheetArea || undefined,
    }),
    [programUid, orgUnit, uploadId, uploadedBy, search, sheetArea]
  );

  // Keep the area chart unfiltered so users can switch segments
  const filtersWithoutArea = useMemo(() => {
    const { sheetArea: _ignored, ...rest } = sharedFilters;
    return rest;
  }, [sharedFilters]);

  const isFilterApplied = Boolean(
    uploadId ||
      uploadSelectValue === "__last30__" ||
      uploadedBy ||
      search ||
      searchInput ||
      sheetArea ||
      (orgUnit && orgUnit !== defaultOrgId)
  );

  const selectedOrgName = useMemo(() => {
    const match = orgOptions.find((org) => org.id === orgUnit);
    return match?.displayName || match?.name || t("All facilities");
  }, [orgOptions, orgUnit, t]);

  const uploadOptions = useMemo(() => {
    const allLabel = `${t("All")} (${uploads.length} ${
      uploads.length === 1 ? t("upload") : t("uploads")
    })`;
    const last30Label = `${t("Last 30 days")} (${uploads.length} ${
      uploads.length === 1 ? t("upload") : t("uploads")
    })`;
    return [
      { value: "", label: allLabel },
      { value: "__last30__", label: last30Label },
      ...uploads.map((upload) => ({
        value: String(upload.uploadId),
        label: formatUploadOption(upload, t),
      })),
    ];
  }, [uploads, t]);

  const uploaderOptions = useMemo(
    () => [
      { value: "", label: t("All users") },
      ...uploaders.map((user) => ({ value: user, label: user })),
    ],
    [uploaders, t]
  );

  const fetchFilterOptions = useCallback(async () => {
    if (!programUid) return;

    const base = { programUid, orgUnit: orgUnit || undefined };

    try {
      const [uploadsRes, uploadersRes] = await Promise.all([
        API.get(`errorAnalytics/uploads${buildQuery(base)}`),
        API.get(`errorAnalytics/uploaders${buildQuery(base)}`),
      ]);
      setUploads(Array.isArray(uploadsRes.data) ? uploadsRes.data : uploadsRes.data?.data || []);
      setUploaders(
        Array.isArray(uploadersRes.data) ? uploadersRes.data : uploadersRes.data?.data || []
      );
    } catch (err) {
      console.error("Failed to load error analytics filter options", err);
      setUploads([]);
      setUploaders([]);
    }
  }, [programUid, orgUnit]);

  const fetchDashboard = useCallback(async () => {
    if (!programUid) return;

    setLoading(true);
    const query = buildQuery(sharedFilters);
    const areaQuery = buildQuery(filtersWithoutArea);
    const logQuery = buildQuery({
      ...sharedFilters,
      page,
      pageSize,
    });

    try {
      const [summaryRes, fieldsRes, areaRes, typesRes, logRes] = await Promise.all([
        API.get(`errorAnalytics/summary${query}`),
        API.get(`errorAnalytics/topFields${buildQuery({ ...sharedFilters, limit: 100 })}`),
        API.get(`errorAnalytics/byArea${areaQuery}`),
        API.get(`errorAnalytics/errorTypes${query}`),
        API.get(`errorAnalytics/log${logQuery}`),
      ]);

      const summaryData = summaryRes.data?.data || summaryRes.data || {};
      setSummary({
        errorsInScope: summaryData.errorsInScope || 0,
        patientsAffected: summaryData.patientsAffected || 0,
        rowsRejected: summaryData.rowsRejected || 0,
        uploadErrorRate: summaryData.uploadErrorRate || 0,
      });

      let fieldsData = Array.isArray(fieldsRes.data)
        ? fieldsRes.data
        : fieldsRes.data?.data || [];
      // Client-side fallback if API ignores sheetArea on topFields
      if (sheetArea) {
        fieldsData = fieldsData.filter(
          (item) =>
            !item.sheetArea ||
            item.sheetArea === sheetArea ||
            String(item.sheetArea)
              .toLowerCase()
              .includes(String(sheetArea).toLowerCase())
        );
      }
      setTopFieldsTotal(fieldsData.length);
      setTopFields(fieldsData.slice(0, 10));
      setByArea(Array.isArray(areaRes.data) ? areaRes.data : areaRes.data?.data || []);
      setErrorTypes(
        Array.isArray(typesRes.data) ? typesRes.data : typesRes.data?.data || []
      );

      const logData = logRes.data?.data || logRes.data || {};
      let logItems = logData.items || [];
      const apiTotal = logData.total || 0;
      // Client-side fallback if API ignores sheetArea on log
      if (sheetArea) {
        logItems = logItems.filter(
          (row) =>
            row.sheetArea === sheetArea ||
            String(row.sheetArea || "")
              .toLowerCase()
              .includes(String(sheetArea).toLowerCase())
        );
      }
      setLog({
        items: logItems,
        total: apiTotal,
        page: logData.page || page,
        pageSize: logData.pageSize || pageSize,
      });
    } catch (err) {
      console.error("Failed to load error analytics dashboard", err);
      setSummary({
        errorsInScope: 0,
        patientsAffected: 0,
        rowsRejected: 0,
        uploadErrorRate: 0,
      });
      setTopFields([]);
      setTopFieldsTotal(0);
      setByArea([]);
      setErrorTypes([]);
      setLog({ items: [], total: 0, page: 1, pageSize });
    } finally {
      setLoading(false);
    }
  }, [programUid, sharedFilters, filtersWithoutArea, page, pageSize, sheetArea]);

  useEffect(() => {
    if (!defaultOrgUnits.length && defaultOrgId) {
      setOrgOptions([{ id: defaultOrgId, displayName: t("Organisation Unit") }]);
      return;
    }
    setOrgOptions(defaultOrgUnits);

    if (defaultOrgId) {
      API.get(
        `organisationUnits/${defaultOrgId}?paging=false&fields=id,displayName,children[id,displayName]`
      )
        .then((res) => {
          const parent = res.data;
          const children = parent?.children || [];
          const options = [
            { id: parent.id, displayName: `${parent.displayName} - ${t("All facilities")}` },
            ...children,
          ];
          setOrgOptions(options);
        })
        .catch(() => {
          setOrgOptions(defaultOrgUnits);
        });
    }
  }, [defaultOrgId, defaultOrgUnits, t]);

  useEffect(() => {
    fetchFilterOptions();
  }, [fetchFilterOptions]);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  useEffect(() => {
    setPageInput(String(page));
  }, [page]);

  const goToPage = (nextPage) => {
    const total = Math.max(1, Math.ceil((log.total || 0) / pageSize));
    let next = Number(nextPage);
    if (!Number.isFinite(next) || next < 1) next = 1;
    if (next > total) next = total;
    setPage(next);
    setPageInput(String(next));
  };

  const applySearch = () => {
    setPage(1);
    setSearch(searchInput.trim());
  };

  const resetFilters = () => {
    setOrgUnit(defaultOrgId);
    setUploadId("");
    setUploadSelectValue("");
    setUploadedBy("");
    setSearch("");
    setSearchInput("");
    setSheetArea("");
    setPage(1);
  };

  const applySheetAreaFilter = useCallback((area) => {
    setSheetArea((prev) => {
      const next = prev === area ? "" : area;
      return next;
    });
    setPage(1);
  }, []);

  const handleExport = async () => {
    const el = document.getElementById("error-analytics-export-root");
    if (!el) return;

    setExporting(true);
    el.classList.add("ea-capturing");
    try {
      const canvas = await html2canvas(el, {
        scale: 2,
        useCORS: true,
        logging: false,
        backgroundColor: "#ffffff",
        scrollX: 0,
        scrollY: -window.scrollY,
        windowWidth: el.scrollWidth,
        windowHeight: el.scrollHeight,
      });

      const dataUrl = canvas.toDataURL("image/png");
      const iframe = document.createElement("iframe");
      iframe.setAttribute("title", "error-analytics-pdf");
      iframe.style.cssText =
        "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden;";
      document.body.appendChild(iframe);

      const doc = iframe.contentWindow.document;
      doc.open();
      doc.write(
        `<!DOCTYPE html><html><head><title>${t("Error Analytics Report")}</title>` +
          "<style>@page{size:auto;margin:10mm;}html,body{margin:0;padding:0;}img{width:100%;display:block;}</style>" +
          '</head><body><img src="' +
          dataUrl +
          '" /></body></html>'
      );
      doc.close();

      const win = iframe.contentWindow;
      const cleanup = () => {
        setTimeout(() => {
          if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
        }, 800);
      };
      if (win) {
        win.onafterprint = cleanup;
        setTimeout(() => {
          win.focus();
          win.print();
          cleanup();
        }, 300);
      } else {
        cleanup();
      }
    } catch (err) {
      console.error("Failed to export error report", err);
      swal({
        title: "",
        text: err?.message || t("Export failed"),
        icon: "error",
        button: t("Close") || "Close",
      });
    } finally {
      el.classList.remove("ea-capturing");
      setExporting(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil((log.total || 0) / pageSize));
  const showingFrom = log.total === 0 ? 0 : (page - 1) * pageSize + 1;
  const showingTo = Math.min(page * pageSize, log.total || 0);

  const selectedUploadOption =
    uploadOptions.find((opt) => opt.value === uploadSelectValue) || uploadOptions[0];
  const selectedUploaderOption =
    uploaderOptions.find((opt) => opt.value === (uploadedBy || "")) || uploaderOptions[0];

  return (
    <div className="mainContainer">
      <div className="headerfixedcontainer subnavheaderfixedcontainer">
        <Container fluid>
          <div className="headerbarcontainer">
            <div className="mr-2">
              <Breadcrumb>
                <Breadcrumb.Item href="#">{t("Data Management")}</Breadcrumb.Item>
                <Breadcrumb.Item href="#">{t("Error Analytics")}</Breadcrumb.Item>
                <Breadcrumb.Item active>{selectedOrgName}</Breadcrumb.Item>
              </Breadcrumb>
            </div>
          </div>
        </Container>
      </div>

      <div
        id="error-analytics-export-root"
        className="container-fluid error-analytics-page"
      >
        <div className="error-analytics-filters">
          <div className="filter-field">
            <label>{t("Upload Batch")}</label>
            <Select
              classNamePrefix="ea-select"
              styles={selectStyles}
              options={uploadOptions}
              value={selectedUploadOption}
              onChange={(option) => {
                const value = option?.value || "";
                setUploadSelectValue(value);
                setUploadId(value === "" || value === "__last30__" ? "" : value);
                setPage(1);
              }}
              isSearchable
              placeholder={t("Upload Batch")}
            />
          </div>

          <div className="filter-field">
            <label>{t("Uploaded By")}</label>
            <Select
              classNamePrefix="ea-select"
              styles={selectStyles}
              options={uploaderOptions}
              value={selectedUploaderOption}
              onChange={(option) => {
                setUploadedBy(option?.value || "");
                setPage(1);
              }}
              isSearchable
              placeholder={t("Uploaded By")}
            />
          </div>

          <div className="filter-field search-field">
            <label>{t("Search TEI ID, Field or Message")}</label>
            <input
              type="text"
              value={searchInput}
              placeholder={t("e.g. 20038 or HbA1c")}
              onChange={(e) => setSearchInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") applySearch();
              }}
              onBlur={applySearch}
            />
          </div>

          <div className="filter-actions">
            <button
              type="button"
              className="btn-reset"
              onClick={resetFilters}
              disabled={!isFilterApplied}
            >
              {t("Reset")}
            </button>
            <button
              type="button"
              className="btn-export"
              onClick={handleExport}
              disabled={exporting || loading}
            >
              {exporting ? t("Exporting...") : t("Export error report")}
            </button>
          </div>
        </div>

        {sheetArea ? (
          <div className="sheet-filter-chip">
            {t("Filtered by Area")}: {t(sheetArea)}
            <button type="button" onClick={() => applySheetAreaFilter(sheetArea)}>
              ×
            </button>
          </div>
        ) : null}

        <div className="error-analytics-kpis">
          <div className="error-analytics-kpi">
            <div className="kpi-label">{t("Errors in scope")}</div>
            <div className="kpi-value">{summary.errorsInScope}</div>
            <p className="kpi-sub">{t("Across uploads in selected filters")}</p>
          </div>
          <div className="error-analytics-kpi">
            <div className="kpi-label">{t("Patients affected")}</div>
            <div className="kpi-value">{summary.patientsAffected}</div>
            <p className="kpi-sub">{t("Unique TEI IDs with 1+ error")}</p>
          </div>
          <div className="error-analytics-kpi">
            <div className="kpi-label">{t("Rows rejected")}</div>
            <div className="kpi-value">{summary.rowsRejected}</div>
            <p className="kpi-sub">{t("Not Added to the Registry.")}</p>
          </div>
          <div className="error-analytics-kpi">
            <div className="kpi-label">{t("Upload error rate")}</div>
            <div className="kpi-value">{summary.uploadErrorRate}%</div>
            <p className="kpi-sub">{t("Errored rows ÷ rows submitted")}</p>
          </div>
        </div>

        <div className="error-analytics-charts">
          <div className="error-analytics-panel">
            <div className="panel-header-row">
              <h3>{t("Most problematic fields")}</h3>
              <span className="panel-meta">
                {sheetArea ? t(sheetArea) : t("All sections")}
                {" · "}
                {t("top {{shown}} of {{total}}", {
                  shown: topFields.length,
                  total: topFieldsTotal,
                })}
              </span>
            </div>
            <BarList
              items={topFields}
              colored
              getTitle={(item) => (item.fieldName ? t(item.fieldName) : "")}
              getSub={(item) =>
                [item.sheetArea, item.errorType]
                  .filter(Boolean)
                  .map((part) => t(part))
                  .join(" · ")
              }
              emptyText={loading ? t("Loading...") : t("No field errors in scope")}
            />
          </div>

          <div className="error-analytics-charts-right">
            <div className="error-analytics-panel">
              <h3>{t("Errors by area")}</h3>
              <p className="panel-hint">
                {t("Share of {{count}} errors in scope · click to filter", {
                  count: summary.errorsInScope,
                })}
              </p>
              {byArea.length ? (
                <AreaDonut
                  items={byArea}
                  selectedKey={sheetArea}
                  centerValue={summary.errorsInScope}
                  centerLabel={t("Errors")}
                  onSelect={applySheetAreaFilter}
                />
              ) : (
                <div className="ea-empty">
                  {loading ? t("Loading...") : t("No area errors in scope")}
                </div>
              )}
            </div>

            <div className="error-analytics-panel">
              <h3>{t("Error types")}</h3>
              <p className="panel-hint">{t("How validation fails")}</p>
              <BarList
                items={errorTypes}
                getTitle={(item) => (item.key ? t(item.key.trim()) : "")}
                emptyText={loading ? t("Loading...") : t("No error types in scope")}
              />
            </div>
          </div>
        </div>

        <div className="error-analytics-log">
          <div className="log-header">
            <h3>{t("Error log")}</h3>
            <span className="log-count">
              {showingFrom}-{showingTo} {t("of")} {log.total} {t("matching rows")}
            </span>
          </div>

          <div className="ea-log-pagination">
            <span className="ea-log-search">
              {t("Search")}:{" "}
              <input
                type="text"
                value={searchInput}
                placeholder={`${log.total} ${t("matching rows")}...`}
                onChange={(e) => setSearchInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") applySearch();
                }}
                onBlur={applySearch}
              />
            </span>
            <button type="button" disabled={page <= 1} onClick={() => goToPage(1)}>
              {"<<"}
            </button>
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => goToPage(page - 1)}
            >
              {"<"}
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => goToPage(page + 1)}
            >
              {">"}
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => goToPage(totalPages)}
            >
              {">>"}
            </button>
            <span>
              {t("Page")} {page} {t("of")} {totalPages}
            </span>
            <span>
              | {t("Go to page")}:{" "}
              <input
                type="text"
                inputMode="numeric"
                className="ea-log-page-input"
                value={pageInput}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    goToPage(pageInput);
                  }
                  if (
                    !["Backspace", "Tab", "ArrowLeft", "ArrowRight", "Delete", "Enter"].includes(
                      e.key
                    ) &&
                    !/^[0-9]$/.test(e.key)
                  ) {
                    e.preventDefault();
                  }
                }}
                onChange={(e) => {
                  setPageInput(e.target.value.replace(/[^0-9]/g, ""));
                }}
                onBlur={() => goToPage(pageInput)}
              />
            </span>
            <select
              className="ea-log-page-size"
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                goToPage(1);
              }}
            >
              {PAGE_SIZE_OPTIONS.map((size) => (
                <option key={size} value={size}>
                  {t("Show")} {size}
                </option>
              ))}
            </select>
          </div>

          <div style={{ overflowX: "auto" }}>
            <table>
              <thead>
                <tr>
                  <th>{t("TEI ID")}</th>
                  <th>{t("Sheet / area")}</th>
                  <th>{t("Field")}</th>
                  <th>{t("Error Type")}</th>
                  <th>{t("Message")}</th>
                  <th>{t("Location")}</th>
                </tr>
              </thead>
              <tbody>
                {log.items.length ? (
                  log.items.map((row, index) => (
                    <tr key={`${row.teiId}-${row.rowNum}-${index}`}>
                      <td>{row.teiId}</td>
                      <td>{row.sheetArea ? t(row.sheetArea) : ""}</td>
                      <td>{row.field ? t(row.field) : ""}</td>
                      <td>{row.errorType ? t(row.errorType) : ""}</td>
                      <td>{row.message ? t(row.message) : ""}</td>
                      <td>
                        {row.rowNum != null ? `${t("Row")} - ${row.rowNum}` : "-"}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6} className="ea-empty">
                      {loading ? t("Loading...") : t("No errors match the current filters")}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <footer className="footer">
        <p>{t("Powered By")}</p>
        <img
          src={require("../../assets/images/durelogowhite.png")}
          alt="gallery"
          className="ml-2"
        />
      </footer>
    </div>
  );
};

function formatUploadOption(upload, t) {
  const date = upload.firstErrorAt
    ? new Date(upload.firstErrorAt).toLocaleDateString()
    : t("Unknown date");
  const name = upload.fileName || `#${upload.uploadId}`;
  return `${name} · ${date} (${upload.errorCount || 0})`;
}

export default ErrorAnalytics;
