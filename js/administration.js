/* =========================================================
   CTR MANAGEMENT SYSTEM
   ADMINISTRATION

   FLOW
   ---------------------------------------------------------
   DIVISION
      ↓
   STATION
      ↓
   USER ROLE MANAGEMENT
   APPROVAL CHAIN MANAGEMENT

   APPROVAL CHAIN
   ---------------------------------------------------------
   Review Officer 1
   Review Officer 2
   Review Officer 3
   ...
   Final Approval

   Final Approval always remains the last stage.
========================================================= */


(() => {

  "use strict";


  /* =======================================================
     STATE
  ======================================================= */

  const adminState = {

    divisions: [],

    stations: [],

    profiles: [],

    roles: [],

    approvalRoutes: [],

    approvalSteps: [],

    currentLevel:
      "DIVISIONS",

    selectedDivision:
      null,

    selectedStation:
      null,

    selectedRoute:
      null,

    currentUser:
  null,

accessRoles: [],

isSystemAdmin:
  false
  };


  /* =======================================================
     DOM HELPER
  ======================================================= */

  const $ = function (id) {

    return document.getElementById(
      id
    );

  };


  const adminPageStatus =
    $("adminPageStatus");

  const adminPageTitle =
    $("adminPageTitle");

  const adminPageDescription =
    $("adminPageDescription");

  const adminNavigation =
    $("adminNavigation");

  const adminBackButton =
    $("adminBackButton");

  const adminCurrentSelection =
    $("adminCurrentSelection");

  const adminSearchToolbar =
    $("adminSearchToolbar");

  const adminSearch =
    $("adminSearch");

  const adminSearchLabel =
    $("adminSearchLabel");

  const adminCountLabel =
    $("adminCountLabel");

  const adminRecordCount =
    $("adminRecordCount");


  const adminDivisionSection =
    $("adminDivisionSection");

  const adminDivisionList =
    $("adminDivisionList");

  const adminDivisionEmpty =
    $("adminDivisionEmpty");


  const adminStationSection =
    $("adminStationSection");

  const adminDivisionHeading =
    $("adminDivisionHeading");

  const adminStationList =
    $("adminStationList");

  const adminStationEmpty =
    $("adminStationEmpty");


  const adminUsersSection =
    $("adminUsersSection");

  const adminStationName =
    $("adminStationName");

  const adminStationMeta =
    $("adminStationMeta");

  const adminAssignedUserCount =
    $("adminAssignedUserCount");

  const adminStationCode =
    $("adminStationCode");

  const adminStationDivision =
    $("adminStationDivision");

  const adminActiveUsers =
    $("adminActiveUsers");

  const adminActiveRoles =
    $("adminActiveRoles");


  /* ROLE ASSIGNMENT */

  const adminAssignUser =
    $("adminAssignUser");

  const adminAssignRole =
    $("adminAssignRole");

  const adminAssignScope =
    $("adminAssignScope");

  const adminAssignRoleButton =
    $("adminAssignRoleButton");

  const adminAssignmentMessage =
    $("adminAssignmentMessage");


  /* APPROVAL ROUTE */

  const adminApprovalRouteInfo =
    $("adminApprovalRouteInfo");

  const adminApprovalSteps =
    $("adminApprovalSteps");

  const adminRouteMessage =
    $("adminRouteMessage");


  /* ADD REVIEW OFFICER */

  const adminAddReviewBox =
  $("adminAddReviewBox");

  const adminAddReviewOfficerUser =
    $("adminAddReviewOfficerUser");

  const adminAddReviewOfficerButton =
    $("adminAddReviewOfficerButton");

  const adminAddReviewMessage =
    $("adminAddReviewMessage");


  /* ASSIGNED USERS */

  const adminUserList =
    $("adminUserList");

  const adminUserEmpty =
    $("adminUserEmpty");


  /* =======================================================
     SAFE HTML
  ======================================================= */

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


  /* =======================================================
     MESSAGE
  ======================================================= */

  function showMessage(
    element,
    text,
    success = false
  ) {

    if (!element) {

      return;

    }


    element.textContent =
      text || "";


    element.style.color =
      success
        ? "#15803d"
        : "#b42318";

  }


  /* =======================================================
     ADMIN STATUS
  ======================================================= */

  function setAdminStatus(
    text,
    error = false
  ) {

    if (!adminPageStatus) {

      return;

    }


    adminPageStatus.textContent =
      text;


    adminPageStatus.style.color =
      error
        ? "#ffd0d0"
        : "";

  }


  /* =======================================================
     SUPABASE
  ======================================================= */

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
        function (resolve) {

          setTimeout(
            resolve,
            50
          );

        }
      );

    }


    return null;

  }


  /* =======================================================
     ROLE LABEL
  ======================================================= */

  function getRoleLabel(
    roleCode
  ) {

    const labels = {

      SYSTEM_ADMIN:
        "System Administrator",

      STATION_USER:
        "Station User",

      EMPLOYEE:
        "Employee",

      REVIEW_OFFICER:
        "Review Officer",

      APPROVING_OFFICER:
        "Approving Officer",

      FINAL_SIGNATORY:
        "Final Signatory",

      CORRECTION_AUTHORITY:
        "Correction Authority",

      VIEWER:
        "Viewer"

    };


    return (
      labels[roleCode] ||
      roleCode ||
      "Role"
    );

  }


  /* =======================================================
   ADMINISTRATION ACCESS / PERMISSIONS
======================================================= */

const ADMINISTRATION_OFFICER_ROLES = [

  "REVIEW_OFFICER",

  "APPROVING_OFFICER",

  "FINAL_SIGNATORY",

  "CORRECTION_AUTHORITY"

];


const ROUTE_MANAGER_ROLES = [

  "APPROVING_OFFICER",

  "FINAL_SIGNATORY"

];


const OFFICER_ASSIGNABLE_ROLES = [

  "STATION_USER",

  "EMPLOYEE",

  "VIEWER"

];


function roleCoversStation(
  role,
  station
) {

  if (
    !role ||
    !station ||
    role.is_active !==
      true
  ) {

    return false;

  }


  if (
    role.station_id
  ) {

    return (
      role.station_id ===
      station.id
    );

  }


  if (
    role.division_id
  ) {

    return (
      role.division_id ===
      station.division_id
    );

  }


  return false;

}


function currentUserHasScopedRole(
  roleCodes,
  station
) {

  if (
    adminState.isSystemAdmin
  ) {

    return true;

  }


  return adminState
    .accessRoles
    .some(
      function (role) {

        return (
          roleCodes.includes(
            role.role_code
          ) &&
          roleCoversStation(
            role,
            station
          )
        );

      }
    );

}


function canViewStation(
  station
) {

  if (
    adminState.isSystemAdmin
  ) {

    return true;

  }


  return currentUserHasScopedRole(
    ADMINISTRATION_OFFICER_ROLES,
    station
  );

}


