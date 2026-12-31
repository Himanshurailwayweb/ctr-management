/* =========================================================
   CTR MANAGEMENT SYSTEM
   CTR PDF GENERATOR

   VERSION 1.0.0

   PURPOSE
   ---------------------------------------------------------
   - Generate one controlled engineering PDF.
   - All Station CTR racks included.
   - All Location Box drawings included.
   - Uses the SAME live SVG drawing already visible.
   - Does not duplicate drawing logic.
   - A3 landscape sheets in rack and location order.
   - Draft / Version / Date metadata.
   - Exposes generated PDF Blob for later workflow upload.

========================================================= */

(function () {

  "use strict";


  const VERSION =
    "1.0.0";


  const PAGE_FORMAT =
    "a3";


  const PAGE_ORIENTATION =
    "landscape";


  const PAGE_MARGIN =
    10;


  const HEADER_HEIGHT =
    17;


  const FOOTER_HEIGHT =
    10;


  const SVG_CAPTURE_DELAY =
    180;


  let pdfBusy =
    false;


  let lastGeneratedPdf =
    null;


  let lastGeneratedFileName =
    "";


  let lastGeneratedPageCount =
    0;


  /* =====================================================
     BASIC HELPERS
  ===================================================== */

  function delay(
    milliseconds
  ) {

    return new Promise(
      function (resolve) {

        window.setTimeout(
          resolve,
          milliseconds
        );

      }
    );

  }


  async function waitFrames(
    count = 2
  ) {

    for (
      let index = 0;
      index < count;
      index++
    ) {

      await new Promise(
        function (resolve) {

          window.requestAnimationFrame(
            resolve
          );

        }
      );

    }

  }


  function cleanText(
    value,
    fallback = ""
  ) {

    const text =
      String(
        value ?? ""
      )
        .replace(
          /\s+/g,
          " "
        )
        .trim();


    return text ||
      fallback;

  }


  function safeFileName(
    value
  ) {

    return cleanText(
      value,
      "STATION"
    )
      .replace(
        /[^a-zA-Z0-9_-]+/g,
        "_"
      )
      .replace(
        /_+/g,
        "_"
      )
      .replace(
        /^_+|_+$/g,
        ""
      );

  }


  function formatDateTime(
    value = new Date()
  ) {

    const date =
      value instanceof Date
        ? value
        : new Date(value);


    return date.toLocaleString(
      "en-IN",
      {

        day:
          "2-digit",

        month:
          "short",

        year:
          "numeric",

        hour:
          "2-digit",

        minute:
          "2-digit"

      }
    );

  }


  /* =====================================================
     PAGE INFORMATION
  ===================================================== */

  function getStationName() {

    return (

      cleanText(
        document
          .querySelector(
            ".station-hero h2"
          )
          ?.textContent
      )

      ||

      cleanText(
        document
          .querySelector(
            ".topbar h1"
          )
          ?.textContent
          ?.replace(
            /\s+CTR$/i,
            ""
          )
      )

      ||

      "STATION"

    );

  }


  function getSummaryValue(
    labelText
  ) {

    const cards =
      Array.from(
        document.querySelectorAll(
          ".station-summary-grid .summary-card"
        )
      );


    const target =
      cards.find(
        function (card) {

          const label =
            cleanText(
              card
                .querySelector(
                  "span"
                )
                ?.textContent
            )
              .toLowerCase();


          return (
            label ===
            labelText
              .toLowerCase()
          );

        }
      );


    if (!target) {

      return "";

    }


    return cleanText(
      target
        .querySelector(
          "strong"
        )
        ?.textContent
    );

  }


  function getDocumentVersion() {
  // A proposed alteration has no new approved version number yet.
  if (typeof isAlterationMode !== "undefined" && isAlterationMode) return "Alteration";

  const rawVersion =
    getSummaryValue(
      "Current Version"
    );


  const normalized =
    String(
      rawVersion || ""
    )
      .trim()
      .toUpperCase();


  if (
    !normalized ||
    normalized === "V0" ||
    normalized === "0" ||
    normalized === "INITIAL"
  ) {

    return "Initial CTR";

  }


  return rawVersion;

}


  function getCtrStatus() {
  if (typeof isAlterationMode !== "undefined" && isAlterationMode)
    return currentAlterationStatus || "DRAFT";

  return (
    getSummaryValue(
      "CTR Status"
    ) ||
    "DRAFT"
  );

}


/* =====================================================
   APPROVAL / DSC SIGNATURE SHEET
===================================================== */

const APPROVAL_SIGNATURE_ROWS = 6;


/* -----------------------------------------------------
   HERO DETAIL
----------------------------------------------------- */

function getHeroDetail(
  label
) {

  const text =
    cleanText(
      document
        .querySelector(
          ".station-hero p"
        )
        ?.textContent
    );


  if (!text) {
    return "";
  }


  const prefix =
    `${label}:`
      .toLowerCase();


  const part =
    text
      .split("•")
      .map(
        item =>
          item.trim()
      )
      .find(
        item =>
          item
            .toLowerCase()
            .startsWith(
              prefix
            )
      );


  if (!part) {
    return "";
  }


  return cleanText(
    part.substring(
      part.indexOf(":") + 1
    )
  );

}


/* -----------------------------------------------------
   CURRENT USER
----------------------------------------------------- */

function actualName(value) {
  const name=cleanText(value);
  return /^(?:user|user name not recorded|name missing|not recorded|unknown|—|-)$/i.test(name)?'':name;
}

/* -----------------------------------------------------
   WORKFLOW ID
----------------------------------------------------- */

function getWorkflowIdForPdf() {

  return (
    new URLSearchParams(
      window.location.search
    )
      .get(
        "workflow"
      ) ||
    ""
  )
    .trim();

}


/* -----------------------------------------------------
   SUPABASE CLIENT
----------------------------------------------------- */

function getPdfSupabaseClient() {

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

  catch (_) {

    // Ignore global lookup error.

  }


  return (
    window.supabaseClient ||
    null
  );

}


/* -----------------------------------------------------
   APPROVAL SHEET METADATA
----------------------------------------------------- */

async function getApprovalSheetMeta(overrideId) {

  const workflowId = overrideId || getWorkflowIdForPdf();


  let workspace =
    null;


  /*
    When generated for an active approval workflow,
    use the frozen workflow metadata.
  */

  if (workflowId) {

    try {

      const client =
        getPdfSupabaseClient();


      if (client) {

        const {
          data,
          error
        } =
          await client.rpc(
            "get_ctr_signing_workspace",
            {
              p_workflow_id:
                workflowId
            }
          );


        if (!error && data) {

          workspace =
            data;

        }

        else if (error) {

          console.warn(
            "Approval metadata RPC:",
            error
          );

        }

      }

    }

    catch (error) {

      console.warn(
        "Approval sheet workflow metadata:",
        error
      );

    }

  }


  if(workspace && window.CTR_STATION_PAGE && (
      (workspace.station_id && workspace.station_id!==currentStationId) ||
      (workspace.workflow_id && workspace.workflow_id!==workflowId) ||
      (workspace.alteration_id && (!isAlterationMode || workspace.alteration_id!==currentAlterationId))))
    throw Error("The workflow does not match the selected drawing.");
  if(overrideId && (!workspace || (workspace.workflow_id && workspace.workflow_id!==overrideId) ||
      (workspace.station_id && workspace.station_id!==currentStationId))) throw Error("Could not verify approval metadata for this station.");
  if(overrideId && (workspace.current_step?.step_type!=="PREPARER" || workspace.is_current_holder!==true ||
     (window.CTR_STATION_PAGE && isAlterationMode && workspace.alteration_id && workspace.alteration_id!==currentAlterationId)))
    throw Error("Unable to confirm the current preparer or alteration.");
  if(Number(workspace?.total_steps)>6) throw Error("The local signer supports up to five officer signatures.");
  const currentStep =
    workspace?.current_step ||
    {};


  const totalSteps =
    Math.min(
      APPROVAL_SIGNATURE_ROWS,
      Math.max(
        1,
        Number(
          workspace
            ?.total_steps
        ) || 3
      )
    );


  const recordName =
    cleanText(
      workspace
        ?.record_name,
      getDocumentVersion()
    );


  const stationName =
    cleanText(
      workspace
        ?.station_name,
      getStationName()
    );


  const stationCode =
    cleanText(
      workspace
        ?.station_code,
      getHeroDetail(
        "Code"
      )
    );


  const divisionName =
    cleanText(
      workspace
        ?.division_name ||
      workspace
        ?.division,
      getHeroDetail(
        "Division"
      )
    ) || "—";


  // Use the preparer frozen in this workflow, never an officer viewing a PDF.
  const preparer = currentStep.step_type==='PREPARER' ? currentStep :
    workspace?.route?.find?.(s=>s.step_type==='PREPARER');
  const profile=window.ctrAccess?.profile;
  const userId=window.ctrAccess?.user?.id;
  const ownProfile=!!profile?.id && profile.id===userId && profile.is_active!==false;
  const mayUseProfile=ownProfile && (!workflowId ||
    (currentStep.step_type==='PREPARER' && currentStep.assigned_user_id===userId && workspace?.is_current_holder===true));
  const madeByName=actualName(preparer?.assigned_name) ||
    (mayUseProfile ? actualName(profile.full_name) : '');
  const role=cleanText(preparer?.assigned_designation);
  const madeByDesignation=(/^(?:designation not recorded|not recorded|—|-)$/i.test(role)?'':role) ||
    (mayUseProfile?cleanText(profile.designation):'');
  if(overrideId&&!madeByName)
    throw Error('Preparer name missing. Verify your profile and the assigned preparer before registering the PDF.');

  return {

    stationName,

    stationCode,

    division:
      divisionName,

    alterationNumber:
      recordName ||
      "Initial CTR",

    documentDate:
      formatDateTime(
        new Date()
      ),

    alterationMadeBy:
      madeByName || "Name pending verification",

    madeByDesignation,

    totalSteps

  };

}


/* =====================================================
   PAGE 1
   CTR APPROVAL & DIGITAL SIGNATURE SHEET

   IMPORTANT:
   Engineering drawings do NOT start on this page.

   Java DSC signer will use the DIGITAL SIGNATURE
   cells on this page only.
===================================================== */

function drawApprovalSheet(
  pdf,
  meta
) {

  const pageWidth =
    pdf.internal
      .pageSize
      .getWidth();


  const pageHeight =
    pdf.internal
      .pageSize
      .getHeight();


  const left =
    12;


  const right =
    pageWidth - 12;


  /* ---------------------------------------------------
     TITLE
  --------------------------------------------------- */

  pdf.setTextColor(
    15,
    38,
    67
  );


  pdf.setFont(
    "helvetica",
    "bold"
  );


  pdf.setFontSize(
    17
  );


  pdf.text(
    "CTR APPROVAL & DIGITAL SIGNATURE SHEET",
    pageWidth / 2,
    18,
    {
      align:
        "center"
    }
  );


  pdf.setFont(
    "helvetica",
    "normal"
  );


  pdf.setFontSize(
    8
  );


  pdf.setTextColor(
    90,
    105,
    120
  );


  pdf.text(
    "West Central Railway - Signalling Engineering",
    pageWidth / 2,
    24,
    {
      align:
        "center"
    }
  );


  /* ---------------------------------------------------
     DOCUMENT INFORMATION
  --------------------------------------------------- */

  const infoTop =
    34;


  const infoHeight =
    38;


  pdf.setDrawColor(
    120,
    135,
    150
  );


  pdf.setLineWidth(
    0.3
  );


  pdf.rect(
    left,
    infoTop,
    right - left,
    infoHeight
  );


  pdf.line(
    pageWidth / 2,
    infoTop,
    pageWidth / 2,
    infoTop +
      infoHeight
  );


  function infoField(
    label,
    value,
    x,
    y
  ) {

    pdf.setFont(
      "helvetica",
      "bold"
    );


    pdf.setFontSize(
      7
    );


    pdf.setTextColor(
      90,
      105,
      120
    );


    pdf.text(
      label.toUpperCase(),
      x,
      y
    );


    pdf.setFontSize(
      10
    );


    pdf.setTextColor(
      20,
      45,
      75
    );


    pdf.text(
      cleanText(
        value,
        "—"
      ),
      x,
      y + 6,
      {
        maxWidth:
          175
      }
    );

  }


  const stationDisplay =
    meta.stationCode

      ? `${meta.stationName} (${meta.stationCode})`

      : meta.stationName;


  infoField(
    "Station Name",
    stationDisplay,
    left + 6,
    infoTop + 8
  );


  infoField(
    "Division Name",
    meta.division,
    pageWidth / 2 + 6,
    infoTop + 8
  );


  infoField(
    "CTR / Alteration Number",
    meta.alterationNumber,
    left + 6,
    infoTop + 25
  );


  infoField(
    "Date",
    meta.documentDate,
    pageWidth / 2 + 6,
    infoTop + 25
  );


  /* ---------------------------------------------------
     CTR / ALTERATION MADE BY
  --------------------------------------------------- */

  const madeByTop =
    76;


  pdf.setFillColor(
    246,
    248,
    250
  );


  pdf.rect(
    left,
    madeByTop,
    right - left,
    17,
    "FD"
  );


  pdf.setFont(
    "helvetica",
    "bold"
  );


  pdf.setFontSize(
    7
  );


  pdf.setTextColor(
    90,
    105,
    120
  );


  pdf.text(
    "CTR / ALTERATION MADE BY",
    left + 6,
    madeByTop + 6
  );


  const madeBy =
    [
      meta.alterationMadeBy,
      meta.madeByDesignation
    ]
      .filter(
        Boolean
      )
      .join(
        " / "
      );


  pdf.setFontSize(
    10
  );


  pdf.setTextColor(
    20,
    45,
    75
  );


  pdf.text(
    madeBy || "—",
    left + 6,
    madeByTop + 12,
    {
      maxWidth:
        right -
        left -
        12
    }
  );


  /* ---------------------------------------------------
     DSC SIGNATURE REGISTER
  --------------------------------------------------- */

  const tableTop =
    100;


  const rowHeight =
    28;


  const col = {

    serial:
      left,

    stage:
      left + 14,

    officer:
      left + 69,

    date:
      left + 184,

    signature:
      left + 239,

    end:
      right

  };


  /* TABLE HEADER */

  pdf.setFillColor(
    233,
    239,
    245
  );


  pdf.setDrawColor(
    155,
    165,
    175
  );


  pdf.rect(
    left,
    tableTop - 10,
    right - left,
    10,
    "FD"
  );


  const verticals = [

    col.serial,

    col.stage,

    col.officer,

    col.date,

    col.signature,

    col.end

  ];


  for (
    let index = 1;
    index <
      verticals.length - 1;
    index++
  ) {

    pdf.line(
      verticals[index],
      tableTop - 10,
      verticals[index],
      tableTop
    );

  }


  pdf.setFont(
    "helvetica",
    "bold"
  );


  pdf.setFontSize(
    7
  );


  pdf.setTextColor(
    35,
    65,
    95
  );


  pdf.text(
    "S.NO",
    col.serial + 3,
    tableTop - 4
  );


  pdf.text(
    "WORKFLOW STAGE",
    col.stage + 3,
    tableTop - 4
  );


  pdf.text(
    "OFFICER / DESIGNATION",
    col.officer + 3,
    tableTop - 4
  );


  pdf.text(
    "SIGNED DATE",
    col.date + 3,
    tableTop - 4
  );


  pdf.text(
    "DIGITAL SIGNATURE",
    col.signature + 3,
    tableTop - 4
  );


  /* ---------------------------------------------------
     SIGNATURE ROWS
  --------------------------------------------------- */

  const totalRows =
    Math.min(
      APPROVAL_SIGNATURE_ROWS,
      Math.max(
        Number(
          meta.totalSteps
        ) || 3,
        2
      )
    );


  for (
    let row = 0;
    row < totalRows;
    row++
  ) {

    const y =
      tableTop +
      row *
        rowHeight;


    pdf.setDrawColor(
      155,
      165,
      175
    );


    pdf.rect(
      left,
      y,
      right - left,
      rowHeight
    );


    for (
      let index = 1;
      index <
        verticals.length - 1;
      index++
    ) {

      pdf.line(
        verticals[index],
        y,
        verticals[index],
        y + rowHeight
      );

    }


 let stage =
  "Reviewed & Recommended By";


if (row === 0) {

  stage =
    "Prepared / Modified By";

}

else if (
  row ===
  totalRows - 1
) {

  stage =
    "Final Approval";

}


    pdf.setFont(
      "helvetica",
      "normal"
    );


    pdf.setFontSize(
      8
    );


    pdf.setTextColor(
      35,
      55,
      75
    );


    pdf.text(
      String(
        row + 1
      ),
      col.serial + 5,
      y + 14
    );


    pdf.text(
      stage,
      col.stage + 4,
      y + 14,
      {
        maxWidth:
          48
      }
    );


    /*
      Officer / date / DSC cells remain blank here.

      The local DSC signing engine fills the correct
      signature row during each workflow signing step.

      No DSC will be placed over an engineering drawing.
    */

  }


  /* ---------------------------------------------------
     PAGE NOTE
  --------------------------------------------------- */

  pdf.setFont(
    "helvetica",
    "normal"
  );


  pdf.setFontSize(
    7
  );


  pdf.setTextColor(
    90,
    100,
    110
  );


  pdf.text(
    "Digital signatures are applied sequentially and previous cryptographic signatures remain preserved.",
    left,
    pageHeight - 14
  );


  pdf.text(
    "Engineering drawings start from Page 2.",
    right,
    pageHeight - 14,
    {
      align:
        "right"
    }
  );

}
  /* =====================================================
     PDF STATUS
  ===================================================== */

  function ensurePdfStatus() {

    let status =
      document.getElementById(
        "ctrPdfStatus"
      );


    if (status) {

      return status;

    }


    const saveSection =
      document.querySelector(
        ".ctr-save-controls > div:first-child"
      );


    if (!saveSection) {

      return null;

    }


    status =
      document.createElement(
        "small"
      );


    status.id =
      "ctrPdfStatus";


    status.textContent = "";


    status.style.display =
      "block";


    status.style.marginTop =
      "4px";


    status.style.color =
      "#607487";


    saveSection.appendChild(
      status
    );


    return status;

  }


  function setPdfStatus(
    message,
    type = "normal"
  ) {

    const status =
      ensurePdfStatus();


    if (!status) {

      return;

    }


    status.textContent =
      message;


    if (
      type === "error"
    ) {

      status.style.color =
        "#9b2d2d";

      return;

    }


    if (
      type === "success"
    ) {

      status.style.color =
        "#31663c";

      return;

    }


    status.style.color =
      "#607487";

  }


  /* =====================================================
     JSPDF
  ===================================================== */

  function getJsPdfClass() {

    return (
      window
        .jspdf
        ?.jsPDF ||
      null
    );

  }


  function requirePdfLibrary() {

    const JsPdf =
      getJsPdfClass();


    if (!JsPdf) {

      throw new Error(
        "PDF library is not loaded. Check the jsPDF script in station.html."
      );

    }


    return JsPdf;

  }


  /* =====================================================
     SVG STYLE INLINE

     Connection drawings use CSS classes.
     Before converting to an image, computed CSS is copied
     directly into the cloned SVG.
  ===================================================== */

  const SVG_STYLE_PROPERTIES = [

    "fill",

    "fill-opacity",

    "stroke",

    "stroke-width",

    "stroke-opacity",

    "stroke-linecap",

    "stroke-linejoin",

    "stroke-dasharray",

    "font-family",

    "font-size",

    "font-weight",

    "font-style",

    "text-anchor",

    "dominant-baseline",

    "paint-order",

    "opacity",

    "visibility",

    "display",

    "shape-rendering"

  ];


  function copyComputedStyle(
    source,
    target
  ) {

    if (
      !source ||
      !target ||
      source.nodeType !== 1 ||
      target.nodeType !== 1
    ) {

      return;

    }


    const computed =
      window.getComputedStyle(
        source
      );


    SVG_STYLE_PROPERTIES.forEach(
      function (
        property
      ) {

        const value =
          computed.getPropertyValue(
            property
          );


        if (
          value &&
          value !== "normal"
        ) {

          target.style.setProperty(
            property,
            value
          );

        }

      }
    );

  }


  function cloneSvgWithStyles(
    originalSvg
  ) {

    const clone =
      originalSvg.cloneNode(
        true
      );


    clone.setAttribute(
      "xmlns",
      "http://www.w3.org/2000/svg"
    );


    clone.setAttribute(
      "xmlns:xlink",
      "http://www.w3.org/1999/xlink"
    );


    copyComputedStyle(
      originalSvg,
      clone
    );


    const sourceElements =
      originalSvg.querySelectorAll(
        "*"
      );


    const clonedElements =
      clone.querySelectorAll(
        "*"
      );


    sourceElements.forEach(
      function (
        source,
        index
      ) {

        const target =
          clonedElements[
            index
          ];


        if (target) {

          copyComputedStyle(
            source,
            target
          );

        }

      }
    );


    /*
       Remove browser-only interaction styling.
    */

    clone
      .querySelectorAll(
        "[tabindex]"
      )
      .forEach(
        function (
          element
        ) {

          element.removeAttribute(
            "tabindex"
          );

        }
      );


    clone
      .querySelectorAll(
        "[role]"
      )
      .forEach(
        function (
          element
        ) {

          element.removeAttribute(
            "role"
          );

        }
      );


    return clone;

  }


  /* =====================================================
     SVG SIZE
  ===================================================== */

  function getSvgSize(
    svg
  ) {

    const viewBox =
      cleanText(
        svg.getAttribute(
          "viewBox"
        )
      );


    if (viewBox) {

      const parts =
        viewBox
          .split(
            /[\s,]+/
          )
          .map(
            Number
          );


      if (
        parts.length ===
          4 &&
        Number.isFinite(
          parts[2]
        ) &&
        Number.isFinite(
          parts[3]
        ) &&
        parts[2] > 0 &&
        parts[3] > 0
      ) {

        return {

          width:
            parts[2],

          height:
            parts[3]

        };

      }

    }


    const width =
      parseFloat(
        svg.getAttribute(
          "width"
        )
      );


    const height =
      parseFloat(
        svg.getAttribute(
          "height"
        )
      );


    return {

      width:
        Number.isFinite(
          width
        )
          ? width
          : 1400,

      height:
        Number.isFinite(
          height
        )
          ? height
          : 800

    };

  }


  /* =====================================================
     SVG -> PNG

     High resolution is used so terminal text and engineering
     lines remain clear in the PDF.
  ===================================================== */

  async function svgToPng(
    svg
  ) {

    const size =
      getSvgSize(
        svg
      );


    const maxWidth =
      3000;


    const maxHeight =
      2100;


    let scale =
      Math.min(

        maxWidth /
          size.width,

        maxHeight /
          size.height,

        2.2

      );


    scale =
      Math.max(
        scale,
        0.5
      );


    const canvasWidth =
      Math.max(
        1,
        Math.round(
          size.width *
          scale
        )
      );


    const canvasHeight =
      Math.max(
        1,
        Math.round(
          size.height *
          scale
        )
      );


    svg.setAttribute(
      "width",
      size.width
    );


    svg.setAttribute(
      "height",
      size.height
    );


    const serialized =
      new XMLSerializer()
        .serializeToString(
          svg
        );


    const blob =
      new Blob(
        [
          serialized
        ],
        {
          type:
            "image/svg+xml;charset=utf-8"
        }
      );


    const objectUrl =
      URL.createObjectURL(
        blob
      );


    try {

      const image =
        await new Promise(
          function (
            resolve,
            reject
          ) {

            const img =
              new Image();


            img.onload =
              function () {

                resolve(
                  img
                );

              };


            img.onerror =
              function () {

                reject(
                  new Error(
                    "SVG drawing could not be converted for PDF."
                  )
                );

              };


            img.src =
              objectUrl;

          }
        );


      const canvas =
        document.createElement(
          "canvas"
        );


      canvas.width =
        canvasWidth;


      canvas.height =
        canvasHeight;


      const context =
        canvas.getContext(
          "2d"
        );


      if (!context) {

        throw new Error(
          "Browser canvas is unavailable."
        );

      }


      context.fillStyle =
        "#ffffff";


      context.fillRect(
        0,
        0,
        canvasWidth,
        canvasHeight
      );


      context.drawImage(
        image,
        0,
        0,
        canvasWidth,
        canvasHeight
      );


      return {

        dataUrl:
          canvas.toDataURL(
            "image/png"
          ),

        width:
          canvasWidth,

        height:
          canvasHeight

      };

    }

    finally {

      URL.revokeObjectURL(
        objectUrl
      );

    }

  }


  /* =====================================================
     CURRENT SVG SNAPSHOT
  ===================================================== */

  function getSvgFromHost(
    hostId
  ) {

    return (
      document
        .getElementById(
          hostId
        )
        ?.querySelector(
          "svg"
        ) ||
      null
    );

  }


  async function captureHostSvg(
    hostId
  ) {

    await waitFrames(
      2
    );


    await delay(
      SVG_CAPTURE_DELAY
    );


    const svg =
      getSvgFromHost(
        hostId
      );


    if (!svg) {

      return null;

    }


    return cloneSvgWithStyles(
      svg
    );

  }


  /* =====================================================
     SELECT CHANGE
  ===================================================== */

  function changeSelect(
    select,
    value
  ) {

    if (!select) {

      return;

    }


    select.value =
      String(
        value
      );


    select.dispatchEvent(
      new Event(
        "change",
        {
          bubbles:
            true
        }
      )
    );

  }


  /* =====================================================
     STATION RACK PAGES
  ===================================================== */

  async function captureStationPages() {

  const pages = [];


  /*
    IMPORTANT:
    There may be duplicate compatibility IDs elsewhere.

    Always use the ACTIVE Station Drawing Workspace.
  */

  const workspace =
    document.getElementById(
      "ctrWorkspaceStation"
    );


  if (!workspace) {

    console.error(
      "Active Station Drawing Workspace not found."
    );

    return pages;

  }


  const select =
    workspace.querySelector(
      "#stationSvgRackSelect"
    );


  if (
    !select ||
    select.options.length === 0
  ) {

    console.error(
      "Station rack selector not found in active Drawing Workspace."
    );

    return pages;

  }


  const originalValue =
    select.value;


  const options =
    Array.from(
      select.options
    )
      .map(
        function (
          option
        ) {

          return {

            value:
              option.value,

            label:
              cleanText(
                option.textContent,
                "CTR Rack"
              )

          };

        }
      );


  for (
    let index = 0;
    index < options.length;
    index++
  ) {

    const option =
      options[index];


    setPdfStatus(
      `Preparing ${option.label} drawing ${index + 1} of ${options.length}...`
    );


    changeSelect(
      select,
      option.value
    );


    /*
      Let the real drawing workspace redraw.
    */

    await delay(
      SVG_CAPTURE_DELAY
    );


    window
      .CTR_STATION_CONNECTIONS
      ?.redraw?.();


    await waitFrames(
      2
    );


    await delay(
      120
    );


    /*
      IMPORTANT:
      Scoped lookup prevents the old/off-screen compatibility
      stationSvgHost from being captured.
    */

    const liveSvg =
      workspace.querySelector(
        "#stationSvgHost svg"
      );


    if (!liveSvg) {

      console.warn(
        `Drawing SVG missing for ${option.label}`
      );

      continue;

    }


    const svg =
      cloneSvgWithStyles(
        liveSvg
      );


    if (svg) {

      pages.push({

        kind:
          "STATION",

        title:
          `Station CTR - ${option.label}`,

        subtitle:
          option.label,

        svg

      });

    }

  }


  /*
    Restore original rack after PDF capture.
  */

  changeSelect(
    select,
    originalValue
  );


  await delay(
    100
  );


  window
    .CTR_STATION_CONNECTIONS
    ?.redraw?.();


  return pages;

}

  /* =====================================================
     LOCATION BOX PAGES
  ===================================================== */

  async function captureLocationPages() {

  const pages = [];


  /*
    IMPORTANT:
    Always use the real Location Drawing Workspace.

    Do not use any old / off-screen compatibility
    locationSvgHost with duplicate IDs.
  */

  const workspace =
    document.getElementById(
      "ctrWorkspaceLocation"
    );


  if (!workspace) {

    console.warn(
      "Active Location Drawing Workspace not found."
    );

    return pages;

  }


  const endSelect =
    workspace.querySelector(
      "#locationSvgEndSelect"
    );


  const boxSelect =
    workspace.querySelector(
      "#locationSvgBoxSelect"
    );


  if (
    !endSelect ||
    !boxSelect ||
    endSelect.options.length === 0
  ) {

    return pages;

  }


  const originalEndValue =
    endSelect.value;


  const originalBoxValue =
    boxSelect.value;


  const ends =
    Array.from(
      endSelect.options
    )
      .map(
        function (
          option
        ) {

          return {

            value:
              option.value,

            label:
              cleanText(
                option.textContent,
                "Connected End"
              )

          };

        }
      );


  /* =====================================================
     EACH CONNECTED END
  ===================================================== */

  for (
    let endIndex = 0;
    endIndex < ends.length;
    endIndex++
  ) {

    const end =
      ends[endIndex];


    setPdfStatus(
      `Preparing ${end.label}...`
    );


    changeSelect(
      endSelect,
      end.value
    );


    /*
      End change repopulates Location Box selector.
    */

    await delay(
      SVG_CAPTURE_DELAY
    );


    await waitFrames(
      2
    );


    const locations =
      Array.from(
        boxSelect.options
      )
        .map(
          function (
            option
          ) {

            return {

              value:
                option.value,

              label:
                cleanText(
                  option.textContent,
                  "Location Box"
                )

            };

          }
        );


    /* ===================================================
       EACH LOCATION BOX
    =================================================== */

    for (
      let locationIndex = 0;
      locationIndex < locations.length;
      locationIndex++
    ) {

      const location =
        locations[
          locationIndex
        ];


      setPdfStatus(
        `Preparing ${end.label} / ${location.label}...`
      );


      changeSelect(
        boxSelect,
        location.value
      );


      await delay(
        SVG_CAPTURE_DELAY
      );


      /*
        Redraw the REAL Location Workspace.
      */

      window
        .CTR_LOCATION_CONNECTIONS
        ?.redraw?.();


      await waitFrames(
        2
      );


      await delay(
        120
      );


      /*
        Scoped lookup is critical.

        This ensures we capture:

        #ctrWorkspaceLocation
          #locationSvgHost
            svg

        and NOT an old compatibility SVG.
      */

      const liveSvg =
        workspace.querySelector(
          "#locationSvgHost svg"
        );


      if (!liveSvg) {

        console.warn(
          `Location drawing missing: ${end.label} / ${location.label}`
        );

        continue;

      }


      const svg =
        cloneSvgWithStyles(
          liveSvg
        );


      if (svg) {

        pages.push({

          kind:
            "LOCATION",

          title:
            `${end.label} - ${location.label}`,

          subtitle:
            `${end.label} / ${location.label}`,

          svg

        });

      }

    }

  }


  /* =====================================================
     RESTORE ORIGINAL END
  ===================================================== */

  changeSelect(
    endSelect,
    originalEndValue
  );


  await delay(
    120
  );


  /*
    Restore original Location Box only if it
    still exists after End selector is restored.
  */

  const originalBoxExists =
    Array.from(
      boxSelect.options
    )
      .some(
        function (
          option
        ) {

          return (
            String(
              option.value
            ) ===
            String(
              originalBoxValue
            )
          );

        }
      );


  if (
    originalBoxExists
  ) {

    changeSelect(
      boxSelect,
      originalBoxValue
    );

  }


  await delay(
    100
  );


  window
    .CTR_LOCATION_CONNECTIONS
    ?.redraw?.();


  return pages;

}

  /* =====================================================
     COLLECT ALL DRAWINGS
  ===================================================== */

  async function collectDrawingPages() {

    const stationPages =
      await captureStationPages();


    const locationPages =
      await captureLocationPages();


    return [

      ...stationPages,

      ...locationPages

    ];

  }


  /* =====================================================
     PDF HEADER
  ===================================================== */

  function drawPageHeader(
    pdf,
    pageInfo
  ) {

    const pageWidth =
      pdf.internal.pageSize
        .getWidth();


    const stationName =
      getStationName();


    const version =
      getDocumentVersion();


    const status =
      getCtrStatus();


    pdf.setDrawColor(
      70,
      70,
      70
    );


    pdf.setLineWidth(
      0.3
    );


    pdf.line(
      PAGE_MARGIN,
      PAGE_MARGIN +
        HEADER_HEIGHT,
      pageWidth -
        PAGE_MARGIN,
      PAGE_MARGIN +
        HEADER_HEIGHT
    );


    pdf.setTextColor(
      20,
      20,
      20
    );


    pdf.setFont(
      "helvetica",
      "bold"
    );


    pdf.setFontSize(
      12
    );


    pdf.text(
      stationName,
      PAGE_MARGIN,
      PAGE_MARGIN + 5
    );


    pdf.setFontSize(
      9
    );


    pdf.text(
      pdf.splitTextToSize(pageInfo.title, pageWidth - 105),
      PAGE_MARGIN,
      PAGE_MARGIN + 10
    );


    pdf.setFont(
      "helvetica",
      "normal"
    );


    pdf.setFontSize(
      8
    );


    const rightText =
      `${version}  |  ${status}`;


    pdf.text(
      rightText,
      pageWidth -
        PAGE_MARGIN,
      PAGE_MARGIN + 5,
      {
        align:
          "right"
      }
    );


    pdf.text(
      formatDateTime(),
      pageWidth -
        PAGE_MARGIN,
      PAGE_MARGIN + 10,
      {
        align:
          "right"
      }
    );

  }


  /* =====================================================
     PDF DRAWING
  ===================================================== */

  async function drawSvgOnPage(
    pdf,
    pageInfo
  ) {

    drawPageHeader(
      pdf,
      pageInfo
    );


    if(pageInfo.ops && window.CTRSHEETS?.vector(pdf,pageInfo,PAGE_MARGIN,PAGE_MARGIN+HEADER_HEIGHT+4,
       pdf.internal.pageSize.getWidth()-2*PAGE_MARGIN,
       pdf.internal.pageSize.getHeight()-2*PAGE_MARGIN-HEADER_HEIGHT-FOOTER_HEIGHT-4))return;
    const image =
      await svgToPng(
        pageInfo.svg
      );


    const pageWidth =
      pdf.internal.pageSize
        .getWidth();


    const pageHeight =
      pdf.internal.pageSize
        .getHeight();


    const availableWidth =
      pageWidth -
      (
        PAGE_MARGIN *
        2
      );


    const drawingTop =
      PAGE_MARGIN +
      HEADER_HEIGHT +
      4;


    const drawingBottom =
      pageHeight -
      PAGE_MARGIN -
      FOOTER_HEIGHT;


    const availableHeight =
      drawingBottom -
      drawingTop;


    const imageRatio =
      image.width /
      image.height;


    const areaRatio =
      availableWidth /
      availableHeight;


    let drawWidth;

    let drawHeight;


    if (
      imageRatio >
      areaRatio
    ) {

      drawWidth =
        availableWidth;


      drawHeight =
        drawWidth /
        imageRatio;

    }

    else {

      drawHeight =
        availableHeight;


      drawWidth =
        drawHeight *
        imageRatio;

    }


    const x =
      (
        pageWidth -
        drawWidth
      ) / 2;


    const y = pageInfo.ops ? drawingTop :
      drawingTop +
      (
        availableHeight -
        drawHeight
      ) / 2;


    pdf.addImage(
      image.dataUrl,
      "PNG",
      x,
      y,
      drawWidth,
      drawHeight,
      undefined,
      "FAST"
    );

  }


  /* =====================================================
     PAGE FOOTER
  ===================================================== */

  function drawPageFooter(
    pdf,
    pageNumber,
    totalPages
  ) {

    const pageWidth =
      pdf.internal.pageSize
        .getWidth();


    const pageHeight =
      pdf.internal.pageSize
        .getHeight();


    const lineY =
      pageHeight -
      PAGE_MARGIN -
      FOOTER_HEIGHT +
      2;


    pdf.setDrawColor(
      100,
      100,
      100
    );


    pdf.setLineWidth(
      0.25
    );


    pdf.line(
      PAGE_MARGIN,
      lineY,
      pageWidth -
        PAGE_MARGIN,
      lineY
    );


    pdf.setFont(
      "helvetica",
      "normal"
    );


    pdf.setFontSize(
      7.5
    );


    pdf.setTextColor(
      70,
      70,
      70
    );


    pdf.text(
      "CTR Management - Engineering Drawing",
      PAGE_MARGIN,
      pageHeight -
        PAGE_MARGIN -
        2
    );


    pdf.setFont(
      "helvetica",
      "bold"
    );


    pdf.text(
      "DRAFT / CONTROLLED COPY",
      pageWidth / 2,
      pageHeight -
        PAGE_MARGIN -
        2,
      {
        align:
          "center"
      }
    );


    pdf.setFont(
      "helvetica",
      "normal"
    );


    pdf.text(
      `Page ${pageNumber} of ${totalPages}`,
      pageWidth -
        PAGE_MARGIN,
      pageHeight -
        PAGE_MARGIN -
        2,
      {
        align:
          "right"
      }
    );

  }


  /* =====================================================
     FILE NAME
  ===================================================== */

  function buildFileName() {

  const station =
    safeFileName(
      getStationName()
    );


  const version =
    getDocumentVersion();


  if (
    String(version)
      .trim()
      .toUpperCase() ===
    "INITIAL CTR"
  ) {

    return (
      `${station}_Initial_CTR.pdf`
    );

  }


  return (
    `${station}_CTR_${safeFileName(version)}.pdf`
  );

}


  /* =====================================================
     GENERATE BLOB
  ===================================================== */

  async function generatePdfBlob(options = {}) {
  const stationPage = !!window.CTR_STATION_PAGE;
  if (stationPage && (typeof stationDrawingReady === "undefined" || !stationDrawingReady ||
      approvedDrawing || (!canEditCurrentStationDraft() && !(canResumeAlteration() && options.publishEvent === false)))) {
    throw new Error("This drawing is read only. Use the document in Approved CTR / PDFs or Pending Approvals.");
  }
  const before = stationPage ? stationDrawingKey() : null;

  if (pdfBusy) {

    throw new Error(
      "PDF generation is already running."
    );

  }


  pdfBusy =
    true;


  updateButtonState();


  setPdfStatus(
    "Preparing CTR drawings..."
  );


  try {

    const JsPdf =
      requirePdfLibrary();


    /* ===================================================
       CAPTURE ALL ENGINEERING DRAWINGS
    =================================================== */

    const sameDesign=stationPage && window.CTRSHEETS;
    const model = stationPage ? {stationCtrRacks,connectedEnds} : null;
    if(stationPage && !sameDesign?.printPages)throw Error("Reload the station to load the A3 print layout.");
    const pages = sameDesign ? sameDesign.printPages(model) : await collectDrawingPages();
    if(sameDesign){
      const owners=sameDesign.objects(model);
      let previous=-1;
      for(const p of pages){
        const key=p.keys[0];
        if(!owners[key]||key<previous||key>previous+1||p.kind!==(owners[key].end?'LOCATION':'STATION'))
          throw Error("Check the drawing order.");
        previous=key;
      }
      if(!stationCtrRacks.length||previous!==owners.length-1)throw Error("Check the station and location drawings.");
    }
    if (
      pages.length ===
      0
    ) {

      throw new Error(
        "No CTR drawing is available for PDF generation."
      );

    }


    /* ===================================================
       PAGE 1 METADATA
    =================================================== */

    const approvalMeta =
      await getApprovalSheetMeta(options.workflowId);


    /*
      Page 1 =
      Approval / DSC Signature Sheet

      Page 2 onward =
      Engineering drawings
    */

    const totalPdfPages =
      pages.length + 1;


    setPdfStatus(
      `Generating ${totalPdfPages} PDF page(s)...`
    );


    /* ===================================================
       CREATE PDF
    =================================================== */

    const pdf =
      new JsPdf(
        {

          orientation:
            PAGE_ORIENTATION,

          unit:
            "mm",

          format:
            PAGE_FORMAT,

          compress:
            true,

          putOnlyUsedFonts:
            true

        }
      );


    /* ===================================================
       PAGE 1
       APPROVAL / DSC SIGNATURE SHEET
    =================================================== */

    if (sameDesign) pdf.setDisplayMode?.("fullwidth", "continuous");
    drawApprovalSheet(
      pdf,
      approvalMeta
    );


    /*
      Page 1 intentionally does NOT use drawPageFooter()
      because that footer belongs to engineering drawings.
    */

    const approvalPageWidth =
      pdf.internal
        .pageSize
        .getWidth();


    const approvalPageHeight =
      pdf.internal
        .pageSize
        .getHeight();


    pdf.setFont(
      "helvetica",
      "normal"
    );


    pdf.setFontSize(
      7
    );


    pdf.setTextColor(
      90,
      100,
      110
    );


    pdf.text(
      `Page 1 of ${totalPdfPages}`,
      approvalPageWidth - 12,
      approvalPageHeight - 6,
      {
        align:
          "right"
      }
    );


    /* ===================================================
       PAGE 2 ONWARD
       ENGINEERING DRAWINGS
    =================================================== */

    for (
      let index = 0;
      index < pages.length;
      index++
    ) {

      pdf.addPage(PAGE_FORMAT,PAGE_ORIENTATION);

      setPdfStatus(
        `Rendering drawing ${index + 1} of ${pages.length}...`
      );


      await drawSvgOnPage(
        pdf,
        pages[index]
      );

    }


    /* ===================================================
       DRAWING PAGE FOOTERS
    =================================================== */

    for (
      let pageIndex = 2;
      pageIndex <= totalPdfPages;
      pageIndex++
    ) {

      pdf.setPage(
        pageIndex
      );


      drawPageFooter(
        pdf,
        pageIndex,
        totalPdfPages
      );

    }


    /* ===================================================
       FINAL PDF BLOB
    =================================================== */

    const blob =
      pdf.output(
        "blob"
      );


    if (options.controlled && blob.size>25*1024*1024) throw Error("PDF exceeds the 25 MB signer limit. Check the drawing before submission.");
    const fileName =
      buildFileName();


    if (stationPage && before !== stationDrawingKey()) {
      throw new Error("The drawing changed during PDF generation. Save it and generate again.");
    }
    lastGeneratedPdf =
      blob;


    lastGeneratedFileName =
      fileName;


    lastGeneratedPageCount =
      totalPdfPages;


    setPdfStatus(
      `PDF ready - ${totalPdfPages} page(s)`,
      "success"
    );


    /* ===================================================
       WORKFLOW REGISTRATION EVENT

       The exact same generated Blob is used for workflow.
    =================================================== */

    // Alteration submission handles upload itself. Preview must not also register the blob.
    if (options.publishEvent !== false && (!stationPage || !isAlterationMode)) window.dispatchEvent(
      new CustomEvent(
        "ctr-pdf-generated",
        {

          detail: {

            blob,

            fileName,

            pageCount:
              totalPdfPages,

            stationName:
              getStationName(),

            version:
              getDocumentVersion(),

            generatedAt:
              new Date()
                .toISOString()

          }

        }
      )
    );


    return {

      blob,

      fileName,

      pageCount:
        totalPdfPages

    };

  }


  catch (error) {

    console.error(
      "CTR PDF generation error:",
      error
    );


    setPdfStatus(
      error?.message ||
      "PDF generation failed.",
      "error"
    );


    throw error;

  }


  finally {

    pdfBusy =
      false;


    updateButtonState();

  }

}

  /* =====================================================
     DOWNLOAD
  ===================================================== */

  async function downloadPdf() {

    try {

      const result =
        await generatePdfBlob({publishEvent:false});


      const objectUrl =
        URL.createObjectURL(
          result.blob
        );


      const link =
        document.createElement(
          "a"
        );


      link.href =
        objectUrl;


      link.download =
        result.fileName;


      link.rel =
        "noopener";


      document.body.appendChild(
        link
      );


      link.click();


      link.remove();


      window.setTimeout(
        function () {

          URL.revokeObjectURL(
            objectUrl
          );

        },
        3000
      );


      setPdfStatus(
        "CTR PDF downloaded successfully.",
        "success"
      );

    }

    catch (error) {

      alert(
        error?.message ||
        "CTR PDF could not be generated."
      );

    }

  }


  /* =====================================================
     BUTTON
  ===================================================== */

  function createPdfButton() {

    if (
      document.getElementById(
        "generateCtrPdf"
      )
    ) {

      return;

    }


    const actions =
      document.querySelector(
        ".ctr-save-actions"
      );


    if (!actions) {

      return;

    }


    const button =
      document.createElement(
        "button"
      );


    button.type =
      "button";


    button.id =
      "generateCtrPdf";


    button.className =
      "secondary-action";


    button.textContent =
      "Generate CTR PDF";


    button.addEventListener(
      "click",
      downloadPdf
    );


    actions.insertBefore(
      button,
      actions.firstChild
    );

  }


  function updateButtonState() {

    const button =
      document.getElementById(
        "generateCtrPdf"
      );


    if (!button) {

      return;

    }


    button.disabled =
      pdfBusy;


    button.textContent =
      pdfBusy

        ? "Generating PDF..."

        : "Generate CTR PDF";

  }


  /* =====================================================
     INITIALIZE
  ===================================================== */

  function initialize() {

    /*
       This script is also referenced by the Digital Signing
       page. Button should only appear on station page.
    */

    if (
      document.querySelector(
        ".ctr-save-actions"
      )
    ) {

      createPdfButton();

      ensurePdfStatus();

    }


    window.CTR_PDF_GENERATOR = {

      version:
        VERSION,


      generateBlob:
        generatePdfBlob,


      download:
        downloadPdf,


      getLastGenerated:
        function () {

          return {

            blob:
              lastGeneratedPdf,

            fileName:
              lastGeneratedFileName,

            pageCount:
              lastGeneratedPageCount

          };

        },


      isBusy:
        function () {

          return pdfBusy;

        }

    };


    console.log(
      "CTR PDF Generator:",
      VERSION,
      "ready"
    );

  }


  if (
    document.readyState ===
    "loading"
  ) {

    document.addEventListener(
      "DOMContentLoaded",
      initialize
    );

  }

  else {

    initialize();

  }

})();