/* Station page. One stations read supplies the header and drawing loader.
   Access to records and writes is still enforced by Supabase policies. */
const stationParams = new URLSearchParams(window.location.search);
const selectedStationId = stationParams.get("id");
if (selectedStationId) document.body.dataset.stationId = selectedStationId;

window.CTR_STATION_PAGE = (() => {
  "use strict";
  const find = selector => document.querySelector(selector);
  const put = (el, value) => {
    if (el && el.textContent !== value) el.textContent = value;
  };
  const body = document.body;
  body.dataset.stationEditMode = "view";
  body.dataset.ctrLoad = "loading";
  const style = document.createElement("style");
  style.textContent = `
    .station-hero [hidden], .ctr-save-actions [hidden], .page-content [data-station-edit-control][hidden],
    #connected-ends button[hidden], #station-racks button[hidden], #ctrMessageActions a[hidden],
    body:not([data-ctr-load="ready"]) :is(#station-racks,#connected-ends,#drawing-work-area,.quick-navigation,.ctr-save-controls,.station-hero .hero-actions),
    body[data-station-edit-mode="view"] :is(#stationAddConnection,#locationAddConnection,#stationConnectionStatus,#locationConnectionStatus,
    #locationAddEndFromDrawing,#locationAddBoxFromDrawing,[data-station-edit-control],#ctrImportDrawing,.station-info-note,
    .ctr-workspace-footer,.station-svg-head p,.location-svg-head p,.station-svg-live,#generateCtrPdf,#ctrPdfStatus),
    body[data-station-edit-mode="view"]:not([data-ctr-retry="yes"]) .ctr-save-controls,
    body[data-ctr-mode=alteration] #submitForApproval,
    body[data-ctr-mode=initial] #submitAlterationForApproval,
    body[data-ctr-retry="no"][data-station-edit-mode="view"] #submitAlterationForApproval {display:none!important}
    body[data-station-edit-mode="view"] :is(.station-rack-name-input,.end-name-input,.location-name-input) {
      border-color:transparent!important;background:transparent!important;box-shadow:none!important;cursor:default
    }
    body[data-station-edit-mode="view"] :is(#stationSvgHost,#locationSvgHost) [data-drawing-edit],
    body[data-station-edit-mode="view"] [data-ctr-object] {cursor:default!important}
    #ctrRecordNotice{margin:0 0 18px; padding:15px 18px; border-radius:7px; display:flex;
      align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;
      background:#eef5fb; border:1px solid #cedfee; color:#143c63;line-height:1.45}
    #ctrRecordNotice[data-kind="error"]{color:#8b3319;border-color:#ebc5ae;background:#fff6ee}
    #ctrRecordNotice[data-kind="approved"]{color:#125744;border-color:#c2e2d7;background:#f1faf6}
    #ctrRecordNotice>div:first-child{flex:1 1 320px}
    #ctrRecordNotice strong{font-size:14px;display:block}
    #ctrRecordNotice p{margin:3px 0 0;font-size:12px;color:inherit}
    #ctrMessageActions{display:flex;flex-wrap:wrap;gap:9px}
    #ctrMessageActions a{font-size:12px;text-decoration:none;font-weight:600;color:inherit;border:1px solid currentColor;
      border-radius:5px;padding:8px 11px;background:white}
    #ctrMessageActions a:hover{background:#f7fbff;text-decoration:underline}
    #ctrMessageActions a:focus-visible{outline:3px solid #c5791e;outline-offset:3px}
    #ctrRecordNotice[data-kind="error"] p{overflow-wrap:anywhere}
    .station-summary-grid .summary-card strong{overflow-wrap:anywhere}
    #modifyCtrButton:not(:disabled){background:white;color:#163f6a}
    .ctr-save-actions{flex-wrap:wrap}
  `;
  document.head.appendChild(style);
  // The old strip contained literal "Not Approved" even for an approved record.
  find(".station-version-strip")?.remove();
  const cards = new Map();
  for (const card of document.querySelectorAll(".station-summary-grid .summary-card")) {
    const name = card.querySelector("span")?.textContent.trim().toLowerCase();
    const value = card.querySelector("strong");
    cards.set(name, value);
    put(value, "—");
  }
  const card = (name, text) => put(cards.get(name), text);
  const notice = document.createElement("section");
  notice.id = "ctrRecordNotice";
  notice.innerHTML = '<div role="status" aria-live="polite"><strong>Loading station…</strong><p></p></div><div id="ctrMessageActions"><a href="divisions.html">Change station</a><a href="approved.html" hidden>Approved CTR / PDFs</a><a href="alterations.html" hidden>Alterations</a><a hidden>Retry</a></div>';
  find(".station-summary-grid")?.after(notice);
  const [,archive,alterations,retry] = notice.querySelectorAll("a");
  retry.href = window.location.href;
  const statuses = {
    INITIAL_SETUP: "Initial Setup", DRAFT: "Draft", APPROVED: "Approved",
    BASELINE_APPROVED: "Initial CTR Approved", UNDER_APPROVAL: "Under Approval",
    UNDER_ALTERATION: "Under Alteration", RETURNED_FOR_CORRECTION: "Returned for Correction",
    SUBMITTED: "Submitted", UNDER_REVIEW: "Under Review", REJECTED: "Rejected", FINALIZED: "Finalized"
  };
  const approvedState = status => ["APPROVED","BASELINE_APPROVED","UNDER_ALTERATION"].includes(status);
  let station = null;
  let approved = null;
  let failure = "";
  const version = n => {
    const v = Number(String(n ?? "").replace(/^v/i,""));
    return Number.isSafeInteger(v) && v > 0 ? v : 0;
  };
  function show(title, text, kind = "normal") {
    notice.dataset.kind = kind;
    put(notice.querySelector("strong"), title);
    put(notice.querySelector("p"), text);
  }
  function fail(reason) {
    failure = reason || "The station record could not be read. Check station access and try again.";
    body.dataset.ctrLoad = "failed";
    body.dataset.stationEditMode = "view";
    retry.hidden = false;
    archive.hidden = !approvedState(station?.ctr_status);
    card("conductor status", "Unavailable");
    show("Drawing unavailable", failure, "error");
  }
  async function load() {
    try {
      if (!selectedStationId) throw new Error("Missing station ID");
      const {data,error} = await supabaseClient.from("stations")
        .select("id,station_name,station_code,sectional_incharge_designation,division,ctr_status,current_version,is_active")
        .eq("id",selectedStationId).eq("is_active",true).single();
      if (error) throw error;
      if (!data || data.id !== selectedStationId || data.is_active !== true || !data.ctr_status)
        throw new Error("Active station not found");
      station = data;
      document.title = data.station_name + " | CTR Editor V7";
      put(find(".station-hero h2"), data.station_name);
      put(find(".topbar h1"), data.station_name + " CTR");
      put(find(".station-hero p"), [
        data.station_code && "Code: " + data.station_code,
        data.sectional_incharge_designation && "Sectional Incharge: " + data.sectional_incharge_designation,
        data.division && "Division: " + data.division
      ].filter(Boolean).join(" • ") || "Station CTR");
      card("station", data.station_name);
      card("ctr status", statuses[data.ctr_status] || data.ctr_status);
      const v = version(data.current_version);
      card("current version", v ? "V"+v : approvedState(data.ctr_status) ? "Unconfirmed" : "Initial");
      return data;
    } catch (err) {
      console.error("Station context",err);
      fail("Choose an active station you can access, or retry after checking your connection.");
      return null;
    }
  }

  // Approved pages must never show an old draft, or an empty K1, as official data.
  async function loadApproved(baseId=null) {
    const query=supabaseClient.from("ctr_versions")
      .select("id,station_id,version_number,status,ctr_snapshot").eq("station_id",station.id);
    const v=version(station.current_version);
    const {data,error}=await (v ? query.eq("version_number",v) : query.eq("status","APPROVED"))
      .order("version_number",{ascending:false}).limit(1).maybeSingle();
    if (error) throw error;
    const n = version(data?.version_number);
    const expected = version(station.current_version);
    if (!n || data.station_id !== station.id || !["APPROVED","BASELINE_APPROVED","FINAL_APPROVED"].includes(data.status) || !data.id) {
      throw new Error("No readable approved version");
    }
    if (expected && n !== expected) {
      fail("The station version and the available approved record do not match. Check Approved CTR / PDFs before making changes.");
      throw new Error("Conflicting approved versions");
    }
    if(baseId && data.id!==baseId)throw Error("The approved version has changed. Check the alteration base.");
    const snapshot = data.ctr_snapshot;
    const drawing = snapshot?.drawing ?? snapshot?.draft_data ?? snapshot;
    if ((snapshot?.stationId && snapshot.stationId !== station.id) || (snapshot?.station_id && snapshot.station_id !== station.id) ||
        (drawing?.stationId && drawing.stationId !== station.id) ||
        (drawing?.station_id && drawing.station_id !== station.id)) throw new Error("Different station in approved snapshot");
    validateDrawing(drawing);
    if(!baseId)approved = {id:data.id,number:n};
    card("current version","V"+n);
    return drawing;
  }
  function validateDrawing(drawing) {
    const validOwner = owner => Array.isArray(owner?.rows) && owner.rows.every(r =>
      Array.isArray(r?.terminals) && r.terminals.every(t=>t && typeof t === "object"));
    if (!Array.isArray(drawing?.stationCtrRacks) || !drawing.stationCtrRacks.length ||
        !drawing.stationCtrRacks.every(validOwner) || !Array.isArray(drawing.connectedEnds) ||
        !drawing.connectedEnds.every(e=>Array.isArray(e?.locations) && e.locations.every(l=>
          validOwner(l) || (Array.isArray(l?.racks) && l.racks.length && l.racks.every(validOwner))))) {
      throw new Error("Incomplete CTR drawing structure");
    }
  }
  function summary(racks, ends) {
    let used = 0, spare = 0, other = 0;
    function count(owner) {
      for (const row of owner.rows || []) for (const terminal of row.terminals || []) {
        const value = String(terminal.status || "").trim().toUpperCase().replace(/_/g," ");
        if (value === "IN USE") used++;
        else if (value === "SPARE") spare++;
        else other++;
      }
    }
    racks.forEach(count);
    ends.forEach(e=>e.locations.forEach(count));
    card("conductor status", used+" in use · "+spare+" spare"+(other ? " · "+other+" other" : ""));
  }
  function update({status,alteration,editable,canModify,racks,ends,recoverable}) {
    if (!station || failure) return;
    if(body.dataset.ctrLoad!=="ready")body.dataset.ctrLoad = "ready";
    body.dataset.ctrRetry = recoverable ? "yes" : "no";
    const label = statuses[status] || String(status || "Unavailable").replaceAll("_"," ");
    card("ctr status",alteration ? "Alteration · "+label : label);
    summary(racks, ends);
    archive.hidden = !approved;
    alterations.hidden = status !== "UNDER_ALTERATION";
    const draftLabel = find(".ctr-save-controls > div:first-child > span");
    put(draftLabel,alteration ? "ALTERATION" : "CTR DRAFT");
    if (approved) {
      const v = "V"+approved.number;
      const note = !version(station.current_version) ? " The station has no version number, so the approved record supplies it." : "";
      const action = status === "UNDER_ALTERATION" ? "Open Alterations for changes in progress."
        : canModify ? "Use Modify CTR to start an alteration. The approved drawing stays unchanged."
        : "Use Approved CTR / PDFs for the archived document.";
      show("Approved drawing · "+v+" · Read only",action+note,"approved");
    } else if (editable) {
      show(alteration ? "Editing alteration" : "Station entry open",
        alteration ? "Save your changes to this working copy. The approved version stays unchanged."
        : "Select a drawing to edit it. Save the draft before preparing approval.");
    } else if (recoverable) {
      show("Submission in progress","Check the saved alteration before continuing the submission.");
    } else if (!window.ctrAccess?.ready) {
      show("Read only","Station permissions could not be confirmed. Check your sign-in and refresh.");
    } else if (status === "UNDER_APPROVAL" || status === "UNDER_REVIEW" || status === "SUBMITTED") {
      show("Under review · Read only","Open Pending Approvals to check the current workflow document.");
    } else {
      show(label+" · Read only",alteration ? "Open an assigned draft or a returned alteration to edit it."
        : "Initial data entry requires the Station User role for this station or a System Admin.");
    }
  }
  return {ready:load(), loadApproved, approvedState, validateDrawing, update,
    failOnce: reason => { if (!failure) fail(reason); }, hasApproved:()=>Boolean(approved)};
})();
