/* =========================================================
   CTR MANAGEMENT SYSTEM
   HISTORY

   FLOW
   ---------------------------------------------------------
   DIVISION -> STATION -> VERSION / ALTERATION HISTORY

   APPROVED VERSION ACTIONS
   ---------------------------------------------------------
   - View CTR drawing snapshot
   - Open Final DSC-Signed PDF
   - Download Final DSC-Signed PDF

   FINAL PDF RESOLUTION PRIORITY
   ---------------------------------------------------------
   1. ctr_workflows.final_document_id
      -> ctr_workflow_documents.storage_path
   2. Legacy fallback:
      ctr_workflow_actions.signed_document_path
   3. Compatibility fallback:
      ctr_versions.pdf_path only when digitally_signed = true
========================================================= */

(() => {
  "use strict";

  const STORAGE_BUCKET = "ctr-workflow-documents";
  const SIGNED_URL_LIFETIME_SECONDS = 120;

  const state = {
    divisions: [],
    stations: [],
    versions: [],
    alterations: [],
    finalPdfByVersion: new Map(),
    currentLevel: "DIVISIONS",
    selectedDivision: null,
    selectedStation: null
  };

  const el = (id) => document.getElementById(id);

  const historyStatus = el("historyStatus");
  const historyPageTitle = el("historyPageTitle");
  const historyPageDescription = el("historyPageDescription");
  const historyNavigation = el("historyNavigation");
  const historyBackButton = el("historyBackButton");
  const historyCurrentSelection = el("historyCurrentSelection");
  const historySearchToolbar = el("historySearchToolbar");
  const historySearch = el("historySearch");
  const historySearchLabel = el("historySearchLabel");
  const historyCountLabel = el("historyCountLabel");
  const historyRecordCount = el("historyRecordCount");

  const historyDivisionSection = el("historyDivisionSection");
  const historyDivisionList = el("historyDivisionList");
  const historyDivisionEmpty = el("historyDivisionEmpty");

  const historyStationSection = el("historyStationSection");
  const historyDivisionHeading = el("historyDivisionHeading");
  const historyStationList = el("historyStationList");
  const historyStationEmpty = el("historyStationEmpty");

  const historyDetailSection = el("historyDetailSection");
  const selectedStationName = el("selectedStationName");
  const selectedStationMeta = el("selectedStationMeta");
  const selectedStationStatus = el("selectedStationStatus");
  const selectedStationCode = el("selectedStationCode");
  const historyVersionCount = el("historyVersionCount");
  const historyAlterationCount = el("historyAlterationCount");
  const historyLatestVersion = el("historyLatestVersion");
  const historyVersionList = el("historyVersionList");
  const historyVersionEmpty = el("historyVersionEmpty");
  const historyAlterationList = el("historyAlterationList");
  const historyAlterationEmpty = el("historyAlterationEmpty");

  function escapeHtml(value) {
    return String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  function formatDate(value) {
    if (!value) return "—";

    const date = new Date(value);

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

  function ctrStatusLabel(
    status
  ) {

    const labels = {

      INITIAL_SETUP:
        "Initial Setup",

      DRAFT:
        "Draft",

      PREPARATION:
        "Preparation",

      BASELINE_APPROVED:
        "Baseline Approved",

      UNDER_ALTERATION:
        "Under Alteration",

      UNDER_REVIEW:
        "Under Review",

      UNDER_APPROVAL:
        "Under Approval",

      IN_PROGRESS:
        "In Progress",

      APPROVED:
        "Approved",

      FINAL_APPROVED:
        "Approved",

      SUPERSEDED:
        "Superseded",

      ARCHIVED:
        "Archived"

    };

    return (
      labels[status] ||
      status ||
      "Unknown"
    );
  }

  function alterationStatusLabel(
    status
  ) {

    const labels = {

      DRAFT:
        "Draft",

      SUBMITTED:
        "Submitted",

      UNDER_REVIEW:
        "Under Review",

      UNDER_APPROVAL:
        "Under Approval",

      IN_PROGRESS:
        "In Progress",

      APPROVED:
        "Approved",

      FINALIZED:
        "Finalized",

      FINAL_APPROVED:
        "Final Approved",

      RETURNED:
        "Returned",

      RETURNED_FOR_CORRECTION:
        "Returned for Correction",

      REJECTED:
        "Rejected",

      WITHDRAWN:
        "Withdrawn",

      COMPLETED:
        "Completed"

    };

    return (
      labels[status] ||
      status ||
      "Unknown"
    );
  }

  function alterationTypeLabel(
    type
  ) {

    const labels = {

      MODIFICATION:
        "Modification",

      CORRECTION:
        "Correction",

      ADDITION:
        "Addition",

      DELETION:
        "Deletion"

    };

    return (
      labels[type] ||
      type ||
      "Alteration"
    );
  }

  function versionSourceLabel(
    type
  ) {

    const labels = {

      INITIAL:
        "Initial CTR",

      INITIAL_CTR:
        "Initial CTR",

      BASELINE:
        "Initial CTR",

      ALTERATION:
        "CTR Alteration",

      MODIFICATION:
        "CTR Alteration",

      CORRECTION:
        "CTR Correction"

    };

    return (
      labels[type] ||
      type ||
      "CTR Version"
    );
  }

  function isApprovedVersion(
    version
  ) {

    return [

      "BASELINE_APPROVED",

      "APPROVED",

      "FINAL_APPROVED",

      "SUPERSEDED",

      "ARCHIVED"

    ].includes(
      version?.status
    );
  }

  function setStatus(
    message,
    type = "normal"
  ) {

    if (
      !historyStatus
    ) {
      return;
    }

    historyStatus.textContent =
      message;

    historyStatus.style.color =
      type === "error"
        ? "#ffd4d4"
        : "";
  }

  async function waitForSupabaseClient() {

    for (
      let i = 0;
      i < 120;
      i++
    ) {

      if (
        typeof supabaseClient !==
          "undefined" &&
        supabaseClient
      ) {

        return supabaseClient;
      }

      await new Promise(
        (resolve) =>
          setTimeout(
            resolve,
            50
          )
      );
    }

    return null;
  }

  /* =========================================================
     LOAD HISTORY DATA
  ========================================================= */

  async function loadHistoryData() {

    const client =
      await waitForSupabaseClient();

    if (
      !client
    ) {

      throw new Error(
        "Supabase connection is unavailable."
      );
    }

    const [
      divisionsResult,
      stationsResult,
      versionsResult,
      alterationsResult
    ] =
      await Promise.all([

        client
          .from(
            "divisions"
          )
          .select(`
            id,
            division_name,
            division_code,
            zone_name,
            display_order,
            is_active,
            created_at,
            updated_at
          `)
          .order(
            "display_order",
            {
              ascending: true
            }
          )
          .order(
            "division_name",
            {
              ascending: true
            }
          ),

        client
          .from(
            "stations"
          )
          .select(`
            id,
            station_name,
            station_code,
            sectional_incharge_designation,
            division_id,
            division,
            ctr_status,
            current_version,
            is_active,
            created_at,
            updated_at
          `)
          .order(
            "station_name",
            {
              ascending: true
            }
          ),

        client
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
            previous_version_id,
            pdf_path,
            digitally_signed,
            signed_by,
            signed_at,
            finalized_at,
            created_at
          `)
          .order(
            "version_number",
            {
              ascending: true
            }
          ),

        client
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
              ascending: true
            }
          )

      ]);

    if (
      divisionsResult.error
    ) {

      throw divisionsResult.error;
    }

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

    state.divisions =
      divisionsResult.data ||
      [];

    state.stations =
      stationsResult.data ||
      [];

    state.versions =
      versionsResult.data ||
      [];

    state.alterations =
      alterationsResult.data ||
      [];

    await loadFinalPdfMap(
      client
    );
  }

  /* =========================================================
     FINAL SIGNED PDF MAP
  ========================================================= */

  async function loadFinalPdfMap(
    client
  ) {

    state
      .finalPdfByVersion
      .clear();

    let closedWorkflows =
      [];

    /* =====================================================
       PRIMARY SOURCE

       ctr_workflows.final_document_id
          ↓
       ctr_workflow_documents.storage_path
    ===================================================== */

    try {

      const workflowsResult =
        await client
          .from(
            "ctr_workflows"
          )
          .select(`
            id,
            station_id,
            final_version_id,
            final_document_id,
            workflow_status,
            is_closed
          `)
          .not(
            "final_version_id",
            "is",
            null
          )
          .eq(
            "is_closed",
            true
          );

      if (
        workflowsResult.error
      ) {

        throw workflowsResult.error;
      }

      closedWorkflows =
        workflowsResult.data ||
        [];

      const documentIds = [

        ...new Set(

          closedWorkflows
            .map(
              (workflow) =>
                workflow
                  .final_document_id
            )
            .filter(
              Boolean
            )

        )

      ];

      if (
        documentIds.length >
        0
      ) {

        const documentsResult =
          await client
            .from(
              "ctr_workflow_documents"
            )
            .select(`
              id,
              workflow_id,
              storage_path,
              document_type,
              is_final,
              signed_at,
              created_at
            `)
            .in(
              "id",
              documentIds
            );

        if (
          documentsResult.error
        ) {

          throw documentsResult.error;
        }

        const documentById =
          new Map(

            (
              documentsResult.data ||
              []
            ).map(
              (
                documentRecord
              ) => [

                documentRecord.id,

                documentRecord

              ]
            )

          );

        closedWorkflows.forEach(
          (
            workflow
          ) => {

            if (
              !workflow
                .final_version_id ||
              !workflow
                .final_document_id
            ) {

              return;
            }

            const documentRecord =
              documentById.get(
                workflow
                  .final_document_id
              );

            if (
              !documentRecord
                ?.storage_path
            ) {

              return;
            }

            state
              .finalPdfByVersion
              .set(

                workflow
                  .final_version_id,

                documentRecord
                  .storage_path

              );
          }
        );
      }
    }

    catch (
      error
    ) {

      console.warn(
        "Primary final PDF resolution failed:",
        error
      );
    }

    /* =====================================================
       LEGACY FALLBACK

       ctr_workflow_actions.signed_document_path
    ===================================================== */

    try {

      const unresolvedWorkflows =
        closedWorkflows.filter(
          (
            workflow
          ) =>

            workflow
              .final_version_id &&

            !state
              .finalPdfByVersion
              .has(
                workflow
                  .final_version_id
              )

        );

      const workflowIds =
        unresolvedWorkflows
          .map(
            (
              workflow
            ) =>
              workflow.id
          )
          .filter(
            Boolean
          );

      if (
        workflowIds.length >
        0
      ) {

        const actionsResult =
          await client
            .from(
              "ctr_workflow_actions"
            )
            .select(`
              id,
              workflow_id,
              signature_recorded,
              signed_document_path,
              signed_at,
              created_at
            `)
            .in(
              "workflow_id",
              workflowIds
            )
            .eq(
              "signature_recorded",
              true
            )
            .not(
              "signed_document_path",
              "is",
              null
            );

        if (
          actionsResult.error
        ) {

          throw actionsResult.error;
        }

        const latestPathByWorkflow =
          new Map();

        (
          actionsResult.data ||
          []
        )
          .filter(
            (
              action
            ) =>
              Boolean(
                action
                  .signed_document_path
              )
          )
          .sort(
            (
              a,
              b
            ) => {

              const aTime =
                new Date(
                  a.signed_at ||
                  a.created_at ||
                  0
                ).getTime();

              const bTime =
                new Date(
                  b.signed_at ||
                  b.created_at ||
                  0
                ).getTime();

              return (
                bTime -
                aTime
              );
            }
          )
          .forEach(
            (
              action
            ) => {

              if (
                !latestPathByWorkflow
                  .has(
                    action
                      .workflow_id
                  )
              ) {

                latestPathByWorkflow
                  .set(

                    action
                      .workflow_id,

                    action
                      .signed_document_path

                  );
              }
            }
          );

        unresolvedWorkflows
          .forEach(
            (
              workflow
            ) => {

              const path =
                latestPathByWorkflow
                  .get(
                    workflow.id
                  );

              if (
                !path
              ) {
                return;
              }

              state
                .finalPdfByVersion
                .set(

                  workflow
                    .final_version_id,

                  path

                );
            }
          );
      }
    }

    catch (
      error
    ) {

      console.warn(
        "Legacy final PDF resolution failed:",
        error
      );
    }

    /* =====================================================
       COMPATIBILITY FALLBACK

       ctr_versions.pdf_path only when record itself
       is marked digitally signed.
    ===================================================== */

    state
      .versions
      .forEach(
        (
          version
        ) => {

          if (
            !version?.id ||
            state
              .finalPdfByVersion
              .has(
                version.id
              )
          ) {

            return;
          }

          if (
            version
              .digitally_signed ===
                true &&
            version
              .pdf_path
          ) {

            state
              .finalPdfByVersion
              .set(

                version.id,

                version
                  .pdf_path

              );
          }
        }
      );
  }

  function getFinalPdfPath(
    version
  ) {

    if (
      !version?.id
    ) {

      return null;
    }

    return (
      state
        .finalPdfByVersion
        .get(
          version.id
        ) ||
      null
    );
  }

  /* =========================================================
     DATA HELPERS
  ========================================================= */

  function getDivisionStations(
    division
  ) {

    if (
      !division
    ) {

      return [];
    }

    return state
      .stations
      .filter(
        (
          station
        ) => {

          if (
            station
              .division_id
          ) {

            return (
              station
                .division_id ===
              division.id
            );
          }

          return (
            station.division &&
            station.division ===
              division
                .division_name
          );
        }
      )
      .sort(
        (
          a,
          b
        ) =>

          String(
            a.station_name ||
            ""
          ).localeCompare(
            String(
              b.station_name ||
              ""
            )
          )

      );
  }

  function getStationVersions(
    stationId
  ) {

    return state
      .versions
      .filter(
        (
          version
        ) =>

          version
            .station_id ===
          stationId

      )
      .sort(
        (
          a,
          b
        ) =>

          Number(
            a.version_number ||
            0
          ) -

          Number(
            b.version_number ||
            0
          )

      );
  }

  function alterationSequence(
    alteration
  ) {

    const value =
      alteration
        ?.alteration_number;

    if (
      value === null ||
      value === undefined
    ) {

      return 0;
    }

    const numeric =
      Number(
        value
      );

    if (
      Number.isFinite(
        numeric
      )
    ) {

      return numeric;
    }

    const match =
      String(
        value
      ).match(
        /\d+/
      );

    return (
      match

        ? Number(
            match[0]
          )

        : 0
    );
  }

  function getStationAlterations(
    stationId
  ) {

    return state
      .alterations
      .filter(
        (
          alteration
        ) =>

          alteration
            .station_id ===
          stationId

      )
      .sort(
        (
          a,
          b
        ) => {

          const aSequence =
            alterationSequence(
              a
            );

          const bSequence =
            alterationSequence(
              b
            );

          if (
            aSequence !==
            bSequence
          ) {

            return (
              aSequence -
              bSequence
            );
          }

          return (

            new Date(
              a.created_at ||
              0
            ).getTime() -

            new Date(
              b.created_at ||
              0
            ).getTime()

          );
        }
      );
  }

  function getDivisionVersionCount(
    division
  ) {

    const stationIds =
      new Set(

        getDivisionStations(
          division
        ).map(
          (
            station
          ) =>
            station.id
        )

      );

    return state
      .versions
      .filter(
        (
          version
        ) =>

          stationIds.has(
            version
              .station_id
          )

      )
      .length;
  }

  function getDivisionAlterationCount(
    division
  ) {

    const stationIds =
      new Set(

        getDivisionStations(
          division
        ).map(
          (
            station
          ) =>
            station.id
        )

      );

    return state
      .alterations
      .filter(
        (
          alteration
        ) =>

          stationIds.has(
            alteration
              .station_id
          )

      )
      .length;
  }

  /* =========================================================
     SEARCH
  ========================================================= */

  function configureDivisionSearch() {

    if (
      historySearchLabel
    ) {

      historySearchLabel
        .textContent =
        "Search Division";
    }

    if (
      historyCountLabel
    ) {

      historyCountLabel
        .textContent =
        "Divisions";
    }

    if (
      historySearch
    ) {

      historySearch
        .placeholder =
        "Search division name or code...";

      historySearch
        .value =
        "";
    }
  }

  function configureStationSearch() {

    if (
      historySearchLabel
    ) {

      historySearchLabel
        .textContent =
        "Search Station";
    }

    if (
      historyCountLabel
    ) {

      historyCountLabel
        .textContent =
        "Stations";
    }

    if (
      historySearch
    ) {

      historySearch
        .placeholder =
        "Search station name or code...";

      historySearch
        .value =
        "";
    }
  }

  /* =========================================================
     DIVISION LEVEL
  ========================================================= */

  function showDivisionLevel() {

    state.currentLevel =
      "DIVISIONS";

    state.selectedDivision =
      null;

    state.selectedStation =
      null;

    if (
      historyDivisionSection
    ) {

      historyDivisionSection
        .style
        .display =
        "block";
    }

    if (
      historyStationSection
    ) {

      historyStationSection
        .style
        .display =
        "none";
    }

    if (
      historyDetailSection
    ) {

      historyDetailSection
        .style
        .display =
        "none";
    }

    if (
      historyNavigation
    ) {

      historyNavigation
        .style
        .display =
        "none";
    }

    if (
      historySearchToolbar
    ) {

      historySearchToolbar
        .style
        .display =
        "flex";
    }

    if (
      historyPageTitle
    ) {

      historyPageTitle
        .textContent =
        "CTR History";
    }

    if (
      historyPageDescription
    ) {

      historyPageDescription
        .textContent =
        "Select a division to view station-wise CTR history.";
    }

    configureDivisionSearch();

    clearHistoryUrl();

    renderDivisions();
  }

  function renderDivisions() {

    if (
      !historyDivisionList
    ) {

      return;
    }

    const search =
      String(
        historySearch
          ?.value ||
        ""
      )
        .trim()
        .toLowerCase();

    const divisions =
      state
        .divisions
        .filter(
          (
            division
          ) => {

            const searchable =
              `
                ${division.division_name || ""}
                ${division.division_code || ""}
                ${division.zone_name || ""}
              `
                .toLowerCase();

            return searchable
              .includes(
                search
              );
          }
        );

    historyDivisionList
      .innerHTML =
      "";

    if (
      historyRecordCount
    ) {

      historyRecordCount
        .textContent =
        String(
          divisions.length
        );
    }

    if (
      divisions.length ===
      0
    ) {

      if (
        historyDivisionEmpty
      ) {

        historyDivisionEmpty
          .style
          .display =
          "block";
      }

      return;
    }

    if (
      historyDivisionEmpty
    ) {

      historyDivisionEmpty
        .style
        .display =
        "none";
    }

    divisions.forEach(
      (
        division
      ) => {

        const stations =
          getDivisionStations(
            division
          );

        const versionCount =
          getDivisionVersionCount(
            division
          );

        const alterationCount =
          getDivisionAlterationCount(
            division
          );

        const card =
          document.createElement(
            "article"
          );

        card.className =
          "station-management-card";

        card.innerHTML = `

          <div class="station-card-top">

            <div>

              <span>
                DIVISION
              </span>

              <h3>
                ${escapeHtml(
                  division
                    .division_name ||
                  "Unnamed Division"
                )}
              </h3>

            </div>

            <span class="station-status-badge">

              ${
                division
                  .is_active ===
                false

                  ? "ARCHIVED"

                  : "ACTIVE"
              }

            </span>

          </div>


          <div class="station-card-details">

            <div>

              <span>
                Division Code
              </span>

              <strong>
                ${escapeHtml(
                  division
                    .division_code ||
                  "—"
                )}
              </strong>

            </div>


            <div>

              <span>
                Railway Zone
              </span>

              <strong>
                ${escapeHtml(
                  division
                    .zone_name ||
                  "—"
                )}
              </strong>

            </div>


            <div>

              <span>
                Stations
              </span>

              <strong>
                ${stations.length}
              </strong>

            </div>


            <div>

              <span>
                CTR Versions
              </span>

              <strong>
                ${versionCount}
              </strong>

            </div>


            <div>

              <span>
                Alterations
              </span>

              <strong>
                ${alterationCount}
              </strong>

            </div>

          </div>


          <div class="station-card-actions">

            <button
              type="button"
              class="primary-action"
              data-open-division="${escapeHtml(
                division.id
              )}"
            >
              Open Division
            </button>

          </div>

        `;

        historyDivisionList
          .appendChild(
            card
          );
      }
    );

    historyDivisionList
      .querySelectorAll(
        "[data-open-division]"
      )
      .forEach(
        (
          button
        ) => {

          button
            .addEventListener(
              "click",
              () => {

                openDivision(
                  button
                    .dataset
                    .openDivision
                );
              }
            );
        }
      );
  }

  function openDivision(
    divisionId
  ) {

    const division =
      state
        .divisions
        .find(
          (
            item
          ) =>

            item.id ===
            divisionId

        );

    if (
      !division
    ) {

      return;
    }

    state.currentLevel =
      "STATIONS";

    state.selectedDivision =
      division;

    state.selectedStation =
      null;

    if (
      historyDivisionSection
    ) {

      historyDivisionSection
        .style
        .display =
        "none";
    }

    if (
      historyStationSection
    ) {

      historyStationSection
        .style
        .display =
        "block";
    }

    if (
      historyDetailSection
    ) {

      historyDetailSection
        .style
        .display =
        "none";
    }

    if (
      historyNavigation
    ) {

      historyNavigation
        .style
        .display =
        "flex";
    }

    if (
      historySearchToolbar
    ) {

      historySearchToolbar
        .style
        .display =
        "flex";
    }

    if (
      historyCurrentSelection
    ) {

      historyCurrentSelection
        .textContent =
        division
          .division_name ||
        "Division";
    }

    if (
      historyDivisionHeading
    ) {

      historyDivisionHeading
        .textContent =
        `${
          division
            .division_name ||
          "Division"
        } Stations`;
    }

    if (
      historyPageTitle
    ) {

      historyPageTitle
        .textContent =
        division
          .division_name ||
        "Division History";
    }

    if (
      historyPageDescription
    ) {

      historyPageDescription
        .textContent =
        "Select a station to view its CTR version and alteration history.";
    }

    configureStationSearch();

    setHistoryUrl(
      division.id,
      null
    );

    renderStations();
  }

  /* =========================================================
     STATIONS
  ========================================================= */

  function renderStations() {

    if (
      !state
        .selectedDivision ||
      !historyStationList
    ) {

      return;
    }

    const search =
      String(
        historySearch
          ?.value ||
        ""
      )
        .trim()
        .toLowerCase();

    const stations =
      getDivisionStations(
        state
          .selectedDivision
      )
        .filter(
          (
            station
          ) => {

            const searchable =
              `
                ${station.station_name || ""}
                ${station.station_code || ""}
                ${station.sectional_incharge_designation || ""}
              `
                .toLowerCase();

            return searchable
              .includes(
                search
              );
          }
        );

    historyStationList
      .innerHTML =
      "";

    if (
      historyRecordCount
    ) {

      historyRecordCount
        .textContent =
        String(
          stations.length
        );
    }

    if (
      stations.length ===
      0
    ) {

      if (
        historyStationEmpty
      ) {

        historyStationEmpty
          .style
          .display =
          "block";
      }

      return;
    }

    if (
      historyStationEmpty
    ) {

      historyStationEmpty
        .style
        .display =
        "none";
    }

    stations.forEach(
      (
        station
      ) => {

        const versions =
          getStationVersions(
            station.id
          );

        const alterations =
          getStationAlterations(
            station.id
          );

        const card =
          document.createElement(
            "article"
          );

        card.className =
          "station-management-card";

        card.innerHTML = `

          <div class="station-card-top">

            <div>

              <span>
                ${escapeHtml(
                  station
                    .station_code ||
                  "NO CODE"
                )}
              </span>

              <h3>
                ${escapeHtml(
                  station
                    .station_name ||
                  "Unnamed Station"
                )}
              </h3>

            </div>


            <span class="station-status-badge">

              ${escapeHtml(
                ctrStatusLabel(
                  station
                    .ctr_status
                )
              )}

            </span>

          </div>


          <div class="station-card-details">

            <div>

              <span>
                Current Version
              </span>

              <strong>

                ${
                  Number(
                    station
                      .current_version ||
                    0
                  ) > 0

                    ? `V${Number(
                        station
                          .current_version
                      )}`

                    : "—"
                }

              </strong>

            </div>


            <div>

              <span>
                CTR Version Records
              </span>

              <strong>
                ${versions.length}
              </strong>

            </div>


            <div>

              <span>
                Alterations
              </span>

              <strong>
                ${alterations.length}
              </strong>

            </div>


            <div>

              <span>
                Station Status
              </span>

              <strong>

                ${
                  station
                    .is_active ===
                  false

                    ? "Archived Station"

                    : "Active Station"
                }

              </strong>

            </div>

          </div>


          <div class="station-card-actions">

            <button
              type="button"
              class="primary-action"
              data-open-station-history="${escapeHtml(
                station.id
              )}"
            >
              View CTR History
            </button>

          </div>

        `;

        historyStationList
          .appendChild(
            card
          );
      }
    );

    historyStationList
      .querySelectorAll(
        "[data-open-station-history]"
      )
      .forEach(
        (
          button
        ) => {

          button
            .addEventListener(
              "click",
              () => {

                openStationHistory(
                  button
                    .dataset
                    .openStationHistory
                );
              }
            );
        }
      );
  }

  function openStationHistory(
    stationId
  ) {

    const station =
      state
        .stations
        .find(
          (
            item
          ) =>

            item.id ===
            stationId

        );

    if (
      !station
    ) {

      return;
    }

    state.currentLevel =
      "DETAIL";

    state.selectedStation =
      station;

    if (
      !state
        .selectedDivision
    ) {

      state.selectedDivision =

        state
          .divisions
          .find(
            (
              division
            ) =>

              division.id ===
              station
                .division_id

          ) ||

        state
          .divisions
          .find(
            (
              division
            ) =>

              division
                .division_name ===
              station
                .division

          ) ||

        null;
    }

    if (
      historyDivisionSection
    ) {

      historyDivisionSection
        .style
        .display =
        "none";
    }

    if (
      historyStationSection
    ) {

      historyStationSection
        .style
        .display =
        "none";
    }

    if (
      historyDetailSection
    ) {

      historyDetailSection
        .style
        .display =
        "block";
    }

    if (
      historyNavigation
    ) {

      historyNavigation
        .style
        .display =
        "flex";
    }

    if (
      historySearchToolbar
    ) {

      historySearchToolbar
        .style
        .display =
        "none";
    }

    if (
      historyCurrentSelection
    ) {

      historyCurrentSelection
        .textContent =

        `${
          station
            .station_name ||
          "Station"
        } (${
          station
            .station_code ||
          "—"
        })`;
    }

    if (
      historyPageTitle
    ) {

      historyPageTitle
        .textContent =

        `${
          station
            .station_name ||
          "Station"
        } CTR History`;
    }

    if (
      historyPageDescription
    ) {

      historyPageDescription
        .textContent =
        "View approved CTR versions, final signed PDFs and alteration history.";
    }

    setHistoryUrl(

      state
        .selectedDivision
        ?.id ||

      station
        .division_id ||

      null,

      station.id

    );

    renderSelectedStation();
  }

  /* =========================================================
     SELECTED STATION
  ========================================================= */

  function renderSelectedStation() {

    const station =
      state
        .selectedStation;

    if (
      !station
    ) {

      return;
    }

    const versions =
      getStationVersions(
        station.id
      );

    const alterations =
      getStationAlterations(
        station.id
      );

    if (
      selectedStationName
    ) {

      selectedStationName
        .textContent =
        station
          .station_name ||
        "Station";
    }

    if (
      selectedStationCode
    ) {

      selectedStationCode
        .textContent =
        station
          .station_code ||
        "—";
    }

    if (
      selectedStationMeta
    ) {

      selectedStationMeta
        .textContent =

        `${
          station
            .station_code ||
          "No Code"
        } • ${
          state
            .selectedDivision
            ?.division_name ||
          station
            .division ||
          "Division"
        }`;
    }

    if (
      selectedStationStatus
    ) {

      selectedStationStatus
        .textContent =
        ctrStatusLabel(
          station
            .ctr_status
        );
    }

    if (
      historyVersionCount
    ) {

      historyVersionCount
        .textContent =
        String(
          versions.length
        );
    }

    if (
      historyAlterationCount
    ) {

      historyAlterationCount
        .textContent =
        String(
          alterations.length
        );
    }

    if (
      historyLatestVersion
    ) {

      const latest =
        versions.length

          ? Math.max(

              ...versions.map(
                (
                  version
                ) =>

                  Number(
                    version
                      .version_number ||
                    0
                  )

              )

            )

          : null;

      historyLatestVersion
        .textContent =

        latest

          ? `V${latest}`

          : "—";
    }

    renderVersionHistory(
      versions
    );

    renderAlterationHistory(
      alterations
    );
  }

  /* =========================================================
     VERSION HISTORY
  ========================================================= */

  function renderVersionHistory(
    versions
  ) {

    if (
      !historyVersionList
    ) {

      return;
    }

    historyVersionList
      .innerHTML =
      "";

    if (
      versions.length ===
      0
    ) {

      if (
        historyVersionEmpty
      ) {

        historyVersionEmpty
          .style
          .display =
          "block";
      }

      return;
    }

    if (
      historyVersionEmpty
    ) {

      historyVersionEmpty
        .style
        .display =
        "none";
    }

    versions.forEach(
      (
        version
      ) => {

        const versionNumber =
          Number(
            version
              .version_number ||
            0
          );

        const approved =
          isApprovedVersion(
            version
          );

        const finalPdfPath =
          getFinalPdfPath(
            version
          );

        const hasFinalPdf =
          Boolean(
            finalPdfPath
          );

        const card =
          document.createElement(
            "article"
          );

        card.className =
          "station-management-card";

        card.style
          .marginBottom =
          "15px";

        card.innerHTML = `

          <div class="station-card-top">

            <div>

              <span>
                CTR VERSION
              </span>

              <h3>

                ${
                  version
                    .version_label

                    ? escapeHtml(
                        version
                          .version_label
                      )

                    : `Version ${versionNumber}`
                }

              </h3>

            </div>


            <span class="station-status-badge">

              ${escapeHtml(
                ctrStatusLabel(
                  version.status
                )
              )}

            </span>

          </div>


          <div class="station-card-details">

            <div>

              <span>
                Version
              </span>

              <strong>
                V${versionNumber}
              </strong>

            </div>


            <div>

              <span>
                Record Type
              </span>

              <strong>

                ${escapeHtml(
                  versionSourceLabel(
                    version
                      .source_type
                  )
                )}

              </strong>

            </div>


            <div>

              <span>
                Finalized
              </span>

              <strong>

                ${escapeHtml(
                  formatDate(

                    version
                      .finalized_at ||

                    version
                      .signed_at ||

                    version
                      .created_at

                  )
                )}

              </strong>

            </div>


            <div>

              <span>
                Digital Signature
              </span>

              <strong>

                ${
                  hasFinalPdf

                    ? "Final DSC PDF Stored"

                    : version
                        .digitally_signed

                      ? "DSC Record Available"

                      : "—"
                }

              </strong>

            </div>

          </div>


          <div class="station-card-actions">

            ${
              approved

                ? `

                    <button
                      type="button"
                      class="primary-action"
                      data-view-ctr="${escapeHtml(
                        version.id
                      )}"
                    >
                      View CTR
                    </button>

                  `

                : `

                    <button
                      type="button"
                      class="secondary-action"
                      disabled
                    >
                      CTR Not Approved
                    </button>

                  `
            }


            ${
              hasFinalPdf

                ? `

                    <button
                      type="button"
                      class="secondary-action"
                      data-open-pdf="${escapeHtml(
                        version.id
                      )}"
                    >
                      Open Signed PDF
                    </button>


                    <button
                      type="button"
                      class="secondary-action"
                      data-download-pdf="${escapeHtml(
                        version.id
                      )}"
                    >
                      Download Signed PDF
                    </button>

                  `

                : `

                    <button
                      type="button"
                      class="secondary-action"
                      disabled
                    >
                      Final Signed PDF Not Available
                    </button>

                  `
            }

          </div>

        `;

        historyVersionList
          .appendChild(
            card
          );
      }
    );

    /* VIEW CTR */

    historyVersionList
      .querySelectorAll(
        "[data-view-ctr]"
      )
      .forEach(
        (
          button
        ) => {

          button
            .addEventListener(
              "click",
              () => {

                openApprovedCtr(
                  button
                    .dataset
                    .viewCtr
                );
              }
            );
        }
      );

    /* OPEN SIGNED PDF */

    historyVersionList
      .querySelectorAll(
        "[data-open-pdf]"
      )
      .forEach(
        (
          button
        ) => {

          button
            .addEventListener(
              "click",
              async () => {

                await openStoredPdf(
                  button
                    .dataset
                    .openPdf
                );
              }
            );
        }
      );

    /* DOWNLOAD SIGNED PDF */

    historyVersionList
      .querySelectorAll(
        "[data-download-pdf]"
      )
      .forEach(
        (
          button
        ) => {

          button
            .addEventListener(
              "click",
              async () => {

                await downloadStoredPdf(
                  button
                    .dataset
                    .downloadPdf
                );
              }
            );
        }
      );
  }

  /* =========================================================
     ALTERATION HISTORY
  ========================================================= */

  function renderAlterationHistory(
    alterations
  ) {

    if (
      !historyAlterationList
    ) {

      return;
    }

    historyAlterationList
      .innerHTML =
      "";

    if (
      alterations.length ===
      0
    ) {

      if (
        historyAlterationEmpty
      ) {

        historyAlterationEmpty
          .style
          .display =
          "block";
      }

      return;
    }

    if (
      historyAlterationEmpty
    ) {

      historyAlterationEmpty
        .style
        .display =
        "none";
    }

    alterations.forEach(
      (
        alteration
      ) => {

        const alterationNumber =
          alteration
            .alteration_number ??
          "—";

        const title =
          alteration.title ||

          `Alteration ${alterationNumber}`;

        const card =
          document.createElement(
            "article"
          );

        card.className =
          "station-management-card";

        card.style
          .marginBottom =
          "15px";

        card.innerHTML = `

          <div class="station-card-top">

            <div>

              <span>
                ALTERATION ${escapeHtml(
                  alterationNumber
                )}
              </span>

              <h3>
                ${escapeHtml(
                  title
                )}
              </h3>

            </div>


            <span class="station-status-badge">

              ${escapeHtml(
                alterationStatusLabel(
                  alteration
                    .status
                )
              )}

            </span>

          </div>


          <div class="station-card-details">

            <div>

              <span>
                Alteration No.
              </span>

              <strong>
                ${escapeHtml(
                  alterationNumber
                )}
              </strong>

            </div>


            <div>

              <span>
                Type
              </span>

              <strong>

                ${escapeHtml(
                  alterationTypeLabel(
                    alteration
                      .alteration_type
                  )
                )}

              </strong>

            </div>


            <div>

              <span>
                Created
              </span>

              <strong>

                ${escapeHtml(
                  formatDate(
                    alteration
                      .created_at
                  )
                )}

              </strong>

            </div>


            <div>

              <span>
                Submitted
              </span>

              <strong>

                ${escapeHtml(
                  formatDate(
                    alteration
                      .submitted_at
                  )
                )}

              </strong>

            </div>

          </div>


          ${
            alteration.reason

              ? `

                  <div
                    style="
                      margin:0 17px 17px;
                      padding:13px 14px;
                      background:#f8fafc;
                      border:1px solid #e1e8f0;
                      border-radius:8px;
                    "
                  >

                    <span
                      style="
                        display:block;
                        margin-bottom:5px;
                        color:#748498;
                        font-size:9px;
                        font-weight:600;
                        text-transform:uppercase;
                        letter-spacing:.5px;
                      "
                    >
                      Reason / Description
                    </span>


                    <strong
                      style="
                        color:#253b53;
                        font-size:12px;
                        line-height:1.5;
                      "
                    >

                      ${escapeHtml(
                        alteration
                          .reason
                      )}

                    </strong>

                  </div>

                `

              : ""
          }

        `;

        historyAlterationList
          .appendChild(
            card
          );
      }
    );
  }

  /* =========================================================
     VIEW APPROVED CTR DRAWING
  ========================================================= */

  function openApprovedCtr(
    versionId
  ) {

    const version =
      state
        .versions
        .find(
          (
            item
          ) =>

            item.id ===
            versionId

        );

    if (
      !version
    ) {

      alert(
        "CTR version was not found."
      );

      return;
    }

    const url =
      new URL(
        "approved-view.html",
        window.location.href
      );

    url.searchParams
      .set(
        "versionId",
        version.id
      );

    url.searchParams
      .set(
        "station",
        version
          .station_id
      );

    url.searchParams
      .set(
        "version",
        String(
          version
            .version_number
        )
      );

    window.location.href =
      url.href;
  }

  /* =========================================================
     PDF FILE NAME
  ========================================================= */

  function getPdfFileName(
    version
  ) {

    const station =
      state
        .stations
        .find(
          (
            item
          ) =>

            item.id ===
            version
              .station_id

        );

    const stationCode =
      String(
        station
          ?.station_code ||
        "CTR"
      )
        .trim()
        .replace(
          /[^a-zA-Z0-9_-]/g,
          "_"
        );

    const versionNumber =
      Number(
        version
          .version_number ||
        0
      );

    return (
      `${stationCode}_CTR_V${versionNumber}_FINAL_SIGNED.pdf`
    );
  }

  /* =========================================================
     SIGNED URL
  ========================================================= */

  async function createFinalPdfUrl(
    version,
    download = false
  ) {

    const finalPdfPath =
      getFinalPdfPath(
        version
      );

    if (
      !finalPdfPath
    ) {

      throw new Error(
        "Final digitally signed PDF is not available for this CTR version."
      );
    }

    const client =
      await waitForSupabaseClient();

    if (
      !client
    ) {

      throw new Error(
        "Supabase connection is unavailable."
      );
    }

    const options =
      download

        ? {

            download:
              getPdfFileName(
                version
              )

          }

        : undefined;

    const {
      data,
      error
    } =
      await client
        .storage
        .from(
          STORAGE_BUCKET
        )
        .createSignedUrl(

          finalPdfPath,

          SIGNED_URL_LIFETIME_SECONDS,

          options

        );

    if (
      error
    ) {

      throw error;
    }

    if (
      !data
        ?.signedUrl
    ) {

      throw new Error(
        "Final signed PDF link could not be created."
      );
    }

    return data
      .signedUrl;
  }

  /* =========================================================
     OPEN FINAL SIGNED PDF
  ========================================================= */

  async function openStoredPdf(
    versionId
  ) {

    const version =
      state
        .versions
        .find(
          (
            item
          ) =>

            item.id ===
            versionId

        );

    if (
      !version
    ) {

      alert(
        "CTR version was not found."
      );

      return;
    }

    if (
      !getFinalPdfPath(
        version
      )
    ) {

      alert(
        "Final digitally signed PDF is not available for this CTR version."
      );

      return;
    }

    const pdfWindow =
      window.open(
        "",
        "_blank"
      );

    try {

      const url =
        await createFinalPdfUrl(
          version,
          false
        );

      if (
        pdfWindow
      ) {

        pdfWindow
          .location
          .href =
          url;
      }

      else {

        window.location.href =
          url;
      }
    }

    catch (
      error
    ) {

      if (
        pdfWindow
      ) {

        pdfWindow.close();
      }

      console.error(
        "Open final signed PDF error:",
        error
      );

      alert(
        error?.message ||
        "Unable to open final signed PDF."
      );
    }
  }

  /* =========================================================
     DOWNLOAD FINAL SIGNED PDF
  ========================================================= */

  async function downloadStoredPdf(
    versionId
  ) {

    const version =
      state
        .versions
        .find(
          (
            item
          ) =>

            item.id ===
            versionId

        );

    if (
      !version
    ) {

      alert(
        "CTR version was not found."
      );

      return;
    }

    if (
      !getFinalPdfPath(
        version
      )
    ) {

      alert(
        "Final digitally signed PDF is not available for this CTR version."
      );

      return;
    }

    try {

      const url =
        await createFinalPdfUrl(
          version,
          true
        );

      const link =
        document.createElement(
          "a"
        );

      link.href =
        url;

      link.download =
        getPdfFileName(
          version
        );

      link.rel =
        "noopener";

      document.body
        .appendChild(
          link
        );

      link.click();

      link.remove();
    }

    catch (
      error
    ) {

      console.error(
        "Download final signed PDF error:",
        error
      );

      alert(
        error?.message ||
        "Unable to download final signed PDF."
      );
    }
  }

  /* =========================================================
     BACK
  ========================================================= */

  function handleBack() {

    /* DETAIL -> STATIONS */

    if (
      state.currentLevel ===
      "DETAIL"
    ) {

      state.currentLevel =
        "STATIONS";

      state.selectedStation =
        null;

      if (
        historyDetailSection
      ) {

        historyDetailSection
          .style
          .display =
          "none";
      }

      if (
        historyStationSection
      ) {

        historyStationSection
          .style
          .display =
          "block";
      }

      if (
        historySearchToolbar
      ) {

        historySearchToolbar
          .style
          .display =
          "flex";
      }

      if (
        historyCurrentSelection
      ) {

        historyCurrentSelection
          .textContent =

          state
            .selectedDivision
            ?.division_name ||

          "Division";
      }

      if (
        historyPageTitle
      ) {

        historyPageTitle
          .textContent =

          state
            .selectedDivision
            ?.division_name ||

          "Division History";
      }

      if (
        historyPageDescription
      ) {

        historyPageDescription
          .textContent =
          "Select a station to view its CTR version and alteration history.";
      }

      configureStationSearch();

      setHistoryUrl(

        state
          .selectedDivision
          ?.id ||
        null,

        null

      );

      renderStations();

      window.scrollTo({
        top: 0,
        behavior:
          "smooth"
      });

      return;
    }

    /* STATIONS -> DIVISIONS */

    if (
      state.currentLevel ===
      "STATIONS"
    ) {

      showDivisionLevel();

      window.scrollTo({
        top: 0,
        behavior:
          "smooth"
      });
    }
  }

  /* =========================================================
     URL
  ========================================================= */

  function setHistoryUrl(
    divisionId,
    stationId
  ) {

    const url =
      new URL(
        window.location.href
      );

    if (
      divisionId
    ) {

      url.searchParams
        .set(
          "division",
          divisionId
        );
    }

    else {

      url.searchParams
        .delete(
          "division"
        );
    }

    if (
      stationId
    ) {

      url.searchParams
        .set(
          "station",
          stationId
        );
    }

    else {

      url.searchParams
        .delete(
          "station"
        );
    }

    window.history
      .replaceState(
        {},
        "",
        url
      );
  }

  function clearHistoryUrl() {

    const url =
      new URL(
        window.location.href
      );

    url.searchParams
      .delete(
        "division"
      );

    url.searchParams
      .delete(
        "station"
      );

    window.history
      .replaceState(
        {},
        "",
        url
      );
  }

  /* =========================================================
     RESTORE URL
  ========================================================= */

  function restoreHistoryFromUrl() {

    const params =
      new URLSearchParams(
        window.location.search
      );

    const divisionId =
      params.get(
        "division"
      );

    const stationId =
      params.get(
        "station"
      );

    if (
      stationId
    ) {

      const station =
        state
          .stations
          .find(
            (
              item
            ) =>

              item.id ===
              stationId

          );

      if (
        station
      ) {

        state.selectedDivision =

          state
            .divisions
            .find(
              (
                item
              ) =>

                item.id ===
                station
                  .division_id

            ) ||

          state
            .divisions
            .find(
              (
                item
              ) =>

                item
                  .division_name ===
                station
                  .division

            ) ||

          null;

        openStationHistory(
          station.id
        );

        return true;
      }
    }

    if (
      divisionId
    ) {

      const division =
        state
          .divisions
          .find(
            (
              item
            ) =>

              item.id ===
              divisionId

          );

      if (
        division
      ) {

        openDivision(
          division.id
        );

        return true;
      }
    }

    return false;
  }

  /* =========================================================
     EVENTS
  ========================================================= */

  historySearch
    ?.addEventListener(
      "input",
      () => {

        if (
          state.currentLevel ===
          "DIVISIONS"
        ) {

          renderDivisions();
        }

        else if (
          state.currentLevel ===
          "STATIONS"
        ) {

          renderStations();
        }
      }
    );

  historyBackButton
    ?.addEventListener(
      "click",
      handleBack
    );

  /* =========================================================
     INITIALISE
  ========================================================= */

  async function initialiseHistory() {

    try {

      setStatus(
        "● Loading..."
      );

      await loadHistoryData();

      const totalRecords =

        state
          .versions
          .length +

        state
          .alterations
          .length;

      setStatus(

        totalRecords >
        0

          ? "● Records Available"

          : "● No History Yet"

      );

      if (
        !restoreHistoryFromUrl()
      ) {

        showDivisionLevel();
      }
    }

    catch (
      error
    ) {

      console.error(
        "History initialization error:",
        error
      );

      setStatus(
        "● Load Error",
        "error"
      );

      if (
        historyDivisionList
      ) {

        historyDivisionList
          .innerHTML = `

            <div class="stations-empty-state">

              <strong>
                Unable to load CTR History
              </strong>

              <p>

                ${escapeHtml(
                  error?.message ||
                  "History data could not be loaded."
                )}

              </p>

            </div>

          `;
      }
    }
  }

  /* =========================================================
     START
  ========================================================= */

  if (
    document.readyState ===
    "loading"
  ) {

    document
      .addEventListener(

        "DOMContentLoaded",

        initialiseHistory,

        {
          once: true
        }

      );
  }

  else {

    initialiseHistory();
  }

})();