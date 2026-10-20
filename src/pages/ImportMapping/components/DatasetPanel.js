import React, { useState } from "react";
import { Button } from "react-bootstrap";
import useCaseInsensitiveTranslation from "../../../hooks/useCaseInsensitiveTranslation";

const DatasetPanel = ({ dataset }) => {
  const { t } = useCaseInsensitiveTranslation();
  const [showValues, setShowValues] = useState(false);

  if (!dataset || typeof dataset !== "object") {
    return (
      <div className="im-dataset im-dataset--missing">
        <span className="im-dataset__badge">{t("Dataset")}</span>
        {t("Dataset not updated because the tracker upload failed")}
      </div>
    );
  }

  const status = String(dataset.status || "").toUpperCase();
  const known = ["SUCCESS", "WARNING", "ERROR", "SKIPPED"].includes(status);
  const tone =
    status === "SUCCESS"
      ? "success"
      : status === "WARNING"
        ? "warning"
        : status === "SKIPPED"
          ? "skipped"
          : "error";
  const conflicts = Array.isArray(dataset.conflicts) ? dataset.conflicts : [];
  const dataValues = Array.isArray(dataset.dataValues) ? dataset.dataValues : [];
  const importCount =
    dataset.importCount && typeof dataset.importCount === "object"
      ? dataset.importCount
      : null;

  let summary = "";
  if (status === "SUCCESS") {
    summary = `${t("Dataset updated for period")} ${dataset.period || ""}: ${
      dataset.recordsCounted ?? 0
    } ${t("new patients counted")}`;
  } else if (status === "WARNING") {
    summary = dataset.period
      ? `${t("Dataset partially updated for period")} ${dataset.period}`
      : t("Dataset partially updated");
  } else if (status === "ERROR") {
    summary = t("Dataset not updated");
  } else if (status === "SKIPPED") {
    summary = dataset.message || t("Dataset update skipped");
  } else {
    summary = dataset.message || t("Dataset update failed");
  }

  const showMessage =
    dataset.message && status !== "SKIPPED" && dataset.message !== summary;

  return (
    <div className={`im-dataset im-dataset--${tone}`}>
      <div className="mb-2">
        <span className="im-dataset__badge">{known ? status : dataset.status || "ERROR"}</span>
        <strong>{t("Dataset update")}</strong>
      </div>
      <p className="mb-2">{summary}</p>
      {status === "SUCCESS" && importCount && (
        <p className="mb-2">
          {t("Imported")} {importCount.imported ?? 0}, {t("updated")} {importCount.updated ?? 0}
        </p>
      )}
      {showMessage && (status === "ERROR" || status === "WARNING" || !known) && (
        <p className="mb-2">{dataset.message}</p>
      )}
      {(status === "WARNING" || status === "ERROR" || !known) && conflicts.length > 0 && (
        <ul>
          {conflicts.map((conflict, index) => (
            <li key={`${conflict?.object || "c"}-${index}`}>
              {conflict?.value || conflict?.object || ""}
            </li>
          ))}
        </ul>
      )}
      {dataValues.length > 0 && (
        <div className="mt-2">
          <Button variant="link" className="p-0" onClick={() => setShowValues((v) => !v)}>
            {showValues ? t("Hide values pushed") : t("Show values pushed")}
          </Button>
          {showValues && (
            <div className="table-responsive mt-2">
              <table className="table table-sm table-bordered bg-white mb-0">
                <thead>
                  <tr>
                    <th>{t("Data element")}</th>
                    <th>{t("Category option combo")}</th>
                    <th>{t("Org unit")}</th>
                    <th>{t("Value")}</th>
                  </tr>
                </thead>
                <tbody>
                  {dataValues.map((row, index) => (
                    <tr key={`${row?.dataElement || "v"}-${index}`}>
                      <td>{row?.dataElement}</td>
                      <td>{row?.categoryOptionCombo}</td>
                      <td>{row?.orgUnit}</td>
                      <td>{row?.value}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default DatasetPanel;
