
/* =========================================================
   CTR MANAGEMENT SYSTEM
   DIGITAL SIGNING WORKSPACE
   INITIAL CTR + ALTERATION CTR
========================================================= */

(() => {

  "use strict";

  /* ================= CONFIG ================= */

  const STORAGE_BUCKET = "ctr-workflow-documents";
  const LOCAL_DSC_SIGNER_URL = "http://localhost:5183";
  const URL_LIFETIME = 300;
  const MAX_PDF_SIZE = 25 * 1024 * 1024;
  const DEFAULT_SIGNATURE_METHOD = "DSC";

  /* ================= ELEMENTS ================= */

  const signingStatus =
    document.getElementById("signingStatus");

  const signingHeroStatus =
    document.getElementById("signingHeroStatus");

  const signingStation =
    document.getElementById("signingStation");

  const signingStationCode =
    document.getElementById("signingStationCode");

  const signingRecordName =
    document.getElementById("signingRecordName");

  const signingCurrentStage =
    document.getElementById("signingCurrentStage");

  const signingStepProgress =
    document.getElementById("signingStepProgress");

  const signingAssignedName =
    document.getElementById("signingAssignedName");

  const signingAssignedDesignation =
    document.getElementById("signingAssignedDesignation");

  const currentDocumentStatus =
    document.getElementById("currentDocumentStatus");

  const currentDocumentType =
    document.getElementById("currentDocumentType");

  const currentDocumentSignedAt =
    document.getElementById("currentDocumentSignedAt");

  const openCurrentDocument =
    document.getElementById("openCurrentDocument");

  const downloadCurrentDocument =
    document.getElementById("downloadCurrentDocument");

  const dscBridgeStatusBox =
    document.getElementById("dscBridgeStatusBox");

  const dscBridgeStatus =
    document.getElementById("dscBridgeStatus");

  const dscBridgeDetail =
    document.getElementById("dscBridgeDetail");

  const refreshDscBridge =
    document.getElementById("refreshDscBridge");

  const signWithDscButton =
    document.getElementById("signWithDscButton");

  const dscSignerResult =
    document.getElementById("dscSignerResult");

  const dscSignerName =
    document.getElementById("dscSignerName");

  const dscCertificateInfo =
    document.getElementById("dscCertificateInfo");

  const dscSignedAt =
    document.getElementById("dscSignedAt");

  const signedPdfFile =
    document.getElementById("signedPdfFile");

  const signedFileResult =
    document.getElementById("signedFileResult");

  const signatureReference =
    document.getElementById("signatureReference");

  const manualSignedConfirmation =
    document.getElementById("manualSignedConfirmation");

  const verifySignedDocument =
    document.getElementById("verifySignedDocument");

  const signingRemarks =
    document.getElementById("signingRemarks");

  const completeSigningAction =
    document.getElementById("completeSigningAction");


  /* ================= RETURN BUTTON ================= */

  const returnForCorrectionButton =
    document.createElement("button");

  returnForCorrectionButton.type = "button";

  returnForCorrectionButton.id =
    "returnForCorrectionButton";

  returnForCorrectionButton.textContent =
    "Return for Correction";

  returnForCorrectionButton.hidden = true;

  returnForCorrectionButton.style.cssText = `
    margin-left:10px;
    padding:10px 16px;
    border:1px solid #b85c5c;
    background:#ffffff;
    color:#9b3030;
    border-radius:6px;
    cursor:pointer;
  `;

  completeSigningAction?.insertAdjacentElement(
    "afterend",
    returnForCorrectionButton
  );


  /* ================= STATE ================= */

  let workflowId = null;
  let workspace = null;

  let selectedSignedFile = null;
  let selectedSignedFileHash = null;
  let selectedSignedFileVerified = false;

  let selectedSigningSource = null;
  let bridgeSignatureValidated = false;

  let signingActionRunning = false;

  let dscBridgeAvailable = false;
  let dscBridgeInfo = null;


  /* ================= SUPABASE ================= */

  function getSupabaseClient() {

    try {

      if (
        typeof supabaseClient !== "undefined" &&
        supabaseClient &&
        typeof supabaseClient.rpc === "function"
      ) {
        return supabaseClient;
      }

    } catch (_) {}

    return window.supabaseClient || null;

  }


  async function waitForSupabaseClient() {

    for (let attempt = 0; attempt < 100; attempt++) {

      const client = getSupabaseClient();

      if (client) {
        return client;
      }

      await new Promise(
        resolve => setTimeout(resolve, 50)
      );

    }

    return null;

  }


  /* ================= DISPLAY HELPERS ================= */

  function displayValue(value, fallback = "—") {

    if (
      value === null ||
      value === undefined ||
      String(value).trim() === ""
    ) {
      return fallback;
    }

    return String(value).trim();

  }


  function formatDateTime(value) {

    if (!value) return "—";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return "—";
    }

    return date.toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });

  }


  function getWorkflowId() {

    const params = new URLSearchParams(
      window.location.search
    );

    return (
      params.get("workflow") ||
      params.get("id") ||
      ""
    ).trim();

  }


  function getStageName(stepType) {

    if (stepType === "PREPARER") {
      return "Preparation";
    }

    if (stepType === "FINAL_APPROVAL") {
      return "Final Approval";
    }

    return "Officer Review";

  }


  function getDocumentTypeName(type) {

    if (type === "GENERATED") {
      return "CTR Drawing PDF";
    }

    if (type === "SIGNED_FORWARD") {
      return "Digitally Signed CTR PDF";
    }

    if (type === "FINAL_SIGNED") {
      return "Final Approved Signed CTR PDF";
    }

    return "CTR PDF";

  }


  function getDownloadFilename(suffix = "") {

    const stationCode = displayValue(
      workspace?.station_code,
      "STATION"
    ).replace(/[^a-zA-Z0-9_-]/g, "_");

    const record = displayValue(
      workspace?.record_name,
      "CTR"
    ).replace(/[^a-zA-Z0-9_-]/g, "_");

    return `${stationCode}_${record}${suffix}.pdf`;

  }


  /* ================= STATUS ================= */

  function showStatus(message, type = "normal") {

    if (!signingStatus) return;

    signingStatus.hidden = false;
    signingStatus.textContent = message;

    if (type === "error") {

      signingStatus.style.background = "#fff4f4";
      signingStatus.style.borderColor = "#dfbcbc";
      signingStatus.style.color = "#8a3434";

      return;

    }

    if (type === "success") {

      signingStatus.style.background = "#f3f8f4";
      signingStatus.style.borderColor = "#bfd6c3";
      signingStatus.style.color = "#356345";

      return;

    }

    signingStatus.style.background = "#f8fafc";
    signingStatus.style.borderColor = "#d3dde7";
    signingStatus.style.color = "#526b82";

  }


  /* ================= WORKSPACE ================= */

  async function fetchWorkspace() {

    const client = await waitForSupabaseClient();

    if (!client) {
      throw new Error(
        "Supabase connection is unavailable."
      );
    }

    const { data, error } = await client.rpc(
      "get_ctr_signing_workspace",
      {
        p_workflow_id: workflowId
      }
    );

    if (error) throw error;

    if (!data || data.workflow_id !== workflowId) {
      throw new Error(
        "CTR signing workflow could not be loaded."
      );
    }

    return data;

  }


  function isAlterationWorkflow(record = workspace) {

    const type = String(
      record?.workflow_type || ""
    ).trim().toUpperCase();

    const name = String(
      record?.record_name || ""
    ).trim().toLowerCase();

    return (
      Boolean(record?.alteration_id) ||
      [
        "ALTERATION",
        "MODIFICATION",
        "CORRECTION"
      ].includes(type) ||
      /\b(alteration|modification|correction)\b/.test(name)
    );

  }


  function preparer(w=workspace) {
    return w?.current_step?.step_type==="PREPARER" || Number(w?.current_step_order??w?.current_step?.step_order)===1;
  }
  function canSign(record = workspace) {
    if(preparer(record)) return false;

    return (
      record?.is_current_holder === true &&
      record?.is_closed !== true &&
      (!record?.current_step?.step_status || record.current_step.step_status === "CURRENT") &&
      (
        record?.can_sign_and_forward === true ||
        record?.can_final_approve === true
      )
    );

  }


  function canReturn(record = workspace) {

    return (
      isAlterationWorkflow(record) &&
      record?.is_current_holder === true &&
      canSign(record)
    );

  }


  function pdfHash(doc){
    const value=String(doc?.sha256??doc?.document_sha256??"").toLowerCase();
    if(doc?.document_sha256!=null && value!==String(doc.document_sha256).toLowerCase())return "";
    return /^[a-f0-9]{64}$/.test(value)?value:"";
  }

  function nextRecipient(record){
    const step=record?.route?.find?.(s=>Number(s.step_order)===2);
    if(!step)return "";
    const value=String(step.assigned_name||"").trim();
    const role=String(step.assigned_designation||"").trim();
    const name=/^(?:user|user name not recorded|unknown|not recorded|—|-|)$/i.test(value)?"Name missing":value;
    return name+(!role||/not recorded/i.test(role)?"":" · "+role);
  }

  function workspaceFingerprint(record) {

    return JSON.stringify([

      record?.workflow_id ?? null, record?.station_id ?? null, nextRecipient(record),
      record?.workflow_status ?? null, record?.current_step?.step_type ?? null,
      record?.current_document?.document_id ?? null,

      record?.current_document?.storage_path ?? null,
      pdfHash(record?.current_document),

      record?.current_step?.step_id ??
      record?.current_step?.id ??
      null,

      record?.current_step_order ??
      record?.current_step?.step_order ??
      null,

      record?.current_step?.assigned_user_id ?? null,

      record?.is_current_holder ?? null,

      record?.can_sign_and_forward === true,

      record?.can_final_approve === true,

      isAlterationWorkflow(record),

      record?.alteration_id ?? null

    ]);

  }


  async function refreshWorkspaceBeforeAction(action="sign") {

    const previous = workspaceFingerprint(workspace);

    const latest = await fetchWorkspace();

    workspace = latest;

    if (previous !== workspaceFingerprint(latest)) {

      resetSignedFileState();

      renderWorkspace();

      throw new Error(
        "CTR workflow or PDF changed. Review the current record and try again."
      );

    }

    if (action==="prepare" ? !canHandoff(latest) : !canSign(latest)) {

      resetSignedFileState();

      renderWorkspace();

      throw new Error(
        "This signing action is no longer assigned to you."
      );

    }

    return latest;

  }


  /* ================= RENDER WORKSPACE ================= */

  function renderWorkspace() {

    const currentStep = workspace?.current_step || {};

    if (signingStation) {
      signingStation.textContent =
        displayValue(workspace?.station_name);
    }

    if (signingStationCode) {
      signingStationCode.textContent =
        displayValue(workspace?.station_code);
    }

    if (signingRecordName) {
      signingRecordName.textContent =
        displayValue(workspace?.record_name, "CTR Record");
    }

    if (signingCurrentStage) {
      signingCurrentStage.textContent =
        getStageName(currentStep.step_type);
    }

    if (signingStepProgress) {

      signingStepProgress.textContent =
        `Step ${workspace?.current_step_order || "—"} of ${workspace?.total_steps || "—"}`;

    }

    if (signingAssignedName) {

      signingAssignedName.textContent =
        displayValue(
          currentStep.assigned_name,
          "Not recorded"
        );

    }

    if (signingAssignedDesignation) {

      signingAssignedDesignation.textContent =
        displayValue(
          currentStep.assigned_designation
        );

    }

    const documentRecord = workspace?.current_document;

    if (currentDocumentStatus) {

      currentDocumentStatus.textContent =
        documentRecord
          ? "Current CTR PDF"
          : "PDF not available";

    }

    if (currentDocumentType) {

      currentDocumentType.textContent =
        documentRecord
          ? getDocumentTypeName(
              documentRecord.document_type
            )
          : "—";

    }

    if (currentDocumentSignedAt) {

      currentDocumentSignedAt.textContent =
        formatDateTime(documentRecord?.signed_at);

    }

    if (openCurrentDocument) {

      openCurrentDocument.disabled =
        !documentRecord?.storage_path;

    }

    if (downloadCurrentDocument) {

      downloadCurrentDocument.disabled =
        !documentRecord?.storage_path;

    }

    configureActionMode();

  }


  const sendInitial=document.getElementById("forwardInitial");
  const handoff=window.CTR_INITIAL_FORWARD_RPC;
  let handoffUncertain=false;
  function canHandoff(w){
    return preparer(w)&&w.current_step?.step_type==="PREPARER"&&Number(w.current_step_order??w.current_step.step_order)===1&&
      w.is_current_holder===true&&!w.is_closed&&!isAlterationWorkflow(w)&&
      w.current_document?.document_type==="GENERATED"&&!!w.current_document?.document_id&&
      !!w.current_document.storage_path&&/^[a-z][a-z0-9_]+$/.test(handoff||'');
  }
  function showPreparation(){
    const isPrep=preparer();
    const assigned=canSign();
    const label=isPrep?"Review CTR":assigned?"Digital Signing":"CTR details";
    const text=(id,value)=>{const el=document.getElementById(id);if(el)el.textContent=value};
    text("workflowBreadcrumb","CTR Management / Pending Approvals / "+label);
    text("workflowTag",isPrep?"CTR PREPARATION":assigned?"CTR DIGITAL SIGNING":"CTR WORKFLOW");
    text("workflowHeading",label);
    text("workflowHint",isPrep?"Check the drawing before sending it for approval. No DSC is needed at this step.":
      assigned?"Check the PDF, sign with your DSC and submit the signed document.":"You can view the current document and its assigned officer.");
    text("workflowActionTitle",isPrep?"Submit CTR":assigned?"Submit signed CTR":"Current holder");
    const viewOnly=!isPrep&&!assigned;
    const action=document.getElementById("workflowActionTitle")?.closest("section");
    if(action)action.style.display=viewOnly?"none":"";
    if(viewOnly) signingHeroStatus.textContent="Read only";
    document.getElementById('preparerPanel').hidden=!isPrep;
    for(const el of [signWithDscButton?.closest('section'),completeSigningAction?.parentElement,
        document.querySelector('.workflow-action-note'),document.getElementById('signingRemarks')?.parentElement]){
      if(el)el.style.display=(isPrep||viewOnly)?'none':'';
    }
    if(!isPrep){sendInitial.disabled=true;return;}
    signingHeroStatus.textContent='Preparation';
    const recipient=nextRecipient(workspace);
    const next=document.getElementById('preparerRecipient');
    if(next){
      next.hidden=!recipient;
      next.textContent=recipient.startsWith('Name missing')?
        'First reviewer name missing. Verify the assigned account in Administration before forwarding.':
        'Next recipient · '+recipient;
    }
    sendInitial.disabled=!canHandoff(workspace)||signingActionRunning||handoffUncertain;
    document.getElementById('preparerText').textContent=isAlterationWorkflow()?
      'Resume this submission from the alteration draft.':!workspace.current_document?.document_id?
      'Open the saved station draft to prepare its PDF.':workspace.is_current_holder!==true?
      'Only the current preparer can forward the PDF.':!handoff?
      'Review the registered PDF. The administrator must connect the initial forwarding function before this document can be sent.':
      'Open PDF to check the latest saved drawing. Forwarding locks the draft.';
  }
  sendInitial.addEventListener('click',async()=>{
    if(signingActionRunning||handoffUncertain||!canHandoff(workspace))return;
    const recipient=nextRecipient(workspace);
    const question=recipient.startsWith("Name missing")?
      "Reviewer name missing. Continue only if you have verified the assigned account in Administration. Forward and lock the draft?":
      "Forward this checked initial PDF to "+(recipient||"the first reviewer")+" and lock the draft?";
    if(!confirm(question))return;
    signingActionRunning=true;sendInitial.disabled=true;
    try{
      await refreshWorkspaceBeforeAction("prepare");
      if(!canHandoff(workspace))throw Error("The preparation stage has changed.");
      const documentId=workspace.current_document.document_id;
      const expected=pdfHash(workspace.current_document);
      if(!expected)throw Error("Missing or inconsistent PDF hash. Refresh and check the registered PDF.");
      const actual=await validatePdf(new Blob([await fetchCurrentPdfBytes()],{type:"application/pdf"}));
      if(actual!==expected)throw Error("PDF differs from the registered copy. Nothing was forwarded.");
      const client=await waitForSupabaseClient();
      handoffUncertain=true;
      const {data,error}=await client.rpc(handoff,{p_workflow_id:workflowId,p_document_id:documentId});
      if(error)throw error;
      if(data?.success!==true || (data.workflow_id && data.workflow_id!==workflowId)
         || (data.document_id && data.document_id!==documentId))throw Error("Forwarding was not confirmed. Refresh Pending Approvals.");
      workspace=await fetchWorkspace();renderWorkspace();
      if(preparer()||Number(workspace.current_step_order)!==2||workspace.current_document?.document_id!==documentId||pdfHash(workspace.current_document)!==expected)
        throw Error("Unable to confirm the new holder. Check Pending Approvals before retrying.");
      showStatus("Forwarded to "+displayValue(workspace.current_step?.assigned_name,"the next officer")+".","success");
    }catch(e){
      const message=e.message||"Unable to verify forwarding.";
      showStatus(handoffUncertain?message+" Check Pending Approvals before retrying.":message,"error")
    }
    finally{signingActionRunning=false;showPreparation()}
  });

  function configureActionMode() {

    const finalApproval =
      workspace?.can_final_approve === true;

    const canForward =
      workspace?.can_sign_and_forward === true;

    const canReturnForCorrection = canReturn();

    if (signingHeroStatus) {

      if (finalApproval) {

        signingHeroStatus.textContent =
          "● Final Approval";

      } else if (canForward) {

        signingHeroStatus.textContent =
          "● Ready for Signing";

      } else {

        signingHeroStatus.textContent =
          "● Read Only";

      }

    }

    if (completeSigningAction) {

      completeSigningAction.textContent =
        finalApproval
          ? "Submit & Final Approve"
          : "Submit & Forward";

    }

    returnForCorrectionButton.hidden =
      !canReturnForCorrection;

    returnForCorrectionButton.disabled =
      !canReturnForCorrection ||
      signingActionRunning;

    updateSigningReadiness();
    updateDscButtonState();
    showPreparation();

  }


  /* ================= PDF STORAGE URL ================= */

  async function createDocumentUrl(
    storagePath,
    download = false
  ) {

    if (!storagePath) {
      throw new Error(
        "PDF storage path is missing."
      );
    }

    const client = await waitForSupabaseClient();

    const options = download
      ? {
          download: getDownloadFilename()
        }
      : undefined;

    const { data, error } = await client
      .storage
      .from(STORAGE_BUCKET)
      .createSignedUrl(
        storagePath,
        URL_LIFETIME,
        options
      );

    if (error) throw error;

    if (!data?.signedUrl) {
      throw new Error(
        "Temporary PDF link could not be created."
      );
    }

    return data.signedUrl;

  }


  /* ================= OPEN PDF ================= */

  async function openCurrentPdf() {

    const local =
      selectedSignedFileVerified &&
      selectedSignedFile;

    const path =
      workspace?.current_document?.storage_path;

    if (!local && !path) {

      showStatus(
        "CTR PDF is not available.",
        "error"
      );

      return;

    }

    let tab;
    let localUrl;

    try {

      tab = window.open("about:blank", "_blank");

      if (!tab) {

        throw new Error(
          "Allow pop-ups to open the CTR PDF."
        );

      }

      tab.opener = null;

      if (local) {

        localUrl = URL.createObjectURL(local);

        tab.location.replace(localUrl);

        setTimeout(
          () => URL.revokeObjectURL(localUrl),
          60000
        );

      } else {

        const url = await createDocumentUrl(path);

        tab.location.replace(url);

      }

      showStatus(
        local
          ? "Digitally signed PDF opened."
          : "CTR PDF opened."
      );

    } catch (error) {

      tab?.close();

      if (localUrl) {
        URL.revokeObjectURL(localUrl);
      }

      showStatus(
        error?.message || "Unable to open PDF.",
        "error"
      );

    }

  }


  /* ================= DOWNLOAD PDF ================= */

  async function downloadCurrentPdf() {

    try {

      if (
        selectedSignedFileVerified &&
        selectedSignedFile
      ) {

        downloadSignedFileLocally();

        showStatus(
          "Signed PDF download requested.",
          "success"
        );

        return;

      }

      const path =
        workspace?.current_document?.storage_path;

      if (!path) {
        throw new Error(
          "CTR PDF is not available."
        );
      }

      const url = await createDocumentUrl(path, true);

      const link = document.createElement("a");

      link.href = url;
      link.rel = "noopener";

      document.body.appendChild(link);

      link.click();
      link.remove();

      showStatus("PDF download requested.");

    } catch (error) {

      showStatus(
        error?.message || "Unable to download PDF.",
        "error"
      );

    }

  }


  async function fetchCurrentPdfBytes() {

    const path =
      workspace?.current_document?.storage_path;

    if (!path) {
      throw new Error(
        "Current CTR PDF is unavailable."
      );
    }

    const url = await createDocumentUrl(path, false);

    const response = await fetch(url, {
      cache: "no-store"
    });

    if (!response.ok) {
      throw new Error(
        "Unable to read current CTR PDF."
      );
    }

    return response.arrayBuffer();

  }


  /* ================= PDF VALIDATION ================= */

  async function calculateSha256(file) {

    const buffer = await file.arrayBuffer();

    const digest = await crypto.subtle.digest(
      "SHA-256",
      buffer
    );

    return Array.from(new Uint8Array(digest))
      .map(
        byte => byte
          .toString(16)
          .padStart(2, "0")
      )
      .join("");

  }


  async function validatePdf(file) {

    if (!file) {
      throw new Error(
        "PDF file is unavailable."
      );
    }

    if (file.size > MAX_PDF_SIZE) {
      throw new Error(
        "PDF exceeds allowed size."
      );
    }

    const firstBytes = new Uint8Array(
      await file.slice(0, 5).arrayBuffer()
    );

    const header = String.fromCharCode(
      ...firstBytes
    );

    if (header !== "%PDF-") {
      throw new Error(
        "Selected file is not a valid PDF."
      );
    }

    return calculateSha256(file);

  }


  function resetSignedFileState() {

    if (signatureReference) {
      signatureReference.value = "";
    }

    if (signedPdfFile) {
      signedPdfFile.value = "";
    }

    if (manualSignedConfirmation) {
      manualSignedConfirmation.checked = false;
    }

    selectedSignedFile = null;
    selectedSignedFileHash = null;
    selectedSignedFileVerified = false;
    selectedSigningSource = null;
    bridgeSignatureValidated = false;

    if (signedFileResult) {

      signedFileResult.hidden = true;
      signedFileResult.innerHTML = "";

    }

    if (dscSignerResult) {
      dscSignerResult.hidden = true;
    }

    updateSigningReadiness();

  }


  function renderSignedFile(file) {

    if (signedFileResult) {

      signedFileResult.hidden = false;

      signedFileResult.textContent =
        `✓ ${file.name}`;

    }

  }


  /* ================= LOCAL DSC SIGNER ================= */

  async function fetchLocalSigner(
    path,
    options = {},
    timeoutMs = 120000
  ) {

    const controller = new AbortController();

    const timeout = setTimeout(
      () => controller.abort(),
      timeoutMs
    );

    try {

      return await fetch(
        `${LOCAL_DSC_SIGNER_URL}${path}`,
        {
          cache: "no-store",
          credentials: "omit",
          ...options,
          signal: controller.signal
        }
      );

    } finally {

      clearTimeout(timeout);

    }

  }


  function selectCertificate(certificates) {

    if (!Array.isArray(certificates)) {
      return null;
    }

    return certificates.find(certificate => {

      const subject = String(
        certificate?.subject || ""
      );

      const issuer = String(
        certificate?.issuer || ""
      );

      return (
        certificate?.hasPrivateKey === true &&
        !subject.toLowerCase().includes("cn=localhost") &&
        subject.toLowerCase() !== issuer.toLowerCase()
      );

    }) || null;

  }


  /* ================= CHECK DSC TOKEN ================= */

  async function checkDscBridge() {

    dscBridgeAvailable = false;
    dscBridgeInfo = null;

    if (dscBridgeStatus) {

      dscBridgeStatus.textContent =
        "Checking DSC Signer...";

    }

    if (dscBridgeDetail) {

      dscBridgeDetail.textContent =
        "Checking local signing service.";

    }

    if (dscBridgeStatusBox) {
      dscBridgeStatusBox.dataset.state = "checking";
    }

    try {

      const healthResponse = await fetchLocalSigner(
        "/health",
        {
          method: "GET"
        },
        5000
      );

      if (!healthResponse.ok) {
        throw new Error(
          "Local signer health check failed."
        );
      }

      const health = await healthResponse.json();

      if (health?.success !== true) {
        throw new Error(
          "CTR Local Signer is not ready."
        );
      }

      /* Check PDF signing engine */

      if (health?.signerEngineAvailable === false) {

        dscBridgeAvailable = false;

        dscBridgeInfo = {
          health,
          certificate: null
        };

        if (dscBridgeStatus) {

          dscBridgeStatus.textContent =
            "Signer Installed";

        }

        if (dscBridgeDetail) {

          dscBridgeDetail.textContent =
            "PDF signing engine is unavailable. Reinstall CTR Local Signer.";

        }

        if (dscBridgeStatusBox) {

          dscBridgeStatusBox.dataset.state =
            "error";

        }

        updateDscButtonState();

        return false;

      }

      /* Check DSC certificate */

      let certificatePayload = null;

      try {

        const certificateResponse =
          await fetchLocalSigner(
            "/certificates",
            {
              method: "GET"
            },
            5000
          );

        if (certificateResponse.ok) {

          certificatePayload =
            await certificateResponse.json();

        }

      } catch (error) {

        console.warn(
          "DSC certificate check:",
          error
        );

      }

      const certificate = selectCertificate(
        certificatePayload?.certificates
      );

      if (!certificate) {

        dscBridgeAvailable = false;

        dscBridgeInfo = {

          health,
          certificate: null,

          certificates:
            certificatePayload?.certificates || []

        };

        if (dscBridgeStatus) {

          dscBridgeStatus.textContent =
            "Signer Installed";

        }

        if (dscBridgeDetail) {

          dscBridgeDetail.textContent =
            "DSC Token Not Connected";

        }

        if (dscBridgeStatusBox) {

          dscBridgeStatusBox.dataset.state =
            "warning";

        }

        updateDscButtonState();

        return false;

      }

      /* DSC ready */

      dscBridgeAvailable = true;

      dscBridgeInfo = {

        health,
        certificate,

        certificates:
          certificatePayload?.certificates || []

      };

      if (dscBridgeStatus) {

        dscBridgeStatus.textContent =
          "Ready to Sign";

      }

      if (dscBridgeDetail) {

        dscBridgeDetail.textContent =
          certificate?.subject
            ? "DSC token detected"
            : "DSC detected";

      }

      if (dscBridgeStatusBox) {

        dscBridgeStatusBox.dataset.state =
          "ready";

      }

      updateDscButtonState();

      return true;

    } catch (error) {

      console.error(
        "CTR Local Signer check:",
        error
      );

      dscBridgeAvailable = false;
      dscBridgeInfo = null;

      if (dscBridgeStatus) {

        dscBridgeStatus.textContent =
          "Signer Not Installed";

      }

      if (dscBridgeDetail) {

        dscBridgeDetail.textContent =
          "Install or start CTR Local Signer on this computer.";

      }

      if (dscBridgeStatusBox) {

        dscBridgeStatusBox.dataset.state =
          "error";

      }

      updateDscButtonState();

      return false;

    }

  }


  function updateDscButtonState() {

    if (!signWithDscButton) return;

    signWithDscButton.disabled = !(
      dscBridgeAvailable &&
      workspace?.current_document?.document_id &&
      canSign() &&
      !signingActionRunning
    );

  }


  function getDscSigningReason() {

    const designation = displayValue(
      workspace?.current_step?.assigned_designation,
      "Officer"
    );

    return workspace?.can_final_approve === true

      ? `Final CTR Approval - ${designation}`

      : `CTR Approval - ${designation}`;

  }


  async function getLocalSignerError(response) {

    const text = await response.text();

    try {

      const parsed = JSON.parse(text);

      return (
        parsed?.detail ||
        parsed?.message ||
        parsed?.title ||
        text
      );

    } catch (_) {

      return text;

    }

  }


  /* =====================================================
     SIGN CURRENT CTR WITH DSC
  ===================================================== */

  async function signCurrentPdfWithDsc() {

    if (signingActionRunning) return;

    signingActionRunning = true;

    configureActionMode();

    try {

      if (
        !dscBridgeAvailable &&
        !(await checkDscBridge())
      ) {
        return;
      }

      resetSignedFileState();

      showStatus(
        "Checking current workflow..."
      );

      await refreshWorkspaceBeforeAction();

      const canAct =
        workspace?.can_sign_and_forward === true ||
        workspace?.can_final_approve === true;

      if (!canAct) {

        throw new Error(
          "This signing action is not assigned to you."
        );

      }

      showStatus(
        "Preparing CTR drawing for DSC signing..."
      );

      const pdfBytes = await fetchCurrentPdfBytes();

      const sourceFile = new File(
        [pdfBytes],
        getDownloadFilename(),
        {
          type: "application/pdf"
        }
      );

      const sourceFingerprint =
        workspaceFingerprint(workspace);

      const sourceHash =
        await validatePdf(sourceFile);

      const registeredHash =
        pdfHash(workspace?.current_document);

      if (
        !registeredHash ||
        String(registeredHash).toLowerCase() !== sourceHash
      ) {

        throw new Error(
          "Current PDF does not match the registered document hash."
        );

      }

      const formData = new FormData();

      formData.append(
        "pdf",
        sourceFile,
        sourceFile.name
      );

      formData.append(
        "reason",
        getDscSigningReason()
      );

      formData.append(
        "location",
        "Indian Railways"
      );


      /* ==========================================
         SIGNATURE SLOT
         Step 1 = Preparer, no mandatory DSC
         Step 2 = Signature Row 1
         Step 3 = Signature Row 2
      ========================================== */

      const currentWorkflowStep = Math.max(
        1,
        Number(
          workspace?.current_step_order ||
          workspace?.current_step?.step_order ||
          1
        )
      );

      const signerDesignation = displayValue(
        workspace?.current_step?.assigned_designation,
        "Railway Officer"
      );

      const signatureSlot =
        currentWorkflowStep - 1;

      if (
        !Number.isInteger(signatureSlot) ||
        signatureSlot < 1 ||
        signatureSlot > 5
      ) {

        throw new Error(
          "Unsupported signature row. Check the configured approval route and PDF signer layout."
        );

      }

      formData.append(
        "designation",
        signerDesignation
      );

      formData.append(
        "signatureSlot",
        String(signatureSlot)
      );


      /* Request DSC PIN */

      showStatus(
        "Waiting for DSC PIN / token confirmation..."
      );

      signWithDscButton.disabled = true;

      const response = await fetchLocalSigner(
        "/sign",
        {
          method: "POST",
          body: formData
        }
      );

      if (!response.ok) {

        throw new Error(
          await getLocalSignerError(response)
        );

      }

      const signedBlob = await response.blob();

      const signedFile = new File(
        [signedBlob],
        getDownloadFilename("_signed"),
        {
          type: "application/pdf"
        }
      );

      const hash = await validatePdf(signedFile);

      if (hash === sourceHash) {

        throw new Error(
          "The local signer returned an unchanged PDF."
        );

      }

      await refreshWorkspaceBeforeAction();

      if (
        sourceFingerprint !==
        workspaceFingerprint(workspace)
      ) {

        throw new Error(
          "The workflow changed during signing. Sign the current PDF again."
        );

      }

      selectedSignedFile = signedFile;

      selectedSignedFileHash = hash;

      selectedSignedFileVerified = true;

      selectedSigningSource = "bridge";

      bridgeSignatureValidated = true;

      const certificate =
        dscBridgeInfo?.certificate;

      if (signatureReference) {

        signatureReference.value =
          certificate?.thumbprint

            ? `DSC-CERT:${certificate.thumbprint}`

            : `DSC-PDF:${hash
                .slice(0, 24)
                .toUpperCase()}`;

      }

      if (dscSignerResult) {

        dscSignerResult.hidden = false;

      }

      if (dscSignerName) {

        dscSignerName.textContent =

          workspace?.current_step?.assigned_name ||

          "DSC signature applied";

      }

      if (dscCertificateInfo) {

        dscCertificateInfo.textContent =
          "Digital signature embedded in PDF";

      }

      if (dscSignedAt) {

        dscSignedAt.textContent =
          formatDateTime(
            new Date().toISOString()
          );

      }

      renderSignedFile(signedFile);

      showStatus(
        "✓ DSC signature applied. Submit to continue workflow.",
        "success"
      );

      updateSigningReadiness();

    } catch (error) {

      console.error(
        "DSC signing:",
        error
      );

      showStatus(
        error?.message || "DSC signing failed.",
        "error"
      );

      resetSignedFileState();

    } finally {

      signingActionRunning = false;

      configureActionMode();

    }

  }


  /* ================= MANUAL FALLBACK DISABLED ================= */

  async function handleManualFile() {

    if (signingActionRunning) return;

    if (signedPdfFile) {
      signedPdfFile.value = "";
    }

    if (manualSignedConfirmation) {
      manualSignedConfirmation.checked = false;
    }

    showStatus(
      "Use Sign with DSC. Manual PDF upload cannot verify the required digital signature.",
      "error"
    );

  }


  /* ================= SIGNING READINESS ================= */

  function isSigningReady() {

    return Boolean(

      selectedSignedFile &&

      selectedSignedFileHash &&

      selectedSignedFileVerified &&

      selectedSigningSource === "bridge" &&

      bridgeSignatureValidated === true &&

      workspace?.current_document?.document_id &&

      canSign() &&

      !signingActionRunning

    );

  }


  function updateSigningReadiness() {

    if (completeSigningAction) {

      completeSigningAction.disabled =
        !isSigningReady();

    }

    if (returnForCorrectionButton) {

      returnForCorrectionButton.disabled =
        signingActionRunning ||
        !canReturn();

    }

    if (refreshDscBridge) {

      refreshDscBridge.disabled =
        signingActionRunning;

    }

    updateDscButtonState();

  }


  /* ================= SIGNED PDF STORAGE ================= */

  function buildStoragePath() {

    const folder =
      workspace?.can_final_approve
        ? "final"
        : "signed";

    return (
      `${workflowId}/` +
      `${folder}/` +
      `${selectedSignedFileHash}.pdf`
    );

  }


  async function uploadSignedPdf() {

    const client =
      await waitForSupabaseClient();

    const path = buildStoragePath();

    const { error } = await client
      .storage
      .from(STORAGE_BUCKET)
      .upload(
        path,
        selectedSignedFile,
        {
          contentType: "application/pdf",
          cacheControl: "3600",
          upsert: false
        }
      );

    if (!error) {

      return path;

    }

    /* Recover an identical previous upload */

    const existing = await client
      .storage
      .from(STORAGE_BUCKET)
      .download(path);

    if (
      !existing.error &&
      existing.data &&
      await calculateSha256(existing.data) ===
        selectedSignedFileHash
    ) {

      return path;

    }

    throw error;

  }


  /* ================= RPC RESULT CHECK ================= */

  function ensureRpcSuccess(data, message) {

    const result =
      Array.isArray(data) && data.length === 1
        ? data[0]
        : data;

    if (
      result?.success === false || result?.ok === false ||
      !(result === true || result?.success === true || result?.ok === true) ||
      (result?.workflow_id!=null && result.workflow_id!==workflowId) ||
      (result?.source_document_id!=null && result.source_document_id!==workspace.current_document.document_id)
    ) {

      throw new Error(
        result?.message ||
        result?.error ||
        (message+" Check Pending Approvals before retrying.")
      );

    }

    return data;

  }


  /* =====================================================
     SIGN AND FORWARD
  ===================================================== */

  async function performSignAndForward(storagePath) {

    const client =
      await waitForSupabaseClient();

    const { data, error } = await client.rpc(
      "sign_and_forward_ctr",
      {

        p_workflow_id:
          workflowId,

        p_source_document_id:
          workspace.current_document.document_id,

        p_signature_method:
          DEFAULT_SIGNATURE_METHOD,

        p_signature_reference:

          signatureReference?.value?.trim() ||

          `DSC-PDF:${selectedSignedFileHash}`,

        p_signed_document_path:
          storagePath,

        p_signed_document_sha256:
          selectedSignedFileHash,

        p_remarks:
          signingRemarks?.value?.trim() || null

      }
    );

    if (error) throw error;

    return ensureRpcSuccess(
      data,
      "Sign and Forward failed."
    );

  }


  /* =====================================================
     FINAL SIGN AND APPROVE

     INITIAL CTR
     ALTERATION CTR
  ===================================================== */

  async function performFinalApproval(storagePath) {

    const client =
      await waitForSupabaseClient();

    if (!client) {

      throw new Error(
        "Supabase connection is unavailable."
      );

    }

    const rpcName = isAlterationWorkflow()

      ? "final_sign_and_approve_alteration_ctr"

      : "final_sign_and_approve_initial_ctr";

    const { data, error } = await client.rpc(
      rpcName,
      {

        p_workflow_id:
          workflowId,

        p_source_document_id:
          workspace.current_document.document_id,

        p_signature_method:
          DEFAULT_SIGNATURE_METHOD,

        p_signature_reference:

          signatureReference?.value?.trim() ||

          `DSC-PDF:${selectedSignedFileHash}`,

        p_final_signed_document_path:
          storagePath,

        p_final_signed_document_sha256:
          selectedSignedFileHash,

        p_remarks:
          signingRemarks?.value?.trim() || null

      }
    );

    if (error) throw error;

    return ensureRpcSuccess(
      data,
      "Final approval failed."
    );

  }


  /* =====================================================
     RETURN ALTERATION FOR CORRECTION

     Mandatory Remarks
     No DSC Required
     Original Preparer
  ===================================================== */

  async function returnCurrentAlterationForCorrection() {

    if (signingActionRunning) return;

    if (!canReturn()) {

      showStatus(
        "This CTR cannot be returned for correction by the current user.",
        "error"
      );

      return;

    }

    const remarks =
      signingRemarks?.value?.trim() || "";

    if (!remarks) {

      showStatus(
        "Enter correction remarks before returning the CTR.",
        "error"
      );

      signingRemarks?.focus();

      return;

    }

    const confirmed = window.confirm(

      "Return this CTR Alteration for correction?\n\n" +

      "It will go back to the original preparer and pass through the approval chain again."

    );

    if (!confirmed) return;

    signingActionRunning = true;

    configureActionMode();

    try {

      showStatus(
        "Checking current workflow stage..."
      );

      await refreshWorkspaceBeforeAction();

      if (!canReturn()) {

        throw new Error(
          "This workflow is no longer assigned to you for correction return."
        );

      }

      const client =
        await waitForSupabaseClient();

      if (!client) {

        throw new Error(
          "Supabase connection is unavailable."
        );

      }

      showStatus(
        "Returning CTR for correction..."
      );

      const { data, error } = await client.rpc(
        "return_alteration_for_correction",
        {

          p_workflow_id:
            workflowId,

          p_remarks:
            remarks

        }
      );

      if (error) throw error;

      const result =
        Array.isArray(data) && data.length === 1
          ? data[0]
          : data;

      if (result?.success !== true) {

        throw new Error(
          result?.message ||
          "CTR could not be returned for correction."
        );

      }

      resetSignedFileState();

      showStatus(
        "CTR returned for correction successfully.",
        "success"
      );

      if (signingHeroStatus) {

        signingHeroStatus.textContent =
          "● Returned for Correction";

      }

      window.setTimeout(() => {

        window.location.href =
          "approvals.html";

      }, 900);

    } catch (error) {

      signingActionRunning = false;

      showStatus(
        error?.message ||
        "CTR could not be returned for correction.",
        "error"
      );

      configureActionMode();

    }

  }


  /* ================= AUTO DOWNLOAD SIGNED PDF ================= */

  function downloadSignedFileLocally() {

    if (!selectedSignedFile) return;

    const url = URL.createObjectURL(
      selectedSignedFile
    );

    const link = document.createElement("a");

    link.href = url;

    link.download = selectedSignedFile.name;

    document.body.appendChild(link);

    link.click();

    link.remove();

    window.setTimeout(() => {

      URL.revokeObjectURL(url);

    }, 1000);

  }


  /* =====================================================
     COMPLETE WORKFLOW ACTION
  ===================================================== */

  async function completeWorkflowSigning() {

    if (
      signingActionRunning ||
      !isSigningReady()
    ) {
      return;
    }

    const finalApproval =
      workspace?.can_final_approve === true;

    const confirmed = window.confirm(

      finalApproval

        ? "Confirm Final Approval?\n\nThe digitally signed PDF will become the final approved CTR."

        : "Confirm Digital Sign & Forward?\n\nThis signed PDF will be forwarded to the next officer."

    );

    if (!confirmed) return;

    signingActionRunning = true;

    configureActionMode();

    let committed = false;

    try {

      showStatus(
        "Rechecking signed PDF..."
      );

      const freshHash =
        await calculateSha256(selectedSignedFile);

      if (freshHash !== selectedSignedFileHash) {

        throw new Error(
          "Signed PDF changed after verification."
        );

      }

      await refreshWorkspaceBeforeAction();

      if (
        (workspace?.can_final_approve === true) !==
        finalApproval
      ) {

        throw new Error(
          "Approval stage changed. Review the workflow again."
        );

      }

      showStatus(
        "Saving digitally signed CTR PDF..."
      );

      const storagePath =
        await uploadSignedPdf();

      await refreshWorkspaceBeforeAction();

      showStatus(

        finalApproval

          ? "Completing Final Approval..."

          : "Forwarding signed CTR..."

      );

      if (finalApproval) {

        await performFinalApproval(
          storagePath
        );

      } else {

        await performSignAndForward(
          storagePath
        );

      }

      committed = true;


      /* Download the actual signed PDF */

      let downloadRequested = false;

      try {

        downloadSignedFileLocally();

        downloadRequested = true;

      } catch (downloadError) {

        console.error(
          "Signed PDF download:",
          downloadError
        );

      }

      const result = finalApproval

        ? "Final signed CTR approved."

        : "Signed CTR forwarded.";

      showStatus(

        result +

        (
          downloadRequested

            ? " PDF download requested."

            : " Use Download PDF to save the signed document."
        ),

        "success"

      );

      if (signingHeroStatus) {

        signingHeroStatus.textContent =
          finalApproval

            ? "● Final Approved"

            : "● Forwarded";

      }

      if (downloadRequested) {

        window.setTimeout(() => {

          window.location.href =
            finalApproval

              ? "approved.html"

              : "approvals.html";

        }, 1500);

      }

    } catch (error) {

      if (!committed) {

        signingActionRunning = false;

        configureActionMode();

      }

      showStatus(

        committed

          ? "CTR action completed. Refresh the approvals page."

          : (
              error?.message ||
              "Signing action failed."
            ),

        committed ? "success" : "error"

      );

    }

  }


  /* ================= LOAD WORKSPACE ================= */

  async function loadSigningWorkspace() {

    workflowId = getWorkflowId();

    if (!workflowId) {

      showStatus(
        "Workflow ID is missing.",
        "error"
      );

      return;

    }

    try {

      showStatus(
        "Loading CTR signing workspace..."
      );

      workspace = await fetchWorkspace();

      renderWorkspace();
      if(preparer()){showStatus(workspace.current_document?.storage_path?"Review the prepared PDF.":"Prepare the PDF from the saved draft.");return}
      if(!canSign()){showStatus("This workflow is assigned to another officer or is already closed.");return}

      if (
        !workspace?.current_document?.storage_path
      ) {

        showStatus(
          "Generate the CTR drawing PDF before digital signing.",
          "error"
        );

      } else {

        showStatus(
          "Review the latest CTR PDF and apply DSC."
        );

      }

      await checkDscBridge();

    } catch (error) {

      console.error(error);

      showStatus(
        error?.message ||
        "Unable to load signing workspace.",
        "error"
      );

    }

  }


  /* ================= MANDATORY DSC ================= */

  if (signedPdfFile) {

    signedPdfFile.disabled = true;

  }

  if (verifySignedDocument) {

    verifySignedDocument.disabled = true;

  }

  if (manualSignedConfirmation) {

    manualSignedConfirmation.disabled = true;

  }

  if (signatureReference) {

    signatureReference.readOnly = true;

  }

  updateSigningReadiness();


  /* ================= EVENT LISTENERS ================= */

  openCurrentDocument?.addEventListener(
    "click",
    openCurrentPdf
  );

  downloadCurrentDocument?.addEventListener(
    "click",
    downloadCurrentPdf
  );

  refreshDscBridge?.addEventListener(
    "click",
    checkDscBridge
  );

  signWithDscButton?.addEventListener(
    "click",
    signCurrentPdfWithDsc
  );

  signedPdfFile?.addEventListener(
    "change",
    handleManualFile
  );

  verifySignedDocument?.addEventListener(
    "click",
    handleManualFile
  );

  manualSignedConfirmation?.addEventListener(
    "change",
    updateSigningReadiness
  );

  completeSigningAction?.addEventListener(
    "click",
    completeWorkflowSigning
  );

  returnForCorrectionButton?.addEventListener(
    "click",
    returnCurrentAlterationForCorrection
  );


  /* ================= INITIALIZE ================= */

  if (document.readyState === "loading") {

    document.addEventListener(
      "DOMContentLoaded",
      loadSigningWorkspace
    );

  } else {

    loadSigningWorkspace();

  }

})();
