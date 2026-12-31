/* =========================================================
   CTR MANAGEMENT SYSTEM
   PENDING APPROVALS
   COMPLETE STABLE VERSION
========================================================= */

(() => {

  "use strict";


  /* =====================================================
     DOM
  ===================================================== */

  const workflowInboxList =
    document.getElementById(
      "workflowInboxList"
    );

  const workflowInboxSearch =
    document.getElementById(
      "workflowInboxSearch"
    );

  const refreshWorkflowInbox =
    document.getElementById(
      "refreshWorkflowInbox"
    );

  const workflowInboxStatus =
    document.getElementById(
      "workflowInboxStatus"
    );

  const myActionCount =
    document.getElementById(
      "myActionCount"
    );

  const forwardedByMeCount =
    document.getElementById(
      "forwardedByMeCount"
    );

  const monitoringWorkflowCount =
    document.getElementById(
      "monitoringWorkflowCount"
    );

  const activeWorkflowCount =
    document.getElementById(
      "activeWorkflowCount"
    );


  /* =====================================================
     STATE
  ===================================================== */

  let workflowRecords = [];

  let loading = false;


  /* =====================================================
     BASIC HELPERS
  ===================================================== */

  function escapeHtml(value) {

    return String(
      value ?? ""
    )
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");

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
        "Supabase check:",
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
     RPC TIMEOUT
  ===================================================== */

  function timeoutResult(
    milliseconds
  ) {

    return new Promise(
      resolve => {

        window.setTimeout(
          () => {

            resolve({
              data: null,

              error: {
                message:
                  "CTR workflow request timed out."
              }
            });

          },
          milliseconds
        );

      }
    );

  }


  function actionConfirmed(data) {
    const value=Array.isArray(data) && data.length===1 ? data[0] : data;
    return value?.success!==false && value?.ok!==false &&
      (value===true || value?.success===true || value?.ok===true);
  }

  async function rpcWithTimeout(
    client,
    functionName,
    parameters,
    milliseconds = 7000
  ) {

    return Promise.race([

      client.rpc(
        functionName,
        parameters
      ),

      timeoutResult(
        milliseconds
      )

    ]);

  }


  /* =====================================================
     STATUS
  ===================================================== */

  function showStatus(
    message,
    type = "normal"
  ) {

    if (!workflowInboxStatus) {

      return;

    }


    workflowInboxStatus.hidden =
      false;


    workflowInboxStatus.textContent =
      message;


    if (type === "error") {

      workflowInboxStatus.style.background =
        "#fff4f4";

      workflowInboxStatus.style.borderColor =
        "#dfbcbc";

      workflowInboxStatus.style.color =
        "#8a3434";

      return;

    }


    if (type === "success") {

      workflowInboxStatus.style.background =
        "#f3f8f4";

      workflowInboxStatus.style.borderColor =
        "#bfd6c3";

      workflowInboxStatus.style.color =
        "#356345";

      return;

    }


    workflowInboxStatus.style.background =
      "#f8fafc";

    workflowInboxStatus.style.borderColor =
      "#d3dde7";

    workflowInboxStatus.style.color =
      "#526b82";

  }


  function hideStatus() {

    if (!workflowInboxStatus) {

      return;

    }


    workflowInboxStatus.hidden =
      true;

  }


  /* =====================================================
     PAGE TEXT
  ===================================================== */

  function cleanPageWording() {

    const heroStatus =
      document.querySelector(
        ".ctr-hero .hero-status strong"
      );


    if (heroStatus) {

      heroStatus.textContent =
        "● Active Workflow";

    }

  }


  /* =====================================================
     STAGE
  ===================================================== */

  function getStageName(record) {

    const type =
      String(
        record.current_step_type ||
        ""
      )
        .trim()
        .toUpperCase();


    if (
      type ===
      "PREPARER"
    ) {

      return "Preparation";

    }


    if (
      type ===
      "FINAL_APPROVAL"
    ) {

      return "Final Approval";

    }


    if (
      type ===
      "APPROVAL"
    ) {

      return "Approval";

    }


    return "Officer Review";

  }


  /* =====================================================
     SUMMARY
  ===================================================== */

  function updateSummary() {

    const current =
      workflowRecords.filter(
        record =>
          record.task_relation ===
          "CURRENT"
      ).length;


    const forwarded =
      workflowRecords.filter(
        record =>
          record.task_relation ===
          "FORWARDED"
      ).length;


    const monitoring =
      workflowRecords.filter(
        record =>
          record.task_relation ===
          "MONITORING"
      ).length;


    if (myActionCount) {

      myActionCount.textContent =
        String(current);

    }


    if (forwardedByMeCount) {

      forwardedByMeCount.textContent =
        String(forwarded);

    }


    if (monitoringWorkflowCount) {

      monitoringWorkflowCount.textContent =
        String(monitoring);

    }


    if (activeWorkflowCount) {

      activeWorkflowCount.textContent =
        String(
          workflowRecords.length
        );

    }

  }


  /* =====================================================
     LOADING
  ===================================================== */

  function renderLoading() {

    if (!workflowInboxList) {

      return;

    }


    workflowInboxList.innerHTML =
      `
        <div class="workflow-empty">

          <strong>
            Loading pending approvals...
          </strong>

          <p>
            Reading authorized workflow records.
          </p>

        </div>
      `;

  }


  function renderEmpty(
    searchActive = false
  ) {

    if (!workflowInboxList) {

      return;

    }


    workflowInboxList.innerHTML =
      `
        <div class="workflow-empty">

          <strong>

            ${
              searchActive
                ? "No matching approval found."
                : "No pending approval."
            }

          </strong>

          <p>

            ${
              searchActive
                ? "Try another station or CTR record."
                : "CTR records requiring action will appear here."
            }

          </p>

        </div>
      `;

  }


  /* =====================================================
     RELATION
  ===================================================== */

  function relationChip(record) {

    if (
      record.task_relation ===
      "CURRENT"
    ) {

      return `
        <span class="workflow-chip current">
          Requires My Action
        </span>
      `;

    }


    if (
      record.task_relation ===
      "FORWARDED"
    ) {

      return `
        <span class="workflow-chip forwarded">
          Forwarded By Me
        </span>
      `;

    }


    return `
      <span class="workflow-chip monitoring">
        Monitoring
      </span>
    `;

  }


  /* =====================================================
     ACTION BUTTONS
  ===================================================== */


  function actionButtons(record) {

    const workflowId =
      escapeHtml(
        record.workflow_id ||
        ""
      );


    const stationId =
      escapeHtml(
        record.station_id ||
        ""
      );


    const alterationId =
      escapeHtml(
        record.alteration_id ||
        ""
      );


    const buttons = [];


    /* ---------------------------------------------------
       OPEN CTR DRAWING

       This opens station.html / alteration drawing UI.
       It does NOT open the workflow PDF.
    --------------------------------------------------- */

    buttons.push(
      `
        <button
          type="button"
          class="open-ctr-action"
          data-station-id="${stationId}"
          data-workflow-id="${workflowId}"
          data-alteration-id="${alterationId}"
          title="Open CTR Drawing"
        >
          Open CTR
        </button>
      `
    );


    /* ---------------------------------------------------
       DIGITAL SIGN + FORWARD
    --------------------------------------------------- */

    if (
      record.can_sign_and_forward === true ||
      (record.current_step_type==="PREPARER" && !record.alteration_id && record.is_current_holder===true)
    ) {

      buttons.push(
        `
          <button
            type="button"
            class="
              primary-workflow-action
              sign-forward-action
            "
            data-workflow-id="${workflowId}"
          >
            ${record.current_step_type==="PREPARER" || Number(record.current_step_order)===1 ? "Review prepared PDF" : "Digital Sign & Forward"}
          </button>
        `
      );

    }


    /* ---------------------------------------------------
       RETURN / WRITE BACK
    --------------------------------------------------- */

    if (
      record.can_write_back ===
      true
    ) {

      const workflowType =
        String(
          record.workflow_type ||
          ""
        )
          .trim()
          .toUpperCase();


      const recordName =
        String(
          record.record_name ||
          ""
        )
          .trim()
          .toLowerCase();


      const isAlteration =
        Boolean(
          record.alteration_id
        )
        ||
        workflowType ===
          "ALTERATION"
        ||
        workflowType ===
          "CORRECTION"
        ||
        workflowType ===
          "MODIFICATION"
        ||
        recordName.includes(
          "alteration"
        )
        ||
        recordName.includes(
          "modification"
        );


      const writeBackLabel =
        isAlteration
          ? "Return for Correction"
          : "Write Back";


      buttons.push(
        `
          <button
            type="button"
            class="
              write-back-action
              workflow-write-back
            "
            data-workflow-id="${workflowId}"
          >
            ${writeBackLabel}
          </button>
        `
      );

    }


    /* ---------------------------------------------------
       FINAL APPROVAL
    --------------------------------------------------- */

    if (
      record.can_final_approve ===
      true
    ) {

      buttons.push(
        `
          <button
            type="button"
            class="
              primary-workflow-action
              final-approve-action
            "
            data-workflow-id="${workflowId}"
          >
            Digital Sign & Final Approve
          </button>
        `
      );

    }


    /* ---------------------------------------------------
       WITHDRAW FORWARDING
    --------------------------------------------------- */

    if (
      record.can_withdraw_forwarding ===
      true
    ) {

      buttons.push(
        `
          <button
            type="button"
            class="
              withdraw-action
              workflow-withdraw
            "
            data-workflow-id="${workflowId}"
          >
            Withdraw Forwarding
          </button>
        `
      );

    }


    return buttons.join("");

  }


  /* =====================================================
     RENDER RECORDS
  ===================================================== */

  function renderRecords(records) {

    if (!workflowInboxList) {

      return;

    }


    if (
      !Array.isArray(records) ||
      records.length === 0
    ) {

      renderEmpty(
        Boolean(
          workflowInboxSearch
            ?.value
            ?.trim()
        )
      );

      return;

    }


    const rows =
      records
        .map(
          (
            record,
            index
          ) => {

            const stationName =
              escapeHtml(
                displayValue(
                  record.station_name
                )
              );


            const stationCode =
              escapeHtml(
                displayValue(
                  record.station_code,
                  ""
                )
              );


            const division =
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


            const recordName =
              escapeHtml(
                displayValue(
                  record.record_name,
                  "CTR Record"
                )
              );


            const stage =
              escapeHtml(
                getStageName(
                  record
                )
              );


            const holder =
              escapeHtml(
                displayValue(
                  record.current_assigned_name,
                  "Not recorded"
                )
              );


            const designation =
              escapeHtml(
                displayValue(
                  record.current_assigned_designation,
                  ""
                )
              );


            const pendingSince =
              escapeHtml(
                formatDateTime(
                  record.last_action_at ||
                  record.initiated_at
                )
              );


            const currentStep =
              Number(
                record.current_step_order
              ) || 1;


            const totalSteps =
              Number(
                record.total_steps
              ) || 1;


            return `
              <tr>

                <td>
                  ${index + 1}
                </td>


                <td>

                  <strong>
                    ${stationName}
                  </strong>

                  ${
                    stationCode
                      ? `<small>${stationCode}</small>`
                      : ""
                  }

                </td>


                <td>

                  ${division}

                  ${
                    divisionCode
                      ? `<small>${divisionCode}</small>`
                      : ""
                  }

                </td>


                <td>

                  <strong>
                    ${recordName}
                  </strong>

                </td>


                <td>

                  ${stage}

                  <small>
                    Step ${currentStep}
                    of ${totalSteps}
                  </small>

                </td>


                <td>

                  ${holder}

                  ${
                    designation
                      ? `<small>${designation}</small>`
                      : ""
                  }

                </td>


                <td>
                  ${pendingSince}
                </td>


                <td>
                  ${relationChip(record)}
                </td>


                <td>

                  <div class="workflow-action-group">

                    ${actionButtons(record)}

                  </div>

                </td>

              </tr>
            `;

          }
        )
        .join("");


    workflowInboxList.innerHTML =
      `
        <div class="workflow-table-wrap">

          <table class="workflow-table">

            <thead>

              <tr>

                <th>S.NO</th>

                <th>STATION</th>

                <th>DIVISION</th>

                <th>CTR RECORD</th>

                <th>CURRENT STAGE</th>

                <th>CURRENT HOLDER</th>

                <th>PENDING SINCE</th>

                <th>MY RELATION</th>

                <th>ACTION</th>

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
     SEARCH
  ===================================================== */

  function applySearch() {

    const query =
      String(
        workflowInboxSearch
          ?.value ||
        ""
      )
        .trim()
        .toLowerCase();


    if (!query) {

      renderRecords(
        workflowRecords
      );

      return;

    }


    const filtered =
      workflowRecords.filter(
        record => {

          const text =
            [
              record.station_name,
              record.station_code,
              record.division_name,
              record.division_code,
              record.record_name,
              record.current_assigned_name,
              record.current_assigned_designation,
              getStageName(record)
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
     OPEN CTR DRAWING
  ===================================================== */

  function openCtrDrawing(button) {

    const stationId =
      button.dataset.stationId ||
      "";

    const workflowId =
      button.dataset.workflowId ||
      "";

    const alterationId =
      button.dataset.alterationId ||
      "";


    if (!stationId) {

      showStatus(
        "Station ID is missing.",
        "error"
      );

      return;

    }


    let url =
      "station.html?id=" +
      encodeURIComponent(
        stationId
      );


    if (alterationId) {

      url +=
        "&alteration=" +
        encodeURIComponent(
          alterationId
        ) +
        "&mode=alteration";

    }


    if (workflowId) {

      url +=
        "&workflow=" +
        encodeURIComponent(
          workflowId
        );

    }


    console.log(
      "OPEN CTR DRAWING:",
      url
    );


    window.location.assign(
      url
    );

  }


  /* =====================================================
     SIGNING WORKSPACE
  ===================================================== */

  function openSigningWorkspace(
    workflowId
  ) {

    if (!workflowId) {

      showStatus(
        "Workflow ID is missing.",
        "error"
      );

      return;

    }


    window.location.href =
      "workflow-sign.html?workflow=" +
      encodeURIComponent(
        workflowId
      );

  }


  /* =====================================================
     WRITE BACK
  ===================================================== */

  async function writeBack(
  workflowId
) {

  const record =
    workflowRecords.find(
      item =>
        item.workflow_id ===
        workflowId
    );


  if (!record) {

    showStatus(
      "Workflow record was not found.",
      "error"
    );

    return;

  }


  /* =====================================================
     DETECT ALTERATION
  ===================================================== */

  const workflowType =
    String(
      record.workflow_type ||
      ""
    )
      .trim()
      .toUpperCase();


  const recordName =
    String(
      record.record_name ||
      ""
    )
      .trim()
      .toLowerCase();


  const isAlteration =
    Boolean(
      record.alteration_id
    )
    ||
    workflowType ===
      "ALTERATION"
    ||
    workflowType ===
      "MODIFICATION"
    ||
    recordName.includes(
      "alteration"
    )
    ||
    recordName.includes(
      "modification"
    );


  /* =====================================================
     REMARKS
  ===================================================== */

  const remarks =
    await requestRemarks(

      isAlteration
        ? "Return for Correction"
        : "Write Back",

      isAlteration
        ? (
            "Return this CTR alteration to the creator for correction. " +
            "The creator will be able to edit the drawing and resubmit it. " +
            "Remarks are compulsory."
          )
        : (
            "Return this CTR to the previous stage for correction. " +
            "Remarks are compulsory."
          )

    );


  if (!remarks) {

    return;

  }


  const client =
    await waitForSupabaseClient();


  if (!client) {

    showStatus(
      "Supabase connection is not available.",
      "error"
    );

    return;

  }


  /* =====================================================
     CHOOSE BACKEND ACTION
  ===================================================== */

  const rpcName =
    isAlteration

      ? "return_alteration_for_correction"

      : "write_back_ctr";


  showStatus(

    isAlteration
      ? "Returning alteration for correction..."
      : "Writing CTR back to previous stage..."

  );


  const result =
    await rpcWithTimeout(

      client,

      rpcName,

      {
        p_workflow_id:
          workflowId,

        p_remarks:
          remarks
      },

      12000

    );


  if (result.error) {

    console.error(
      "Return / Write Back error:",
      result.error
    );


    showStatus(
      result.error.message ||
      (
        isAlteration
          ? "Unable to return alteration for correction."
          : "Unable to Write Back CTR."
      ),
      "error"
    );

    return;

  }


  if(!actionConfirmed(result.data)){
    showStatus(result.data?.message || "Return not confirmed. Refresh Pending Approvals before retrying.","error");
    return;
  }


  showStatus(

    isAlteration
      ? "Alteration returned for correction successfully."
      : "CTR written back successfully.",

    "success"

  );


  await loadWorkflowInbox();

}


  /* =====================================================
     WITHDRAW
  ===================================================== */

  async function withdrawForwarding(
    workflowId
  ) {

    const remarks =
      window.prompt(
        "Enter withdrawal remarks:"
      );


    if (
      !remarks ||
      !remarks.trim()
    ) {

      return;

    }


    const client =
      await waitForSupabaseClient();


    if (!client) {

      showStatus(
        "Supabase connection is unavailable.",
        "error"
      );

      return;

    }


    showStatus(
      "Withdrawing forwarding..."
    );


    const result =
      await rpcWithTimeout(
        client,
        "withdraw_ctr_forwarding",
        {
          p_workflow_id:
            workflowId,

          p_remarks:
            remarks.trim()
        },
        12000
      );


    if (result.error) {

      showStatus(
        result.error.message ||
        "Withdraw failed.",
        "error"
      );

      return;

    }


    if(!actionConfirmed(result.data)){
      showStatus(result.data?.message || "Withdrawal not confirmed. Refresh Pending Approvals before retrying.","error");
      return;
    }
    showStatus(
      "Forwarding withdrawn.",
      "success"
    );


    await loadWorkflowInbox();

  }


  /* =====================================================
     DELEGATED ACTION EVENTS
  ===================================================== */

  workflowInboxList
    ?.addEventListener(
      "click",
      event => {

        const button =
          event.target.closest(
            "button"
          );


        if (!button) {

          return;

        }


        if (
          button.classList.contains(
            "open-ctr-action"
          )
        ) {

          event.preventDefault();

          openCtrDrawing(
            button
          );

          return;

        }


        const workflowId =
          button.dataset.workflowId ||
          "";


        if (
          button.classList.contains(
            "sign-forward-action"
          ) ||
          button.classList.contains(
            "final-approve-action"
          )
        ) {

          openSigningWorkspace(
            workflowId
          );

          return;

        }


        if (
          button.classList.contains(
            "workflow-write-back"
          )
        ) {

          writeBack(
            workflowId
          );

          return;

        }


        if (
          button.classList.contains(
            "workflow-withdraw"
          )
        ) {

          withdrawForwarding(
            workflowId
          );

        }

      }
    );


  /* =====================================================
     RETRY CHECK
  ===================================================== */

  function shouldRetry(error) {

    const message =
      String(
        error?.message ||
        ""
      )
        .toLowerCase();


    return (
      message.includes(
        "permission"
      ) ||
      message.includes(
        "authentication"
      ) ||
      message.includes(
        "jwt"
      ) ||
      message.includes(
        "timed out"
      )
    );

  }


  /* =====================================================
     LOAD INBOX

     IMPORTANT:
     DO NOT await window.ctrAuthReady here.
  ===================================================== */

  async function loadWorkflowInbox() {

    if (loading) {

      return;

    }


    loading =
      true;


    if (refreshWorkflowInbox) {

      refreshWorkflowInbox.disabled =
        true;

      refreshWorkflowInbox.textContent =
        "Loading...";

    }


    renderLoading();


    showStatus(
      "Loading pending approvals..."
    );


    try {

      const client =
        await waitForSupabaseClient();


      if (!client) {

        throw new Error(
          "Supabase connection is unavailable."
        );

      }


      let result =
        null;


      const maxAttempts =
        8;


      for (
        let attempt = 1;
        attempt <= maxAttempts;
        attempt += 1
      ) {

        console.log(
          `Workflow load ${attempt}/${maxAttempts}`
        );


        result =
          await rpcWithTimeout(
            client,
            "list_ctr_workflow_inbox",
            undefined,
            6000
          );


        if (
          result &&
          !result.error
        ) {

          break;

        }


        console.warn(
          "Workflow load failed:",
          result?.error
        );


        if (
          !shouldRetry(
            result?.error
          )
        ) {

          break;

        }


        if (
          attempt <
          maxAttempts
        ) {

          await new Promise(
            resolve =>
              setTimeout(
                resolve,
                500
              )
          );

        }

      }


      if (
        !result ||
        result.error
      ) {

        throw (
          result?.error ||
          new Error(
            "CTR workflow could not be loaded."
          )
        );

      }


      workflowRecords =
        Array.isArray(
          result.data
        )
          ? result.data
          : [];


      console.log(
        "CTR WORKFLOW INBOX:",
        workflowRecords
      );


      updateSummary();


      applySearch();


      hideStatus();

    }

    catch (error) {

      console.error(
        "Pending Approvals error:",
        error
      );


      workflowRecords =
        [];


      updateSummary();


      renderEmpty(false);


      showStatus(
        error?.message ||
        "Unable to load pending approvals.",
        "error"
      );

    }

    finally {

      loading =
        false;


      if (refreshWorkflowInbox) {

        refreshWorkflowInbox.disabled =
          false;

        refreshWorkflowInbox.textContent =
          "Refresh";

      }

    }

  }


  /* =====================================================
     EVENTS
  ===================================================== */

  workflowInboxSearch
    ?.addEventListener(
      "input",
      applySearch
    );


  refreshWorkflowInbox
    ?.addEventListener(
      "click",
      loadWorkflowInbox
    );


  /* =====================================================
     START
  ===================================================== */

  function start() {

    cleanPageWording();

    loadWorkflowInbox();

  }


  window.reloadCtrWorkflowInbox =
    loadWorkflowInbox;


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


})();