function canViewDivision(
  division
) {

  if (
    !division
  ) {

    return false;

  }


  if (
    adminState.isSystemAdmin
  ) {

    return true;

  }


  return adminState
    .accessRoles
    .some(
      function (role) {

        if (
          !ADMINISTRATION_OFFICER_ROLES
            .includes(
              role.role_code
            )
        ) {

          return false;

        }


        if (
          role.division_id
        ) {

          return (
            role.division_id ===
              division.id
          );

        }


        if (
          role.station_id
        ) {

          const station =
            adminState
              .stations
              .find(
                function (item) {

                  return (
                    item.id ===
                      role.station_id
                  );

                }
              );


          return (
            station
              ?.division_id ===
            division.id
          );

        }


        return false;

      }
    );

}


function getVisibleDivisions() {

  return adminState
    .divisions
    .filter(
      function (division) {

        return canViewDivision(
          division
        );

      }
    );

}


function getVisibleStations() {

  return adminState
    .stations
    .filter(
      function (station) {

        return canViewStation(
          station
        );

      }
    );

}


function canManageStationAssignments(
  station
) {

  return currentUserHasScopedRole(
    ADMINISTRATION_OFFICER_ROLES,
    station
  );

}


function canManageApprovalRoute(
  station
) {

  if (
    adminState.isSystemAdmin
  ) {

    return true;

  }


  return currentUserHasScopedRole(
    ROUTE_MANAGER_ROLES,
    station
  );

}


function canChangeFinalApprover(
  station
) {

  return Boolean(
    adminState.isSystemAdmin &&
    station
  );

}


function canAssignRole(
  roleCode,
  scope,
  station
) {

  if (
    adminState.isSystemAdmin
  ) {

    return true;

  }


  if (
    !canManageStationAssignments(
      station
    )
  ) {

    return false;

  }


  return (
    scope ===
      "STATION" &&
    OFFICER_ASSIGNABLE_ROLES
      .includes(
        roleCode
      )
  );

}


function canDeactivateRoleAssignment(
  role,
  station
) {

  if (
    adminState.isSystemAdmin
  ) {

    return true;

  }


  if (
    !role ||
    !station ||
    !canManageStationAssignments(
      station
    )
  ) {

    return false;

  }


  return (
    role.station_id ===
      station.id &&
    OFFICER_ASSIGNABLE_ROLES
      .includes(
        role.role_code
      )
  );

}


async function verifyAdministrationAccess() {

  const client =
    await waitForSupabaseClient();


  if (!client) {

    throw new Error(
      "Supabase connection unavailable."
    );

  }


  const {
    data,
    error
  } =
    await client.auth.getUser();


  if (error) {

    throw error;

  }


  const user =
    data?.user;


  if (!user) {

    throw new Error(
      "Login session not found."
    );

  }


  adminState.currentUser =
    user;


  const result =
    await client
      .from(
        "user_roles"
      )
      .select(`
      id,
      user_id,
      role_code,
      station_id,
      division_id,
      is_active
      `)
      .eq(
        "user_id",
        user.id
      )
      .eq(
        "is_active",
        true
      );


  if (
    result.error
  ) {

    throw result.error;

  }


  adminState.accessRoles =
    result.data ||
    [];


  adminState.isSystemAdmin =
    adminState
      .accessRoles
      .some(
        function (role) {

          return (
            role.role_code ===
            "SYSTEM_ADMIN"
          );

        }
      );


  const hasOfficerAccess =
    adminState
      .accessRoles
      .some(
        function (role) {

          return ADMINISTRATION_OFFICER_ROLES
            .includes(
              role.role_code
            );

        }
      );


  if (
    !adminState.isSystemAdmin &&
    !hasOfficerAccess
  ) {

    throw new Error(
      "Administration access is available only to authorized officers and System Administrators."
    );

  }

}


  /* =======================================================
     LOAD DATA
  ======================================================= */

  async function loadAdministrationData() {

    const client =
      await waitForSupabaseClient();


    /* DIVISIONS */

    const divisionsResult =
      await client
        .from("divisions")
        .select(`
          id,
          division_name,
          division_code,
          zone_name,
          display_order,
          is_active
        `)
        .order(
          "display_order",
          {
            ascending: true
          }
        );


    if (divisionsResult.error) {

      throw divisionsResult.error;

    }


    adminState.divisions =
      divisionsResult.data ||
      [];


    /* STATIONS */

    const stationsResult =
      await client
        .from("stations")
        .select(`
          id,
          station_name,
          station_code,
          division_id,
          division,
          sectional_incharge_designation,
          ctr_status,
          current_version,
          is_active
        `)
        .order(
          "station_name",
          {
            ascending: true
          }
        );


    if (stationsResult.error) {

      throw stationsResult.error;

    }


    adminState.stations =
      stationsResult.data ||
      [];


    /* PROFILES */

    const profilesResult =
      await client
        .from("user_profiles")
        .select(`
          id,
          full_name,
          designation
        `)
        .order(
          "full_name",
          {
            ascending: true
          }
        );


    if (profilesResult.error) {

      throw profilesResult.error;

    }


    adminState.profiles =
      profilesResult.data ||
      [];


    await reloadRoles();

    await reloadRoutes();

  }



  /* =======================================================
   ADMINISTRATION SECURE DATA SNAPSHOT
======================================================= */

async function refreshAdministrationData() {

  const client =
    await waitForSupabaseClient();

  if (!client) {
    throw new Error(
      "Supabase connection unavailable."
    );
  }

  const {
    data,
    error
  } =
    await client.rpc(
      "manage_get_administration_data"
    );

  if (error) {
    throw error;
  }

  if (
    !data ||
    data.success !== true
  ) {
    throw new Error(
      "Administration data could not be loaded."
    );
  }

  adminState.isSystemAdmin =
    data.is_system_admin === true;

  adminState.divisions =
    Array.isArray(data.divisions)
      ? data.divisions
      : [];

  adminState.stations =
    Array.isArray(data.stations)
      ? data.stations
      : [];

  adminState.profiles =
    Array.isArray(data.profiles)
      ? data.profiles
      : [];

  adminState.roles =
    Array.isArray(data.roles)
      ? data.roles
      : [];

  adminState.approvalRoutes =
    Array.isArray(
      data.approval_routes
    )
      ? data.approval_routes
      : [];

  adminState.approvalSteps =
    Array.isArray(
      data.approval_steps
    )
      ? data.approval_steps
      : [];

  if (
    adminState.selectedDivision?.id
  ) {

    const selectedDivisionId =
      adminState.selectedDivision.id;

    adminState.selectedDivision =
      adminState.divisions.find(
        function (division) {
          return (
            division.id ===
            selectedDivisionId
          );
        }
      ) || null;
  }

  if (
    adminState.selectedStation?.id
  ) {

    const selectedStationId =
      adminState.selectedStation.id;

    adminState.selectedStation =
      adminState.stations.find(
        function (station) {
          return (
            station.id ===
            selectedStationId
          );
        }
      ) || null;
  }

  if (
    adminState.selectedRoute?.id
  ) {

    const selectedRouteId =
      adminState.selectedRoute.id;

    adminState.selectedRoute =
      adminState.approvalRoutes.find(
        function (route) {
          return (
            route.id ===
            selectedRouteId
          );
        }
      ) || null;
  }

}


