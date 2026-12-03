import React, { useEffect, useRef, useState } from "react";
import { Alert, Breadcrumb, Button, Container } from "react-bootstrap";
import {
  createTemplate,
  getProgramMeta,
  getTemplate,
  inspectFile,
  isFileNotFound,
  parseApiError,
  runImport,
  suggestTemplate,
  updateTemplate,
  validateImport,
} from "./importMappingApi";
import {
  STEP,
  alignTemplateToInspect,
  cloneTemplateForDuplicate,
  emptyTemplate,
  ensureTemplateDefaults,
  isImportMappingAdmin,
  mergeSavedTemplateValueMaps,
  mergeSuggestOntoInspect,
  readUserProgramUid,
  templateForSave,
} from "./importMappingUtils";
import ApiErrorAlert from "./components/ApiErrorAlert";
import BlockingProgress from "./components/BlockingProgress";
import TemplatesList from "./components/TemplatesList";
import WizardStepper from "./components/WizardStepper";
import StepUpload from "./components/steps/StepUpload";
import StepSheets from "./components/steps/StepSheets";
import StepColumns from "./components/steps/StepColumns";
import StepValues from "./components/steps/StepValues";
import StepSettings from "./components/steps/StepSettings";
import StepValidate from "./components/steps/StepValidate";
import StepImportResult from "./components/steps/StepImportResult";
import { resetSelectScrollLock } from "./selectMenuProps";
import swal from "sweetalert";
import useCaseInsensitiveTranslation from "../../hooks/useCaseInsensitiveTranslation";
import "./ImportMapping.css";

const initialWizard = (programId = "") => ({
  step: STEP.LIST,
  maxReached: STEP.LIST,
  mode: "new", // new | edit | duplicate
  programId: programId || "",
  programMeta: null,
  inspect: null,
  fileId: "",
  fileName: "",
  matchingTemplates: [],
  alignWarnings: [],
  template: emptyTemplate(programId),
  templateKey: "",
  selectedOrgUnit: "",
  orgUnitNeedsRevalidate: false,
  validateResult: null,
  importResult: null,
  pushDataset: false,
  progressMessage: "",
});

