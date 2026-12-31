/* =========================================================
   CTR MANAGEMENT SYSTEM
   APPROVED CTR - READ ONLY ENGINEERING VIEW
========================================================= */

(() => {

  "use strict";


  const state = {
    stationId: null,
    versionId: null,
    versionNumber: null,
    version: null,
    station: null,
    snapshot: null,
    started: false
  };


  const el = (id) =>
    document.getElementById(id);


  const ui = {
    title: el("approvedViewTitle"),
    heroStatus: el("approvedViewHeroStatus"),
    status: el("approvedViewStatus"),

    station: el("approvedViewStation"),
    stationCode: el("approvedViewStationCode"),
    version: el("approvedViewVersion"),
    recordStatus: el("approvedViewRecordStatus"),
    source: el("approvedViewSource"),
    finalizedAt: el("approvedViewFinalizedAt"),
    signed: el("approvedViewSigned"),
    approvedBy: el("approvedViewApprovedBy"),

    drawing: el("approvedSnapshotDrawing"),
    structure: el("approvedSnapshotStructure")
  };


  /* =====================================================
     HELPERS
  ===================================================== */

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


  function setText(element, value) {

    if (!element) {
      return;
    }

    element.textContent =
      displayValue(value);
  }


  function escapeHtml(value) {

    return String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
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

    return new Intl.DateTimeFormat(
      "en-IN",
      {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
      }
    ).format(date);
  }


  function formatSource(value) {

    const source =
      String(value || "")
        .trim()
        .toUpperCase();

    if (source === "BASELINE") {
      return "Initial CTR";
    }

    if (source === "ALTERATION") {
      return "Alteration";
    }

    if (source === "CORRECTION") {
      return "Correction";
    }

    return displayValue(value);
  }


  function setStatus(
    message,
    type = "info"
  ) {

    if (!ui.status) {
      return;
    }

    if (!message) {
      ui.status.hidden = true;
      ui.status.textContent = "";
      return;
    }

    ui.status.hidden = false;
    ui.status.textContent = message;
    ui.status.dataset.type = type;
  }


  function getClient() {

    try {

      if (
        typeof supabaseClient !== "undefined" &&
        supabaseClient
      ) {
        return supabaseClient;
      }

    }

    catch (_) {
      // continue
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
     URL
  ===================================================== */

  function readParams() {

    const params =
      new URLSearchParams(
        window.location.search
      );


    state.stationId =
      params.get("station") ||
      params.get("stationId") ||
      null;


    state.versionId =
      params.get("versionId") ||
      params.get("version_id") ||
      null;


    const version =
      Number(
        params.get("version")
      );


    state.versionNumber =
      Number.isFinite(version)
        ? version
        : null;
  }


  /* =====================================================
     LOAD APPROVED VERSION
  ===================================================== */

  async function loadVersion(client) {

    let query =
      client
        .from("ctr_versions")
        .select(`
          id,
          station_id,
          version_number,
          version_label,
          source_type,
          status,
          ctr_snapshot,
          pdf_path,
          digitally_signed,
          signed_by,
          signed_at,
          finalized_at,
          created_at
        `);


    if (state.versionId) {

      query =
        query.eq(
          "id",
          state.versionId
        );

    }

    else {

      if (
        !state.stationId ||
        !Number.isFinite(
          state.versionNumber
        )
      ) {

        throw new Error(
          "Approved CTR version reference is missing."
        );

      }


      query =
        query
          .eq(
            "station_id",
            state.stationId
          )
          .eq(
            "version_number",
            state.versionNumber
          );

    }


    const {
      data,
      error
    } =
      await query
        .limit(1)
        .maybeSingle();


    if (error) {
      throw error;
    }


    if (!data) {

      throw new Error(
        "Approved CTR version was not found."
      );

    }


    if (state.stationId && String(data.station_id) !== String(state.stationId))
      throw new Error("This version belongs to a different station.");
    if (!["BASELINE_APPROVED","APPROVED","FINAL_APPROVED","SUPERSEDED","ARCHIVED"].includes(data.status)) throw new Error("An approved version is required.");
    state.version = data;


    state.stationId =
      data.station_id;


    state.versionNumber =
      Number(
        data.version_number
      );


    state.snapshot =
      data.ctr_snapshot ||
      null;
  }


  /* =====================================================
     LOAD STATION
  ===================================================== */

  async function loadStation(client) {

    const {
      data,
      error
    } =
      await client
        .from("stations")
        .select(`
          id,
          station_name,
          station_code,
          division,
          sectional_incharge_designation
        `)
        .eq(
          "id",
          state.stationId
        )
        .maybeSingle();


    if (error) {
      throw error;
    }


    state.station =
      data || {};
  }


  /* =====================================================
     SNAPSHOT DATA
  ===================================================== */

  function getDrawing() {

    const snapshot =
      state.snapshot;


    if (
      !snapshot ||
      typeof snapshot !== "object"
    ) {
      return null;
    }


    if (
      snapshot.drawing &&
      typeof snapshot.drawing === "object"
    ) {
      return snapshot.drawing;
    }


    if (
      snapshot.stationCtrRacks ||
      snapshot.connectedEnds
    ) {
      return snapshot;
    }


    if (
      snapshot.draft_data &&
      typeof snapshot.draft_data === "object"
    ) {
      return snapshot.draft_data;
    }


    return null;
  }


  function getStationRacks() {

    const drawing =
      getDrawing();

    return Array.isArray(
      drawing?.stationCtrRacks
    )
      ? drawing.stationCtrRacks
      : [];
  }


  function getConnectedEnds() {

    const drawing =
      getDrawing();

    return Array.isArray(
      drawing?.connectedEnds
    )
      ? drawing.connectedEnds
      : [];
  }


  /* =====================================================
     RECORD INFORMATION
  ===================================================== */

  function renderInformation() {

    const record =
      state.version || {};


    const station =
      state.station || {};


    const stationName =
      displayValue(
        station.station_name
      );


    const stationCode =
      displayValue(
        station.station_code
      );


    const versionLabel =
      record.version_label ||
      (
        Number(record.version_number) === 1
          ? "Initial CTR"
          : `Version ${record.version_number}`
      );


    if (ui.title) {

      ui.title.textContent =
        `${stationName} (${stationCode}) — ${versionLabel}`;
    }


    setText(
      ui.station,
      stationName
    );


    setText(
      ui.stationCode,
      stationCode
    );


    setText(
      ui.version,
      versionLabel
    );


    setText(
      ui.recordStatus,
      record.status
    );


    setText(
      ui.source,
      formatSource(
        record.source_type
      )
    );


    setText(
      ui.finalizedAt,
      formatDateTime(
        record.finalized_at ||
        record.created_at
      )
    );


    setText(
      ui.signed,
      record.digitally_signed
        ? "Yes"
        : "No"
    );


    /*
     * Do not expose raw UUID as officer name.
     */
    const signedBy =
      String(
        record.signed_by || ""
      );


    const looksLikeUuid =
      /^[0-9a-f-]{30,}$/i
        .test(
          signedBy
        );


    setText(
      ui.approvedBy,
      looksLikeUuid
        ? "Approved Officer"
        : (
            signedBy ||
            "Approved Officer"
          )
    );


    if (ui.heroStatus) {

      ui.heroStatus.textContent =
        `● ${displayValue(
          record.status,
          "APPROVED"
        )}`;
    }
  }


  /* =====================================================
     SVG HELPERS
  ===================================================== */

  function svgElement(name) {

    return document.createElementNS(
      "http://www.w3.org/2000/svg",
      name
    );
  }


  function addText(
    svg,
    x,
    y,
    value,
    options = {}
  ) {

    const text =
      svgElement("text");


    text.setAttribute(
      "x",
      x
    );


    text.setAttribute(
      "y",
      y
    );


    text.setAttribute(
      "font-family",
      "Arial, sans-serif"
    );


    text.setAttribute(
      "font-size",
      options.size || "11"
    );


    text.setAttribute(
      "font-weight",
      options.weight || "400"
    );


    text.setAttribute(
      "fill",
      "#0b1725"
    );


    if (options.anchor) {

      text.setAttribute(
        "text-anchor",
        options.anchor
      );
    }


    text.textContent =
      String(
        value ?? ""
      );


    svg.appendChild(text);
  }


  function addCircle(
    svg,
    x,
    y
  ) {

    const circle =
      svgElement(
        "circle"
      );


    circle.setAttribute(
      "cx",
      x
    );


    circle.setAttribute(
      "cy",
      y
    );


    circle.setAttribute(
      "r",
      4
    );


    circle.setAttribute(
      "fill",
      "#ffffff"
    );


    circle.setAttribute(
      "stroke",
      "#111111"
    );


    circle.setAttribute(
      "stroke-width",
      "1.2"
    );


    svg.appendChild(
      circle
    );
  }


  function terminalNumber(
    terminal,
    index
  ) {

    const value =
      terminal?.number;


    if (
      value !== null &&
      value !== undefined &&
      String(value).trim() !== ""
    ) {
      return String(value);
    }


    return String(
      index + 1
    );
  }


  function createRackSvg(
    rack
  ) {

    const rows =
      Array.isArray(
        rack?.rows
      )
        ? rack.rows
        : [];


    const maxTerminals =
      rows.reduce(
        (
          highest,
          row
        ) => {

          const count =
            Array.isArray(
              row?.terminals
            )
              ? row.terminals.length
              : 0;


          return Math.max(
            highest,
            count
          );

        },
        0
      );


    const width =
      Math.max(
        900,
        160 +
        maxTerminals * 52
      );


    const height =
      Math.max(
        160,
        80 +
        rows.length * 120
      );


    const svg =
      svgElement(
        "svg"
      );


    svg.setAttribute(
      "viewBox",
      `0 0 ${width} ${height}`
    );


    svg.setAttribute(
      "width",
      "100%"
    );


    svg.style.minWidth =
      `${Math.min(
        width,
        900
      )}px`;


    svg.style.background =
      "#ffffff";


    svg.style.border =
      "1px solid #dbe3ed";


    svg.style.borderRadius =
      "4px";


    addText(
      svg,
      width / 2,
      30,
      rack?.name ||
      "CTR Rack",
      {
        anchor: "middle",
        weight: "700",
        size: "14"
      }
    );


    rows.forEach(
      (
        row,
        rowIndex
      ) => {

        const y =
          80 +
          rowIndex * 120;


        addText(
          svg,
          35,
          y + 20,
          row?.label ||
          row?.name ||
          String(
            rowIndex + 1
          ),
          {
            weight: "700",
            size: "13"
          }
        );


        const terminals =
          Array.isArray(
            row?.terminals
          )
            ? row.terminals
            : [];


        terminals.forEach(
          (
            terminal,
            terminalIndex
          ) => {

            const x =
              110 +
              terminalIndex * 52;


            const line =
              svgElement(
                "line"
              );


            line.setAttribute(
              "x1",
              x
            );


            line.setAttribute(
              "y1",
              y
            );


            line.setAttribute(
              "x2",
              x
            );


            line.setAttribute(
              "y2",
              y + 40
            );


            line.setAttribute(
              "stroke",
              "#111111"
            );


            line.setAttribute(
              "stroke-width",
              "1.3"
            );


            svg.appendChild(
              line
            );


            addCircle(
              svg,
              x,
              y
            );


            addCircle(
              svg,
              x,
              y + 40
            );


            addText(
              svg,
              x + 10,
              y + 24,
              terminalNumber(
                terminal,
                terminalIndex
              ),
              {
                size: "10",
                weight: "600"
              }
            );


            const particular =
              displayValue(
                terminal?.particular,
                ""
              );


            if (particular) {

              addText(
                svg,
                x,
                y + 62,
                particular,
                {
                  anchor:
                    "middle",
                  size:
                    "8"
                }
              );
            }

          }
        );

      }
    );


    return svg;
  }


  /* =====================================================
     DRAWING
  ===================================================== */

  function renderDrawing() {

    if (!ui.drawing) {
      return;
    }


    const racks =
      getStationRacks();


    const ends =
      getConnectedEnds();


    ui.drawing.innerHTML =
      "";


    if (
      racks.length === 0 &&
      ends.length === 0
    ) {

      ui.drawing.innerHTML =
        `
          <div class="approval-empty">
            <strong>
              No drawing data stored
            </strong>
            <p>
              This approved CTR version does not contain
              retained engineering drawing data.
            </p>
          </div>
        `;

      return;
    }


    racks.forEach(
      (
        rack,
        index
      ) => {

        const section =
          document.createElement(
            "section"
          );


        section.style.marginBottom =
          "28px";


        section.innerHTML =
          `
            <div
              style="
                font-weight:700;
                color:#0c2d53;
                margin-bottom:10px;
              "
            >
              ${escapeHtml(
                state.station?.station_name ||
                "Station"
              )}
              —
              ${escapeHtml(
                rack?.name ||
                `K${index + 1}`
              )}
            </div>
          `;


        section.appendChild(
          createRackSvg(
            rack
          )
        );


        ui.drawing.appendChild(
          section
        );

      }
    );


    ends.forEach(
      (
        end,
        endIndex
      ) => {

        const locations =
          Array.isArray(
            end?.locations
          )
            ? end.locations
            : [];


        const endSection =
          document.createElement(
            "section"
          );


        endSection.style.cssText =
          `
            margin-top:30px;
            padding-top:20px;
            border-top:1px solid #dbe3ed;
          `;


        endSection.innerHTML =
          `
            <h3
              style="
                color:#0c2d53;
                margin-bottom:14px;
              "
            >
              ${escapeHtml(
                end?.name ||
                `Connected End ${endIndex + 1}`
              )}
            </h3>
          `;


        locations.forEach(
          (
            location,
            locationIndex
          ) => {

            const title =
              document.createElement(
                "h4"
              );


            title.textContent =
              location?.name ||
              `Location Box ${locationIndex + 1}`;


            title.style.color =
              "#173e6e";


            endSection.appendChild(
              title
            );


            let locationRacks =
              Array.isArray(
                location?.racks
              )
                ? location.racks
                : [];


            if (
              locationRacks.length === 0 &&
              Array.isArray(
                location?.rows
              )
            ) {

              locationRacks = [
                {
                  name:
                    location?.name ||
                    "Location Box",
                  rows:
                    location.rows
                }
              ];
            }


            locationRacks.forEach(
              rack => {

                const wrap =
                  document.createElement(
                    "div"
                  );


                wrap.style.marginBottom =
                  "20px";


                wrap.appendChild(
                  createRackSvg(
                    rack
                  )
                );


                endSection.appendChild(
                  wrap
                );
              }
            );

          }
        );


        ui.drawing.appendChild(
          endSection
        );

      }
    );
  }


  /* =====================================================
     STRUCTURE SUMMARY
  ===================================================== */

  function renderStructure() {

    if (!ui.structure) {
      return;
    }


    const racks =
      getStationRacks();


    const ends =
      getConnectedEnds();


    let rowCount = 0;
    let terminalCount = 0;
    let locationCount = 0;


    racks.forEach(
      rack => {

        const rows =
          Array.isArray(
            rack?.rows
          )
            ? rack.rows
            : [];


        rowCount +=
          rows.length;


        rows.forEach(
          row => {

            terminalCount +=
              Array.isArray(
                row?.terminals
              )
                ? row.terminals.length
                : 0;
          }
        );

      }
    );


    ends.forEach(
      end => {

        const locations =
          Array.isArray(
            end?.locations
          )
            ? end.locations
            : [];


        locationCount +=
          locations.length;
      }
    );


    ui.structure.innerHTML =
      `
        <div
          class="station-summary-grid"
          style="margin-top:0;"
        >

          <article class="summary-card">
            <span>
              STATION RACKS
            </span>
            <strong>
              ${racks.length}
            </strong>
          </article>

          <article class="summary-card">
            <span>
              CTR ROWS
            </span>
            <strong>
              ${rowCount}
            </strong>
          </article>

          <article class="summary-card">
            <span>
              TERMINALS
            </span>
            <strong>
              ${terminalCount}
            </strong>
          </article>

          <article class="summary-card">
            <span>
              LOCATION BOXES
            </span>
            <strong>
              ${locationCount}
            </strong>
          </article>

        </div>
      `;
  }


  /* =====================================================
     INITIALIZE
  ===================================================== */

  async function initialize() {

    if (state.started) {
      return;
    }


    state.started = true;


    try {

      setStatus(
        "Loading approved CTR version..."
      );


      readParams();


      const client =
        await waitForClient();


      if (!client) {

        throw new Error(
          "Supabase connection is unavailable."
        );
      }


      await loadVersion(
        client
      );


      await loadStation(
        client
      );


      if (!state.snapshot) {

        throw new Error(
          "Approved CTR snapshot is not available."
        );
      }


      renderInformation();

      const drawing = getDrawing();
      if ([drawing?.stationId,drawing?.station_id,state.snapshot.stationId,state.snapshot.station_id].some(id=>id && id!==state.stationId)) throw new Error("Snapshot station mismatch.");
      if (!drawing || !window.CTRSHEETS?.readonly(ui.drawing,drawing,"Approved record · Read only",state.station?.station_name)) renderDrawing();


      setStatus("");


      console.log(
        "APPROVED CTR SNAPSHOT LOADED",
        state
      );

    }

    catch (error) {

      console.error(
        "Approved CTR view error:",
        error
      );


      if (ui.heroStatus) {

        ui.heroStatus.textContent =
          "● Record Load Failed";
      }


      setStatus(
        error?.message ||
        "Approved CTR could not be loaded.",
        "error"
      );


      if (ui.drawing) {

        ui.drawing.innerHTML =
          `
            <div class="approval-empty">
              <strong>
                Approved CTR could not be loaded
              </strong>
              <p>
                ${escapeHtml(
                  error?.message ||
                  "Unknown error"
                )}
              </p>
            </div>
          `;
      }
    }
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