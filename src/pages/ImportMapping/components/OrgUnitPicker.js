import React, { useEffect, useMemo, useState } from "react";
import Select from "react-select";
import { listProgramOrgUnits } from "../importMappingApi";

const OrgUnitPicker = ({
  programUid,
  value,
  onChange,
  disabled,
  required = false,
  label = "Org unit",
  placeholder = "Search org unit…",
}) => {
  const [units, setUnits] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");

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
          setLoadError("Could not load organisation units");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [programUid]);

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
      {label && (
        <label className="form-label">
          {label}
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
        placeholder={loading ? "Loading…" : placeholder}
        noOptionsMessage={() => (loadError ? loadError : "No org units")}
        styles={{
          menuPortal: (base) => ({ ...base, zIndex: 9999 }),
        }}
      />
      {loadError && <div className="text-danger small mt-1">{loadError}</div>}
    </div>
  );
};

export default OrgUnitPicker;