const ImportMapping = () => {
  const { t } = useCaseInsensitiveTranslation();
  const userProgramId = readUserProgramUid();
  const [state, setState] = useState(() => initialWizard(userProgramId));
  const [busy, setBusy] = useState(false);
  const [apiError, setApiError] = useState(null);
  const busyRef = useRef(false);
  const isAdmin = isImportMappingAdmin();
  const programName = state.programMeta?.name || "";
  console.log("state", state);
  const setPartial = (patch) => setState((prev) => ({ ...prev, ...patch }));

  useEffect(() => {
    if (state.template?.defaults?.autoGenerate === true) return;
    setState((prev) => {
      if (prev.template?.defaults?.autoGenerate === true) return prev;
      return {
        ...prev,
        template: {
          ...prev.template,
          defaults: { ...(prev.template?.defaults || {}), autoGenerate: true },
        },
      };
    });
  }, [state.template]);

  const goTo = (step) => {
    resetSelectScrollLock();
    setState((prev) => {
      const order = [
        STEP.LIST,
        STEP.UPLOAD,
        STEP.SHEETS,
        STEP.COLUMNS,
        STEP.VALUES,
        STEP.SETTINGS,
        STEP.VALIDATE,
        STEP.RESULT,
      ];
      const maxIdx = Math.max(order.indexOf(prev.maxReached), order.indexOf(step));
      return { ...prev, step, maxReached: order[maxIdx] };
    });
  };

  const withBusy = async (message, fn) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setApiError(null);
    setPartial({ progressMessage: message || "" });
    try {
      await fn();
    } catch (err) {
      const parsed = parseApiError(err);
      setApiError(parsed);
      if (isFileNotFound(parsed)) {
        setPartial({
          fileId: "",
          inspect: null,
          matchingTemplates: [],
        });
        goTo(STEP.UPLOAD);
      }
    } finally {
      busyRef.current = false;
      setBusy(false);
      setPartial({ progressMessage: "" });
    }
  };

  useEffect(() => {
    if (!isAdmin || !userProgramId) return;
    getProgramMeta(userProgramId)
      .then((meta) => setPartial({ programMeta: meta, programId: userProgramId }))
      .catch((err) => setApiError(parseApiError(err)));
  }, [isAdmin, userProgramId]);

  const cacheProgramMeta = async (programId) => {
    if (state.programMeta?.id === programId) return state.programMeta;
    const meta = await getProgramMeta(programId);
    setPartial({ programMeta: meta, programId });
    return meta;
  };

  const withOrgUnitPayload = (base, template, selectedOrgUnit) => {
    const payload = { ...base };
    if (template?.orgUnitSource === "SELECTED") {
      if (selectedOrgUnit) payload.orgUnit = selectedOrgUnit;
    }
    return payload;
  };

  const setSelectedOrgUnit = (uid) => {
    setState((prev) => ({
      ...prev,
      selectedOrgUnit: uid || "",
      orgUnitNeedsRevalidate: Boolean(prev.validateResult),
      // Changing org unit after a dry run invalidates the previous result for import.
    }));
  };

  const startNewImport = () => {
    setApiError(null);
    setState((prev) => ({
      ...initialWizard(userProgramId),
      programMeta: prev.programMeta,
      programId: userProgramId,
      step: STEP.UPLOAD,
      maxReached: STEP.UPLOAD,
      mode: "new",
    }));
  };

  const startEdit = (key) =>
    withBusy(t("Loading template…"), async () => {
      const loaded = await getTemplate(key);
      const template = ensureTemplateDefaults({
        ...loaded,
        programUid: userProgramId,
      });
      setState((prev) => ({
        ...initialWizard(userProgramId),
        programMeta: prev.programMeta,
        programId: userProgramId,
        step: STEP.UPLOAD,
        maxReached: STEP.UPLOAD,
        mode: "edit",
        template,
        templateKey: template.key || loaded.key,
        selectedOrgUnit: template.defaults?.orgUnit || "",
      }));
      await cacheProgramMeta(userProgramId);
    });

  const startDuplicate = (key) =>
    withBusy(t("Loading template…"), async () => {
      const original = await getTemplate(key);
      const template = ensureTemplateDefaults({
        ...cloneTemplateForDuplicate(original, t),
        programUid: userProgramId,
      });
      setState((prev) => ({
        ...initialWizard(userProgramId),
        programMeta: prev.programMeta,
        programId: userProgramId,
        step: STEP.UPLOAD,
        maxReached: STEP.UPLOAD,
        mode: "duplicate",
        template,
        templateKey: "",
        selectedOrgUnit: template.defaults?.orgUnit || "",
      }));
      await cacheProgramMeta(userProgramId);
    });

  const handleInspect = (file) =>
    withBusy(t("Reading Excel file…"), async () => {
      const programId = userProgramId || state.programId;
      if (!programId) throw { response: { data: { error: t("Program is not available for this user.") } } };
      const inspect = await inspectFile(file, programId);
      await cacheProgramMeta(programId);

      if (state.mode === "edit" || state.mode === "duplicate") {
        const { template, warnings } = alignTemplateToInspect(state.template, inspect, t);
        const nextTemplate = ensureTemplateDefaults({
          ...template,
          programUid: programId,
          headerFingerprint: inspect.fingerprint,
        });
        setPartial({
          inspect,
          fileId: inspect.fileId,
          fileName: inspect.fileName || file.name,
          matchingTemplates: [],
          alignWarnings: warnings,
          template: nextTemplate,
          selectedOrgUnit:
            state.selectedOrgUnit || nextTemplate.defaults?.orgUnit || "",
          orgUnitNeedsRevalidate: false,
        });
        goTo(STEP.SHEETS);
        return;
      }

      const matches = inspect.matchingTemplates || [];
      setPartial({
        inspect,
        fileId: inspect.fileId,
        fileName: inspect.fileName || file.name,
        matchingTemplates: matches,
        alignWarnings: [],
      });

      if (matches.length) {
        // Stay on upload so user can choose Use template / Map manually
        return;
      }

      const suggested = await suggestTemplate(programId, inspect.fileId);
      const draft = ensureTemplateDefaults(mergeSuggestOntoInspect(suggested, inspect));
      draft.programUid = programId;
      draft.headerFingerprint = inspect.fingerprint;
      setPartial({
        template: draft,
        templateKey: "",
        selectedOrgUnit: draft.defaults?.orgUnit || "",
        orgUnitNeedsRevalidate: false,
      });
      goTo(STEP.SHEETS);
    });

  const mapManually = () =>
    withBusy(t("Building draft mapping…"), async () => {
      const programId = userProgramId || state.programId;
      const suggested = await suggestTemplate(programId, state.fileId);
      const draft = ensureTemplateDefaults(mergeSuggestOntoInspect(suggested, state.inspect));
      draft.programUid = programId;
      draft.headerFingerprint = state.inspect?.fingerprint;
      setPartial({
        template: draft,
        templateKey: "",
        matchingTemplates: [],
        selectedOrgUnit: draft.defaults?.orgUnit || "",
        orgUnitNeedsRevalidate: false,
      });
      goTo(STEP.SHEETS);
    });

  const useMatchingTemplate = (key) =>
    withBusy(t("Loading template…"), async () => {
      const template = ensureTemplateDefaults(await getTemplate(key));
      const selectedOrgUnit = template.defaults?.orgUnit || "";
      setPartial({
        template,
        templateKey: template.key,
        matchingTemplates: [],
        selectedOrgUnit,
        orgUnitNeedsRevalidate: false,
        validateResult: null,
        importResult: null,
      });
      goTo(STEP.VALIDATE);

      const canAutoValidate =
        template.orgUnitSource !== "SELECTED" || Boolean(selectedOrgUnit);
      if (!canAutoValidate) return;

      const result = await validateImport(
        withOrgUnitPayload(
          {
            templateKey: key,
            template: templateForSave(template),
            fileId: state.fileId,
          },
          template,
          selectedOrgUnit
        )
      );
      setPartial({
        validateResult: result,
        importResult: null,
        orgUnitNeedsRevalidate: false,
      });
    });

  const runValidate = async (payload) => {
    const result = await validateImport(payload);
    setPartial({
      validateResult: result,
      importResult: null,
      orgUnitNeedsRevalidate: false,
    });
    goTo(STEP.VALIDATE);
    return result;
  };

  /** Always include the current template body so Prefix/Gender valueMaps are applied. */
  const buildValidatePayload = () => {
    const base = {
      fileId: state.fileId,
      template: templateForSave(state.template),
    };
    if (state.templateKey) base.templateKey = state.templateKey;
    return withOrgUnitPayload(base, state.template, state.selectedOrgUnit);
  };

  const validateFromStep = () =>
    withBusy(t("Validating…"), async () => {
      if (
        state.template.orgUnitSource === "SELECTED" &&
        !state.selectedOrgUnit
      ) {
        throw {
          response: {
            data: { error: t("Select an org unit for this upload") },
          },
        };
      }
      await runValidate(buildValidatePayload());
    });

  const validateWithoutSaving = () =>
    withBusy(t("Validating…"), async () => {
      const selectedOrgUnit =
        state.selectedOrgUnit || state.template.defaults?.orgUnit || "";
      if (state.template.orgUnitSource === "SELECTED" && !selectedOrgUnit) {
        setPartial({
          selectedOrgUnit: "",
          validateResult: null,
          orgUnitNeedsRevalidate: false,
        });
        goTo(STEP.VALIDATE);
        return;
      }
      if (selectedOrgUnit && selectedOrgUnit !== state.selectedOrgUnit) {
        setPartial({ selectedOrgUnit });
      }
      await runValidate(
        withOrgUnitPayload(
          {
            template: templateForSave(state.template),
            fileId: state.fileId,
          },
          state.template,
          selectedOrgUnit
        )
      );
    });

  const saveTemplate = () =>
    withBusy(t("Saving template…"), async () => {
      const body = templateForSave({
        ...state.template,
        programUid: userProgramId || state.programId,
        headerFingerprint:
          state.template.headerFingerprint || state.inspect?.fingerprint || "",
      });
      let saved;
      if (state.mode === "edit" && state.templateKey) {
        saved = await updateTemplate(state.templateKey, body);
      } else {
        delete body.key;
        saved = await createTemplate(body);
      }
      const nextTemplate = mergeSavedTemplateValueMaps(saved, state.template);
      const selectedOrgUnit =
        state.selectedOrgUnit || nextTemplate.defaults?.orgUnit || "";
      setPartial({
        template: nextTemplate,
        templateKey: saved.key,
        mode: "edit",
        selectedOrgUnit,
      });

      if (nextTemplate.orgUnitSource === "SELECTED" && !selectedOrgUnit) {
        setPartial({ validateResult: null, orgUnitNeedsRevalidate: false });
        goTo(STEP.VALIDATE);
        return;
      }

      await runValidate(
        withOrgUnitPayload(
          {
            templateKey: saved.key,
            template: templateForSave(nextTemplate),
            fileId: state.fileId,
          },
          nextTemplate,
          selectedOrgUnit
        )
      );
    });

  const doImport = () =>
    withBusy(t("Importing…"), async () => {
      if (state.orgUnitNeedsRevalidate) {
        throw {
          response: {
            data: {
              error: t("Org unit changed — run the dry run again before importing"),
            },
          },
        };
      }
      if (
        state.template.orgUnitSource === "SELECTED" &&
        !state.selectedOrgUnit
      ) {
        throw {
          response: {
            data: { error: t("Select an org unit for this upload") },
          },
        };
      }
      const payload = withOrgUnitPayload(
        {
          fileId: state.fileId,
          template: templateForSave(state.template),
          ...(state.templateKey ? { templateKey: state.templateKey } : {}),
        },
        state.template,
        state.selectedOrgUnit
      );
      const result = await runImport(payload);
      setPartial({ importResult: result, progressMessage: "" });
      // Drop the blocking overlay before SweetAlert so the dialog is visible.
      busyRef.current = false;
      setBusy(false);
      const patients = result?.patients || {};
      const imported = (patients.new || 0) + (patients.existing || 0);
      const isOk =
        result?.status === "OK" ||
        result?.status === "WARNING" ||
        imported > 0;
      await swal({
        title: isOk ? t("Success") : t("Import finished"),
        text: isOk
          ? `${t("Patients imported successfully")}${
              imported ? ` — ${imported} ${t("patients")}` : ""
            }.`
          : t("Import finished with errors. Review the result details."),
        icon: isOk ? "success" : "warning",
        button: t("OK"),
      });
      goTo(STEP.RESULT);
    });

  const backToList = () => {
    setApiError(null);
    setState((prev) => ({
      ...initialWizard(userProgramId),
      programMeta: prev.programMeta,
      programId: userProgramId,
      step: STEP.LIST,
      maxReached: STEP.LIST,
    }));
  };

  if (!isAdmin) {
    return (
      <div className="im-page">
        <Container fluid>
          <div className="im-denied">
            <h4>{t("Import mapping")}</h4>
            <p className="mb-0 text-muted">
              {t("You need an administrator role to manage import templates.")}
            </p>
          </div>
        </Container>
      </div>
    );
  }

  return (
    <div className="im-page">
      {busy && <BlockingProgress message={state.progressMessage} />}
      <Container fluid>
        <div className="headerbarcontainer im-page__title">
          <Breadcrumb>
            <Breadcrumb.Item href="#">{t("Data Management")}</Breadcrumb.Item>
            <Breadcrumb.Item active>{t("Excel import mapping")}</Breadcrumb.Item>
          </Breadcrumb>
          <h3>{t("Excel import mapping")}</h3>
        </div>

        {state.step === STEP.LIST && (
          <>
            <ApiErrorAlert
              error={apiError?.error}
              details={apiError?.details}
              onClose={() => setApiError(null)}
            />
            <TemplatesList
              programId={userProgramId}
              programName={programName}
              onNewImport={startNewImport}
              onEdit={startEdit}
              onDuplicate={startDuplicate}
              busy={busy}
            />
          </>
        )}

        {state.step !== STEP.LIST && (
          <div className="im-wizard">
            <div className="d-flex justify-content-between align-items-center mb-2">
              <Button
                variant="link"
                className="px-0 im-back-templates"
                disabled={busy}
                onClick={backToList}
              >
                ← {t("Templates")}
              </Button>
              {state.fileName && (
                <span className="text-muted small">
                  {t("File")}: {state.fileName}
                  {state.fileId ? ` (${state.fileId})` : ""}
                </span>
              )}
            </div>

            <WizardStepper
              current={state.step}
              maxReached={state.maxReached}
              onJump={(step) => {
                if (busy) return;
                if (step === STEP.VALIDATE && !state.validateResult && !state.templateKey) {
                  return;
                }
                goTo(step);
              }}
            />

            {state.step === STEP.UPLOAD && (
              <StepUpload
                programId={userProgramId}
                programName={programName}
                fileName={state.fileName}
                fileId={state.fileId}
                matchingTemplates={state.matchingTemplates}
                alignWarnings={state.alignWarnings}
                busy={busy}
                apiError={apiError}
                onClearError={() => setApiError(null)}
                onSubmitFile={handleInspect}
                onContinueExisting={() => {
                  if (state.fileId) goTo(STEP.SHEETS);
                }}
                onClearFile={() =>
                  setPartial({
                    fileId: "",
                    fileName: "",
                    inspect: null,
                    matchingTemplates: [],
                    alignWarnings: [],
                  })
                }
                onUseTemplate={useMatchingTemplate}
                onMapManually={mapManually}
                editingTemplateName={
                  state.mode === "edit" || state.mode === "duplicate"
                    ? state.template?.name
                    : ""
                }
              />
            )}

            {state.step === STEP.SHEETS && (
              <StepSheets
                template={state.template}
                programMeta={state.programMeta}
                inspect={state.inspect}
                onChange={(template) => setPartial({ template })}
                onNext={() => goTo(STEP.COLUMNS)}
                onBack={() => goTo(STEP.UPLOAD)}
                busy={busy}
              />
            )}

            {state.step === STEP.COLUMNS && (
              <StepColumns
                template={state.template}
                programMeta={state.programMeta}
                inspect={state.inspect}
                apiError={apiError}
                onClearError={() => setApiError(null)}
                onChange={(template) => setPartial({ template })}
                onNext={() => goTo(STEP.VALUES)}
                onBack={() => goTo(STEP.SHEETS)}
                busy={busy}
              />
            )}

            {state.step === STEP.VALUES && (
              <StepValues
                template={state.template}
                programMeta={state.programMeta}
                inspect={state.inspect}
                onChange={(template) => setPartial({ template })}
                onNext={() => goTo(STEP.SETTINGS)}
                onBack={() => goTo(STEP.COLUMNS)}
                busy={busy}
              />
            )}

            {state.step === STEP.SETTINGS && (
              <StepSettings
                template={state.template}
                programMeta={state.programMeta}
                isEditing={state.mode === "edit" && Boolean(state.templateKey)}
                templateKey={state.templateKey}
                busy={busy}
                apiError={apiError}
                onClearError={() => setApiError(null)}
                onChange={(template) => {
                  const nextOu =
                    template.orgUnitSource === "SELECTED"
                      ? state.selectedOrgUnit || template.defaults?.orgUnit || ""
                      : "";
                  setPartial({
                    template,
                    selectedOrgUnit: nextOu,
                    orgUnitNeedsRevalidate: Boolean(state.validateResult),
                  });
                }}
                onBack={() => goTo(STEP.VALUES)}
                onSave={saveTemplate}
                onValidateWithoutSaving={validateWithoutSaving}
              />
            )}

            {state.step === STEP.VALIDATE && (
              <StepValidate
                result={state.validateResult}
                programMeta={state.programMeta}
                template={state.template}
                busy={busy}
                apiError={apiError}
                onClearError={() => setApiError(null)}
                onBackToMapping={() => goTo(STEP.COLUMNS)}
                onValidate={validateFromStep}
                onImport={doImport}
                selectedOrgUnit={state.selectedOrgUnit}
                onSelectedOrgUnit={setSelectedOrgUnit}
                orgUnitNeedsRevalidate={state.orgUnitNeedsRevalidate}
              />
            )}

            {state.step === STEP.RESULT && (
              <StepImportResult
                result={state.importResult}
                programMeta={state.programMeta}
                template={state.template}
                busy={busy}
                apiError={apiError}
                onClearError={() => setApiError(null)}
                onNewImport={startNewImport}
              />
            )}
          </div>
        )}

        {!busy && state.step !== STEP.LIST && !state.fileId && state.step !== STEP.UPLOAD && (
          <Alert variant="warning" className="mt-3">
            {t("File session missing. Please upload the Excel file again.")}
            <div className="mt-2">
              <Button size="sm" onClick={() => goTo(STEP.UPLOAD)}>
                {t("Go to upload")}
              </Button>
            </div>
          </Alert>
        )}
      </Container>
    </div>
  );
};

export default ImportMapping;
