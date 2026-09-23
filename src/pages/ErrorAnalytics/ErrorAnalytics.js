import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Breadcrumb, Container } from "react-bootstrap";
import { useTranslation } from "react-i18next";
import API from "../../services";
import ChartComponent from "../../components/highchart/ChartComponent";
import "./ErrorAnalytics.css";

const PAGE_SIZE = 25;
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
  const { t } = useTranslation();
  const userData = useMemo(() => getUserData(), []);
  const programUid = userData.programuid;
  const defaultOrgUnits = useMemo(
    () => userData.organisationUnits || [],
    [userData]
  );
  const defaultOrgId = userData.orguid || defaultOrgUnits[0]?.id || "";

  const [orgUnit, setOrgUnit] = useState(defaultOrgId);
  const [uploadId, setUploadId] = useState("");
  const [uploadedBy, setUploadedBy] = useState("");
  const [search, setSearch] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [sheetArea, setSheetArea] = useState("");
  const [page, setPage] = useState(1);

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
  const [log, setLog] = useState({ items: [], total: 0, page: 1, pageSize: PAGE_SIZE });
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

  const selectedOrgName = useMemo(() => {
    const match = orgOptions.find((org) => org.id === orgUnit);
    return match?.displayName || match?.name || t("All facilities");
  }, [orgOptions, orgUnit, t]);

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
    const logQuery = buildQuery({ ...sharedFilters, page, pageSize: PAGE_SIZE });

    try {
      const [summaryRes, fieldsRes, areaRes, typesRes, logRes] = await Promise.all([
        API.get(`errorAnalytics/summary${query}`),
        API.get(`errorAnalytics/topFields${buildQuery({ ...sharedFilters, limit: 100 })}`),
        API.get(`errorAnalytics/byArea${query}`),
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

      const fieldsData = Array.isArray(fieldsRes.data)
        ? fieldsRes.data
        : fieldsRes.data?.data || [];
      setTopFieldsTotal(fieldsData.length);
      setTopFields(fieldsData.slice(0, 10));
      setByArea(Array.isArray(areaRes.data) ? areaRes.data : areaRes.data?.data || []);
      setErrorTypes(
        Array.isArray(typesRes.data) ? typesRes.data : typesRes.data?.data || []
      );

      const logData = logRes.data?.data || logRes.data || {};
      setLog({
        items: logData.items || [],
        total: logData.total || 0,
        page: logData.page || page,
        pageSize: logData.pageSize || PAGE_SIZE,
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
      setLog({ items: [], total: 0, page: 1, pageSize: PAGE_SIZE });
    } finally {
      setLoading(false);
    }
  }, [programUid, sharedFilters, page]);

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

  const applySearch = () => {
    setPage(1);
    setSearch(searchInput.trim());
  };

  const resetFilters = () => {
    setOrgUnit(defaultOrgId);
    setUploadId("");
    setUploadedBy("");
    setSearch("");
    setSearchInput("");
    setSheetArea("");
    setPage(1);
  };

  const totalPages = Math.max(1, Math.ceil((log.total || 0) / (log.pageSize || PAGE_SIZE)));
  const showingFrom = log.total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const showingTo = Math.min(page * PAGE_SIZE, log.total || 0);

  const donutOptions = useMemo(() => {
    const data = byArea.map((item, index) => ({
      name: item.key,
      y: Number(item.count) || 0,
      color: AREA_COLORS[index % AREA_COLORS.length],
      sliced: sheetArea === item.key,
      selected: sheetArea === item.key,
    }));

    return {
      chart: {
        type: "pie",
        height: 160,
        width: 160,
        backgroundColor: "transparent",
        spacing: [0, 0, 0, 0],
        margin: [0, 0, 0, 0],
      },
      title: { text: null },
      tooltip: { pointFormat: "<b>{point.y}</b> ({point.percentage:.0f}%)" },
      plotOptions: {
        pie: {
          innerSize: "68%",
          size: "100%",
          center: ["50%", "50%"],
          dataLabels: { enabled: false },
          showInLegend: false,
          borderWidth: 0,
          point: {
            events: {
              click: function () {
                const next = sheetArea === this.name ? "" : this.name;
                setSheetArea(next);
                setPage(1);
              },
            },
          },
        },
      },
      legend: { enabled: false },
      series: [{ name: t("Errors"), data }],
      credits: { enabled: false },
      exporting: { enabled: false },
    };
  }, [byArea, sheetArea, t]);

  const areaTotal = useMemo(
    () => byArea.reduce((sum, item) => sum + (Number(item.count) || 0), 0) || 1,
    [byArea]
  );

  const areaLegend = useMemo(
    () =>
      byArea.map((item, index) => ({
        key: item.key,
        count: Number(item.count) || 0,
        pct: Math.round(((Number(item.count) || 0) / areaTotal) * 100),
        color: AREA_COLORS[index % AREA_COLORS.length],
      })),
    [byArea, areaTotal]
  );

  const formatUploadLabel = (upload) => {
    const date = upload.firstErrorAt
      ? new Date(upload.firstErrorAt).toLocaleDateString()
      : t("Unknown date");
    return `${upload.fileName} · ${date} (${upload.errorCount || 0})`;
  };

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

      <div className="container-fluid error-analytics-page">
        <div className="error-analytics-filters">
          {/* <div className="filter-field">
            <label>{t("Organisation Unit")}</label>
            <select
              value={orgUnit}
              onChange={(e) => {
                setOrgUnit(e.target.value);
                setPage(1);
              }}
            >
              {orgOptions.map((org) => (
                <option key={org.id} value={org.id}>
                  {org.displayName || org.name}
                </option>
              ))}
            </select>
          </div> */}

          <div className="filter-field">
            <label>{t("Upload Batch")}</label>
            <select
              value={uploadId}
              onChange={(e) => {
                setUploadId(e.target.value);
                setPage(1);
              }}
            >
              <option value="">
                {t("Last 30 days")} ({uploads.length}{" "}
                {uploads.length === 1 ? t("upload") : t("uploads")})
              </option>
              {uploads.map((upload) => (
                <option key={upload.uploadId} value={upload.uploadId}>
                  {formatUploadLabel(upload)}
                </option>
              ))}
            </select>
          </div>

          <div className="filter-field">
            <label>{t("Uploaded By")}</label>
            <select
              value={uploadedBy}
              onChange={(e) => {
                setUploadedBy(e.target.value);
                setPage(1);
              }}
            >
              <option value="">{t("All users")}</option>
              {uploaders.map((user) => (
                <option key={user} value={user}>
                  {user}
                </option>
              ))}
            </select>
          </div>

          <div className="filter-field search-field">
            <label>{t("Search TEI ID, field or message")}</label>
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
            <button type="button" className="btn-reset" onClick={resetFilters}>
              {t("Reset")}
            </button>
            <button
              type="button"
              className="btn-export"
              disabled
              title={t("Coming soon")}
            >
              {t("Export error report")}
            </button>
          </div>
        </div>

        {sheetArea ? (
          <div className="sheet-filter-chip">
            {t("Filtered by area")}: {sheetArea}
            <button type="button" onClick={() => { setSheetArea(""); setPage(1); }}>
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
            <p className="kpi-sub">{t("Not written to the registry")}</p>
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
                {sheetArea || t("All sections")}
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
              getTitle={(item) => item.fieldName}
              getSub={(item) =>
                [item.sheetArea, item.errorType].filter(Boolean).join(" · ")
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
                <div className="ea-donut-layout">
                  <div className="ea-donut-wrap">
                    <div className="ea-donut-center">
                      <div className="ea-donut-value">{summary.errorsInScope}</div>
                      <div className="ea-donut-label">{t("Errors")}</div>
                    </div>
                    <ChartComponent options={donutOptions} />
                  </div>
                  <div className="ea-donut-legend">
                    {areaLegend.map((item) => (
                      <button
                        type="button"
                        key={item.key}
                        className={`ea-donut-legend-item${
                          sheetArea === item.key ? " active" : ""
                        }`}
                        onClick={() => {
                          setSheetArea(sheetArea === item.key ? "" : item.key);
                          setPage(1);
                        }}
                      >
                        <span
                          className="ea-donut-swatch"
                          style={{ background: item.color }}
                        />
                        <span className="ea-donut-legend-name">{item.key}</span>
                        <span className="ea-donut-legend-pct">{item.pct}%</span>
                      </button>
                    ))}
                  </div>
                </div>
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
                getTitle={(item) => item.key}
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
                      <td>{row.sheetArea}</td>
                      <td>{row.field}</td>
                      <td>{row.errorType}</td>
                      <td>{row.message}</td>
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

          <div className="log-footer">
            <div className="log-pagination">
              <button type="button" disabled={page <= 1} onClick={() => setPage(1)}>
                {"<<"}
              </button>
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                {"<"}
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                {">"}
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage(totalPages)}
              >
                {">>"}
              </button>
            </div>
          </div>
        </div>
      </div>

      <footer className="footer">
        <p>Powered By</p>
        <img
          src={require("../../assets/images/durelogowhite.png")}
          alt="gallery"
          className="ml-2"
        />
      </footer>
    </div>
  );
};

export default ErrorAnalytics;