/* =======================================================
   LOAD DATA
======================================================= */

async function loadAdministrationData() {

  await refreshAdministrationData();

}


/* =======================================================
   RELOAD PROFILES
======================================================= */

async function reloadProfiles() {

  await refreshAdministrationData();

}


/* =======================================================
   RELOAD ROLES
======================================================= */

async function reloadRoles() {

  await refreshAdministrationData();

}


/* =======================================================
   RELOAD APPROVAL ROUTES
======================================================= */

async function reloadRoutes() {

  await refreshAdministrationData();

}

  /* =======================================================
     PROFILE
  ======================================================= */

  function officerLabel(profile, id) {
    if (!id) return "Not Assigned";
    return profile?.full_name?.trim() || "Name missing · ID " + String(id).slice(0,8);
  }

  function getProfile(
    userId
  ) {

    return (
      adminState.profiles.find(
        function (profile) {

          return (
            profile.id ===
            userId
          );

        }
      ) ||
      null
    );

  }


  /* =======================================================
     DIVISION STATIONS
  ======================================================= */

  function getDivisionStations(
    division
  ) {

    if (!division) {

      return [];

    }
    if (
  !canViewDivision(
    division
  )
) {

  console.warn(
    "Unauthorized Administration division access blocked:",
    divisionId
  );


  alert(
    "You are not authorized to manage this division."
  );


  showDivisionLevel();


  return;

}


    return adminState.stations.filter(
      function (station) {

        if (
          station.division_id
        ) {

          return (
            station.division_id ===
            division.id
          );

        }


        return (
          station.division ===
          division.division_name
        );

      }
    );

  }


  /* =======================================================
     APPLICABLE USER ROLES
  ======================================================= */

  function getApplicableRoles(
    station
  ) {

    if (!station) {

      return [];

    }


    const divisionId =
      station.division_id ||
      adminState
        .selectedDivision
        ?.id;


    return adminState.roles.filter(
      function (role) {

        if (
          role.is_active !==
          true
        ) {

          return false;

        }


        if (
          role.role_code ===
          "SYSTEM_ADMIN"
        ) {

          return false;

        }


        if (
          role.station_id ===
          station.id
        ) {

          return true;

        }


        if (
          !role.station_id &&
          role.division_id ===
            divisionId
        ) {

          return true;

        }


        return false;

      }
    );

  }


  function getUniqueStationUsers(
    station
  ) {

    return [
      ...new Set(

        getApplicableRoles(
          station
        )
          .map(
            function (role) {

              return role.user_id;

            }
          )
          .filter(Boolean)

      )
    ];

  }


  /* =======================================================
     APPROVAL ROUTE
  ======================================================= */

  function getStationRoute(
    station
  ) {

    if (!station) {

      return null;

    }


    /*
       Station specific route has priority.
    */

    const stationRoute =
      adminState
        .approvalRoutes
        .find(
          function (route) {

            return (
              route.scope_type ===
                "STATION" &&
              route.station_id ===
                station.id
            );

          }
        );


    if (stationRoute) {

      return stationRoute;

    }


    /*
       Otherwise use Division route.
    */

    return (
      adminState
        .approvalRoutes
        .find(
          function (route) {

            return (
              route.scope_type ===
                "DIVISION" &&
              route.division_id ===
                station.division_id
            );

          }
        ) ||
      null
    );

  }


  function getRouteSteps(
    routeId
  ) {

    return adminState
      .approvalSteps
      .filter(
        function (step) {

          return (
            step.route_id ===
              routeId &&
            step.is_active ===
              true
          );

        }
      )
      .sort(
        function (a, b) {

          return (
            Number(
              a.step_order
            ) -
            Number(
              b.step_order
            )
          );

        }
      );

  }


  function getAllRouteSteps(
    routeId
  ) {

    return adminState
      .approvalSteps
      .filter(
        function (step) {

          return (
            step.route_id ===
            routeId
          );

        }
      );

  }


  /* =======================================================
     REVIEW OFFICER USERS
  ======================================================= */

  function getEligibleReviewOfficers() {

    const station =
      adminState.selectedStation;


    if (!station) {

      return [];

    }


    const divisionId =
      station.division_id ||
      adminState
        .selectedDivision
        ?.id;


    const userIds =
      new Set();


    adminState.roles.forEach(
      function (role) {

        if (
          role.is_active !==
          true
        ) {

          return;

        }


        /*
           Add Review Officer dropdown specifically
           requires REVIEW_OFFICER role.
        */

        if (
          role.role_code !==
          "REVIEW_OFFICER"
        ) {

          return;

        }


        if (
          role.station_id ===
          station.id
        ) {

          userIds.add(
            role.user_id
          );

          return;

        }


        if (
          !role.station_id &&
          role.division_id ===
            divisionId
        ) {

          userIds.add(
            role.user_id
          );

        }

      }
    );


    return adminState.profiles.filter(
      function (profile) {

        return userIds.has(
          profile.id
        );

      }
    );

  }


  /* =======================================================
     DIVISION LEVEL
  ======================================================= */

  function showDivisionLevel() {

    adminState.currentLevel =
      "DIVISIONS";


    adminState.selectedDivision =
      null;


    adminState.selectedStation =
      null;


    adminDivisionSection.style.display =
      "block";


    adminStationSection.style.display =
      "none";


    adminUsersSection.style.display =
      "none";


    adminNavigation.style.display =
      "none";


    adminSearchToolbar.style.display =
      "flex";


    adminPageTitle.textContent =
      "Administration";


    adminPageDescription.textContent =
      "Manage authorized users, station access and approval workflow assignments."


    adminSearchLabel.textContent =
      "Search Division";


    adminSearch.placeholder =
      "Search division name or code...";


    adminSearch.value =
      "";


    adminCountLabel.textContent =
      "Divisions";


    renderDivisions();

  }


  /* =======================================================
     RENDER DIVISIONS
  ======================================================= */

  function renderDivisions() {

    const search =
      (
        adminSearch.value ||
        ""
      )
        .trim()
        .toLowerCase();


  const divisions =
  getVisibleDivisions()
    .filter(
      function (division) {

        const text =
          `
            ${division.division_name || ""}
            ${division.division_code || ""}
          `
            .toLowerCase();


        return text.includes(
          search
        );

      }
    );


    adminRecordCount.textContent =
      divisions.length;


    adminDivisionList.innerHTML =
      "";


    adminDivisionEmpty.style.display =
      divisions.length
        ? "none"
        : "block";


    divisions.forEach(
      function (division) {

        const stations =
          getDivisionStations(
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
                  division.division_name
                )}
              </h3>

            </div>


            <span class="station-status-badge">

              ${
                division.is_active ===
                false
                  ? "INACTIVE"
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
                  division.division_code ||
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
                  division.zone_name ||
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

          </div>


          <div class="station-card-actions">

            <button
              type="button"
              class="primary-action"
              data-division="${escapeHtml(
                division.id
              )}"
            >
              Open Division
            </button>

          </div>

        `;


        adminDivisionList.appendChild(
          card
        );

      }
    );


    adminDivisionList
      .querySelectorAll(
        "[data-division]"
      )
      .forEach(
        function (button) {

          button.addEventListener(
            "click",
            function () {

              openDivision(
                button.dataset
                  .division
              );

            }
          );

        }
      );

  }


  /* =======================================================
     OPEN DIVISION
  ======================================================= */

  function openDivision(
    divisionId
  ) {

    const division =
      adminState.divisions.find(
        function (item) {

          return (
            item.id ===
            divisionId
          );

        }
      );


    if (!division) {

      return;

    }


    adminState.currentLevel =
      "STATIONS";


    adminState.selectedDivision =
      division;


    adminDivisionSection.style.display =
      "none";


    adminStationSection.style.display =
      "block";


    adminUsersSection.style.display =
      "none";


    adminNavigation.style.display =
      "flex";


    adminSearchToolbar.style.display =
      "flex";


    adminCurrentSelection.textContent =
      division.division_name;


    adminDivisionHeading.textContent =
      `${division.division_name} Stations`;


    adminPageTitle.textContent =
      division.division_name;


    adminPageDescription.textContent =
      "Select a station to manage authorized users and approval workflow assignments."


    adminSearchLabel.textContent =
      "Search Station";


    adminSearch.placeholder =
      "Search station name or code...";


    adminSearch.value =
      "";


    adminCountLabel.textContent =
      "Stations";


    renderStations();

  }


  /* =======================================================
     RENDER STATIONS
  ======================================================= */

  function renderStations() {

    const division =
      adminState.selectedDivision;


    if (!division) {

      return;

    }


    const search =
      (
        adminSearch.value ||
        ""
      )
        .trim()
        .toLowerCase();


   const stations =
  getDivisionStations(
    division
  )
    .filter(
      function (station) {

        /*
           System Admin sees every station.

           Officers see only stations covered
           by their own active role scope.
        */

        if (
          !canViewStation(
            station
          )
        ) {

          return false;

        }


        const text =
          `
            ${station.station_name || ""}
            ${station.station_code || ""}
          `
            .toLowerCase();


        return text.includes(
          search
        );

      }
    );


    adminRecordCount.textContent =
      stations.length;


    adminStationList.innerHTML =
      "";


    adminStationEmpty.style.display =
      stations.length
        ? "none"
        : "block";


    stations.forEach(
      function (station) {

        const users =
          getUniqueStationUsers(
            station
          );


        const roles =
          getApplicableRoles(
            station
          );


        const route =
          getStationRoute(
            station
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
                  station.station_code ||
                  "NO CODE"
                )}
              </span>

              <h3>
                ${escapeHtml(
                  station.station_name
                )}
              </h3>

            </div>

          </div>


          <div class="station-card-details">

            <div>

              <span>
                Assigned Users
              </span>

              <strong>
                ${users.length}
              </strong>

            </div>


            <div>

              <span>
                Active Roles
              </span>

              <strong>
                ${roles.length}
              </strong>

            </div>


            <div>

              <span>
                Approval Route
              </span>

              <strong>

                ${
                  route
                    ? escapeHtml(
                        route.route_name
                      )
                    : "Not Configured"
                }

              </strong>

            </div>

          </div>


          <div class="station-card-actions">

            <button
              type="button"
              class="primary-action"
              data-station="${escapeHtml(
                station.id
              )}"
            >
              Manage Station
            </button>

          </div>

        `;


        adminStationList.appendChild(
          card
        );

      }
    );


    adminStationList
      .querySelectorAll(
        "[data-station]"
      )
      .forEach(
        function (button) {

          button.addEventListener(
            "click",
            function () {

              openStation(
                button.dataset
                  .station
              );

            }
          );

        }
      );

  }


  /* =======================================================
     OPEN STATION
  ======================================================= */

  function openStation(
    stationId
  ) {

    const station =
      adminState.stations.find(
        function (item) {

          return (
            item.id ===
            stationId
          );

        }
      );


    if (!station) {

      return;

    }

if (
  !canViewStation(
    station
  )
) {

  console.warn(
    "Unauthorized Administration station access blocked:",
    stationId
  );


  alert(
    "You are not authorized to manage this station."
  );


  if (
    adminState.selectedDivision
  ) {

    openDivision(
      adminState
        .selectedDivision
        .id
    );

  }

  else {

    showDivisionLevel();

  }


  return;

}
    adminState.currentLevel =
      "USERS";


    adminState.selectedStation =
      station;


    adminState.selectedRoute =
      getStationRoute(
        station
      );


    adminDivisionSection.style.display =
      "none";


    adminStationSection.style.display =
      "none";


    adminUsersSection.style.display =
      "block";


    adminNavigation.style.display =
      "flex";


    adminSearchToolbar.style.display =
      "none";


    adminCurrentSelection.textContent =
      `${station.station_name} (${station.station_code || "—"})`;


    adminPageTitle.textContent =
      `${station.station_name} Administration`;


    adminPageDescription.textContent =
      "Manage station users, access roles and approval workflow assignments."


    renderStationAdministration();

  }


  /* =======================================================
     USER DROPDOWN
  ======================================================= */

  function populateUserDropdown() {

    adminAssignUser.innerHTML =
      `
        <option value="">
          Select User
        </option>
      `;


    adminState.profiles.forEach(
      function (profile) {

        const option =
          document.createElement(
            "option"
          );


        option.value =
          profile.id;


        option.textContent =
          `${
            profile.full_name ||
            "Unnamed User"
          }${
            profile.designation
              ? ` — ${profile.designation}`
              : ""
          }`;


        adminAssignUser.appendChild(
          option
        );

      }
    );

  }


  /* =======================================================
     REVIEW OFFICER DROPDOWN
  ======================================================= */

  function populateReviewOfficerDropdown() {

    if (!adminAddReviewOfficerUser) {

      return;

    }


    adminAddReviewOfficerUser.innerHTML =
      `
        <option value="">
          Select Review Officer
        </option>
      `;


    const officers =
      getEligibleReviewOfficers();


    officers.forEach(
      function (profile) {

        const option =
          document.createElement(
            "option"
          );


        option.value =
          profile.id;


        option.textContent =
          `${
            profile.full_name ||
            "User"
          }${
            profile.designation
              ? ` — ${profile.designation}`
              : ""
          }`;


        adminAddReviewOfficerUser.appendChild(
          option
        );

      }
    );

  }

  /* =======================================================
   APPLY ADMINISTRATION UI PERMISSIONS
======================================================= */

