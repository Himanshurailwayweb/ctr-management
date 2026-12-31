/* =========================================================
   CTR MANAGEMENT SYSTEM
   INITIAL CTR WORKFLOW PREPARATION

   FILE:
   ctr/js/baseline-submit.js

   NEW CONTROLLED WORKFLOW
   ---------------------------------------------------------
   Draft CTR
        ↓
   Prepare Initial CTR Workflow
        ↓
   Controlled PDF Generation
        ↓
   Digital Sign
        ↓
   Forward to Review Officer
        ↓
   Review / Write Back / Forward
        ↓
   Final Digital Sign & Final Approve

   IMPORTANT
   ---------------------------------------------------------
   This file DOES NOT directly submit a CTR for approval.

   OLD RPC REMOVED:
   submit_ctr_baseline_for_approval

   NEW RPC:
   prepare_initial_ctr_workflow
========================================================= */


(function () {

  "use strict";


  /* =====================================================
     SUPABASE CLIENT
  ===================================================== */

  function getSupabaseClient() {

    try {

      if (
        typeof supabaseClient !== "undefined" &&
        supabaseClient &&
        typeof supabaseClient.rpc === "function"
      ) {

        return supabaseClient;

      }

    }

    catch (error) {

      console.warn(
        "Supabase client check:",
        error
      );

    }


    if (
      window.supabaseClient &&
      typeof window.supabaseClient.rpc === "function"
    ) {

      return window.supabaseClient;

    }


    return null;

  }


  /* =====================================================
     SUBMIT / WORKFLOW BUTTON

     Multiple IDs are supported so this remains compatible
     with the current station page while we continue cleanup.
  ===================================================== */

  const submitButton =

    document.getElementById(
      "submitBaseline"
    )

    ||

    document.getElementById(
      "submitBaselineButton"
    )

    ||

    document.getElementById(
      "submitBaselineBtn"
    )

    ||

    document.getElementById(
      "submitCtrBaseline"
    )

    ||

    document.getElementById(
      "submitForApproval"
    )

    ||

    document.querySelector(
      '[data-action="submit-baseline"]'
    );


  /*
     If station.html does not contain the workflow button,
     simply stop this file without breaking the page.
  */

  if (!submitButton) {

    console.warn(
      "Initial CTR workflow button was not found."
    );

    return;

  }


  /* =====================================================
     STATION ID
  ===================================================== */

  function getCurrentStationId() {

    /*
       Preferred source:
       station-context.js / station.js
    */

    try {

      if (
        typeof currentStationId !== "undefined" &&
        currentStationId
      ) {

        return currentStationId;

      }

    }

    catch (error) {

      console.warn(
        "Station global context check:",
        error
      );

    }


    /*
       Fallback:
       station.html?station=<uuid>

       Also accepts:
       ?id=<uuid>
    */

    const parameters =
      new URLSearchParams(
        window.location.search
      );


    return (
      parameters.get("station") ||
      parameters.get("id") ||
      ""
    ).trim();

  }


  /* =====================================================
     CURRENT STATION STATUS
  ===================================================== */

  function getCurrentStationStatus() {

    try {

      if (
        typeof currentStationWorkflowStatus !==
        "undefined"
      ) {

        return (
          currentStationWorkflowStatus ||
          ""
        );

      }

    }

    catch (error) {

      console.warn(
        "Station workflow status check:",
        error
      );

    }


    return "";

  }


  /* =====================================================
     STATUS LOADED
  ===================================================== */

  function isStationWorkflowStatusLoaded() {

    try {

      if (
        typeof stationWorkflowStatusLoaded !==
        "undefined"
      ) {

        return (
          stationWorkflowStatusLoaded ===
          true
        );

      }

    }

    catch (error) {

      console.warn(
        "Station workflow load-state check:",
        error
      );

    }


    /*
       If old global is not available, do not block the
       button. The secure database RPC remains authoritative.
    */

    return true;

  }


  /* =====================================================
     USER STATUS MESSAGE
  ===================================================== */

  function setWorkflowMessage(message) {

    /*
       Existing station.js status display.
    */

    try {

      if (
        typeof setDraftStatus ===
        "function"
      ) {

        setDraftStatus(
          message
        );

        return;

      }

    }

    catch (error) {

      console.warn(
        "Draft status display:",
        error
      );

    }


    console.log(
      "CTR WORKFLOW:",
      message
    );

  }


  /* =====================================================
     BUTTON LABEL
  ===================================================== */

  function setDefaultButtonLabel() {

    submitButton.textContent =
      "Prepare Initial CTR Workflow";

  }


  /* =====================================================
     CAN PREPARE INITIAL CTR
  ===================================================== */

  // Keep the initial workflow separate from alteration submissions.
  const draftSaveControl = document.getElementById("saveCtrDraft");
  const draftStatusLabel = document.getElementById("draftSaveStatus");
  let preparing = false;

  function editingAlteration() {
    return (typeof isAlterationMode !== "undefined" && isAlterationMode) ||
      document.body.dataset.ctrMode === "alteration";
  }

  function canPrepareInitialCtr() {
    if (preparing || editingAlteration() || draftSaveControl?.disabled) {
      return false;
    }

    if (typeof canEditCurrentStationDraft === "function" &&
        !canEditCurrentStationDraft()) {
      return false;
    }

    const stationId =
      getCurrentStationId();


    if (!stationId) {

      return false;

    }


    if (
      !isStationWorkflowStatusLoaded()
    ) {

      return false;

    }


    const stationStatus =
      getCurrentStationStatus();


    /*
       Initial CTR workflow should normally start from DRAFT.

       If status is temporarily unavailable in the frontend,
       do not invent a decision here. The secure RPC will
       perform the authoritative database validation.
    */

    if (
      stationStatus &&
      stationStatus !== "DRAFT"
    ) {

      return false;

    }


    /*
       Respect station builder view-only mode if present.
    */

    if (
      document.body.dataset.stationEditMode ===
      "view"
    ) {

      return false;

    }


    return true;

  }


  /* =====================================================
     UPDATE BUTTON STATE
  ===================================================== */

  function updateSubmitButtonState() {
    if (preparing) return;
    const ready = canPrepareInitialCtr() && getCurrentStationStatus()==="DRAFT" &&
      typeof initialDrawingSaved==="function" && initialDrawingSaved() &&
      !window.CTR_PENDING_REVIEW?.();
    submitButton.style.display = ready ? "" : "none";


    if (editingAlteration()) {
      if (!submitButton.hidden) submitButton.hidden = true;
      submitButton.disabled = true;
      return;
    }

    const stationStatus =
      getCurrentStationStatus();


    /*
       Approved Initial CTR
    */

    if (
      stationStatus ===
      "BASELINE_APPROVED" ||
      stationStatus ===
      "APPROVED"
    ) {

      submitButton.disabled =
        true;


      submitButton.textContent =
        "Initial CTR Approved";


      return;

    }


    /*
       Old/active approval state.

       New PREPARATION workflow itself normally leaves the
       station in DRAFT until first signed forwarding.
    */

    if (
      stationStatus ===
      "UNDER_APPROVAL"
    ) {

      submitButton.disabled =
        true;


      submitButton.textContent =
        "CTR Under Approval";


      return;

    }


    /*
       Initial setup must first have a saved Draft.
    */

    if (
      stationStatus ===
      "INITIAL_SETUP"
    ) {

      submitButton.disabled =
        true;


      submitButton.textContent =
        "Prepare Initial CTR Workflow";


      return;

    }


    if (
      !isStationWorkflowStatusLoaded()
    ) {

      submitButton.disabled =
        true;


      submitButton.textContent =
        "Checking Workflow...";


      return;

    }


    submitButton.disabled =
      !canPrepareInitialCtr();


    setDefaultButtonLabel();

  }

    /* =====================================================
     INITIAL CTR CONTROLLED PDF
  ===================================================== */

  const WORKFLOW_STORAGE_BUCKET =
    "ctr-workflow-documents";


  async function calculatePdfSha256(
    pdfBlob
  ) {

    const buffer =
      await pdfBlob.arrayBuffer();


    const hashBuffer =
      await crypto.subtle.digest(
        "SHA-256",
        buffer
      );


    const hashArray =
      Array.from(
        new Uint8Array(
          hashBuffer
        )
      );


    return hashArray
      .map(
        function (byte) {

          return byte
            .toString(16)
            .padStart(
              2,
              "0"
            );

        }
      )
      .join("");

  }


  function buildGeneratedPdfStoragePath(
    workflowId,
    documentSha256
  ) {

    return (
      workflowId +
      "/generated/" +
      documentSha256 +
      ".pdf"
    );

  }


  async function generatedPdfExists(
    client,
    storagePath
  ) {

    const slashIndex =
      storagePath.lastIndexOf(
        "/"
      );


    const folder =
      storagePath.substring(
        0,
        slashIndex
      );


    const filename =
      storagePath.substring(
        slashIndex + 1
      );


    const {
      data,
      error
    } =
      await client
        .storage
        .from(
          WORKFLOW_STORAGE_BUCKET
        )
        .list(
          folder,
          {
            search:
              filename,

            limit:
              10
          }
        );


    if (error) {

      return false;

    }


    return (
      Array.isArray(
        data
      ) &&
      data.some(
        function (item) {

          return (
            item.name ===
            filename
          );

        }
      )
    );

  }


  async function uploadGeneratedInitialCtrPdf(
    client,
    workflowId,
    pdfBlob,
    documentSha256
  ) {

    const storagePath =
      buildGeneratedPdfStoragePath(
        workflowId,
        documentSha256
      );


    const {
      error
    } =
      await client
        .storage
        .from(
          WORKFLOW_STORAGE_BUCKET
        )
        .upload(
          storagePath,
          pdfBlob,
          {
            contentType:
              "application/pdf",

            cacheControl:
              "3600",

            upsert:
              false
          }
        );


    if (!error) {

      return storagePath;

    }


    /*
       Retry-safe behavior.

       If upload succeeded previously but registration
       failed afterwards, same immutable PDF may already
       exist in storage.
    */

    const exists =
      await generatedPdfExists(
        client,
        storagePath
      );


    if (exists) {

      return storagePath;

    }


    throw error;

  }


  async function registerGeneratedInitialCtrPdf(
    client,
    workflowId,
    storagePath,
    documentSha256
  ) {

    const {
      data,
      error
    } =
      await client.rpc(
        "register_ctr_generated_pdf",
        {

          p_workflow_id:
            workflowId,

          p_storage_path:
            storagePath,

          p_document_sha256:
            documentSha256

        }
      );


    if (error) {

      /*
         Exact same document may already have been
         registered during a previous successful attempt.
      */

      const message =
        String(
          error.message ||
          ""
        );


      if (
        message.includes(
          "already registered"
        )
      ) {

        return {
          success:
            true,

          already_registered:
            true
        };

      }


      throw error;

    }


    return data;

  }


  async function generateAndRegisterInitialCtrPdf(
    client,
    workflowId
  ) {

    if (
      !window
        .CTR_PDF_GENERATOR
        ?.generateBlob
    ) {

      throw new Error(
        "CTR PDF Generator is not available."
      );

    }


    setWorkflowMessage(
      "Generating Initial CTR PDF..."
    );


    submitButton.textContent =
      "Generating Initial CTR PDF...";


    const pdfResult =
      await window
        .CTR_PDF_GENERATOR
        .generateBlob({controlled:true,publishEvent:false,workflowId});


    if (
      !pdfResult?.blob
    ) {

      throw new Error(
        "Initial CTR PDF could not be generated."
      );

    }


    setWorkflowMessage(
      "Calculating document integrity..."
    );


    submitButton.textContent =
      "Checking PDF Integrity...";


    const documentSha256 =
      await calculatePdfSha256(
        pdfResult.blob
      );


    if (
      !documentSha256 ||
      documentSha256.length !== 64
    ) {

      throw new Error(
        "Initial CTR PDF SHA-256 could not be calculated."
      );

    }


    setWorkflowMessage(
      "Uploading Initial CTR controlled PDF..."
    );


    submitButton.textContent =
      "Uploading Initial CTR PDF...";


    const storagePath =
      await uploadGeneratedInitialCtrPdf(
        client,
        workflowId,
        pdfResult.blob,
        documentSha256
      );


    setWorkflowMessage(
      "Registering Initial CTR controlled document..."
    );


    submitButton.textContent =
      "Registering Initial CTR...";


    await assertCurrentDraft();
    if (!initialDrawingSaved()) throw Error("Drawing changed. Save the latest draft before preparing again.");
    const registrationResult =
      await registerGeneratedInitialCtrPdf(
        client,
        workflowId,
        storagePath,
        documentSha256
      );


    if (registrationResult===false || registrationResult?.success===false) throw Error("Could not register the controlled PDF.");


    return {

      workflowId:
        workflowId,

      storagePath:
        storagePath,

      documentSha256:
        documentSha256,

      fileName:
        pdfResult.fileName,

      pageCount:
        pdfResult.pageCount,

      registration:
        registrationResult

    };

  }


  /* =====================================================
     PREPARE INITIAL CTR WORKFLOW
  ===================================================== */

  async function submitBaseline() {
    if (preparing || editingAlteration() || draftSaveControl?.disabled) return;

    const client =
      getSupabaseClient();


    if (!client) {

      window.alert(
        "Supabase connection is not available."
      );

      return;

    }


    const stationId =
      getCurrentStationId();


    if (!stationId) {

      window.alert(
        "Station information is not available."
      );

      return;

    }


    /* ===================================================
       FRONTEND CHECK

       Backend RPC remains the final authority.
    =================================================== */

    if (
      !canPrepareInitialCtr()
    ) {

      const stationStatus =
        getCurrentStationStatus();


      if (
        stationStatus ===
        "INITIAL_SETUP"
      ) {

        window.alert(
          "Please save the Initial CTR as Draft before preparing the approval workflow."
        );

      }

      else if (
        stationStatus ===
        "BASELINE_APPROVED" ||
        stationStatus ===
        "APPROVED"
      ) {

        window.alert(
          "Initial CTR is already approved. Future changes must use the Modification workflow."
        );

      }

      else if (
        stationStatus ===
        "UNDER_APPROVAL"
      ) {

        window.alert(
          "This CTR is already under approval."
        );

      }

      else {

        window.alert(
          "This Initial CTR is not currently ready for workflow preparation."
        );

      }


      return;

    }


    /* ===================================================
       CONFIRMATION
    =================================================== */

    if (typeof initialDrawingSaved === "function" && !initialDrawingSaved()) {
      window.alert("Save Draft before preparing this drawing for approval.");
      return;
    }

    if(window.CTR_PENDING_REVIEW?.()){alert("Complete the imported drawing review first.");return}
    const savedKey=stationDrawingKey();
    const confirmed =
      window.confirm(
        "Prepare Initial CTR Workflow?\n\n" +

        "This creates the route and registers the saved CTR as a private PDF.\n\n" +

        "The preparer reviews the PDF before forwarding. Officers sign at their assigned stages.\n\n" +

        "No Final Approval will occur at this stage."
      );


    if (!confirmed) {

      return;

    }


    preparing = true;

    const originalText =
      submitButton.textContent;


    submitButton.disabled =
      true;


    submitButton.textContent =
      "Preparing Workflow...";


    setWorkflowMessage(
      "Preparing Initial CTR workflow..."
    );


    try {


      await assertCurrentDraft();
      /* =================================================
         CREATE DYNAMIC WORKFLOW

         Actual preparer becomes runtime Step 1.

         Remaining Review / Final Approval stages are copied
         from the configured approval route.
      ================================================= */

      const {data:active,error:lookupError}=await client.from("ctr_workflows")
        .select("id,current_step_order,workflow_status,alteration_id")
        .eq("station_id",stationId).eq("workflow_type","BASELINE").eq("is_closed",false).maybeSingle();
      if(lookupError)throw lookupError;
      if(active&&(active.alteration_id||active.workflow_status!=="PREPARATION"||Number(active.current_step_order)!==1))
        throw Error("This workflow has already advanced. Open Pending Approvals.");
      const {data,error}=active
        ? {data:{success:true,workflow_id:active.id},error:null}
        : await client.rpc("prepare_initial_ctr_workflow",{p_station_id:stationId});

      if (error) {

        throw error;

      }


      console.log(
        "PREPARE INITIAL CTR WORKFLOW RESULT:",
        data
      );


      if (
        !data ||
        data.success !== true
      ) {

        throw new Error(
          data?.message ||
          "Initial CTR workflow could not be prepared."
        );

      }


      const workflowId =
        data.workflow_id;


      if (!workflowId) {

        throw new Error(
          "Workflow was created but Workflow ID was not returned."
        );

      }


      const saved=()=>initialDrawingSaved() && stationDrawingKey()===savedKey;
      async function readPreparation(){
        const {data:w,error}=await client.from("ctr_workflows")
          .select("id,station_id,alteration_id,current_step_order,workflow_status,is_closed,current_document_id")
          .eq("id",workflowId).eq("station_id",stationId).maybeSingle();
        if(error)throw error;
        if(!w||w.id!==workflowId||w.station_id!==stationId||w.alteration_id||w.is_closed||
           Number(w.current_step_order)!==1||w.workflow_status!=="PREPARATION")
          throw Error("The route is no longer in initial preparation. Check Pending Approvals.");
        const {data:ws,error:wsError}=await client.rpc("get_ctr_signing_workspace",{p_workflow_id:workflowId});
        if(wsError)throw wsError;
        if(!ws || ws.is_current_holder!==true || ws.current_step?.step_type!=="PREPARER" ||
           ws.alteration_id || (ws.station_id && ws.station_id!==stationId) ||
           (ws.workflow_id && ws.workflow_id!==workflowId) ||
           (ws.current_document?.document_id||null)!==(w.current_document_id||null))
          throw Error("Unable to confirm the assigned preparer and current document. Check Pending Approvals.");
        if(Number(ws.total_steps)>6)throw Error("The signer supports a maximum of five officers.");
        const pdf=ws.current_document;
        const entry=ws.document_chain?.find(item=>item.document_id===pdf?.document_id);
        return pdf && {...pdf,created_at:entry?.created_at??pdf.created_at};
      }
      let doc=await readPreparation();
      if(doc?.document_id&&doc.created_at){
        const {data:draft,error:readError}=await client.from("ctr_drafts")
          .select("updated_at").eq("station_id",stationId).maybeSingle();
        if(readError)throw readError;
        if(!Number.isFinite(Date.parse(draft?.updated_at))||!Number.isFinite(Date.parse(doc.created_at)))
          throw Error("Could not verify the saved draft date.");
        if(Date.parse(draft.updated_at)>Date.parse(doc.created_at)){
          if(!window.confirm("Your saved drawing is newer than this PDF. Generate a new PDF for review?"))
            throw Error("Existing PDF kept. Generate a fresh PDF before forwarding.");
          await assertCurrentDraft();
          doc=null;
        }
      }
      if(!saved())throw Error("Drawing changed. Save Draft and try again.");
      if(!doc?.document_id){
        const result=await generateAndRegisterInitialCtrPdf(client,workflowId);
        doc=await readPreparation();
        if(!doc?.document_id||(doc.sha256??doc.document_sha256)!==result.documentSha256||doc.storage_path!==result.storagePath)
          throw Error("Could not confirm the registered PDF. Check Pending Approvals before retrying.");
      }else if(!window.confirm("This route already contains a PDF. Open that PDF for comparison with your draft? No new PDF will be registered.")){
        throw Error("Existing PDF kept. Review the current document before forwarding.");
      }
      if(!saved()||doc.document_type!=="GENERATED"||!doc.storage_path)
        throw Error("Verify the latest draft and PDF in Pending Approvals. Nothing was forwarded.");
      setWorkflowMessage("PDF registered. Review the document before forwarding.");
      submitButton.textContent="Open review";
      submitButton.disabled=true;
      window.setTimeout(
        function () {

          window.location.href =
            "workflow-sign.html?workflow=" +
            encodeURIComponent(
              workflowId
            );

        },
        500
      );


    }

    catch (error) {


      console.error(
        "Initial CTR workflow preparation error:",
        error
      );


      const message =
        error?.message ||
        "Initial CTR workflow could not be prepared.";


      setWorkflowMessage(
        message
      );


      /*
         Typical controlled error:

         Approval route is not configured for this station.
         Please contact System Administrator.

         This is intentional until actual officers/routes
         are configured.
      */

      window.alert(
        message
      );


      preparing = false;
      submitButton.textContent =
        originalText;


      updateSubmitButtonState();

    }

  }


  /* =====================================================
     BUTTON EVENT
  ===================================================== */

  submitButton.addEventListener(
    "click",
    submitBaseline
  );


  // The station editor saves asynchronously and may stay open for hours.
  // Listen for the real save and access updates even after the first 10s.
  // Never decide permissions from the label displayed to the user.
  if (typeof MutationObserver === "function") {
    const observer = new MutationObserver(updateSubmitButtonState);
    observer.observe(document.body, {
      attributes: true,
      attributeFilter: ["data-station-edit-mode", "data-ctr-mode"]
    });
    if (draftSaveControl) {
      observer.observe(draftSaveControl, {
        attributes: true, attributeFilter: ["disabled"]
      });
    }
    if (draftStatusLabel) {
      observer.observe(draftStatusLabel, { childList: true, characterData: true, subtree: true });
    }
    // station.js updates visibility on access changes, including alterations.
    // Observe this one attribute only so that the label cannot trigger a loop.
    observer.observe(submitButton, { attributes: true, attributeFilter: ["hidden"] });
  }

  for (const eventName of [
    "ctr-access-ready", "ctr-station-status-changed", "ctr-draft-saved"
  ]) {
    window.addEventListener(eventName, updateSubmitButtonState);
  }

  window.addEventListener("pageshow", (event) => {
    if (event.persisted) preparing = false;
    updateSubmitButtonState();
  });

  /* =====================================================
     INITIAL STATE
  ===================================================== */

  updateSubmitButtonState();


})();