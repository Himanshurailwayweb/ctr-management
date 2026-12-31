/* =========================================================
   CTR MANAGEMENT SYSTEM
   ALTERATION MANAGEMENT

   COMPLETE STABLE REPLACEMENT

   DATABASE:
   - stations
   - ctr_versions
   - alterations

   RPC:
   - create_ctr_alteration_draft
   - submit_ctr_alteration
========================================================= */

(() => {

  "use strict";


  /* =====================================================
     STATE
  ===================================================== */

  const state = {

    stations: [],

    versions: [],

    alterations: [],

    user: null,

    loading: false,

    started: false

  };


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


  function formatDate(value) {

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
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
      }
    );

  }


  function statusLabel(status) {

    const labels = {

      DRAFT:
        "Draft",

      SUBMITTED:
        "Submitted",

      UNDER_REVIEW:
        "Under Review",

      APPROVED:
        "Approved",

      RETURNED_FOR_CORRECTION:
        "Returned for Correction",

      FINALIZED:
        "Finalized"

    };


    return (
      labels[
        String(status || "")
          .toUpperCase()
      ] ||
      status ||
      "—"
    );

  }


  function getStation(
    stationId
  ) {

    return (
      state.stations.find(
        station =>
          station.id ===
          stationId
      ) ||
      null
    );

  }


  function getVersion(
    versionId
  ) {

    return (
      state.versions.find(
        version =>
          version.id ===
          versionId
      ) ||
      null
    );

  }


  function getLatestApprovedVersion(
    stationId
  ) {

    return (
      state.versions

        .filter(
          version =>
            version.station_id ===
              stationId &&
            version.status ===
              "APPROVED"
        )

        .sort(
          (
            a,
            b
          ) =>
            Number(
              b.version_number
            ) -
            Number(
              a.version_number
            )
        )[0] ||
      null
    );

  }


  function getApprovedStations() {

    return state.stations.filter(
      station =>
        Boolean(
          getLatestApprovedVersion(
            station.id
          )
        )
    );

  }


  /* =====================================================
     REMOVE UNNECESSARY WORKFLOW EXPLANATION
  ===================================================== */

  function cleanupPage() {

    document
      .querySelectorAll(
        ".workflow-section"
      )
      .forEach(
        element =>
          element.remove()
      );


    document
      .querySelectorAll(
        ".station-info-note"
      )
      .forEach(
        element => {

          const text =
            element.textContent
              ?.toLowerCase() ||
            "";


          if (
            text.includes(
              "initial ctr data-entry"
            ) ||
            text.includes(
              "workflow remains"
            )
          ) {

            element.remove();

          }

        }
      );


    const heroStatus =
      document.querySelector(
        ".ctr-hero .hero-status strong"
      );


    if (heroStatus) {

      heroStatus.textContent =
        "● Station-wise Records";

    }

  }


  /* =====================================================
     STATUS
  ===================================================== */

  function ensureStatusArea() {

    let element =
      document.getElementById(
        "alterationPageStatus"
      );


    if (element) {

      return element;

    }


    element =
      document.createElement(
        "div"
      );


    element.id =
      "alterationPageStatus";


    element.style.cssText =
      `
        margin:0 0 18px;
        padding:12px 14px;
        border:1px solid #d3dde7;
        background:#f8fafc;
        color:#526b82;
        font-size:12px;
        display:none;
      `;


    const heading =
      document.querySelector(
        ".module-heading"
      );


    heading?.after(
      element
    );


    return element;

  }


  function showStatus(
    message,
    type = "normal"
  ) {

    const element =
      ensureStatusArea();


    element.style.display =
      "block";


    element.textContent =
      message;


    element.style.background =
      type === "error"
        ? "#fff4f4"
        : type === "success"
          ? "#f3f8f4"
          : "#f8fafc";


    element.style.borderColor =
      type === "error"
        ? "#dfbcbc"
        : type === "success"
          ? "#bfd6c3"
          : "#d3dde7";


    element.style.color =
      type === "error"
        ? "#8a3434"
        : type === "success"
          ? "#356345"
          : "#526b82";

  }


  function hideStatus() {

    const element =
      document.getElementById(
        "alterationPageStatus"
      );


    if (element) {

      element.style.display =
        "none";

    }

  }


  /* =====================================================
     LOAD DATA
  ===================================================== */

  async function loadData() {

    const sessionResult =
      await supabaseClient
        .auth
        .getSession();


    state.user =
      sessionResult
        ?.data
        ?.session
        ?.user ||
      null;


    if (!state.user) {

      throw new Error(
        "Login session is unavailable."
      );

    }


    const [
      stationsResult,
      versionsResult,
      alterationsResult
    ] =
      await Promise.all([

        supabaseClient
          .from(
            "stations"
          )
          .select(`
            id,
            station_name,
            station_code,
            division,
            sectional_incharge_designation,
            ctr_status,
            current_version,
            is_active
          `)
          .eq(
            "is_active",
            true
          )
          .order(
            "station_name",
            {
              ascending: true
            }
          ),


        supabaseClient
          .from(
            "ctr_versions"
          )
          .select(`
            id,
            station_id,
            version_number,
            version_label,
            source_type,
            status,
            pdf_path,
            finalized_at,
            created_at
          `)
          .eq(
            "status",
            "APPROVED"
          )
          .order(
            "version_number",
            {
              ascending: false
            }
          ),


        supabaseClient
          .from(
            "alterations"
          )
          .select(`
            id,
            station_id,
            base_version_id,
            alteration_number,
            alteration_type,
            title,
            reason,
            change_summary,
            status,
            created_by,
            submitted_by,
            submitted_at,
            finalized_version_id,
            created_at,
            updated_at
          `)
          .order(
            "created_at",
            {
              ascending: false
            }
          )

      ]);


    if (
      stationsResult.error
    ) {

      throw stationsResult.error;

    }


    if (
      versionsResult.error
    ) {

      throw versionsResult.error;

    }


    if (
      alterationsResult.error
    ) {

      throw alterationsResult.error;

    }


    state.stations =
      stationsResult.data ||
      [];


    state.versions =
      versionsResult.data ||
      [];


    state.alterations =
      alterationsResult.data ||
      [];

  }


  /* =====================================================
     MODULE CARD HELPERS
  ===================================================== */

  function findCard(
    heading
  ) {

    return (
      Array.from(
        document.querySelectorAll(
          ".module-card"
        )
      )
        .find(
          card =>
            card
              .querySelector(
                "h3"
              )
              ?.textContent
              ?.trim() ===
            heading
        ) ||
      null
    );

  }


  function getCardButton(
    heading
  ) {

    return (
      findCard(
        heading
      )
        ?.querySelector(
          "button"
        ) ||
      null
    );

  }


  /* =====================================================
     CREATE DIALOG
  ===================================================== */

  function ensureCreateDialog() {

    let dialog =
      document.getElementById(
        "createAlterationDialog"
      );


    if (dialog) {

      return dialog;

    }


    dialog =
      document.createElement(
        "dialog"
      );


    dialog.id =
      "createAlterationDialog";


    dialog.style.cssText =
      `
        width:min(620px,calc(100vw - 30px));
        padding:0;
        border:1px solid #bccbd8;
        border-radius:6px;
        background:#ffffff;
        box-shadow:0 20px 60px rgba(24,54,83,.22);
      `;


    dialog.innerHTML =
      `
        <div
          style="
            padding:17px 18px;
            border-bottom:1px solid #d9e1e8;
            background:#f4f7fa;
          "
        >

          <strong
            style="
              display:block;
              color:#173e6e;
              font-size:16px;
            "
          >
            Create CTR Alteration
          </strong>

          <span
            style="
              display:block;
              margin-top:5px;
              color:#718294;
              font-size:11px;
            "
          >
            Start from the latest approved CTR version.
          </span>

        </div>


        <div style="padding:18px;">

          <label
            style="
              display:block;
              margin-bottom:6px;
              font-size:11px;
              font-weight:700;
              color:#294967;
            "
          >
            Station
          </label>

          <select
            id="alterationStation"
            style="
              width:100%;
              min-height:40px;
              margin-bottom:12px;
              border:1px solid #cbd5e1;
            "
          ></select>


          <div
            id="alterationBaseVersionInfo"
            style="
              margin-bottom:14px;
              padding:10px 12px;
              border:1px solid #d7e0e8;
              background:#f7f9fb;
              color:#526b82;
              font-size:11px;
            "
          ></div>


          <label
            style="
              display:block;
              margin-bottom:6px;
              font-size:11px;
              font-weight:700;
              color:#294967;
            "
          >
            Alteration Title
          </label>

          <input
            id="alterationTitle"
            type="text"
            maxlength="150"
            placeholder="Example: Modification in K1 conductor details"
            style="
              width:100%;
              min-height:40px;
              box-sizing:border-box;
              margin-bottom:12px;
              border:1px solid #cbd5e1;
              padding:0 10px;
            "
          >


          <label
            style="
              display:block;
              margin-bottom:6px;
              font-size:11px;
              font-weight:700;
              color:#294967;
            "
          >
            Reason
          </label>

          <textarea
            id="alterationReason"
            placeholder="Reason for this alteration"
            style="
              width:100%;
              min-height:80px;
              box-sizing:border-box;
              margin-bottom:12px;
              border:1px solid #cbd5e1;
              padding:10px;
            "
          ></textarea>


          <label
            style="
              display:block;
              margin-bottom:6px;
              font-size:11px;
              font-weight:700;
              color:#294967;
            "
          >
            Proposed Change Summary
          </label>

          <textarea
            id="alterationSummary"
            placeholder="Briefly describe the proposed CTR changes"
            style="
              width:100%;
              min-height:90px;
              box-sizing:border-box;
              border:1px solid #cbd5e1;
              padding:10px;
            "
          ></textarea>

        </div>


        <div
          style="
            display:flex;
            justify-content:flex-end;
            gap:8px;
            padding:0 18px 18px;
          "
        >

          <button
            type="button"
            id="cancelAlterationDialog"
          >
            Cancel
          </button>

          <button
            type="button"
            id="saveAlterationDraft"
            style="
              background:#173e6e;
              color:#ffffff;
              border:1px solid #173e6e;
            "
          >
            Create Draft
          </button>

        </div>
      `;


    document.body.appendChild(
      dialog
    );


    dialog
      .querySelector(
        "#cancelAlterationDialog"
      )
      .addEventListener(
        "click",
        () =>
          dialog.close()
      );


    dialog
      .querySelector(
        "#alterationStation"
      )
      .addEventListener(
        "change",
        updateBaseVersionInfo
      );


    dialog
      .querySelector(
        "#saveAlterationDraft"
      )
      .addEventListener(
        "click",
        createAlterationDraft
      );


    return dialog;

  }


  function updateBaseVersionInfo() {

    const stationId =
      document
        .getElementById(
          "alterationStation"
        )
        ?.value;


    const station =
      getStation(
        stationId
      );


    const baseVersion =
      getLatestApprovedVersion(
        stationId
      );


    const info =
      document.getElementById(
        "alterationBaseVersionInfo"
      );


    if (!info) {

      return;

    }


    if (
      !station ||
      !baseVersion
    ) {

      info.textContent =
        "No approved CTR version is available for this station.";

      return;

    }


    const label =
      baseVersion.version_label ||
      (
        baseVersion.version_number
          ? `V${baseVersion.version_number}`
          : "Approved Version"
      );


    info.innerHTML =
      `
        <strong>
          ${escapeHtml(
            station.station_name
          )}
          (${escapeHtml(
            station.station_code
          )})
        </strong>

        <br>

        Base CTR:
        ${escapeHtml(label)}
      `;

  }


  /* =====================================================
     OPEN CREATE ALTERATION DIALOG

     Can be opened:
     1. Directly from Alterations page
     2. From Station → Modify CTR
  ===================================================== */

  function openCreateDialog(
    preferredStationId = null
  ) {

    /*
       onclick may send a MouseEvent automatically.

       Only accept a real station-id string.
    */

    if (
      typeof preferredStationId !==
      "string"
    ) {

      preferredStationId =
        null;

    }


    const approvedStations =
      getApprovedStations();


    if (
      approvedStations.length ===
      0
    ) {

      alert(
        "No station has an approved CTR available for alteration."
      );

      return;

    }


    const dialog =
      ensureCreateDialog();


    const select =
      dialog.querySelector(
        "#alterationStation"
      );


    select.innerHTML =
      approvedStations
        .map(
          station => {

            const version =
              getLatestApprovedVersion(
                station.id
              );


            const versionLabel =
              version?.version_label ||
              (
                version?.version_number
                  ? `V${version.version_number}`
                  : "Approved CTR"
              );


            return `
              <option
                value="${escapeHtml(
                  station.id
                )}"
              >
                ${escapeHtml(
                  station.station_name
                )}
                (${escapeHtml(
                  station.station_code
                )})
                — ${escapeHtml(
                  versionLabel
                )}
              </option>
            `;

          }
        )
        .join("");


    /* =====================================================
       PRESELECT STATION FROM STATION PAGE
    ===================================================== */

    if (
      preferredStationId &&
      select
    ) {

      const stationExists =
        Array
          .from(
            select.options
          )
          .some(
            function (option) {

              return (
                option.value ===
                preferredStationId
              );

            }
          );


      if (stationExists) {

        select.value =
          preferredStationId;

      }

    }


    dialog
      .querySelector(
        "#alterationTitle"
      )
      .value =
        "";


    dialog
      .querySelector(
        "#alterationReason"
      )
      .value =
        "";


    dialog
      .querySelector(
        "#alterationSummary"
      )
      .value =
        "";


    updateBaseVersionInfo();


    dialog.showModal();

  }


  /* =====================================================
     CREATE DRAFT
  ===================================================== */

  async function createAlterationDraft() {

    const stationId =
      document
        .getElementById(
          "alterationStation"
        )
        ?.value;


    const title =
      document
        .getElementById(
          "alterationTitle"
        )
        ?.value
        ?.trim();


    const reason =
      document
        .getElementById(
          "alterationReason"
        )
        ?.value
        ?.trim();


    const summary =
      document
        .getElementById(
          "alterationSummary"
        )
        ?.value
        ?.trim();


    if (
      !stationId ||
      !title ||
      !reason ||
      !summary
    ) {

      alert(
        "Station, title, reason and change summary are required."
      );

      return;

    }


    const baseVersion =
      getLatestApprovedVersion(
        stationId
      );


    if (!baseVersion) {

      alert(
        "Latest approved CTR version could not be found."
      );

      return;

    }


    const button =
      document.getElementById(
        "saveAlterationDraft"
      );


    if (!button) {

      return;

    }


    button.disabled =
      true;


    button.textContent =
      "Creating...";


    try {

      showStatus(
        "Creating alteration draft..."
      );


      const {
        data,
        error
      } =
        await supabaseClient
          .rpc(
            "create_ctr_alteration_draft",
            {

              p_station_id:
                stationId,

              p_title:
                title,

              p_reason:
                reason,

              p_change_summary:
                summary

            }
          );


      if (error) {

        throw error;

      }


      // The RPC creates a separate working copy. Never seed an existing draft again.
      if(typeof data==="string" && data.trim()){
        const url=new URL("station.html",window.location.href);
        url.searchParams.set("id",stationId);
        url.searchParams.set("alteration",data);
        url.searchParams.set("mode","alteration");
        window.location.href=url.toString();
        return;
      }
      document
        .getElementById(
          "createAlterationDialog"
        )
        ?.close();


      await loadData();


      updateCards();


      renderRecords(
        state.alterations
      );


      showStatus(
        "Alteration draft created successfully.",
        "success"
      );


      console.log(
        "ALTERATION CREATED:",
        data
      );

    }

    catch (error) {

      console.error(
        "Create alteration error:",
        error
      );


      showStatus(
        error?.message ||
        "Alteration draft could not be created.",
        "error"
      );

    }

    finally {

      button.disabled =
        false;


      button.textContent =
        "Create Draft";

    }

  }


  /* =====================================================
     SUBMIT
  ===================================================== */

 /* =====================================================
   OPEN ALTERATION FOR FINAL SUBMISSION
===================================================== */

