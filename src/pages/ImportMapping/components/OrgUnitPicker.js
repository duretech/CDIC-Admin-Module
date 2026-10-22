import React, { useEffect, useMemo, useState } from "react";
import Select from "react-select";
import useCaseInsensitiveTranslation from "../../../hooks/useCaseInsensitiveTranslation";
import { listProgramOrgUnits } from "../importMappingApi";

const OrgUnitPicker = ({
  programUid,
  value,
  onChange,
  disabled,
  required = false,
  label,
  placeholder,
}) => {
  const { t } = useCaseInsensitiveTranslation();
  const [units, setUnits] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const resolvedLabel = label != null ? label : t("Org unit");
  const resolvedPlaceholder = placeholder != null ? placeholder : t("Search org unit…");

  useEffect(() => {
    if (!programUid) {
      setUnits([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setLoadError("");
    listProgramOrgUnits(programUid)
      .then((list) => {
        if (!cancelled) setUnits(Array.isArray(list) ? list : []);
      })
      .catch(() => {
        if (!cancelled) {
          setUnits([]);
          setLoadError(t("Could not load organisation units"));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [programUid, t]);

  const options = useMemo(
    () =>
      [...units]
        .sort((a, b) =>
          String(a.displayName || a.name || "").localeCompare(
            String(b.displayName || b.name || "")
          )
        )
        .map((ou) => ({
          value: ou.id,
          label: ou.displayName || ou.name || ou.id,
        })),
    [units]
  );

  const selected = options.find((o) => o.value === value) || null;

  return (
    <div className="im-org-picker">
      {resolvedLabel && (
        <label className="form-label">
          {resolvedLabel}
          {required ? " *" : ""}
        </label>
      )}
      <Select
        classNamePrefix="im-select"
        isClearable={!required}
        isDisabled={disabled || loading || !programUid}
        isLoading={loading}
        isSearchable
        menuPortalTarget={typeof document !== "undefined" ? document.body : null}
        menuPosition="fixed"
        options={options}
        value={selected}
        onChange={(opt) => onChange(opt?.value || "")}
        placeholder={loading ? t("Loading…") : resolvedPlaceholder}
        noOptionsMessage={() => (loadError ? loadError : t("No org units"))}
        styles={{
          menuPortal: (base) => ({ ...base, zIndex: 9999 }),
        }}
      />
      {loadError && <div className="text-danger small mt-1">{loadError}</div>}
    </div>
  );
};

export default OrgUnitPicker;
