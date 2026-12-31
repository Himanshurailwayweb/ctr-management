/* =========================================================
   CTR GENERATED PDF -> WORKFLOW DOCUMENT BRIDGE
   STABLE VERSION
========================================================= */

(() => {

  "use strict";


  const STORAGE_BUCKET =
    "ctr-workflow-documents";


  /* =====================================================
     SUPABASE CLIENT
  ===================================================== */

  function getSupabaseClient() {

    try {

      if (
        typeof supabaseClient !==
          "undefined" &&
        supabaseClient &&
        typeof supabaseClient.rpc ===
          "function"
      ) {

        return supabaseClient;

      }

    }

    catch (error) {

      console.warn(
        "Supabase global check:",
        error
      );

    }


    if (
      window.supabaseClient &&
      typeof window.supabaseClient.rpc ===
        "function"
    ) {

      return window.supabaseClient;

    }


    return null;

  }


  async function waitForSupabaseClient() {

    for (
      let attempt = 0;
      attempt < 100;
      attempt += 1
    ) {

      const client =
        getSupabaseClient();


      if (client) {

        return client;

      }


      await new Promise(
        resolve =>
          setTimeout(
            resolve,
            50
          )
      );

    }


    return null;

  }


  /* =====================================================
     WORKFLOW ID
  ===================================================== */

  function getWorkflowId() {

    return (
      new URLSearchParams(
        window.location.search
      )
        .get("workflow") ||
      ""
    ).trim();

  }


  /* =====================================================
     SHA-256
  ===================================================== */

  async function sha256(blob) {

    const buffer =
      await blob.arrayBuffer();


    const digest =
      await crypto.subtle.digest(
        "SHA-256",
        buffer
      );


    return Array
      .from(
        new Uint8Array(
          digest
        )
      )
      .map(
        byte =>
          byte
            .toString(16)
            .padStart(2, "0")
      )
      .join("");

  }


  /* =====================================================
     REGISTER GENERATED PDF
  ===================================================== */

  async function registerGeneratedPdf(
    detail
  ) {

    const workflowId =
      getWorkflowId();


    /*
      Normal station page:
      Generate/download only.

      Workflow station page:
      Generate + register same PDF.
    */

    if (!workflowId) {

      console.log(
        "CTR PDF generated outside workflow."
      );

      return null;

    }


    const blob =
      detail?.blob;


    if (
      !(blob instanceof Blob)
    ) {

      throw new Error(
        "Generated CTR PDF Blob is unavailable."
      );

    }


    const client =
      await waitForSupabaseClient();


    if (!client) {

      throw new Error(
        "Supabase connection is unavailable."
      );

    }


    const pdfHash =
      await sha256(
        blob
      );


    const storagePath =
      `${workflowId}/generated/${pdfHash}.pdf`;


    /* =================================================
       UPLOAD IMMUTABLE PDF
    ================================================= */

    const {
      error: uploadError
    } =
      await client
        .storage
        .from(
          STORAGE_BUCKET
        )
        .upload(
          storagePath,
          blob,
          {
            contentType:
              "application/pdf",

            cacheControl:
              "3600",

            upsert:
              false
          }
        );


    /*
      Same exact hash may already exist.
      Never overwrite it.
    */

    if (uploadError) {

      const message =
        String(
          uploadError.message ||
          ""
        ).toLowerCase();


      const alreadyExists =
        message.includes(
          "already exists"
        ) ||
        message.includes(
          "duplicate"
        ) ||
        message.includes(
          "resource already exists"
        );


      if (!alreadyExists) {

        throw uploadError;

      }

    }


    /* =================================================
       REGISTER AS WORKFLOW CURRENT DOCUMENT
    ================================================= */

    const {
      data,
      error
    } =
      await client.rpc(
        "register_generated_ctr_pdf",
        {

          p_workflow_id:
            workflowId,

          p_storage_path:
            storagePath,

          p_document_sha256:
            pdfHash

        }
      );


    if (error) {

      throw error;

    }


    window.CTR_LAST_REGISTERED_PDF = {

      workflowId,

      storagePath,

      sha256:
        pdfHash,

      result:
        data

    };


    console.log(
      "CTR workflow drawing PDF registered:",
      window.CTR_LAST_REGISTERED_PDF
    );


    return (
      window.CTR_LAST_REGISTERED_PDF
    );

  }


  /* =====================================================
     EVENT LISTENER
  ===================================================== */

  window.addEventListener(
    "ctr-pdf-generated",

    async event => {

      try {

        await registerGeneratedPdf(
          event.detail
        );

      }

      catch (error) {

        console.error(
          "Workflow PDF registration failed:",
          error
        );


        alert(
          "CTR PDF was generated, but could not be attached to the approval workflow.\n\n" +
          (
            error?.message ||
            "Unknown error"
          )
        );

      }

    }
  );


  /* =====================================================
     PUBLIC API
  ===================================================== */

  window.CTR_WORKFLOW_PDF_BRIDGE = {

    registerGeneratedPdf,

    getWorkflowId,

    getSupabaseClient

  };


  console.log(
    "CTR Workflow PDF Bridge ready."
  );


})();