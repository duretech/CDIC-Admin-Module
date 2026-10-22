import API, { multipartPostCall } from "../../services";

export const parseApiError = (errOrBody) => {
  const body =
    errOrBody?.response?.data && typeof errOrBody.response.data === "object"
      ? errOrBody.response.data
      : errOrBody && typeof errOrBody === "object"
        ? errOrBody
        : null;
  if (!body) {
    return {
      error: typeof errOrBody === "string" ? errOrBody : "Request failed",
      details: [],
    };
  }
  return {
    error: typeof body.error === "string" ? body.error : "Request failed",
    details: Array.isArray(body.details) ? body.details.filter(Boolean) : [],
  };
};

export const isFileNotFound = (parsed) =>
  /file not found/i.test(parsed?.error || "") ||
  (parsed?.details || []).some((d) => /file not found/i.test(d));

export const inspectFile = (file, programid) => {
  const formData = new FormData();
  formData.append("file", file);
  if (programid) formData.append("programid", programid);
  return multipartPostCall("importmapping/inspect", formData, { timeout: 0 }).then(
    (res) => res.data
  );
};

export const getProgramMeta = (programid) =>
  API.get(`importmapping/programmeta?programid=${encodeURIComponent(programid)}`).then(
    (res) => res.data
  );

export const suggestTemplate = (programid, fileId) =>
  API.post("importmapping/suggest", { programid, fileId }).then(
    (res) => res.data
  );

export const listTemplates = (programid) => {
  const qs = programid
    ? `?programid=${encodeURIComponent(programid)}`
    : "";
  return API.get(`importmapping/templates${qs}`).then(
    (res) => res?.data?.templates || []
  );
};

export const getTemplate = (key) =>
  API.get(`importmapping/templates/${encodeURIComponent(key)}`).then(
    (res) => res.data
  );

export const createTemplate = (template) =>
  API.post("importmapping/templates", template).then((res) => res.data);

export const updateTemplate = (key, template) =>
  API.put(`importmapping/templates/${encodeURIComponent(key)}`, template).then(
    (res) => res.data
  );

export const deleteTemplate = (key) =>
  API.delete(`importmapping/templates/${encodeURIComponent(key)}`).then(
    (res) => res.data
  );

export const validateImport = (payload) =>
  API.post("importmapping/validate", payload).then((res) => res.data);

export const runImport = (payload) =>
  API.post("importmapping/import", payload).then((res) => res.data);

export const listProgramOrgUnits = (programUid) =>
  API.get(
    `organisationUnits?filter=programs.id:eq:${encodeURIComponent(
      programUid
    )}&withinUserHierarchy=true&fields=id,displayName,path,level&paging=false`
  ).then((res) => res?.data?.organisationUnits || []);