function applyAdministrationUiPermissions() {

  const station =
    adminState.selectedStation;


  if (!station) {

    return;

  }


  const isAdmin =
    adminState.isSystemAdmin;


  const canManageAssignments =
    canManageStationAssignments(
      station
    );


const route =
  getStationRoute(
    station
  );


const canManageRoute =
  Boolean(
    route &&
    canManageApprovalRoute(
      station
    )
  );

  if (
  adminAddReviewBox
) {

  adminAddReviewBox.hidden =
    !canManageRoute;

}


if (
  !canManageRoute &&
  adminAddReviewMessage
) {

  adminAddReviewMessage.textContent =
    "";

}


  /* =====================================================
     ROLE ASSIGNMENT FORM
  ===================================================== */

  if (
    adminAssignRole
  ) {

    const allowedOfficerRoles =
      new Set([
        "STATION_USER",
        "EMPLOYEE",
        "VIEWER"
      ]);


    Array
      .from(
        adminAssignRole.options
      )
      .forEach(
        function (option) {

          if (
            !option.value
          ) {

            option.hidden =
              false;

            option.disabled =
              false;

            return;

          }


          if (
            isAdmin
          ) {

            option.hidden =
              false;

            option.disabled =
              false;

            return;

          }


          const allowed =
            allowedOfficerRoles.has(
              option.value
            );


          option.hidden =
            !allowed;

          option.disabled =
            !allowed;

        }
      );


    /*
       If current selected value became restricted,
       reset dropdown.
    */

    if (
      !isAdmin &&
      adminAssignRole.value &&
      !allowedOfficerRoles.has(
        adminAssignRole.value
      )
    ) {

      adminAssignRole.value =
        "";

    }

  }


  /* =====================================================
     SCOPE

     Officers can assign only THIS STATION.
     Division-wide assignment remains admin-only.
  ===================================================== */

  if (
    adminAssignScope
  ) {

    Array
      .from(
        adminAssignScope.options
      )
      .forEach(
        function (option) {

          if (
            isAdmin
          ) {

            option.hidden =
              false;

            option.disabled =
              false;

            return;

          }


          const allowed =
            option.value ===
            "STATION";


          option.hidden =
            !allowed;

          option.disabled =
            !allowed;

        }
      );


    if (
      !isAdmin
    ) {

      adminAssignScope.value =
        "STATION";

    }

  }


  if (
    adminAssignUser
  ) {

    adminAssignUser.disabled =
      !canManageAssignments;

  }


  if (
    adminAssignRole
  ) {

    adminAssignRole.disabled =
      !canManageAssignments;

  }


  if (
    adminAssignScope
  ) {

    adminAssignScope.disabled =
      !canManageAssignments;

  }


  if (
    adminAssignRoleButton
  ) {

    adminAssignRoleButton.disabled =
      !canManageAssignments;

  }


  /* =====================================================
     REVIEW OFFICER CONTROLS
  ===================================================== */

  if (
    adminAddReviewOfficerUser
  ) {

    adminAddReviewOfficerUser.disabled =
      !canManageRoute;

  }


  if (
    adminAddReviewOfficerButton
  ) {

    adminAddReviewOfficerButton.disabled =
      !canManageRoute;

  }

}


  /* =======================================================
     STATION ADMINISTRATION
  ======================================================= */

  function renderStationAdministration() {

    const station =
      adminState.selectedStation;


    if (!station) {

      return;

    }
if (
  !canViewStation(
    station
  )
) {

  adminUsersSection.style.display =
    "none";


  setAdminStatus(
    "● Access Denied",
    true
  );


  return;

}

    const roles =
      getApplicableRoles(
        station
      );


    const users =
      getUniqueStationUsers(
        station
      );


    adminStationName.textContent =
      station.station_name;


    adminStationMeta.textContent =
      `${station.station_code || "—"} • ${
        adminState
          .selectedDivision
          ?.division_name ||
        station.division ||
        "Division"
      }`;


    adminAssignedUserCount.textContent =
      users.length;


    adminStationCode.textContent =
      station.station_code ||
      "—";


    adminStationDivision.textContent =
      adminState
        .selectedDivision
        ?.division_name ||
      station.division ||
      "—";


    adminActiveUsers.textContent =
      users.length;


    adminActiveRoles.textContent =
      roles.length;


    populateUserDropdown();

populateReviewOfficerDropdown();

renderApprovalRoute();

renderAssignedUsers();

applyAdministrationUiPermissions();

  }


  /* =======================================================
     ASSIGN ROLE
  ======================================================= */

  async function assignRole() {

  const station =
    adminState.selectedStation;

  const userId =
    adminAssignUser?.value || "";

  const roleCode =
    adminAssignRole?.value || "";

  const scope =
    adminAssignScope?.value || "STATION";


  if (
    !station ||
    !userId ||
    !roleCode
  ) {

    showMessage(
      adminAssignmentMessage,
      "Please select user and role."
    );

    return;

  }


  if (
    !canAssignRole(
      roleCode,
      scope,
      station
    )
  ) {

    showMessage(
      adminAssignmentMessage,
      "You do not have permission to assign this role or scope."
    );

    return;

  }


  const client =
    await waitForSupabaseClient();


  if (!client) {

    showMessage(
      adminAssignmentMessage,
      "Supabase connection unavailable."
    );

    return;

  }


  const divisionId =
    station.division_id ||
    adminState
      .selectedDivision
      ?.id ||
    null;


  const stationId =
    scope === "STATION"
      ? station.id
      : null;


  try {

    adminAssignRoleButton.disabled =
      true;


    showMessage(
      adminAssignmentMessage,
      "Saving..."
    );


    const {
      data,
      error
    } =
      await client.rpc(
        "manage_assign_user_role",
        {
          p_user_id:
            userId,

          p_role_code:
            roleCode,

          p_station_id:
            stationId,

          p_division_id:
            scope === "DIVISION"
              ? divisionId
              : null
        }
      );


    if (error) {

      throw error;

    }


    if (
      data &&
      data.success === false
    ) {

      throw new Error(
        data.message ||
        "Role could not be assigned."
      );

    }


    await refreshAdministrationData();


    showMessage(
      adminAssignmentMessage,
      "Role assigned successfully.",
      true
    );


    adminAssignRole.value =
      "";


    renderStationAdministration();

  }

  catch (error) {

    console.error(
      "Assign role error:",
      error
    );


    showMessage(
      adminAssignmentMessage,
      error?.message ||
      "Role could not be assigned."
    );

  }

  finally {

    if (
      adminAssignRoleButton
    ) {

      adminAssignRoleButton.disabled =
        false;

    }

  }

}


  /* =======================================================
     ADD REVIEW OFFICER
  ======================================================= */

 async function addReviewOfficer() {

  const station =
    adminState.selectedStation;


  if (
    !station ||
    !canManageApprovalRoute(
      station
    )
  ) {

    showMessage(
      adminAddReviewMessage,
      "You do not have permission to change this approval route."
    );

    return;

  }


  const route =
    getStationRoute(
      station
    );


  if (!route) {

    showMessage(
      adminAddReviewMessage,
      "Approval route is not configured."
    );

    return;

  }


  const userId =
    adminAddReviewOfficerUser
      ?.value ||
    "";


  if (!userId) {

    showMessage(
      adminAddReviewMessage,
      "Please select a Review Officer."
    );

    return;

  }


  const activeSteps =
    getRouteSteps(
      route.id
    );


  // Slot 1 belongs to the first reviewing officer. Keep one slot for final approval.
  if (activeSteps.filter(x=>!["PREPARER","FINAL_APPROVAL"].includes(x.step_type)).length>=4) {
    showMessage(adminAddReviewMessage,"The installed signer supports four reviewers and one final approver. Update the signer layout before adding a fifth reviewer.");
    return;
  }

  const alreadyExists =
    activeSteps.some(
      function (step) {

        return (
          step.step_type !==
            "FINAL_APPROVAL" &&
          step.assigned_user_id ===
            userId
        );

      }
    );


  if (alreadyExists) {

    showMessage(
      adminAddReviewMessage,
      "This Review Officer is already present in the approval chain."
    );

    return;

  }


  const client =
    await waitForSupabaseClient();


  if (!client) {

    showMessage(
      adminAddReviewMessage,
      "Supabase connection unavailable."
    );

    return;

  }


  try {

    if (
      adminAddReviewOfficerButton
    ) {

      adminAddReviewOfficerButton.disabled =
        true;

    }


    showMessage(
      adminAddReviewMessage,
      "Adding Review Officer..."
    );


    const {
      data,
      error
    } =
      await client.rpc(
        "manage_add_review_officer",
        {

          p_route_id:
            route.id,

          p_user_id:
            userId

        }
      );


    if (error) {

      throw error;

    }


    if (
      !data ||
      data.success !== true
    ) {

      throw new Error(
        data?.message ||
        "Review Officer could not be added."
      );

    }


    await refreshAdministrationData();


    adminState.selectedRoute =
      getStationRoute(
        adminState.selectedStation
      );


    if (
      adminAddReviewOfficerUser
    ) {

      adminAddReviewOfficerUser.value =
        "";

    }


    showMessage(
      adminAddReviewMessage,
      "Review Officer added successfully.",
      true
    );


    renderApprovalRoute();

    populateReviewOfficerDropdown();

  }

  catch (error) {

    console.error(
      "Add Review Officer error:",
      error
    );


    showMessage(
      adminAddReviewMessage,
      error?.message ||
      "Review Officer could not be added."
    );

  }

  finally {

    if (
      adminAddReviewOfficerButton
    ) {

      adminAddReviewOfficerButton.disabled =
        !canManageApprovalRoute(
          adminState.selectedStation
        );

    }

  }

}


  /* =======================================================
     DEACTIVATE USER ROLE
  ======================================================= */

  function assignmentId(role) {
    const raw = role?.role_id ?? role?.user_role_id ?? role?.id;
    if (typeof raw === "number" && Number.isSafeInteger(raw)) return String(raw);
    return typeof raw === "string" ? raw.trim() : "";
  }

  let removingRole = false;
  async function deactivateRole(button) {
    if (removingRole) return;
    const station = adminState.selectedStation;
    const d = button.dataset;
    const id = d.assignmentId;
    const matches = station && id ? getApplicableRoles(station).filter(r =>
      assignmentId(r) === id && String(r.user_id) === d.removeUser &&
      r.role_code === d.removeRole && String(r.station_id ?? "") === d.removeStation &&
      String(r.division_id ?? "") === d.removeDivision) : [];
    if (matches.length !== 1 || adminState.roles.filter(r=>assignmentId(r)===id).length !== 1 ||
        !canDeactivateRoleAssignment(matches[0],station)) {
      alert("Cannot verify this role assignment. Refresh Administration and check the assignment ID.");
      return;
    }
    const role = matches[0];
    const who = getProfile(role.user_id)?.full_name || role.user_id;
    const scope = role.station_id ? station.station_name || station.id : "Entire division " + (adminState.selectedDivision?.division_name || role.division_id);
    if (!window.confirm("Deactivate " + getRoleLabel(role.role_code) + " for " + who + "?\n" + scope)) return;
    removingRole = true;
    button.disabled = true;
    try {
      const client = await waitForSupabaseClient();
      if (!client || adminState.selectedStation?.id !== station.id) throw Error("Reload this station before trying again.");
      const {data,error} = await client.rpc("manage_deactivate_user_role", {p_role_id:id});
      if (error) throw error;
      if (data === false || data?.success === false) throw Error(data?.message || "Role could not be deactivated.");
      await refreshAdministrationData();
      renderStationAdministration();
      if (adminState.roles.some(r=>assignmentId(r)===id && r.is_active===true))
        alert("The role still appears active. Refresh Administration before retrying.");
    } catch(error) {
      alert(error?.message || "Unable to confirm the change. Refresh Administration.");
    } finally {
      removingRole=false;
      button.disabled=false;
    }
  }

  /* =======================================================
     ASSIGNED USERS
  ======================================================= */

  function renderAssignedUsers() {

    const station =
      adminState.selectedStation;


    const assignments =
      getApplicableRoles(
        station
      );


    const userIds =
      getUniqueStationUsers(
        station
      );


    adminUserList.innerHTML =
      "";


    adminUserEmpty.style.display =
      userIds.length
        ? "none"
        : "block";


    userIds.forEach(
      function (userId) {

        const profile =
          getProfile(
            userId
          );


        const userRoles =
          assignments.filter(
            function (role) {

              return (
                role.user_id ===
                userId
              );

            }
          );


        const rolesHtml =
          userRoles
            .map(
              function (role) {

                const scope =
                  role.station_id
                    ? "Station"
                    : "Division";


                return `

                  <div class="admin-role-row">

                    <span class="station-status-badge">

                      ${escapeHtml(
                        getRoleLabel(
                          role.role_code
                        )
                      )}
                      ·
                      ${scope}

                    </span>


                    ${
  canDeactivateRoleAssignment(
    role,
    station
  )

    ? `

      <button
        type="button"
        class="admin-remove-role"

        data-assignment-id="${escapeHtml(assignmentId(role))}"
        data-remove-user="${escapeHtml(
          userId
        )}"

        data-remove-role="${escapeHtml(
          role.role_code
        )}"

        data-remove-station="${escapeHtml(
          role.station_id ||
          ""
        )}"

        data-remove-division="${escapeHtml(
          role.division_id ||
          ""
        )}"
      >
        Deactivate
      </button>

    `

    : `

      <span class="station-status-badge">
        READ ONLY
      </span>

    `
}

                  </div>

                `;

              }
            )
            .join("");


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
                ASSIGNED USER
              </span>

              <h3>
                ${escapeHtml(
                  officerLabel(profile, userId)
                )}
              </h3>

            </div>

          </div>


          <div class="station-card-details">

            <div>

              <span>
                Designation
              </span>

              <strong>
                ${escapeHtml(
                  profile?.designation ||
                  "Not recorded"
                )}
              </strong>

            </div>

          </div>


          <div class="admin-role-list">

            ${rolesHtml}

          </div>

        `;


        adminUserList.appendChild(
          card
        );

      }
    );


    adminUserList
      .querySelectorAll(
        "[data-remove-role]"
      )
      .forEach(
        function (button) {

          button.addEventListener(
            "click",
            async function () {

              await deactivateRole(button);
            }
          );

        }
      );

  }


  /* =======================================================
     ELIGIBLE OFFICERS FOR EXISTING ROUTE STEP
  ======================================================= */

  function getEligibleUsersForStep(
    step
  ) {

    const station =
      adminState.selectedStation;


    const divisionId =
      station?.division_id;


    const requiredRoles =
      step.step_type ===
        "FINAL_APPROVAL"

        ? [
            "FINAL_SIGNATORY"
          ]

        : [
            "REVIEW_OFFICER",
            "APPROVING_OFFICER"
          ];


    const ids =
      new Set();


    adminState.roles.forEach(
      function (role) {

        if (
          role.is_active !==
          true
        ) {

          return;

        }


        if (
          !requiredRoles.includes(
            role.role_code
          )
        ) {

          return;

        }


        if (
          role.station_id ===
          station.id
        ) {

          ids.add(
            role.user_id
          );

          return;

        }


        if (
          !role.station_id &&
          role.division_id ===
            divisionId
        ) {

          ids.add(
            role.user_id
          );

        }

      }
    );


    return adminState.profiles.filter(
      function (profile) {

        return ids.has(
          profile.id
        );

      }
    );

  }


  /* =======================================================
     RENDER APPROVAL ROUTE
  ======================================================= */

  function renderApprovalRoute() {

    const route =
      getStationRoute(
        adminState.selectedStation
      );


    adminState.selectedRoute =
      route;


    adminApprovalSteps.innerHTML =
      "";


    if (!route) {

      adminApprovalRouteInfo.innerHTML = `

        <strong>
          Approval route not configured
        </strong>

        <p>
          No active station or division approval route exists.
        </p>

      `;


      if (
        adminAddReviewOfficerButton
      ) {

        adminAddReviewOfficerButton.disabled =
          true;

      }


      return;

    }


    if (
      adminAddReviewOfficerButton
    ) {

      adminAddReviewOfficerButton.disabled =
        false;

    }


    adminApprovalRouteInfo.innerHTML = `

      <div>

        <strong>
          ${escapeHtml(
            route.route_name
          )}
        </strong>

        <span>

          ${
            route.scope_type ===
              "STATION"
              ? "Station Route"
              : "Division Route"
          }

        </span>

      </div>

    `;


    const steps =
      getRouteSteps(
        route.id
      );


    /*
       Review numbering only.

       Final Approval does not count as Review Officer.
    */

    let reviewNumber =
      0;


    steps.forEach(
      function (step) {

        const finalApproval =
          step.step_type ===
          "FINAL_APPROVAL";

          const canEditStep =
  finalApproval
    ? canChangeFinalApprover(
        adminState.selectedStation
      )
    : canManageApprovalRoute(
        adminState.selectedStation
      );


        if (!finalApproval) {

          reviewNumber++;

        }


        const currentProfile =
          getProfile(
            step.assigned_user_id
          );


        const currentLabel = officerLabel(currentProfile, step.assigned_user_id);
        const eligibleUsers =
          getEligibleUsersForStep(
            step
          );


        const options =
          eligibleUsers
            .map(
              function (profile) {

                const selected =
                  profile.id ===
                  step.assigned_user_id
                    ? "selected"
                    : "";


                return `

                  <option
                    value="${escapeHtml(
                      profile.id
                    )}"
                    ${selected}
                  >

                    ${escapeHtml(
                      officerLabel(profile, profile.id)
                    )}

                    ${
                      profile.designation
                        ? ` — ${escapeHtml(
                            profile.designation
                          )}`
                        : ""
                    }

                  </option>

                `;

              }
            )
            .join("");


        const row =
          document.createElement(
            "div"
          );


        row.className =
          "admin-route-step";


        row.innerHTML = `

          <div class="admin-route-order">
            ${step.step_order}
          </div>


          <div class="admin-route-step-info">

            <span>

              ${
                finalApproval
                  ? "FINAL APPROVAL"
                  : `REVIEW OFFICER ${reviewNumber}`
              }

            </span>


            <strong>

              ${
                finalApproval
                  ? "Final Approval"
                  : `Review Officer ${reviewNumber}`
              }

            </strong>


            <small>

              Current:

              ${escapeHtml(
                currentLabel
              )}

            </small>

          </div>


        ${
  canEditStep

    ? `

      <div class="admin-route-user">

        <select
          data-route-user="${escapeHtml(
            step.id
          )}"
        >

          <option value="">
            Select Officer
          </option>

          ${step.assigned_user_id && !eligibleUsers.some(u=>u.id===step.assigned_user_id)
             ? '<option selected disabled value="">'+escapeHtml(currentLabel)+' (current)</option>' : ''}
          ${options}

        </select>

      </div>

    `

    : `

      <div class="admin-route-user">

        <strong>
          ${escapeHtml(
            currentLabel
          )}
        </strong>

        <small>
          Read Only
        </small>

      </div>

    `
}


 ${
  canEditStep

    ? `

      <div class="admin-route-actions">

        <button
          type="button"
          class="primary-action"
          data-save-route-step="${escapeHtml(
            step.id
          )}"
        >
          Save Officer
        </button>


        ${
          !finalApproval

            ? `

                <button
                  type="button"
                  class="admin-remove-route-step"
                  data-remove-route-step="${escapeHtml(
                    step.id
                  )}"
                >
                  Remove
                </button>

              `

            : ""
        }

      </div>

    `

    : `

      <div class="admin-route-actions">

        <span class="station-status-badge">
          ${
            finalApproval
              ? "SYSTEM ADMIN CONTROLLED"
              : "VIEW ONLY"
          }
        </span>

      </div>

    `
}

        `;


        adminApprovalSteps.appendChild(
          row
        );

      }
    );


    /* SAVE OFFICER */

    adminApprovalSteps
      .querySelectorAll(
        "[data-save-route-step]"
      )
      .forEach(
        function (button) {

          button.addEventListener(
            "click",
            async function () {

              const stepId =
                button.dataset
                  .saveRouteStep;


              const select =
                adminApprovalSteps
                  .querySelector(
                    `[data-route-user="${stepId}"]`
                  );


              await saveRouteOfficer(
                stepId,
                select?.value
              );

            }
          );

        }
      );


    /* REMOVE REVIEW STAGE */

    adminApprovalSteps
      .querySelectorAll(
        "[data-remove-route-step]"
      )
      .forEach(
        function (button) {

          button.addEventListener(
            "click",
            async function () {

              if (
                !window.confirm(
                  "Remove this Review Officer from the approval chain?"
                )
              ) {

                return;

              }


              await removeReviewStep(
                button.dataset
                  .removeRouteStep
              );

            }
          );

        }
      );

  }


  /* =======================================================
     SAVE ROUTE OFFICER
  ======================================================= */

  
async function saveRouteOfficer(
  stepId,
  userId
) {

  if (!userId) {

    showMessage(
      adminRouteMessage,
      "Please select an officer."
    );

    return;

  }


  const step =
    adminState
      .approvalSteps
      .find(
        function (item) {

          return (
            item.id ===
            stepId
          );

        }
      );


  if (!step) {

    showMessage(
      adminRouteMessage,
      "Approval route step was not found."
    );

    return;

  }


  const station =
    adminState.selectedStation;


  const finalApproval =
    step.step_type ===
    "FINAL_APPROVAL";


  const allowed =
    finalApproval

      ? canChangeFinalApprover(
          station
        )

      : canManageApprovalRoute(
          station
        );


  if (
    !station ||
    !allowed
  ) {

    showMessage(
      adminRouteMessage,

      finalApproval

        ? "Only the System Administrator can change the Final Approval officer."

        : "You do not have permission to change this approval officer."
    );

    return;

  }


  const client =
    await waitForSupabaseClient();


  if (!client) {

    showMessage(
      adminRouteMessage,
      "Supabase connection unavailable."
    );

    return;

  }


  try {

    showMessage(
      adminRouteMessage,
      "Saving..."
    );


    const {
      data,
      error
    } =
      await client.rpc(
        "manage_update_route_officer",
        {

          p_step_id:
            stepId,

          p_user_id:
            userId

        }
      );


    if (error) {

      throw error;

    }


    if (
      !data ||
      data.success !== true
    ) {

      throw new Error(
        data?.message ||
        "Officer could not be updated."
      );

    }


    await refreshAdministrationData();


    showMessage(
      adminRouteMessage,
      "Approval officer updated successfully.",
      true
    );


    renderApprovalRoute();

    populateReviewOfficerDropdown();

  }

  catch (error) {

    console.error(
      "Update route officer error:",
      error
    );


    showMessage(
      adminRouteMessage,
      error?.message ||
      "Officer could not be updated."
    );

  }

}


/* =======================================================
   REMOVE REVIEW STEP
======================================================= */

async function removeReviewStep(
  stepId
) {

  const step =
    adminState
      .approvalSteps
      .find(
        function (item) {

          return (
            item.id ===
            stepId
          );

        }
      );


  if (
    !step ||
    step.step_type ===
      "FINAL_APPROVAL"
  ) {

    return;

  }


  const station =
    adminState.selectedStation;


  if (
    !station ||
    !canManageApprovalRoute(
      station
    )
  ) {

    showMessage(
      adminRouteMessage,
      "You do not have permission to remove this review stage."
    );

    return;

  }


  const client =
    await waitForSupabaseClient();


  if (!client) {

    showMessage(
      adminRouteMessage,
      "Supabase connection unavailable."
    );

    return;

  }


  try {

    showMessage(
      adminRouteMessage,
      "Removing Review Officer..."
    );


    const {
      data,
      error
    } =
      await client.rpc(
        "manage_remove_review_step",
        {

          p_step_id:
            stepId

        }
      );


    if (error) {

      throw error;

    }


    if (
      !data ||
      data.success !== true
    ) {

      throw new Error(
        data?.message ||
        "Review Officer could not be removed."
      );

    }


    await refreshAdministrationData();


    showMessage(
      adminRouteMessage,
      "Review Officer removed.",
      true
    );


    renderApprovalRoute();

    populateReviewOfficerDropdown();

  }

  catch (error) {

    console.error(
      "Remove review step error:",
      error
    );


    showMessage(
      adminRouteMessage,
      error?.message ||
      "Review Officer could not be removed."
    );

  }

}

  /* =======================================================
     BACK
  ======================================================= */

  function handleBack() {

    if (
      adminState.currentLevel ===
      "USERS"
    ) {

      adminState.currentLevel =
        "STATIONS";


      adminState.selectedStation =
        null;


      adminUsersSection.style.display =
        "none";


      adminStationSection.style.display =
        "block";


      adminSearchToolbar.style.display =
        "flex";


      adminSearch.value =
        "";


      renderStations();


      return;

    }


    if (
      adminState.currentLevel ===
      "STATIONS"
    ) {

      showDivisionLevel();

    }

  }


  /* =======================================================
     EVENTS
  ======================================================= */

  adminSearch
    ?.addEventListener(
      "input",
      function () {

        if (
          adminState.currentLevel ===
          "DIVISIONS"
        ) {

          renderDivisions();

        }

        else if (
          adminState.currentLevel ===
          "STATIONS"
        ) {

          renderStations();

        }

      }
    );


  adminBackButton
    ?.addEventListener(
      "click",
      handleBack
    );


  adminAssignRoleButton
    ?.addEventListener(
      "click",
      assignRole
    );


  adminAddReviewOfficerButton
    ?.addEventListener(
      "click",
      addReviewOfficer
    );


  /* =======================================================
     INIT
  ======================================================= */

async function initialiseAdministration() {

  try {

    setAdminStatus(
      "● Checking Access"
    );


    await verifyAdministrationAccess();


    setAdminStatus(
      "● Loading"
    );


    await loadAdministrationData();


    setAdminStatus(
      adminState.isSystemAdmin
        ? "● System Administrator"
        : "● Officer Management Access"
    );


    showDivisionLevel();

  }

  catch (error) {

    console.error(
      "Administration error:",
      error
    );


    setAdminStatus(
      "● Access Denied",
      true
    );


    if (
      adminDivisionList
    ) {

      adminDivisionList.innerHTML = `

        <section class="stations-empty-state">

          <strong>
            Administration unavailable
          </strong>

          <p>
            ${escapeHtml(
              error?.message ||
              "Administration could not be loaded."
            )}
          </p>

        </section>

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
      initialiseAdministration,
      {
        once: true
      }
    );

  }

  else {

    initialiseAdministration();

  }


})();