function submitAlteration(
  alterationId
) {

  const record =
    state.alterations.find(
      item =>
        item.id ===
        alterationId
    );


  if (!record) {

    alert(
      "Alteration record was not found."
    );

    return;

  }


  if (
    ![
      "DRAFT",
      "RETURNED_FOR_CORRECTION"
    ].includes(
      record.status
    )
  ) {

    alert(
      "This alteration cannot be submitted in its current state."
    );

    return;

  }


  if (
    !record.station_id
  ) {

    alert(
      "Station information is missing for this alteration."
    );

    return;

  }


  /*
     IMPORTANT:

     Do NOT submit directly from alterations.html.

     The alteration drawing must first open on station.html
     so that:

     1. Latest alteration data is saved
     2. CTR PDF is generated
     3. PDF is uploaded
     4. PDF is registered with workflow
     5. Creator forwards WITHOUT DSC
     6. Review Officer DSC chain starts
  */

  const target =
    new URL(
      "station.html",
      window.location.href
    );


  target.searchParams.set(
    "id",
    record.station_id
  );


  target.searchParams.set(
    "alteration",
    record.id
  );


  target.searchParams.set(
    "mode",
    "alteration"
  );


  target.searchParams.set(
    "submit",
    "1"
  );


  window.location.href =
    target.toString();

}


  /* =====================================================
     RECORD SECTION
  ===================================================== */

  function ensureRecordsSection() {

    let section =
      document.getElementById(
        "alterationRecordsSection"
      );


    if (section) {

      return section;

    }


    section =
      document.createElement(
        "section"
      );


    section.id =
      "alterationRecordsSection";


    section.style.cssText =
      `
        margin-top:24px;
        padding:20px;
        border:1px solid #dbe3ed;
        background:#ffffff;
        border-radius:6px;
      `;


    const moduleGrid =
      document.querySelector(
        ".module-grid"
      );


    if (moduleGrid) {

      moduleGrid.after(
        section
      );

    }

    else {

      document
        .querySelector(
          ".page-content"
        )
        ?.appendChild(
          section
        );

    }


    return section;

  }


  function renderRecords(
    records,
    title = "Alteration Records"
  ) {

    const section =
      ensureRecordsSection();


    if (
      !Array.isArray(records) ||
      records.length === 0
    ) {

      section.innerHTML =
        `
          <div class="section-title">

            <h2>
              ${escapeHtml(title)}
            </h2>

          </div>

          <div
            style="
              padding:24px;
              text-align:center;
              color:#718294;
            "
          >
            No alteration records found.
          </div>
        `;

      return;

    }


    const cards =
      records
        .map(
          record => {

            const station =
              getStation(
                record.station_id
              );


            const baseVersion =
              getVersion(
                record.base_version_id
              );


            const versionLabel =
              baseVersion
                ?.version_label ||
              (
                baseVersion
                  ?.version_number
                  ? `V${baseVersion.version_number}`
                  : "—"
              );


            const openUrl =
              (
                "station.html?id=" +
                encodeURIComponent(
                  record.station_id ||
                  ""
                ) +
                "&alteration=" +
                encodeURIComponent(
                  record.id ||
                  ""
                ) +
                "&mode=alteration"
              );


            const canEdit =
              [
                "DRAFT",
                "RETURNED_FOR_CORRECTION"
              ].includes(
                record.status
              );

              const canSubmitDirectly =
              record.status ===
              "DRAFT";


              const isReturned =
              record.status ===
              "RETURNED_FOR_CORRECTION";


            const canOpen =
              [
                "DRAFT",
                "RETURNED_FOR_CORRECTION",
                "SUBMITTED",
                "UNDER_REVIEW",
                "APPROVED"
              ].includes(
                record.status
              );


            return `
              <article
                class="module-card"
                style="
                  margin-bottom:12px;
                "
              >

                <div class="card-content">

                  <span class="card-label">

                    ${escapeHtml(
                      record.alteration_number ||
                      "ALTERATION"
                    )}

                  </span>


                  <h3>

                    ${escapeHtml(
                      station?.station_name ||
                      "Station"
                    )}

                    (${escapeHtml(
                      station?.station_code ||
                      "—"
                    )})

                  </h3>


                  <p>

                    <strong>
                      ${escapeHtml(
                        record.title ||
                        "CTR Alteration"
                      )}
                    </strong>

                    <br>

                    Base CTR:
                    ${escapeHtml(
                      versionLabel
                    )}

                    <br>

                    Status:
                    ${escapeHtml(
                      statusLabel(
                        record.status
                      )
                    )}

                    <br>

                    Created:
                    ${escapeHtml(
                      formatDate(
                        record.created_at
                      )
                    )}

                  </p>


                  <div
                    style="
                      display:flex;
                      gap:8px;
                      flex-wrap:wrap;
                      margin-top:12px;
                    "
                  >

                    ${
                      canOpen
                        ? `
                            <a
                              href="${escapeHtml(
                                openUrl
                              )}"
                              class="secondary-action"
                            >
                          record.status ===
                          "RETURNED_FOR_CORRECTION"
                          ? "Open Correction"
                         : canEdit
                          ? "Open Alteration"
                          : "View Alteration"
                          }
                            </a>
                          `
                        : ""
                    }


                   ${
  canSubmitDirectly
    ? `
        <button
          type="button"
          class="submit-alteration-action"
          data-alteration-id="${escapeHtml(
            record.id
          )}"
        >
          Submit for Approval
        </button>
      `
    : ""
}

                  </div>

                </div>

              </article>
            `;

          }
        )
        .join("");


    section.innerHTML =
      `
        <div class="section-title">

          <h2>
            ${escapeHtml(title)}
          </h2>

          <p>
            Station-wise CTR alteration records.
          </p>

        </div>

        <div class="module-grid">
          ${cards}
        </div>
      `;

  }


  /* =====================================================
     CARD COUNTS
  ===================================================== */

  function updateCards() {

    const approvedStations =
      getApprovedStations();


    const createButton =
      getCardButton(
        "Create CTR Alteration"
      );


    if (createButton) {

      createButton.disabled =
        approvedStations.length ===
        0;


      createButton.textContent =
        approvedStations.length
          ? "Create Alteration"
          : "Available After Initial CTR";


      /*
         Do NOT assign openCreateDialog directly.

         Browser would pass MouseEvent as first argument,
         which could be mistaken for station id.
      */

      createButton.onclick =
        approvedStations.length
          ? function () {

              openCreateDialog();

            }
          : null;

    }


    const submitted =
      state.alterations.filter(
        record =>
          [
            "SUBMITTED",
            "UNDER_REVIEW",
            "APPROVED"
          ].includes(
            record.status
          )
      );


    const submittedButton =
      getCardButton(
        "Submitted Alterations"
      );


    if (submittedButton) {

      submittedButton.disabled =
        submitted.length ===
        0;


      submittedButton.textContent =
        submitted.length
          ? `View ${submitted.length} Request${submitted.length === 1 ? "" : "s"}`
          : "No Requests Yet";


      submittedButton.onclick =
        submitted.length
          ? () =>
              renderRecords(
                submitted,
                "Submitted Alterations"
              )
          : null;

    }


    const returned =
      state.alterations.filter(
        record =>
          record.status ===
          "RETURNED_FOR_CORRECTION"
      );


    const returnedButton =
      getCardButton(
        "Returned for Correction"
      );


    if (returnedButton) {

      returnedButton.disabled =
        returned.length ===
        0;


      returnedButton.textContent =
        returned.length
          ? `View ${returned.length} Returned`
          : "No Returned Requests";


      returnedButton.onclick =
        returned.length
          ? () =>
              renderRecords(
                returned,
                "Returned for Correction"
              )
          : null;

    }


    const finalized =
      state.alterations.filter(
        record =>
          record.status ===
          "FINALIZED"
      );


    const finalizedButton =
      getCardButton(
        "Finalized Alterations"
      );


    if (finalizedButton) {

      finalizedButton.disabled =
        finalized.length ===
        0;


      finalizedButton.textContent =
        finalized.length
          ? `View ${finalized.length} Finalized`
          : "No Finalized Records";


      finalizedButton.onclick =
        finalized.length
          ? () =>
              renderRecords(
                finalized,
                "Finalized Alterations"
              )
          : null;

    }

  }


  /* =====================================================
     DYNAMIC BUTTON EVENTS
  ===================================================== */

  document.addEventListener(
    "click",
    event => {

      const button =
        event.target.closest(
          ".submit-alteration-action"
        );


      if (!button) {

        return;

      }


      submitAlteration(
        button.dataset.alterationId
      );

    }
  );


  /* =====================================================
     OPEN CREATE DIALOG FROM STATION PAGE

     Expected URL:

     alterations.html?station=<station-id>&create=1
  ===================================================== */

  function openRequestedStationAlteration() {

    const params =
      new URLSearchParams(
        window.location.search
      );


    const createRequested =
      params.get(
        "create"
      ) === "1";


    const requestedStationId =
      params.get(
        "station"
      );


    if (
      !createRequested ||
      !requestedStationId
    ) {

      return;

    }


    const requestedStation =
      getStation(
        requestedStationId
      );


    if (!requestedStation) {

      showStatus(
        "The selected station could not be found.",
        "error"
      );

      return;

    }


    const approvedVersion =
      getLatestApprovedVersion(
        requestedStationId
      );


    if (!approvedVersion) {

      showStatus(
        "The selected station does not have a current approved CTR available for alteration.",
        "error"
      );

      return;

    }


    openCreateDialog(
      requestedStationId
    );


    /*
       Remove one-time parameters after opening.

       Refresh will therefore not reopen the dialog.
    */

    const cleanUrl =
      new URL(
        window.location.href
      );


    cleanUrl.searchParams.delete(
      "station"
    );


    cleanUrl.searchParams.delete(
      "create"
    );


    window.history.replaceState(
      {},
      "",
      cleanUrl.pathname +
        cleanUrl.search +
        cleanUrl.hash
    );

  }


  /* =====================================================
     INITIALIZE
  ===================================================== */

  async function initialize() {

    if (
      state.started ||
      state.loading
    ) {

      return;

    }


    state.started =
      true;


    state.loading =
      true;


    cleanupPage();


    showStatus(
      "Loading alteration records..."
    );


    try {

      await loadData();


      updateCards();


      renderRecords(
        state.alterations.slice(
          0,
          30
        ),
        "Recent Alterations"
      );


      hideStatus();


      /*
         If opened from Station → Modify CTR,
         automatically open Create Alteration and
         preselect the same station.
      */

      openRequestedStationAlteration();


      console.log(
        "CTR ALTERATIONS READY:",
        {

          approvedStations:
            getApprovedStations()
              .length,

          records:
            state.alterations
              .length

        }
      );

    }

    catch (error) {

      state.started =
        false;


      console.error(
        "Alterations initialization error:",
        error
      );


      showStatus(
        error?.message ||
        "Unable to load CTR alterations.",
        "error"
      );

    }

    finally {

      state.loading =
        false;

    }

  }


  /* =====================================================
     START
  ===================================================== */

  window.addEventListener(
    "ctr-access-ready",
    initialize
  );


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


  setTimeout(
    initialize,
    700
  );


  window.reloadCtrAlterations =
    async function () {

      await loadData();


      updateCards();


      renderRecords(
        state.alterations
      );

    };


})();