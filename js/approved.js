/* =========================================================
   CTR MANAGEMENT SYSTEM
   APPROVED CTR / PDF REGISTER

   COMPLETE STABLE REPLACEMENT

   IMPORTANT
   ---------------------------------------------------------
   OPEN CTR  -> approved-view.html
   OPEN PDF  -> signed Supabase PDF URL
   DOWNLOAD  -> signed Supabase PDF URL

   These actions are intentionally separate.
========================================================= */

(() => {

  "use strict";


  /* =====================================================
     CONFIG
  ===================================================== */

  const PDF_BUCKET =
    "ctr-workflow-documents";

  const PDF_URL_LIFETIME_SECONDS =
    120;


  /* =====================================================
     DOM
  ===================================================== */

  const approvedCtrList =
    document.getElementById(
      "approvedCtrList"
    );

  const approvedCtrSearch =
    document.getElementById(
      "approvedCtrSearch"
    );

  const refreshApprovedCtr =
    document.getElementById(
      "refreshApprovedCtr"
    );

  const approvedCtrStatus =
    document.getElementById(
      "approvedCtrStatus"
    );

  const approvedCtrCount =
    document.getElementById(
      "approvedCtrCount"
    );

  const initialCtrCount =
    document.getElementById(
      "initialCtrCount"
    );

  const approvedModificationCount =
    document.getElementById(
      "approvedModificationCount"
    );

  const finalPdfCount =
    document.getElementById(
      "finalPdfCount"
    );


  /* =====================================================
     STATE
  ===================================================== */

  let approvedRecords = [];

  let loading = false;


  /* =====================================================
     HELPERS
  ===================================================== */

  function escapeHtml(value) {

    return String(
      value ?? ""
    )
      .replaceAll(
        "&",
        "&amp;"
      )
      .replaceAll(
        "<",
        "&lt;"
      )
      .replaceAll(
        ">",
        "&gt;"
      )
      .replaceAll(
        '"',
        "&quot;"
      )
      .replaceAll(
        "'",
        "&#039;"
      );

  }


  function displayValue(
    value,
    fallback = "—"
  ) {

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

    if (!value) {

      return "—";

    }

    const date =
      new Date(value);

    if (
      Number.isNaN(
        date.getTime()
      )
    ) {

      return "—";

    }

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
     DISPLAY RECORD NAME
  ===================================================== */

  function getCtrDisplayName(record) {

    const versionNumber =
      Number(
        record?.version_number
      ) || 1;


    if (
      versionNumber <= 1
    ) {

      return "Initial CTR";

    }


    const modificationNumber =
      versionNumber - 1;


    if (
      modificationNumber === 1
    ) {

      return "1st Modification";

    }


    if (
      modificationNumber === 2
    ) {

      return "2nd Modification";

    }


    if (
      modificationNumber === 3
    ) {

      return "3rd Modification";

    }


    return (
      modificationNumber +
      "th Modification"
    );

  }


  /* =====================================================
     FILE NAME
  ===================================================== */

  function getPdfFileName(record) {

    const stationCode =
      String(
        record?.station_code ||
        "STATION"
      )
        .trim()
        .replace(
          /[^a-zA-Z0-9_-]/g,
          "_"
        );


    const recordName =
      getCtrDisplayName(
        record
      )
        .replace(
          /[^a-zA-Z0-9_-]/g,
          "_"
        );


    return (
      stationCode +
      "_" +
      recordName +
      ".pdf"
    );

  }


  /* =====================================================
     SUPABASE
  ===================================================== */

  function getClient() {

    try {

      if (
        typeof supabaseClient !==
          "undefined" &&
        supabaseClient
      ) {

        return supabaseClient;

      }

    }

    catch (error) {

      console.warn(
        "Supabase check:",
        error
      );

    }


    return (
      window.supabaseClient ||
      null
    );

  }


  async function waitForClient() {

    for (
      let attempt = 0;
      attempt < 100;
      attempt += 1
    ) {

      const client =
        getClient();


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
     STATUS
  ===================================================== */

  function showStatus(
    message,
    type = "normal"
  ) {

    if (!approvedCtrStatus) {

      return;

    }


    approvedCtrStatus.hidden =
      false;


    approvedCtrStatus.textContent =
      message;


    approvedCtrStatus.style.background =
      type === "error"
        ? "#fff4f4"
        : "#f8fafc";


    approvedCtrStatus.style.borderColor =
      type === "error"
        ? "#dfbcbc"
        : "#d3dde7";


    approvedCtrStatus.style.color =
      type === "error"
        ? "#8a3434"
        : "#526b82";

  }


  function hideStatus() {

    if (approvedCtrStatus) {

      approvedCtrStatus.hidden =
        true;

    }

  }


  /* =====================================================
     CLEAN PAGE WORDING
  ===================================================== */

  function cleanPage() {

    const note =
      document.querySelector(
        ".approved-note"
      );


    if (note) {

      note.innerHTML =
        `
          <strong>
            Approved CTR Records:
          </strong>

          Open CTR displays the approved engineering drawing.
          Open PDF displays the final approved PDF document.
        `;

    }


    const heroTag =
      document.querySelector(
        ".ctr-hero .hero-tag"
      );


    if (heroTag) {

      heroTag.textContent =
        "APPROVED CTR RECORDS";

    }


    const heroStatus =
      document.querySelector(
        ".ctr-hero .hero-status strong"
      );


    if (heroStatus) {

      heroStatus.textContent =
        "● Final Approved";

    }

  }


  /* =====================================================
     SUMMARY
  ===================================================== */

  function updateSummary() {

    const total =
      approvedRecords.length;


    const initial =
      approvedRecords.filter(
        record =>
          Number(
            record.version_number
          ) === 1
      ).length;


    const modifications =
      approvedRecords.filter(
        record =>
          Number(
            record.version_number
          ) > 1
      ).length;


    const pdfs =
      approvedRecords.filter(
        record =>
          Boolean(
            String(
              record.pdf_path ||
              ""
            ).trim()
          )
      ).length;


    if (approvedCtrCount) {

      approvedCtrCount.textContent =
        String(total);

    }


    if (initialCtrCount) {

      initialCtrCount.textContent =
        String(initial);

    }


    if (
      approvedModificationCount
    ) {

      approvedModificationCount.textContent =
        String(modifications);

    }


    if (finalPdfCount) {

      finalPdfCount.textContent =
        String(pdfs);

    }

  }


  /* =====================================================
     LOADING / EMPTY
  ===================================================== */

  function renderLoading() {

    if (!approvedCtrList) {

      return;

    }


    approvedCtrList.innerHTML =
      `
        <div class="approved-empty">

          <strong>
            Loading approved CTR records...
          </strong>

          <p>
            Reading final approved station records.
          </p>

        </div>
      `;

  }


  function renderEmpty(
    searchActive = false
  ) {

    if (!approvedCtrList) {

      return;

    }


    approvedCtrList.innerHTML =
      `
        <div class="approved-empty">

          <strong>

            ${
              searchActive
                ? "No matching CTR record found."
                : "No approved CTR available."
            }

          </strong>

          <p>

            ${
              searchActive
                ? "Try another station or CTR record."
                : "Approved CTR records will appear here."
            }

          </p>

        </div>
      `;

  }


  /* =====================================================
     PDF STATE
  ===================================================== */

  function getPdfState(record) {

    const path =
      String(
        record.pdf_path ||
        ""
      ).trim();


    if (!path) {

      return `
        <span class="approved-pdf-state">
          PDF Pending
        </span>
      `;

    }


    return `
      <span
        class="
          approved-pdf-state
          available
        "
      >
        Final PDF Ready
      </span>
    `;

  }


  /* =====================================================
     BUILD APPROVED VIEW URL

     CRITICAL:
     This is HTML DRAWING VIEW,
     NOT PDF.
  ===================================================== */

  function buildApprovedViewUrl(
    record
  ) {

    const stationId =
      String(
        record.station_id ||
        ""
      );


    const versionNumber =
      Number(
        record.version_number
      ) || 1;


    const params =
      new URLSearchParams();


    params.set(
      "station",
      stationId
    );


    params.set(
      "version",
      String(
        versionNumber
      )
    );


    return (
      "approved-view.html?" +
      params.toString()
    );

  }


  /* =====================================================
     CREATE PRIVATE PDF URL
  ===================================================== */

  async function createPdfUrl(
    storagePath,
    downloadName = null
  ) {

    if (!storagePath) {

      throw new Error(
        "PDF path is unavailable."
      );

    }


    /*
      Older records may already contain
      a full external URL.
    */

    if (
      storagePath.startsWith(
        "http://"
      ) ||
      storagePath.startsWith(
        "https://"
      )
    ) {

      return storagePath;

    }


    const client =
      await waitForClient();


    if (!client) {

      throw new Error(
        "Supabase connection is unavailable."
      );

    }


    const options =
      downloadName
        ? {
            download:
              downloadName
          }
        : undefined;


    const {
      data,
      error
    } =
      await client
        .storage
        .from(
          PDF_BUCKET
        )
        .createSignedUrl(
          storagePath,
          PDF_URL_LIFETIME_SECONDS,
          options
        );


    if (error) {

      throw error;

    }


    if (!data?.signedUrl) {

      throw new Error(
        "Temporary PDF link could not be created."
      );

    }


    return data.signedUrl;

  }


  /* =====================================================
     OPEN APPROVED CTR DRAWING

     NO PDF CODE EXISTS HERE.
  ===================================================== */

  function openApprovedCtr(
    recordIndex
  ) {

    const record =
      approvedRecords[
        Number(recordIndex)
      ];


    if (!record) {

      showStatus(
        "Approved CTR record was not found.",
        "error"
      );

      return;

    }


    const url =
      buildApprovedViewUrl(
        record
      );


    console.log(
      "OPEN APPROVED CTR DRAWING:",
      url
    );


    /*
      Intentionally SAME TAB.
      This must never call PDF storage.
    */

    window.location.href =
      url;

  }


  /* =====================================================
     OPEN PDF
  ===================================================== */

  async function openPdf(
    recordIndex
  ) {

    const record =
      approvedRecords[
        Number(recordIndex)
      ];


    if (!record) {

      showStatus(
        "CTR record was not found.",
        "error"
      );

      return;

    }


    const path =
      String(
        record.pdf_path ||
        ""
      ).trim();


    if (!path) {

      showStatus(
        "Final approved PDF is not available.",
        "error"
      );

      return;

    }


    try {

      showStatus(
        "Opening approved PDF..."
      );


      const url =
        await createPdfUrl(
          path
        );


      window.open(
        url,
        "_blank",
        "noopener,noreferrer"
      );


      hideStatus();

    }

    catch (error) {

      console.error(
        "Open approved PDF error:",
        error
      );


      showStatus(
        error?.message ||
        "Approved PDF could not be opened.",
        "error"
      );

    }

  }


  /* =====================================================
     DOWNLOAD PDF
  ===================================================== */

  async function downloadPdf(
    recordIndex
  ) {

    const record =
      approvedRecords[
        Number(recordIndex)
      ];


    if (!record) {

      showStatus(
        "CTR record was not found.",
        "error"
      );

      return;

    }


    const path =
      String(
        record.pdf_path ||
        ""
      ).trim();


    if (!path) {

      showStatus(
        "Final approved PDF is not available.",
        "error"
      );

      return;

    }


    try {

      showStatus(
        "Preparing PDF download..."
      );


      const fileName =
        getPdfFileName(
          record
        );


      const url =
        await createPdfUrl(
          path,
          fileName
        );


      const link =
        document.createElement(
          "a"
        );


      link.href =
        url;


      link.rel =
        "noopener";


      link.download =
        fileName;


      document.body.appendChild(
        link
      );


      link.click();


      link.remove();


      hideStatus();

    }

    catch (error) {

      console.error(
        "Download approved PDF error:",
        error
      );


      showStatus(
        error?.message ||
        "Approved PDF could not be downloaded.",
        "error"
      );

    }

  }


  /* =====================================================
     RENDER REGISTER
  ===================================================== */

  function renderRecords(records) {

    if (!approvedCtrList) {

      return;

    }


    if (
      !Array.isArray(records) ||
      records.length === 0
    ) {

      renderEmpty(
        Boolean(
          approvedCtrSearch
            ?.value
            ?.trim()
        )
      );

      return;

    }


    /*
      We store the original approvedRecords index
      so search results still open the correct record.
    */

    const rows =
      records
        .map(
          (
            record,
            visibleIndex
          ) => {

            const actualIndex =
              approvedRecords.indexOf(
                record
              );


            const stationName =
              escapeHtml(
                displayValue(
                  record.station_name
                )
              );


            const stationCode =
              escapeHtml(
                displayValue(
                  record.station_code
                )
              );


            const divisionName =
              escapeHtml(
                displayValue(
                  record.division_name ||
                  record.division
                )
              );


            const divisionCode =
              escapeHtml(
                displayValue(
                  record.division_code,
                  ""
                )
              );


            const sectionalIncharge =
              escapeHtml(
                displayValue(
                  record.sectional_incharge_designation
                )
              );


            const recordName =
              escapeHtml(
                getCtrDisplayName(
                  record
                )
              );


            const approvedAt =
              escapeHtml(
                formatDateTime(
                  record.approved_at ||
                  record.finalized_at ||
                  record.version_created_at
                )
              );


            const approvedBy =
              escapeHtml(
                displayValue(
                  record.approved_by_name,
                  "Not recorded"
                )
              );


            const designation =
              escapeHtml(
                displayValue(
                  record.approved_by_designation,
                  ""
                )
              );


            const hasPdf =
              Boolean(
                String(
                  record.pdf_path ||
                  ""
                ).trim()
              );


            return `
              <tr>

                <td class="approved-sno">
                  ${visibleIndex + 1}
                </td>


                <td class="approved-station">

                  <strong>
                    ${stationName}
                  </strong>

                  <span
                    class="approved-station-code"
                  >
                    ${stationCode}
                  </span>

                </td>


                <td>

                  ${divisionName}

                  ${
                    divisionCode
                      ? `
                          <span
                            class="approved-record-sub"
                          >
                            ${divisionCode}
                          </span>
                        `
                      : ""
                  }

                </td>


                <td>
                  ${sectionalIncharge}
                </td>


                <td>

                  <span
                    class="approved-record-name"
                  >
                    ${recordName}
                  </span>

                </td>


                <td>
                  ${approvedAt}
                </td>


                <td>

                  ${approvedBy}

                  ${
                    designation
                      ? `
                          <span
                            class="approved-record-sub"
                          >
                            ${designation}
                          </span>
                        `
                      : ""
                  }

                </td>


                <td>
                  ${getPdfState(record)}
                </td>


                <td>

                  <div
                    class="approved-actions"
                  >

                    <!--
                      IMPORTANT:
                      This is a BUTTON,
                      not a PDF link.
                    -->

                    <a
  href="${buildApprovedViewUrl(record)}"
  class="open-approved-ctr-link"
>
  Open CTR
</a>


                    ${
                      hasPdf
                        ? `
                            <button
                              type="button"
                              class="open-approved-pdf-action"
                              data-record-index="${actualIndex}"
                            >
                              Open PDF
                            </button>


                            <button
                              type="button"
                              class="download-approved-pdf-action"
                              data-record-index="${actualIndex}"
                            >
                              Download
                            </button>
                          `
                        : `
                            <span
                              class="disabled-action"
                            >
                              PDF Pending
                            </span>
                          `
                    }

                  </div>

                </td>

              </tr>
            `;

          }
        )
        .join("");


    approvedCtrList.innerHTML =
      `
        <div class="approved-register-wrap">

          <table class="approved-register">

            <thead>

              <tr>

                <th>
                  S.No
                </th>

                <th>
                  Station
                </th>

                <th>
                  Division
                </th>

                <th>
                  Sectional Incharge
                </th>

                <th>
                  Approved Record
                </th>

                <th>
                  Approved On
                </th>

                <th>
                  Final Approved By
                </th>

                <th>
                  PDF
                </th>

                <th>
                  Action
                </th>

              </tr>

            </thead>


            <tbody>
              ${rows}
            </tbody>

          </table>

        </div>
      `;

  }


  /* =====================================================
     ACTION EVENT

     CRITICAL:
     We handle each action independently.
  ===================================================== */
approvedCtrList?.addEventListener(
  "click",
  (event) => {

    const ctrButton =
      event.target.closest(
        ".open-approved-ctr-action, .open-approved-ctr-link"
      );

    if (!ctrButton) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();


    /*
     * If current button still has record index,
     * build URL from approved record.
     */
    const recordIndex =
      Number(
        ctrButton.dataset.recordIndex
      );


    let url = "";


    if (
      Number.isInteger(recordIndex) &&
      approvedRecords[recordIndex]
    ) {

      url =
        buildApprovedViewUrl(
          approvedRecords[recordIndex]
        );

    }


    /*
     * Supports the direct <a href=""> version too.
     */
    if (!url) {

      url =
        ctrButton.getAttribute(
          "href"
        ) || "";

    }


    if (!url) {

      showStatus(
        "Approved CTR view URL could not be created.",
        "error"
      );

      return;
    }


    console.log(
      "OPEN CTR VIEW:",
      url
    );


    window.location.assign(
      url
    );

  },

  true
);
  approvedCtrList
    ?.addEventListener(
      "click",
      event => {

     

        /*
          OPEN PDF
        */

        const pdfButton =
          event.target.closest(
            ".open-approved-pdf-action"
          );


        if (pdfButton) {

          event.preventDefault();

          event.stopPropagation();


          openPdf(
            pdfButton.dataset.recordIndex
          );


          return;

        }


        /*
          DOWNLOAD PDF
        */

        const downloadButton =
          event.target.closest(
            ".download-approved-pdf-action"
          );


        if (downloadButton) {

          event.preventDefault();

          event.stopPropagation();


          downloadPdf(
            downloadButton.dataset.recordIndex
          );

        }

      }
    );


  /* =====================================================
     SEARCH
  ===================================================== */

  function applySearch() {

    const query =
      String(
        approvedCtrSearch
          ?.value ||
        ""
      )
        .trim()
        .toLowerCase();


    if (!query) {

      renderRecords(
        approvedRecords
      );

      return;

    }


    const filtered =
      approvedRecords.filter(
        record => {

          const text =
            [
              record.station_name,
              record.station_code,
              record.division_name,
              record.division_code,
              record.sectional_incharge_designation,
              getCtrDisplayName(
                record
              ),
              record.approved_by_name,
              record.approved_by_designation
            ]
              .filter(Boolean)
              .join(" ")
              .toLowerCase();


          return text.includes(
            query
          );

        }
      );


    renderRecords(
      filtered
    );

  }


  /* =====================================================
     LOAD RECORDS
  ===================================================== */

  async function loadApprovedCtr() {

    if (loading) {

      return;

    }


    loading =
      true;


    if (refreshApprovedCtr) {

      refreshApprovedCtr.disabled =
        true;

      refreshApprovedCtr.textContent =
        "Loading...";

    }


    renderLoading();


    showStatus(
      "Loading approved CTR records..."
    );


    try {

      if (
        window.ctrAuthReady
      ) {

        const authenticated =
          await window.ctrAuthReady;


        if (!authenticated) {

          throw new Error(
            "Authentication is required."
          );

        }

      }


      const client =
        await waitForClient();


      if (!client) {

        throw new Error(
          "Supabase connection is unavailable."
        );

      }


      const {
        data,
        error
      } =
        await client.rpc(
          "list_current_approved_ctr"
        );


      if (error) {

        throw error;

      }


      approvedRecords =
        Array.isArray(data)
          ? data
          : [];


      console.log(
        "APPROVED CTR RECORDS:",
        approvedRecords
      );


      updateSummary();


      applySearch();


      hideStatus();

    }

    catch (error) {

      console.error(
        "Approved CTR load error:",
        error
      );


      approvedRecords =
        [];


      updateSummary();


      renderEmpty(false);


      showStatus(
        error?.message ||
        "Unable to load approved CTR records.",
        "error"
      );

    }

    finally {

      loading =
        false;


      if (refreshApprovedCtr) {

        refreshApprovedCtr.disabled =
          false;

        refreshApprovedCtr.textContent =
          "Refresh";

      }

    }

  }


  /* =====================================================
     EVENTS
  ===================================================== */

  approvedCtrSearch
    ?.addEventListener(
      "input",
      applySearch
    );


  refreshApprovedCtr
    ?.addEventListener(
      "click",
      loadApprovedCtr
    );


  /* =====================================================
     START
  ===================================================== */

  function start() {

    cleanPage();

    loadApprovedCtr();

  }


  if (
    document.readyState ===
    "loading"
  ) {

    document.addEventListener(
      "DOMContentLoaded",
      start
    );

  }

  else {

    start();

  }


  window.reloadApprovedCtr =
    loadApprovedCtr;


})();