/* MHN Sales — Board logic: columns, cards, drag & drop, totals, persistence */

const STAGES = [
  { id: "prospects", label: "Prospects" },
  { id: "interested", label: "Interested" },
  { id: "committed", label: "Committed" },
  { id: "paid", label: "Paid" },
  { id: "failed", label: "Failed" },
];

const FILTER_FIELDS = [
  { key: "owner", label: "Owner" },
  { key: "industry", label: "Industry" },
  { key: "tool", label: "Tool" },
];

const INCOMPLETE_FILTER = "__incomplete__";

const STORAGE_KEY = "mhn-sales-deals";
const DEFAULT_VALUE = 10000;
const MS_DAY = 86400000;
const PIPELINE_ROW_HEIGHT = 56;
const PIPELINE_BAR_HEIGHT = 36;
const PIPELINE_BAR_TOP = (PIPELINE_ROW_HEIGHT - PIPELINE_BAR_HEIGHT) / 2;
const TASKS_PIPELINE_ROW_HEIGHT = Math.round(PIPELINE_ROW_HEIGHT * 0.75); // 42
const TASKS_PIPELINE_BAR_HEIGHT = Math.round(PIPELINE_BAR_HEIGHT * 0.75); // 27
const TASKS_PIPELINE_BAR_TOP = (TASKS_PIPELINE_ROW_HEIGHT - TASKS_PIPELINE_BAR_HEIGHT) / 2;

let deals = [];
let currentUser = null; // { name: string }
let editingId = null;   // deal being edited in the modal (null = creating)
let draftDealId = null; // id reserved for a deal that does not exist yet, so note files can upload first
let modalReadOnly = false; // when true the modal shows a deal but blocks edits
let createStage = "prospects"; // stage a new deal is created into
let pendingCommitDeal = null; // deal awaiting implementation days before moving to Committed
let openFilterKey = null;
let activeTab = "board";
let modalNotes = [];
let modalMilestones = {};
let modalTasks = [];
let modalPanel = "details";
let syncingFromRemote = false;
let appStarted = false;
let showCompletedTasks = false;
const taskTypeFilters = new Set();
let newTaskType = "";
let tasksViewMode = "pipeline"; // "list" | "pipeline"
const tasksCalendarState = {
  monthStart: null,
  selectedDate: null,
};
const tasksPipelineState = {
  periodMonths: 1,
  selectedWeekStart: null,
};
const TASKS_PIPELINE_LOOKBACK_DAYS = 7;
const TASKS_PIPELINE_LABEL_MAX = 20;
/** Skip month names when only a leftover sliver is on-screen (avoids overlapping the next month). */
const TASKS_PIPELINE_MIN_MONTH_LABEL_DAYS = 10;
/** Keep Today on the left: a short lookback so last month peeks in, future fills the rest. */
const PIPELINE_LOOKBACK_DAYS = 14;
/** Extra months you can pan through past Today / into the future. */
const PIPELINE_SCROLL_PAST_MONTHS = 6;
const PIPELINE_SCROLL_FUTURE_MONTHS = 18;
const PIPELINE_SCROLL_MAX_PAST_MONTHS = 24;
const PIPELINE_SCROLL_MAX_FUTURE_MONTHS = 36;
/** Skip month names/revenue when only a leftover sliver is on-screen. */
const PIPELINE_MIN_MONTH_LABEL_DAYS = 10;
const TASKS_PIPELINE_COMPANY_TONES = ["sage", "lavender", "sky", "sand", "peach", "rose"];
const TASK_TYPES = [
  { id: "email", label: "Email" },
  { id: "call", label: "Call" },
  { id: "meet", label: "Meet" },
  { id: "ticket", label: "Ticket" },
];
const SVG_NS = "http://www.w3.org/2000/svg";

const pipelineState = {
  periodMonths: 1,
};

const filters = {
  owner: new Set(),
  industry: new Set(),
  tool: new Set(),
};

let searchQuery = "";
let searchRawValue = "";

const boardEl = document.getElementById("board");
const filtersEl = document.getElementById("filters");
const clearFiltersBtn = document.getElementById("clearFiltersBtn");
const pipelineFiltersEl = document.getElementById("pipelineFilters");
const pipelineClearFiltersBtn = document.getElementById("pipelineClearFiltersBtn");
const pipelinePeriodLength = document.getElementById("pipelinePeriodLength");
const pipelineChartEl = document.getElementById("pipelineChart");
const pipelineScrollEl = document.getElementById("pipelineScroll");
const pipelineAxisEl = document.getElementById("pipelineAxis");
const pipelineRowsEl = document.getElementById("pipelineRows");
const overlay = document.getElementById("modalOverlay");
const form = document.getElementById("dealForm");
const modalTitle = document.getElementById("modalTitle");
const modalTitleMeta = document.getElementById("modalTitleMeta");
const modalTitleCompany = document.getElementById("modalTitleCompany");
const modalTitleTool = document.getElementById("modalTitleTool");
const saveBtn = document.getElementById("saveBtn");
const deleteBtn = document.getElementById("dismissDealBtn");
const dismissOverlay = document.getElementById("dismissOverlay");
const dismissLead = document.getElementById("dismissLead");
const knowledgeDeleteOverlay = document.getElementById("knowledgeDeleteOverlay");
const knowledgeDeleteLead = document.getElementById("knowledgeDeleteLead");
let knowledgeDeleteId = "";
const historyListEl = document.getElementById("historyList");
const historySearchInput = document.getElementById("historySearchInput");
let historySearchQuery = "";

const pauseOverlay = document.getElementById("pauseOverlay");
const pauseTitle = document.getElementById("pauseTitle");
const pauseLead = document.getElementById("pauseLead");
const pauseConfirmBtn = document.getElementById("pauseConfirmBtn");
let pendingPauseDealId = null;
let pauseConfirmAction = "pause"; // "pause" | "unpause"
let showPausedProspectsOnly = false;
let showTouchedProspectsOnly = false;

const pendingDraftOverlay = document.getElementById("pendingDraftOverlay");
const pendingDraftTitle = document.getElementById("pendingDraftTitle");
const pendingDraftLead = document.getElementById("pendingDraftLead");
const pendingDraftConfirmBtn = document.getElementById("pendingDraftConfirmBtn");
let pendingDraftKind = null; // "note" | "task"
const deleteNoteOverlay = document.getElementById("deleteNoteOverlay");
const deleteTaskOverlay = document.getElementById("deleteTaskOverlay");
let pendingDeleteNoteId = null;
let pendingDeleteTaskId = null;

const commitOverlay = document.getElementById("commitOverlay");
const needsTouchOverlay = document.getElementById("needsTouchOverlay");
const needsTouchLead = document.getElementById("needsTouchLead");
const leaveCommitOverlay = document.getElementById("leaveCommitOverlay");
const leaveCommitTitle = document.getElementById("leaveCommitTitle");
const leaveCommitLead = document.getElementById("leaveCommitLead");
const leaveCommitConfirmBtn = document.getElementById("leaveCommitConfirmBtn");
let pendingLeaveCommit = null;
const commitForm = document.getElementById("commitForm");
const commitDealName = document.getElementById("commitDealName");
const implementationFields = document.getElementById("implementationFields");
const dealContractFileBtn = document.getElementById("dealContractFileBtn");
const dealContractFileInput = document.getElementById("dealContractFileInput");
const dealToolFileBtn = document.getElementById("dealToolFileBtn");
const dealToolFileInput = document.getElementById("dealToolFileInput");
const dealToolRowsEl = document.getElementById("dealToolRows");
const addDealToolBtn = document.getElementById("addDealToolBtn");
const dealToolsTotalEl = document.getElementById("dealToolsTotal");
const dealToolsLabelEl = document.getElementById("dealToolsLabel");
const dealToolsTotalValueEl = document.getElementById("dealToolsTotalValue");
const dealToolsTotalSupportEl = document.getElementById("dealToolsTotalSupport");
const dealToolsTotalSupportYearEl = document.getElementById("dealToolsTotalSupportYear");
const commitContractFileBtn = document.getElementById("commitContractFileBtn");
const commitContractFileInput = document.getElementById("commitContractFileInput");

/** Pending local File chosen in the deal/commit modals before upload. */
let modalContractFile = null;
let modalContractFilePath = "";
let modalContractFileName = "";
let modalToolFile = null;
let modalToolFilePath = "";
let modalToolFileName = "";
let modalToolRows = [];
let modalToolPickId = "";
let commitContractFile = null;
let commitContractFilePath = "";
let commitContractFileName = "";
const activityNotesEl = document.getElementById("activityNotes");
const activityNotesOnlyInput = document.getElementById("activityNotesOnly");
const activityAttachmentsOnlyInput = document.getElementById("activityAttachmentsOnly");
const newNoteInput = document.getElementById("newNoteInput");
const noteAttachBtn = document.getElementById("noteAttachBtn");
const noteWhenBtn = document.getElementById("noteWhenBtn");
const noteWhenPopover = document.getElementById("noteWhenPopover");
const noteWhenDate = document.getElementById("noteWhenDate");
const noteWhenHour = document.getElementById("noteWhenHour");
const noteWhenLabel = document.getElementById("noteWhenLabel");
const noteWhenChip = document.getElementById("noteWhenChip");
const noteWhenClearBtn = document.getElementById("noteWhenClearBtn");
const noteFileInput = document.getElementById("noteFileInput");
const notePendingFilesEl = document.getElementById("notePendingFiles");
const companyDetailsFields = document.getElementById("companyDetailsFields");
const companyBriefFields = document.getElementById("companyBriefFields");
const companyHistoryFields = document.getElementById("companyHistoryFields");
const dealBriefInput = document.getElementById("dealBriefInput");
const dealValueInput = document.getElementById("dealValueInput");
const dealMilestonesEl = document.getElementById("dealMilestones");
const modalPanelDetails = document.getElementById("modalPanelDetails");
const modalPanelDeal = document.getElementById("modalPanelDeal");
const modalPanelActivity = document.getElementById("modalPanelActivity");
const modalPanelTasks = document.getElementById("modalPanelTasks");
const dealTasksListEl = document.getElementById("dealTasksList");
const newTaskNameInput = document.getElementById("newTaskNameInput");
const newTaskDueInput = document.getElementById("newTaskDueInput");
const newTaskTimeInput = document.getElementById("newTaskTimeInput");
const newTaskTypePickerEl = document.getElementById("newTaskTypePicker");
const taskTypeFilterEl = document.getElementById("taskTypeFilter");
const tasksFiltersEl = document.getElementById("tasksFilters");
const tasksClearFiltersBtn = document.getElementById("tasksClearFiltersBtn");
const tasksListEl = document.getElementById("tasksList");
const tasksCalendarEl = document.getElementById("tasksCalendar");
const tasksListTitle = document.getElementById("tasksListTitle");
const tasksListLead = document.getElementById("tasksListLead");
const tasksShowCompletedBtn = document.getElementById("tasksShowCompletedBtn");
const tasksSearchInput = document.getElementById("tasksSearchInput");
const tasksSearchClearBtn = document.getElementById("tasksSearchClearBtn");
const tasksSearchBubble = document.getElementById("tasksSearchBubble");
const pipelineSearchInput = document.getElementById("pipelineSearchInput");
const pipelineSearchClearBtn = document.getElementById("pipelineSearchClearBtn");
const pipelineSearchBubble = document.getElementById("pipelineSearchBubble");
const dashboardFiltersEl = document.getElementById("dashboardFilters");
const dashboardClearFiltersBtn = document.getElementById("dashboardClearFiltersBtn");
const dashboardBodyEl = document.getElementById("dashboardBody");
const dashboardSearchInput = document.getElementById("dashboardSearchInput");
const dashboardSearchClearBtn = document.getElementById("dashboardSearchClearBtn");
const dashboardSearchBubble = document.getElementById("dashboardSearchBubble");
const searchSuggestionState = new Map();
const tasksListLayout = document.getElementById("tasksListLayout");
const tasksPipelineLayout = document.getElementById("tasksPipelineLayout");
const tasksPipelinePeriod = document.getElementById("tasksPipelinePeriod");
const tasksPipelinePeriodLength = document.getElementById("tasksPipelinePeriodLength");
const tasksPipelineScrollEl = document.getElementById("tasksPipelineScroll");
const tasksPipelineAxisEl = document.getElementById("tasksPipelineAxis");
const tasksPipelineRowsEl = document.getElementById("tasksPipelineRows");
const modalEl = overlay.querySelector(".modal");
const cancelBtn = document.getElementById("cancelBtn");
const activityComposer = modalPanelActivity.querySelector(".activity-composer");
const dealTasksComposer = modalPanelTasks.querySelector(".deal-tasks-composer");
const fieldSuggestionState = new Map();

const fmtEuro = new Intl.NumberFormat("de-DE", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});

function parseSupportMonthly(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function annualSupportValue(deal) {
  return parseSupportMonthly(deal?.supportMonthly) * 12;
}

/* ------------------------------ Auth / session ----------------- */

const loginScreen = document.getElementById("loginScreen");
const loginForm = document.getElementById("loginForm");
const signupForm = document.getElementById("signupForm");
const loginEmailInput = document.getElementById("loginEmailInput");
const loginPasswordInput = document.getElementById("loginPasswordInput");
const signupNameInput = document.getElementById("signupNameInput");
const signupEmailInput = document.getElementById("signupEmailInput");
const signupPasswordInput = document.getElementById("signupPasswordInput");
const signupConfirmInput = document.getElementById("signupConfirmInput");
const loginLead = document.getElementById("loginLead");
const loginAuthError = document.getElementById("loginAuthError");
const signupAuthError = document.getElementById("signupAuthError");
const signupAuthSuccess = document.getElementById("signupAuthSuccess");
const loginSubmitBtn = document.getElementById("loginSubmitBtn");
const appShell = document.getElementById("appShell");
const userChip = document.getElementById("userChip");
const userChipName = document.getElementById("userChipName");
const logoutBtn = document.getElementById("logoutBtn");
const editNameBtn = document.getElementById("editNameBtn");
const editNameMenuBtn = document.getElementById("editNameMenuBtn");
const nameOverlay = document.getElementById("nameOverlay");
const nameForm = document.getElementById("nameForm");
const nameInput = document.getElementById("nameInput");
const nameTitle = document.getElementById("nameTitle");
const nameLead = document.getElementById("nameLead");
const nameCloseBtn = document.getElementById("nameCloseBtn");
const nameCancelBtn = document.getElementById("nameCancelBtn");
const nameSaveBtn = document.getElementById("nameSaveBtn");
const nameAuthError = document.getElementById("nameAuthError");
let namePromptRequired = false;
let nameBusy = false;

let authMode = "login"; // login only — self-signup is disabled
let authBusy = false;

function getCurrentUserName() {
  return currentUser?.name || "";
}

function formatActorStamp(name) {
  const trimmed = String(name || "").trim();
  return trimmed ? ` by ${trimmed}` : "";
}

function stampCurrentUser(fallback = "") {
  return getCurrentUserName().trim() || String(fallback || "").trim();
}

function setAuthMessage({ error = "", success = "" } = {}) {
  loginAuthError.classList.remove("is-info");
  loginAuthError.textContent = error;
  loginAuthError.hidden = !error || authMode !== "login";
  signupAuthError.textContent = error;
  signupAuthError.hidden = !error || authMode !== "signup";
  signupAuthSuccess.textContent = success;
  signupAuthSuccess.hidden = !success;
}

function setAuthBusy(busy) {
  authBusy = busy;
  loginSubmitBtn.disabled = busy;
  loginSubmitBtn.textContent = busy ? "Logging in…" : "Log in";
}

function setAuthMode() {
  authMode = "login";

  loginForm.hidden = false;
  signupForm.hidden = true;

  for (const el of loginForm.elements) el.disabled = false;
  for (const el of signupForm.elements) el.disabled = true;

  loginLead.textContent = "Log in with the email and password provided for your account.";

  setAuthMessage();
  setAuthBusy(false);

  requestAnimationFrame(() => {
    loginEmailInput.focus();
  });
}

function showLoginScreen() {
  document.body.classList.add("is-logged-out");
  appShell.hidden = true;
  loginScreen.hidden = false;
  userChip.hidden = true;
  setAuthBusy(false);
  setAuthMode(authMode);
}

function showAppShell() {
  document.body.classList.remove("is-logged-out");
  loginScreen.hidden = true;
  appShell.hidden = false;
  updateUserChip();
}

function updateUserChip() {
  const name = getCurrentUserName();
  const navUserName = document.getElementById("navUserName");
  if (!name) {
    userChip.hidden = true;
    if (navUserName) {
      navUserName.hidden = true;
      navUserName.textContent = "";
      navUserName.removeAttribute("title");
    }
    return;
  }
  const title = currentUser?.email ? `${name} (${currentUser.email})` : name;
  userChipName.textContent = name;
  userChipName.title = title;
  userChip.hidden = false;
  if (navUserName) {
    navUserName.textContent = name;
    navUserName.title = title;
    navUserName.hidden = false;
  }
}

function applyAuthUser(user) {
  currentUser = user
    ? {
        id: user.id,
        email: user.email || "",
        name: user.name || "",
        needsName: Boolean(user.needsName),
      }
    : null;
  if (currentUser) {
    showAppShell();
  } else {
    namePromptRequired = false;
    if (nameOverlay) nameOverlay.hidden = true;
    showLoginScreen();
  }
}

function setNameMessage(error = "") {
  if (!nameAuthError) return;
  nameAuthError.textContent = error;
  nameAuthError.hidden = !error;
}

function openNameModal({ required = false } = {}) {
  if (!nameOverlay || !nameForm) return;
  namePromptRequired = required;
  setNameMessage();
  nameTitle.textContent = required ? "What’s your name?" : "Edit name";
  nameLead.textContent = required
    ? "This name appears on the board and is used as Owner on deals you create."
    : "This name appears on the board and is used as Owner on deals you create.";
  nameInput.value = currentUser?.needsName ? "" : (currentUser?.name || "");
  nameCloseBtn.hidden = required;
  nameCancelBtn.hidden = required;
  nameOverlay.hidden = false;
  requestAnimationFrame(() => nameInput.focus());
}

function closeNameModal() {
  if (namePromptRequired) return;
  if (nameOverlay) nameOverlay.hidden = true;
  setNameMessage();
  nameBusy = false;
}

function maybePromptProfileName() {
  if (currentUser?.needsName) openNameModal({ required: true });
}

async function handleNameSubmit(e) {
  e.preventDefault();
  if (nameBusy) return;
  const auth = window.MHN_AUTH;
  if (!auth?.updateProfileName) {
    setNameMessage("Could not save your name. Try again.");
    return;
  }

  const nextName = toTitleCase(nameInput.value);
  if (!nextName) {
    setNameMessage("Please enter your name.");
    nameInput.focus();
    return;
  }

  nameBusy = true;
  nameSaveBtn.disabled = true;
  nameSaveBtn.textContent = "Saving…";
  setNameMessage();

  try {
    const previousName = currentUser?.name || "";
    const result = await auth.updateProfileName(nextName);
    if (!result.ok) {
      setNameMessage(result.error || "Could not save your name.");
      return;
    }
    applyAuthUser(result.user);
    if (form?.elements?.owner && form.elements.owner.value === previousName) {
      form.elements.owner.value = result.user?.name || nextName;
    }
    namePromptRequired = false;
    nameOverlay.hidden = true;
  } catch (err) {
    console.error(err);
    setNameMessage("Could not save your name. Try again.");
  } finally {
    nameBusy = false;
    nameSaveBtn.disabled = false;
    nameSaveBtn.textContent = "Save name";
  }
}

/** Ask Chromium/Safari (where supported) to save credentials after SPA auth. */
async function offerSavePassword(email, password, name = "") {
  try {
    if (!window.PasswordCredential || !navigator.credentials?.store) return;
    const cred = new PasswordCredential({
      id: String(email || "").trim(),
      password: String(password || ""),
      name: String(name || "").trim() || undefined,
    });
    await navigator.credentials.store(cred);
  } catch (err) {
    // Browser may decline; form autocomplete hints still handle most cases.
    console.debug("Password save offer skipped:", err);
  }
}

async function handleLoginSubmit(e) {
  e.preventDefault();
  if (authBusy) return;

  const auth = window.MHN_AUTH;
  if (!auth?.isConfigured?.()) {
    setAuthMessage({
      error: "Supabase is not configured. Add your project URL and anon key in config.js.",
    });
    return;
  }

  const email = loginEmailInput.value;
  const password = loginPasswordInput.value;
  setAuthMessage();
  setAuthBusy(true);

  try {
    const result = await auth.signIn({ email, password });
    if (!result.ok) {
      setAuthMessage({ error: result.error || "Authentication failed." });
      return;
    }

    await offerSavePassword(email, password, result.user?.name);
    applyAuthUser(result.user);
    await startApp();
    maybePromptProfileName();
  } catch (err) {
    console.error(err);
    setAuthMessage({ error: "Something went wrong. Please try again." });
  } finally {
    setAuthBusy(false);
  }
}

async function handleSignupSubmit(e) {
  e.preventDefault();
}

async function logout() {
  const auth = window.MHN_AUTH;
  setAuthBusy(true);
  try {
    if (auth?.signOut) {
      const result = await auth.signOut();
      if (!result.ok) {
        setAuthMessage({ error: result.error || "Could not log out." });
        showLoginScreen();
        return;
      }
    }
  } catch (err) {
    console.error(err);
  } finally {
    applyAuthUser(null);
    loginPasswordInput.value = "";
    signupPasswordInput.value = "";
    signupConfirmInput.value = "";
    loginAuthError.classList.remove("is-info");
    setAuthBusy(false);
    setAuthMessage();
  }
}

/* ------------------------------ Storage ------------------------ */

function loadDeals() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
  } catch {
    return [];
  }
}

function syncErrorDetail(err) {
  const detail =
    err?.message ||
    err?.error_description ||
    err?.details ||
    (typeof err === "string" ? err : "");
  return detail ? `: ${String(detail).slice(0, 160)}` : "";
}

function applySaveResult(result) {
  if (result?.rehydrated && result?.deals && Array.isArray(result.deals)) {
    deals = result.deals;
  } else {
    const updates = [
      ...(Array.isArray(result?.written) ? result.written : []),
      ...(Array.isArray(result?.conflicts) ? result.conflicts : []),
    ];
    if (updates.length) {
      const byId = new Map(updates.filter((d) => d?.id).map((d) => [d.id, d]));
      deals = deals.map((d) => (byId.has(d.id) ? byId.get(d.id) : d));
      for (const deal of byId.values()) {
        if (!deals.some((d) => d.id === deal.id)) deals.push(deal);
      }
    } else if (result?.deals && Array.isArray(result.deals)) {
      deals = result.deals;
    }
  }
  if (result?.writeBlocked) {
    if (result.reason === "not-hydrated") {
      showSyncStatus(
        "Offline — pending sync. Changes are local until cloud reconnects.",
        true,
        true
      );
    }
    // origin-blocked: cloud-readonly banner already explains this
    return;
  }
  if (result?.conflict) {
    const n = Array.isArray(result.conflicts) ? result.conflicts.length : 0;
    const editingConflict =
      editingId &&
      Array.isArray(result.conflicts) &&
      result.conflicts.some((d) => d.id === editingId);
    const label = editingConflict
      ? "This deal changed elsewhere. Your form is kept — save again to apply your edits on the latest version."
      : n === 1
        ? "Conflict — that deal changed elsewhere. Loaded the latest version."
        : `Conflict — ${n || "some"} deals changed elsewhere. Loaded the latest versions.`;
    showSyncStatus(label, true, true);
    render();
    return;
  }
  if (result?.wroteToCloud) {
    // Quiet on routine saves; only celebrate reconnect / pending flush.
    if (result.rehydrated) {
      showSyncStatus("Reconnected — saved to cloud");
    }
  }
}

let saveQueue = Promise.resolve();
const saveQueuedIds = new Set();
let saveInFlight = false;

function queueDealIds(affectedDealIds) {
  if (typeof affectedDealIds === "string" && affectedDealIds) {
    saveQueuedIds.add(affectedDealIds);
  } else if (Array.isArray(affectedDealIds)) {
    for (const id of affectedDealIds) {
      if (id) saveQueuedIds.add(id);
    }
  }
}

async function flushQueuedSaves() {
  const api = window.MHN_DB;
  while (saveQueuedIds.size) {
    const ids = [...saveQueuedIds];
    saveQueuedIds.clear();
    const toWrite = deals.filter((d) => ids.includes(d.id));
    saveInFlight = true;
    try {
      if (api?.upsertDealsAsync) {
        const result = await api.upsertDealsAsync(toWrite, deals);
        applySaveResult(result);
      } else {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(deals));
      }
    } catch (err) {
      console.error(err);
      showSyncStatus(
        `Could not sync to cloud — changes kept locally${syncErrorDetail(err)}`,
        true,
        true
      );
    } finally {
      saveInFlight = false;
    }
  }
  if (pendingRemoteRefresh) {
    pendingRemoteRefresh = false;
    await refreshDealsFromRemote();
  }
}

/**
 * Persist local cache and upsert only the affected deal row(s).
 * Saves are serialized so two rapid edits cannot send the same version.
 * @param {string|string[]|null} affectedDealIds changed deal id(s); omit only for local-only cache write
 */
function saveDeals(affectedDealIds) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(deals));
  } catch {
    /* ignore quota / private mode */
  }
  // Ignore our own realtime echo while a write is in flight.
  suppressRemoteRefreshUntil = Date.now() + 400;
  queueDealIds(affectedDealIds);
  saveQueue = saveQueue.then(flushQueuedSaves).catch((err) => {
    console.error(err);
  });
}

function showSyncStatus(message, isError = false, sticky = false) {
  let el = document.getElementById("syncStatus");
  if (!el) {
    el = document.createElement("div");
    el.id = "syncStatus";
    el.className = "sync-status";
    document.body.appendChild(el);
  }
  el.textContent = message;
  el.classList.toggle("is-error", isError);
  el.classList.toggle("is-info", !isError && sticky);
  el.hidden = false;
  clearTimeout(showSyncStatus._timer);
  if (!sticky) {
    showSyncStatus._timer = setTimeout(() => {
      el.hidden = true;
    }, isError ? 5000 : 2500);
  }
}

function showCloudReadOnlyBanner() {
  if (document.getElementById("cloudReadOnlyBanner")) return;
  const banner = document.createElement("div");
  banner.id = "cloudReadOnlyBanner";
  banner.className = "cloud-readonly-banner";
  banner.innerHTML =
    "<strong>Local / preview mode</strong> — cloud data is read-only here. " +
    "Use the <a href=\"https://macadosis.github.io/MHN_Hub/\" target=\"_blank\" rel=\"noopener\">GitHub Pages app</a> " +
    "to create or edit live deals.";
  const topbar = document.querySelector(".topbar");
  if (topbar) topbar.insertAdjacentElement("afterend", banner);
  else document.body.prepend(banner);
}

let lastRenderedSignature = null;
let pendingRemoteRefresh = false;
let suppressRemoteRefreshUntil = 0;
let pendingRemoteRefreshTimer = 0;

function schedulePendingRemoteRefresh() {
  clearTimeout(pendingRemoteRefreshTimer);
  const wait = Math.max(0, suppressRemoteRefreshUntil - Date.now()) + 30;
  pendingRemoteRefreshTimer = setTimeout(() => {
    if (!pendingRemoteRefresh || saveInFlight || saveQueuedIds.size || dragState) return;
    pendingRemoteRefresh = false;
    refreshDealsFromRemote();
  }, wait);
}

function showLoadSyncStatus(api) {
  if (!api?.isRemote) return;
  if (!api.cloudWriteAllowedByOrigin) {
    showSyncStatus("Cloud read-only — local edits won’t upload", false, true);
    return;
  }
  const meta = api.lastLoadMeta || {};
  if (!api.cloudHydrated || meta.source === "local-fallback") {
    showSyncStatus(
      "Cloud unavailable — using local data. Edits won’t upload until reconnect.",
      true,
      true
    );
    return;
  }
  if (meta.source === "local-pending" || api.hasPendingSync || meta.flushError) {
    showSyncStatus(
      "Pending sync — local changes could not be uploaded. Kept locally.",
      true,
      true
    );
    return;
  }
  if (meta.source === "local-pending-conflict") {
    showSyncStatus(
      "Conflict while syncing — some deals were reloaded from the cloud.",
      true,
      true
    );
    return;
  }
  if (meta.source === "local-pending-synced") {
    showSyncStatus("Pending local changes uploaded to Supabase");
    return;
  }
  showSyncStatus("Synced with Supabase");
}

async function refreshDealsFromRemote() {
  const api = window.MHN_DB;
  if (!api?.isRemote || !api.loadDealsAsync) return;
  if (saveInFlight || saveQueuedIds.size) {
    pendingRemoteRefresh = true;
    return;
  }
  if (Date.now() < suppressRemoteRefreshUntil) {
    pendingRemoteRefresh = true;
    schedulePendingRemoteRefresh();
    return;
  }
  // Never rebuild the board mid-drag; queue the update until the drag ends.
  if (dragState) {
    pendingRemoteRefresh = true;
    return;
  }
  try {
    syncingFromRemote = true;
    const incoming = await api.loadDealsAsync();
    const editingOpen = Boolean(editingId && overlay && !overlay.hidden);
    if (editingOpen) {
      const before = deals.find((d) => d.id === editingId);
      const after = incoming.find((d) => d.id === editingId);
      const beforeVer = Number(before?.version) || 0;
      const afterVer = Number(after?.version) || 0;
      if (before && after && afterVer !== beforeVer) {
        showSyncStatus(
          "This deal changed elsewhere. Your form is kept — save to apply your edits on the latest version, or close without saving to take theirs.",
          true,
          true
        );
      } else if (before && !after) {
        showSyncStatus(
          "This deal was removed or changed elsewhere while you were editing.",
          true,
          true
        );
      }
    }
    deals = incoming;
    migrateDeals({ persist: Boolean(api.cloudWriteEnabled) });
    const meta = api.lastLoadMeta || {};
    if (meta.source === "local-pending" || meta.flushError || api.hasPendingSync) {
      showSyncStatus(
        "Pending sync — local changes could not be uploaded. Kept locally.",
        true,
        true
      );
    }
    // Skip the (destructive) re-render when nothing actually changed, so a
    // hovered card isn't torn down and rebuilt by realtime echo events.
    const signature = JSON.stringify(deals);
    if (signature !== lastRenderedSignature) {
      lastRenderedSignature = signature;
      render();
    }
  } catch (err) {
    console.error(err);
  } finally {
    syncingFromRemote = false;
  }
}

const DEAL_CREATION_NOTE_TEXT = "Deal card created";
const TASK_COMPLETED_NOTE_KIND = "task-completed";
const BRIEF_NOTE_KIND = "brief";
const VALUE_NOTE_KIND = "value-propositions";
const MILESTONE_NOTE_KIND = "milestones";
const TOOL_FILE_NOTE_KIND = "tool-file";
const DEAL_TOOLS_NOTE_KIND = "deal-tools";
const DEAL_MILESTONES = [
  { id: "quoted", label: "Quoted" },
  { id: "contractSigned", label: "Contract signed" },
  { id: "proformaPaid", label: "Proforma paid" },
  { id: "invoicePaid", label: "Invoice paid" },
];
const CARD_PROGRESS_STEPS = 4;
const PROGRESS_STAGES = new Set(["interested", "committed", "paid", "failed"]);
const STAGE_PLACEMENT_NOTE_KIND = "stage";
const PAUSED_NOTE_KIND = "paused";
const UNPAUSED_NOTE_KIND = "unpaused";
const ACTIVITY_NOTES_ONLY_KEY = "mhn-activity-notes-only";
const ACTIVITY_ATTACHMENTS_ONLY_KEY = "mhn-activity-attachments-only";
const ACTIVITY_NOTE_FOLD_ROWS = 12;
const NOTE_FILE_MAX_COUNT = 10;

let activityNotesOnly = false;
let activityAttachmentsOnly = false;
/** Files chosen in the composer, waiting for Add note. */
let pendingNoteFiles = [];
let noteFileUploadBusy = false;
const expandedActivityNoteIds = new Set();
const noteFileUrlCache = new Map();
try {
  activityNotesOnly = localStorage.getItem(ACTIVITY_NOTES_ONLY_KEY) === "1";
  activityAttachmentsOnly = localStorage.getItem(ACTIVITY_ATTACHMENTS_ONLY_KEY) === "1";
} catch {
  /* preference is optional */
}

function makeDealCreationNote(timestamp, createdBy) {
  const by = String(createdBy || getCurrentUserName() || "").trim();
  return {
    id: crypto.randomUUID(),
    text: DEAL_CREATION_NOTE_TEXT,
    createdAt: timestamp,
    updatedAt: timestamp,
    createdBy: by,
    updatedBy: by,
  };
}

function isDealCreationNote(note) {
  return (note?.text || "").trim() === DEAL_CREATION_NOTE_TEXT;
}

function makeTaskCompletedNote(task, timestamp = Date.now()) {
  const name = (task?.text || "").trim() || "Untitled task";
  const by = stampCurrentUser();
  return {
    id: crypto.randomUUID(),
    kind: TASK_COMPLETED_NOTE_KIND,
    text: `Completed task: ${name}`,
    createdAt: timestamp,
    updatedAt: timestamp,
    createdBy: by,
    updatedBy: by,
  };
}

function isTaskCompletedNote(note) {
  return note?.kind === TASK_COMPLETED_NOTE_KIND
    || /^\s*Completed task:/i.test(note?.text || "");
}

function appendTaskCompletedNote(notes, task, timestamp = Date.now()) {
  if (!Array.isArray(notes)) return null;
  const note = makeTaskCompletedNote(task, timestamp);
  notes.push(note);
  return note;
}

function stageLabel(stageId) {
  return STAGES.find((stage) => stage.id === stageId)?.label || stageId || "";
}

function makeStagePlacementNote(stageId, timestamp = Date.now(), createdBy = "") {
  const by = String(createdBy || getCurrentUserName() || "").trim();
  return {
    id: crypto.randomUUID(),
    kind: STAGE_PLACEMENT_NOTE_KIND,
    stage: stageId,
    text: `Placed in ${stageLabel(stageId)}`,
    createdAt: timestamp,
    updatedAt: timestamp,
    createdBy: by,
    updatedBy: by,
  };
}

function makePauseActivityNote(paused, timestamp = Date.now(), createdBy = "") {
  const by = String(createdBy || getCurrentUserName() || "").trim();
  return {
    id: crypto.randomUUID(),
    kind: paused ? PAUSED_NOTE_KIND : UNPAUSED_NOTE_KIND,
    text: paused ? "Paused" : "Unpaused",
    createdAt: timestamp,
    updatedAt: timestamp,
    createdBy: by,
    updatedBy: by,
  };
}

function isStagePlacementNote(note) {
  return note?.kind === STAGE_PLACEMENT_NOTE_KIND;
}

function isPauseActivityNote(note) {
  return note?.kind === PAUSED_NOTE_KIND || note?.kind === UNPAUSED_NOTE_KIND;
}

function isBriefNote(note) {
  return note?.kind === BRIEF_NOTE_KIND;
}

function isValueNote(note) {
  return note?.kind === VALUE_NOTE_KIND;
}

function isMilestoneNote(note) {
  return note?.kind === MILESTONE_NOTE_KIND;
}

function isToolFileNote(note) {
  return note?.kind === TOOL_FILE_NOTE_KIND;
}

function isDealToolsNote(note) {
  return note?.kind === DEAL_TOOLS_NOTE_KIND;
}

function normalizeToolRow(row = {}) {
  return {
    id: row.id || crypto.randomUUID(),
    name: String(row.name || "").trim(),
    value: Number(row.value) > 0 ? Number(row.value) : 0,
    supportMonthly: Number(row.supportMonthly) > 0 ? Number(row.supportMonthly) : 0,
    filePath: String(row.filePath || ""),
    fileName: String(row.fileName || ""),
    pendingFile: row.pendingFile || null,
  };
}

function toolsFromDeal(deal) {
  const note = (deal?.notes || []).find(isDealToolsNote);
  if (note?.text) {
    try {
      const parsed = JSON.parse(note.text);
      if (Array.isArray(parsed) && parsed.length) return parsed.map((row) => normalizeToolRow(row));
    } catch {
      /* Older deals only have the single tool fields. */
    }
  }
  const file = toolFileFromNotes(deal?.notes);
  const name = String(deal?.tool || "").trim();
  const value = Number(deal?.value) || 0;
  const supportMonthly = Number(deal?.supportMonthly) || 0;
  if (!name && !value && !supportMonthly && !file.path && !file.fileName) return [];
  return [
    normalizeToolRow({
      name,
      value,
      supportMonthly,
      filePath: file.path,
      fileName: file.fileName,
    }),
  ];
}

function dealToolNames(deal) {
  const names = toolsFromDeal(deal)
    .map((row) => row.name)
    .filter(Boolean);
  if (names.length) return names;
  const fallback = String(deal?.tool || "").trim();
  return fallback ? [fallback] : [];
}

function dealToolLabel(deal) {
  return dealToolNames(deal).join(" · ");
}

function toolFileFromNotes(notes) {
  const note = (notes || []).find(isToolFileNote);
  if (!note?.text) return { path: "", fileName: "" };
  try {
    const data = JSON.parse(note.text);
    return {
      path: String(data?.path || ""),
      fileName: String(data?.fileName || ""),
    };
  } catch {
    return { path: "", fileName: "" };
  }
}

function syncDealToolsNote(rows) {
  const existing = modalNotes.find(isDealToolsNote);
  const payload = rows.map((row) => ({
    name: row.name || "",
    value: Number(row.value) || 0,
    supportMonthly: Number(row.supportMonthly) || 0,
    filePath: row.filePath || "",
    fileName: row.fileName || "",
  }));
  if (!payload.length) {
    if (existing) modalNotes = modalNotes.filter((note) => note !== existing);
    return;
  }
  const text = JSON.stringify(payload);
  if (existing) {
    if (existing.text !== text) {
      existing.text = text;
      existing.updatedAt = Date.now();
      existing.updatedBy = stampCurrentUser(existing.createdBy);
    }
    return;
  }
  modalNotes.push({
    id: crypto.randomUUID(),
    kind: DEAL_TOOLS_NOTE_KIND,
    text,
    createdAt: Date.now(),
    updatedAt: null,
    createdBy: stampCurrentUser(),
    updatedBy: "",
  });
}

function parseDealAmount(raw) {
  const text = String(raw || "")
    .trim()
    .replace(/\s/g, "")
    .replace(",", ".");
  if (!text) return 0;
  const amount = Number(text);
  return Number.isFinite(amount) ? amount : NaN;
}

function formatDealAmount(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0) return "";
  return new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(amount);
}

function placeDealAmountCaretAtEnd(input) {
  if (!input || input.readOnly) return;
  const end = input.value.length;
  input.setSelectionRange(end, end);
}

function collectDealToolRowsFromDom() {
  if (!dealToolRowsEl) return;
  for (const rowEl of dealToolRowsEl.querySelectorAll(".deal-tool-row")) {
    const row = modalToolRows.find((item) => item.id === rowEl.dataset.toolId);
    if (!row) continue;
    row.name = rowEl.querySelector("[data-tool-name]")?.value || "";
    const value = parseDealAmount(rowEl.querySelector("[data-tool-value]")?.value);
    const support = parseDealAmount(rowEl.querySelector("[data-tool-support]")?.value);
    row.value = Number.isFinite(value) && value > 0 ? value : 0;
    row.supportMonthly = Number.isFinite(support) && support > 0 ? support : 0;
  }
}

function dealToolTotals() {
  return modalToolRows.reduce(
    (totals, row) => {
      totals.value += Number(row.value) || 0;
      totals.supportMonthly += Number(row.supportMonthly) || 0;
      return totals;
    },
    { value: 0, supportMonthly: 0 }
  );
}

function updateDealToolsTotal() {
  collectDealToolRowsFromDom();
  if (dealToolsLabelEl) {
    dealToolsLabelEl.textContent = `Tools (${modalToolRows.length})`;
  }
  if (!dealToolsTotalEl) return;
  const totals = dealToolTotals();
  dealToolsTotalEl.hidden = false;
  if (dealToolsTotalValueEl) {
    dealToolsTotalValueEl.textContent = formatDealAmount(totals.value) || "0";
  }
  if (dealToolsTotalSupportEl) {
    const yearly = (Number(totals.supportMonthly) || 0) * 12;
    dealToolsTotalSupportEl.textContent = formatDealAmount(yearly) || "0";
  }
  if (dealToolsTotalSupportYearEl) {
    dealToolsTotalSupportYearEl.textContent = "ARR";
  }
}

function toolFileButtonMarkup() {
  return `
    <svg class="field-file-icon-empty" width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>
    </svg>
    <svg class="field-file-icon-attached" width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>
      <path d="M14 3v5h5" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>
      <path d="M9 13h6M9 17h4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>
    </svg>
  `;
}

function renderDealToolRows() {
  if (!dealToolRowsEl) return;
  collectDealToolRowsFromDom();
  dealToolRowsEl.innerHTML = "";
  modalToolRows.forEach((row) => {
    const rowEl = document.createElement("div");
    rowEl.className = "deal-tool-row";
    rowEl.dataset.toolId = row.id;

    const combo = document.createElement("div");
    combo.className = "combobox input-with-action";

    const nameInput = document.createElement("input");
    nameInput.type = "text";
    nameInput.dataset.toolName = "";
    nameInput.value = row.name || "";
    nameInput.placeholder = "Product / service";
    nameInput.autocomplete = "off";
    nameInput.setAttribute("role", "combobox");
    nameInput.setAttribute("aria-autocomplete", "list");
    nameInput.setAttribute("aria-expanded", "false");
    nameInput.setAttribute("aria-controls", "toolSuggestions");
    nameInput.readOnly = modalReadOnly;
    nameInput.title = row.name || "";
    nameInput.addEventListener("input", () => {
      nameInput.title = nameInput.value.trim();
    });

    const fileBtn = document.createElement("button");
    fileBtn.type = "button";
    fileBtn.className = "field-file-btn";
    fileBtn.dataset.toolFile = row.id;
    fileBtn.innerHTML = toolFileButtonMarkup();
    syncAttachedFileButton(fileBtn, {
      fileName: row.fileName,
      path: row.filePath,
      pendingFile: row.pendingFile,
      emptyLabel: "Upload document",
      emptyTitle: "Upload document (PDF or Word)",
      openNoun: "document",
    });

    combo.append(nameInput, fileBtn);

    let removeBtn = null;
    if (!modalReadOnly && modalToolRows.length > 1) {
      removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "deal-tool-remove";
      removeBtn.dataset.toolRemove = row.id;
      removeBtn.setAttribute("aria-label", "Remove tool");
      removeBtn.title = "Remove tool";
      const icon = createSvgEl("svg", {
        width: "16.8",
        height: "16.8",
        viewBox: "0 0 16 16",
        fill: "none",
        "aria-hidden": "true",
      });
      const stroke = {
        fill: "none",
        stroke: "currentColor",
        "stroke-width": "1",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
      };
      icon.append(
        createSvgEl("path", { ...stroke, d: "M3.2 4.4h9.6" }),
        createSvgEl("path", { ...stroke, d: "M6.4 4.4V3.3a.7.7 0 0 1 .7-.7h1.8a.7.7 0 0 1 .7.7v1.1" }),
        createSvgEl("path", { ...stroke, d: "M4.4 4.4l.55 8.1a.9.9 0 0 0 .9.8h4.3a.9.9 0 0 0 .9-.8l.55-8.1" }),
        createSvgEl("path", { ...stroke, d: "M6.7 7v3.4M9.3 7v3.4" })
      );
      removeBtn.appendChild(icon);
    }

    const valueInput = document.createElement("input");
    valueInput.type = "text";
    valueInput.inputMode = "decimal";
    valueInput.dataset.toolValue = "";
    valueInput.required = true;
    valueInput.readOnly = modalReadOnly;
    valueInput.placeholder = "0";
    valueInput.setAttribute("aria-label", "Deal (€)");
    valueInput.value = formatDealAmount(row.value);
    valueInput.addEventListener("focus", () => {
      if (modalReadOnly) return;
      const amount = parseDealAmount(valueInput.value);
      if (valueInput.value !== "" && amount !== 0) {
        valueInput.value = Number.isFinite(amount) ? String(amount) : valueInput.value;
      } else {
        valueInput.value = "";
      }
      placeDealAmountCaretAtEnd(valueInput);
      requestAnimationFrame(() => placeDealAmountCaretAtEnd(valueInput));
    });
    valueInput.addEventListener("mouseup", () => {
      placeDealAmountCaretAtEnd(valueInput);
    });
    valueInput.addEventListener("input", () => {
      valueInput.setCustomValidity("");
      placeDealAmountCaretAtEnd(valueInput);
    });
    valueInput.addEventListener("blur", () => {
      const amount = parseDealAmount(valueInput.value);
      valueInput.value = formatDealAmount(amount);
      valueInput.setCustomValidity("");
    });

    const supportInput = document.createElement("input");
    supportInput.type = "text";
    supportInput.inputMode = "decimal";
    supportInput.placeholder = "Optional";
    supportInput.dataset.toolSupport = "";
    supportInput.readOnly = modalReadOnly;
    supportInput.setAttribute("aria-label", "Support (€)");
    supportInput.value = formatDealAmount(row.supportMonthly);
    supportInput.addEventListener("focus", () => {
      if (modalReadOnly) return;
      const amount = parseDealAmount(supportInput.value);
      if (Number.isFinite(amount) && amount > 0) supportInput.value = String(amount);
      placeDealAmountCaretAtEnd(supportInput);
      requestAnimationFrame(() => placeDealAmountCaretAtEnd(supportInput));
    });
    supportInput.addEventListener("mouseup", () => {
      placeDealAmountCaretAtEnd(supportInput);
    });
    supportInput.addEventListener("input", () => {
      placeDealAmountCaretAtEnd(supportInput);
    });
    supportInput.addEventListener("blur", () => {
      supportInput.value = formatDealAmount(parseDealAmount(supportInput.value));
    });

    rowEl.append(combo, valueInput, supportInput);
    if (removeBtn) {
      rowEl.appendChild(removeBtn);
    } else {
      const spacer = document.createElement("span");
      spacer.setAttribute("aria-hidden", "true");
      rowEl.appendChild(spacer);
    }
    dealToolRowsEl.appendChild(rowEl);
  });

  if (addDealToolBtn) addDealToolBtn.hidden = modalReadOnly;
  updateDealToolsTotal();
}

function loadDealToolRows(deal) {
  const rows = toolsFromDeal(deal);
  modalToolRows = rows.length ? rows : [normalizeToolRow({ value: deal ? 0 : DEFAULT_VALUE })];
  if (dealToolFileInput) dealToolFileInput.value = "";
  modalToolPickId = "";
  renderDealToolRows();
}

function syncToolFileNote(path, fileName) {
  const existing = modalNotes.find(isToolFileNote);
  if (!path && !fileName) {
    if (existing) modalNotes = modalNotes.filter((note) => note !== existing);
    return;
  }
  const text = JSON.stringify({ path: path || "", fileName: fileName || "" });
  if (existing) {
    if (existing.text !== text) {
      existing.text = text;
      existing.updatedAt = Date.now();
      existing.updatedBy = stampCurrentUser(existing.createdBy);
    }
    return;
  }
  modalNotes.push({
    id: crypto.randomUUID(),
    kind: TOOL_FILE_NOTE_KIND,
    text,
    createdAt: Date.now(),
    updatedAt: null,
    createdBy: stampCurrentUser(),
    updatedBy: "",
  });
}

function emptyMilestones() {
  return Object.fromEntries(DEAL_MILESTONES.map((milestone) => [milestone.id, false]));
}

function milestonesFromNotes(notes) {
  const flags = emptyMilestones();
  const note = (notes || []).find(isMilestoneNote);
  if (!note?.text) return flags;
  try {
    const data = JSON.parse(note.text);
    for (const milestone of DEAL_MILESTONES) flags[milestone.id] = Boolean(data?.[milestone.id]);
  } catch {
    /* keep every stage off if the stored value is unreadable */
  }
  return flags;
}

function dealShowsProgress(deal) {
  return PROGRESS_STAGES.has(deal?.stage) && !isDealPaused(deal);
}

function dealProgressFilled(deal) {
  const flags = milestonesFromNotes(deal?.notes);
  return DEAL_MILESTONES.filter((milestone) => flags[milestone.id]).length;
}

function noteFileKind(fileName, mime) {
  const name = String(fileName || "").toLowerCase();
  const type = String(mime || "").toLowerCase();
  if (type === "application/pdf" || name.endsWith(".pdf")) return "pdf";
  if (
    type.startsWith("image/") ||
    /\.(png|jpe?g|gif|webp|bmp|heic|heif|avif)$/.test(name)
  ) {
    return "image";
  }
  if (
    type === "application/msword" ||
    type.includes("wordprocessingml") ||
    /\.docx?$/.test(name)
  ) {
    return "word";
  }
  if (
    type === "application/vnd.ms-excel" ||
    type.includes("spreadsheetml") ||
    /\.xlsx?$/.test(name)
  ) {
    return "excel";
  }
  return "file";
}

function noteFileCanPreview(kind) {
  return kind === "pdf" || kind === "image";
}

function noteFileBadge(kind) {
  if (kind === "pdf") return "PDF";
  if (kind === "word") return "DOC";
  if (kind === "excel") return "XLS";
  if (kind === "image") return "IMG";
  return "FILE";
}

function savedNoteFiles(note) {
  if (!Array.isArray(note?.files)) return [];
  return note.files.filter((file) => file && file.path);
}

function noteHasFiles(note) {
  return savedNoteFiles(note).length > 0;
}

function revokeNotePreviewUrl(url) {
  if (!url || !String(url).startsWith("blob:")) return;
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

function clearPendingNoteFiles() {
  for (const file of pendingNoteFiles) revokeNotePreviewUrl(file.previewUrl);
  pendingNoteFiles = [];
  if (noteFileInput) noteFileInput.value = "";
  renderPendingNoteFiles();
}

function noteWhenValue() {
  const date = String(noteWhenDate?.value || "").trim();
  const hour = String(noteWhenHour?.value || "").trim();
  if (!date || hour === "") return null;
  const [year, month, day] = date.split("-").map(Number);
  if (!year || !month || !day) return null;
  const stamp = new Date(year, month - 1, day, Number(hour), 0, 0, 0).getTime();
  return Number.isFinite(stamp) ? stamp : null;
}

function syncNoteWhen() {
  const when = noteWhenValue();
  const set = when != null;
  noteWhenBtn?.classList.toggle("is-set", set);
  if (noteWhenLabel) noteWhenLabel.textContent = set ? formatNoteTimestamp(when) : "";
  if (noteWhenChip) noteWhenChip.hidden = !set;
  if (noteWhenBtn) {
    const label = set
      ? `Note time: ${formatNoteTimestamp(when)}`
      : "Set note date and time";
    noteWhenBtn.setAttribute("aria-label", label);
    noteWhenBtn.title = set
      ? label
      : "Set date and time. Leave empty to use the time the note is added.";
  }
}

function clearNoteWhen() {
  if (noteWhenDate) noteWhenDate.value = "";
  if (noteWhenHour) noteWhenHour.value = "";
  closeNoteWhenPopover();
  syncNoteWhen();
}

function placeNoteWhenPopover() {
  if (!noteWhenBtn || !noteWhenPopover) return;
  const rect = noteWhenBtn.getBoundingClientRect();
  const width = noteWhenPopover.offsetWidth || 168;
  const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
  noteWhenPopover.style.top = `${Math.round(rect.bottom + 6)}px`;
  noteWhenPopover.style.left = `${Math.round(left)}px`;
}

function closeNoteWhenPopover() {
  if (!noteWhenPopover || noteWhenPopover.hidden) return;
  noteWhenPopover.hidden = true;
  noteWhenBtn?.setAttribute("aria-expanded", "false");
}

function openNoteWhenPopover() {
  if (!noteWhenPopover || modalReadOnly || noteFileUploadBusy) return;
  noteWhenPopover.hidden = false;
  noteWhenBtn?.setAttribute("aria-expanded", "true");
  placeNoteWhenPopover();
  noteWhenDate?.focus();
}

function toggleNoteWhenPopover() {
  if (noteWhenPopover?.hidden === false) closeNoteWhenPopover();
  else openNoteWhenPopover();
}

function onNoteWhenChange() {
  if (noteWhenDate?.value && noteWhenHour && noteWhenHour.value === "") {
    noteWhenHour.value = String(new Date().getHours());
  }
  if (!noteWhenDate?.value && noteWhenHour) noteWhenHour.value = "";
  syncNoteWhen();
}

function ensureDraftDealId() {
  if (editingId) return editingId;
  if (!draftDealId) draftDealId = crypto.randomUUID();
  return draftDealId;
}

async function noteFileSignedUrl(path, { downloadName = "" } = {}) {
  const key = `${downloadName ? "dl" : "view"}:${path}:${downloadName}`;
  const hit = noteFileUrlCache.get(key);
  if (hit && hit.expiresAt > Date.now() + 60_000) return hit.url;
  const api = window.MHN_DB;
  if (!api?.getNoteFileUrl) return null;
  const url = await api.getNoteFileUrl(path, downloadName, { download: Boolean(downloadName) });
  if (url) noteFileUrlCache.set(key, { url, expiresAt: Date.now() + 50 * 60 * 1000 });
  return url;
}

async function openNoteFile(file, mode) {
  const kind = noteFileKind(file?.fileName, file?.mime);
  const preview = mode !== "download";
  if (preview && !noteFileCanPreview(kind)) return;

  if (file?.localFile) {
    if (!file.previewUrl) file.previewUrl = URL.createObjectURL(file.localFile);
    if (preview) {
      window.open(file.previewUrl, "_blank", "noopener,noreferrer");
      return;
    }
    const link = document.createElement("a");
    link.href = file.previewUrl;
    link.download = file.fileName || "download";
    document.body.appendChild(link);
    link.click();
    link.remove();
    return;
  }

  if (!file?.path) return;
  try {
    const url = await noteFileSignedUrl(file.path, {
      downloadName: preview ? "" : file.fileName || "download",
    });
    if (!url) throw new Error("No file URL");
    if (preview) {
      window.open(url, "_blank", "noopener,noreferrer");
      return;
    }
    const link = document.createElement("a");
    link.href = url;
    link.rel = "noopener";
    link.target = "_blank";
    document.body.appendChild(link);
    link.click();
    link.remove();
  } catch (err) {
    console.error(err);
    showSyncStatus(
      `Could not ${preview ? "open" : "download"} “${file.fileName || "file"}”${syncErrorDetail(err)}`,
      true,
      true
    );
  }
}

function createNoteFileIcon(paths) {
  const svg = createSvgEl("svg", {
    width: "12",
    height: "12",
    viewBox: "0 0 24 24",
    fill: "none",
    "aria-hidden": "true",
  });
  for (const attrs of paths) {
    svg.appendChild(
      createSvgEl("path", {
        fill: "none",
        stroke: "currentColor",
        "stroke-width": "1.7",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        ...attrs,
      })
    );
  }
  return svg;
}

function createNoteFileAction(label, paths, onClick) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "note-file-action";
  button.setAttribute("aria-label", label);
  button.title = label;
  button.appendChild(createNoteFileIcon(paths));
  button.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    onClick();
  });
  return button;
}

function mountNoteFileThumb(thumb, file) {
  const kind = noteFileKind(file.fileName, file.mime);
  thumb.classList.add(`is-${kind}`);
  if (kind === "image" && file.previewUrl) {
    const img = document.createElement("img");
    img.alt = "";
    img.src = file.previewUrl;
    thumb.appendChild(img);
    return;
  }
  const badge = document.createElement("span");
  badge.className = "note-file-badge";
  badge.textContent = noteFileBadge(kind);
  thumb.appendChild(badge);
  if (kind === "image" && file.path) {
    noteFileSignedUrl(file.path)
      .then((url) => {
        if (!url || !thumb.isConnected) return;
        const img = document.createElement("img");
        img.alt = "";
        img.src = url;
        thumb.replaceChildren(img);
      })
      .catch((err) => console.warn("Could not load image thumbnail:", err));
  }
}

function createNoteFileRow(file, { removable = false, onRemove = null } = {}) {
  const kind = noteFileKind(file.fileName, file.mime);
  const previewable = noteFileCanPreview(kind);
  const row = document.createElement("div");
  row.className = "note-file";

  const main = document.createElement(previewable ? "button" : "div");
  main.className = "note-file-main";
  if (previewable) {
    main.type = "button";
    main.setAttribute("aria-label", `Open ${file.fileName || "file"}`);
    main.title = "Open in a new tab";
    main.addEventListener("click", () => openNoteFile(file, "preview"));
  }

  const thumb = document.createElement("span");
  thumb.className = "note-file-thumb";
  mountNoteFileThumb(thumb, file);

  const name = document.createElement("span");
  name.className = "note-file-name";
  name.textContent = file.fileName || "File";
  name.title = file.fileName || "";
  main.append(thumb, name);

  const actions = document.createElement("div");
  actions.className = "note-file-actions";
  if (previewable) {
    actions.appendChild(
      createNoteFileAction(
        `Preview ${file.fileName || "file"}`,
        [
          { d: "M2.5 12S6 6.5 12 6.5 21.5 12 21.5 12 18 17.5 12 17.5 2.5 12 2.5 12Z" },
          { d: "M12 9.6a2.4 2.4 0 1 0 0 4.8 2.4 2.4 0 0 0 0-4.8Z" },
        ],
        () => openNoteFile(file, "preview")
      )
    );
  }
  actions.appendChild(
    createNoteFileAction(
      `Download ${file.fileName || "file"}`,
      [
        { d: "M12 4v10" },
        { d: "m8 10.5 4 4 4-4" },
        { d: "M5 19h14" },
      ],
      () => openNoteFile(file, "download")
    )
  );
  if (removable && onRemove) {
    actions.appendChild(
      createNoteFileAction("Remove file", [{ d: "M7 7l10 10M17 7 7 17" }], onRemove)
    );
  }

  row.append(main, actions);
  return row;
}

function createNoteFilesEl(files) {
  if (!files.length) return null;
  const list = document.createElement("div");
  list.className = "activity-note-files";
  for (const file of files) list.appendChild(createNoteFileRow(file));
  return list;
}

function renderPendingNoteFiles() {
  if (!notePendingFilesEl) return;
  notePendingFilesEl.innerHTML = "";
  for (const file of pendingNoteFiles) {
    notePendingFilesEl.appendChild(
      createNoteFileRow(file, {
        removable: true,
        onRemove: () => removePendingNoteFile(file.id),
      })
    );
  }
}

function removePendingNoteFile(id) {
  const file = pendingNoteFiles.find((item) => item.id === id);
  if (file?.previewUrl) revokeNotePreviewUrl(file.previewUrl);
  pendingNoteFiles = pendingNoteFiles.filter((item) => item.id !== id);
  renderPendingNoteFiles();
}

function acceptNoteFiles(fileList) {
  const incoming = Array.from(fileList || []);
  if (!incoming.length) return;
  const api = window.MHN_DB;
  let rejectedType = 0;
  let rejectedCap = 0;
  for (const file of incoming) {
    if (pendingNoteFiles.length >= NOTE_FILE_MAX_COUNT) {
      rejectedCap += 1;
      continue;
    }
    if (!api?.isAllowedNoteFile || !api.isAllowedNoteFile(file)) {
      rejectedType += 1;
      continue;
    }
    const mime = api.noteFileContentType(file);
    const kind = noteFileKind(file.name, mime);
    pendingNoteFiles.push({
      id: crypto.randomUUID(),
      localFile: file,
      fileName: file.name,
      mime,
      size: file.size || 0,
      previewUrl: kind === "image" ? URL.createObjectURL(file) : "",
    });
  }
  if (rejectedType) {
    showSyncStatus("Choose a PDF, image, Word, or Excel file under 20 MB", true, true);
  } else if (rejectedCap) {
    showSyncStatus("You can attach up to 10 files on a note", true, true);
  }
  renderPendingNoteFiles();
}

function isAutomaticActivityNote(note) {
  return (
    isDealCreationNote(note) ||
    isTaskCompletedNote(note) ||
    isStagePlacementNote(note) ||
    isPauseActivityNote(note)
  );
}

function hasMatchingActivityNote(notes, note) {
  return (notes || []).some(
    (existing) =>
      existing.kind === note.kind &&
      existing.createdAt === note.createdAt &&
      (existing.stage || "") === (note.stage || "")
  );
}

function appendActivityNote(deal, note) {
  if (!deal || !note) return null;
  if (!Array.isArray(deal.notes)) deal.notes = [];
  if (hasMatchingActivityNote(deal.notes, note)) return null;
  deal.notes.push(note);
  if (editingId === deal.id) {
    modalNotes.push({ ...note });
    if (modalPanel === "activity") renderActivityNotes();
  }
  return note;
}

function backfillBracketActivity(deal) {
  if (!Array.isArray(deal.notes)) deal.notes = [];
  let changed = false;
  const by = deal.owner || "";
  const ensure = (note) => {
    if (hasMatchingActivityNote(deal.notes, note)) return;
    deal.notes.push(note);
    changed = true;
  };

  const interestedAt = positiveTimestamp(deal.interestedAt);
  if (interestedAt) ensure(makeStagePlacementNote("interested", interestedAt, by));

  const committedEnteredAt = positiveTimestamp(deal.committedEnteredAt);
  if (committedEnteredAt) {
    const placedInPaid =
      deal.stage === "paid" &&
      !deal.implementationDays &&
      !positiveTimestamp(deal.committedAt);
    ensure(
      makeStagePlacementNote(
        placedInPaid ? "paid" : "committed",
        committedEnteredAt,
        by
      )
    );
  }

  const pausedAt = positiveTimestamp(deal.pausedAt);
  if (pausedAt) ensure(makePauseActivityNote(true, pausedAt, by));

  return changed;
}

function migrateDeals({ persist = true } = {}) {
  let changed = false;
  const changedIds = new Set();
  for (const deal of deals) {
    if (
      deal.stage === "committed" &&
      deal.implementationDays &&
      !deal.committedAt
    ) {
      deal.committedAt = startOfDay(new Date(deal.createdAt || Date.now())).getTime();
      changed = true;
      changedIds.add(deal.id);
    } else if (deal.committedAt) {
      const normalized = startOfDay(new Date(deal.committedAt)).getTime();
      if (normalized !== deal.committedAt) {
        deal.committedAt = normalized;
        changed = true;
        changedIds.add(deal.id);
      }
    }

    // Every deal keeps an automatic first note stamped at its creation time.
    const created = deal.createdAt;
    if (created) {
      const notes = deal.notes || [];
      if (!notes.some((note) => note.createdAt === created)) {
        deal.notes = [makeDealCreationNote(created, deal.owner), ...notes];
        changed = true;
        changedIds.add(deal.id);
      }
    }

    if (backfillBracketActivity(deal)) {
      changed = true;
      changedIds.add(deal.id);
    }

    const ownerName = (deal.owner || "").trim();
    if (Array.isArray(deal.notes)) {
      let notesChanged = false;
      for (const note of deal.notes) {
        if (!note.createdBy && ownerName) {
          note.createdBy = ownerName;
          notesChanged = true;
        }
      }
      if (notesChanged) {
        changed = true;
        changedIds.add(deal.id);
      }
    }

    if (!Array.isArray(deal.tasks)) {
      deal.tasks = [];
      changed = true;
      changedIds.add(deal.id);
    } else {
      const cleaned = [];
      let tasksChanged = false;
      for (const raw of deal.tasks) {
        const task = normalizeTask(raw);
        if (!task.text || task.dueAt == null) {
          tasksChanged = true;
          continue;
        }
        if (Number(raw.dueAt) !== task.dueAt) tasksChanged = true;
        if (!task.createdBy && ownerName) {
          task.createdBy = ownerName;
          tasksChanged = true;
        }
        cleaned.push(task);
      }
      if (cleaned.length !== deal.tasks.length) tasksChanged = true;
      if (tasksChanged) {
        deal.tasks = cleaned;
        changed = true;
        changedIds.add(deal.id);
      }
    }
  }

  const boardOrderIds = ensureBoardOrders();
  if (boardOrderIds.length) {
    changed = true;
    for (const id of boardOrderIds) changedIds.add(id);
  }

  // Never push migration fixes from a write-blocked origin (avoids stale local→cloud)
  if (changed && persist && window.MHN_DB?.cloudWriteEnabled) {
    saveDeals([...changedIds]);
  }
}

function compareBoardOrder(a, b) {
  const ao = a.boardOrder;
  const bo = b.boardOrder;
  if (ao != null && bo != null && ao !== bo) return ao - bo;
  if (ao != null && bo == null) return -1;
  if (ao == null && bo != null) return 1;
  return (a.createdAt || 0) - (b.createdAt || 0);
}

function compareColumnOrder(a, b) {
  const ap = isDealPinned(a) ? 0 : 1;
  const bp = isDealPinned(b) ? 0 : 1;
  if (ap !== bp) return ap - bp;
  return compareBoardOrder(a, b);
}

function getStageDeals(stage, { excludeId } = {}) {
  return deals
    .filter(
      (d) =>
        !d.dismissedAt &&
        d.stage === stage &&
        d.id !== excludeId
    )
    .sort(compareColumnOrder);
}

/** Paused deals always live under Prospects. */
function ensurePausedDealsInProspects() {
  const changedIds = [];
  for (const deal of deals) {
    if (!isDealPaused(deal) || deal.stage === "dismissed" || deal.dismissedAt) continue;
    if (deal.stage !== "prospects") {
      deal.stage = "prospects";
      changedIds.push(deal.id);
    }
  }
  return changedIds;
}

/** Assign missing boardOrder values so column order is stable and rearrangeable. */
function ensureBoardOrders() {
  const changedIds = ensurePausedDealsInProspects();
  const byStage = new Map();

  for (const deal of deals) {
    if (deal.dismissedAt) continue;
    const stage = deal.stage || "prospects";
    if (!byStage.has(stage)) byStage.set(stage, []);
    byStage.get(stage).push(deal);
  }

  for (const list of byStage.values()) {
    list.sort(compareBoardOrder);
    list.forEach((deal, index) => {
      if (deal.boardOrder !== index) {
        deal.boardOrder = index;
        changedIds.push(deal.id);
      }
    });
  }

  return changedIds;
}

/** Remember when a deal was moved into Interested or Committed. */
function stampStageEntered(deal, previousStage, now = Date.now()) {
  if (!deal || deal.stage === previousStage) return;
  if (deal.stage === "interested") deal.interestedAt = now;
  if (deal.stage === "committed") deal.committedEnteredAt = now;
  if (deal.stage === "paid" && !deal.committedEnteredAt) deal.committedEnteredAt = now;
}

function nextBoardOrder(stage) {
  const list = getStageDeals(stage);
  if (!list.length) return 0;
  return Math.max(...list.map((d) => d.boardOrder ?? 0)) + 1;
}

/** @returns {string[]} ids of deals whose stage/boardOrder changed */
function reorderDeal(deal, targetStage, insertBeforeId, now = Date.now()) {
  const siblings = getStageDeals(targetStage, { excludeId: deal.id });
  let insertAt = siblings.length;
  if (insertBeforeId) {
    const idx = siblings.findIndex((d) => d.id === insertBeforeId);
    if (idx >= 0) insertAt = idx;
  }
  siblings.splice(insertAt, 0, deal);
  const previousStage = deal.stage;
  deal.stage = targetStage;
  stampStageEntered(deal, previousStage, now);
  siblings.forEach((d, i) => {
    d.boardOrder = i;
  });
  return siblings.map((d) => d.id);
}

/** Log a column move, and an unpause when a paused card leaves Prospects. */
function moveDealToStage(deal, targetStage, insertBeforeId, now = Date.now()) {
  const previousStage = deal.stage;
  const ids = reorderDeal(deal, targetStage, insertBeforeId, now);
  const by = stampCurrentUser(deal.owner);
  if (previousStage !== deal.stage && deal.stage !== "dismissed") {
    appendActivityNote(deal, makeStagePlacementNote(deal.stage, now, by));
  }
  if (isDealPaused(deal) && deal.stage !== "prospects") {
    delete deal.pausedAt;
    appendActivityNote(deal, makePauseActivityNote(false, now, by));
  }
  return ids;
}

function initPipelinePeriod() {
  pipelineViewportStartMs = null;
}

function startOfDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function toDateInputValue(timestamp) {
  const date = startOfDay(new Date(timestamp));
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function parseDateInput(value) {
  if (!value) return null;
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return null;
  return startOfDay(new Date(year, month - 1, day)).getTime();
}

function formatShortDate(timestamp) {
  return new Date(timestamp).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

function isTitleLetter(ch) {
  if (!ch) return false;
  // Case mapping catches Ž, Š, Ą and the rest even when a Unicode class does not.
  if (ch.toLowerCase() !== ch.toUpperCase()) return true;
  try {
    return /\p{L}/u.test(ch);
  } catch {
    return false;
  }
}

function toTitleCase(value) {
  return String(value || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.split("-").map(titleCasePart).join("-"))
    .join(" ");
}

function titleCasePart(part) {
  if (!part) return part;
  const chars = [...part];
  const first = chars.findIndex(isTitleLetter);
  if (first < 0) return part;

  const letters = chars.filter(isTitleLetter);
  const keepAbbreviation =
    letters.length >= 2 && letters.every((ch) => ch === ch.toLocaleUpperCase("lt"));
  if (keepAbbreviation) return part;

  return chars
    .map((ch, index) => {
      if (index < first || !isTitleLetter(ch)) return ch;
      return index === first ? ch.toLocaleUpperCase("lt") : ch.toLocaleLowerCase("lt");
    })
    .join("");
}

function startOfMonth(date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

if (!tasksCalendarState.monthStart) {
  tasksCalendarState.monthStart = startOfMonth(new Date());
}
let pipelineViewportStartMs = null;
let pipelineSyncingScroll = false;
let tasksViewportStartMs = null;
let tasksPipelineSyncingScroll = false;
let tasksPipelineRange = null;

function addMonths(date, count) {
  return new Date(date.getFullYear(), date.getMonth() + count, 1);
}

function addDays(date, days) {
  return startOfDay(new Date(date.getFullYear(), date.getMonth(), date.getDate() + days));
}

/** Shift by calendar months while keeping the day-of-month when possible. */
function shiftDateByMonths(date, months) {
  const source = startOfDay(date);
  const targetMonth = source.getMonth() + months;
  const target = new Date(source.getFullYear(), targetMonth, source.getDate());
  // Clamp overflow (e.g. Jan 31 + 1 month) to the last day of the target month.
  if (target.getDate() !== source.getDate()) {
    return startOfDay(new Date(source.getFullYear(), targetMonth + 1, 0));
  }
  return startOfDay(target);
}

function formatMonthDay(date) {
  return date.toLocaleDateString("en-US", { month: "long", day: "numeric" });
}

function formatMonthLabel(date) {
  return date.toLocaleDateString("en-US", { month: "short" });
}

/** Hide only a leftover lookback sliver on the left; always label months that start in-view. */
function shouldShowMonthAxisLabel(monthStart, visibleStart, visibleDays, periodStart, minDays) {
  const leadingClip = visibleStart <= periodStart && monthStart.getTime() < periodStart;
  return !leadingClip || visibleDays >= minDays;
}

/* ------------------------------ Filters ------------------------ */

function hasActiveFilters() {
  return FILTER_FIELDS.some(({ key }) => filters[key].size > 0) || Boolean(searchQuery);
}

function getFilterOptions(key, counts = getFilterValueCounts(key).counts) {
  return [...new Set(
    getActiveDeals()
      .flatMap((deal) => (key === "tool" ? dealToolNames(deal) : [(deal[key] || "").trim()]))
      .filter(Boolean)
  )].sort((a, b) => {
    const byCount = (counts.get(b) || 0) - (counts.get(a) || 0);
    if (byCount) return byCount;
    return a.localeCompare(b);
  });
}

function getFilterValueCounts(key) {
  const counts = new Map();
  let incomplete = 0;
  for (const deal of getActiveDeals()) {
    const values = key === "tool" ? dealToolNames(deal) : [(deal[key] || "").trim()].filter(Boolean);
    if (!values.length) {
      incomplete += 1;
      continue;
    }
    for (const value of values) counts.set(value, (counts.get(value) || 0) + 1);
  }
  return { counts, incomplete };
}

function appendFilterOptionCount(optionLabel, count) {
  const countEl = document.createElement("span");
  countEl.className = "filter-option-count";
  countEl.textContent = `(${count})`;
  optionLabel.appendChild(countEl);
}

function hasIncompleteValues(key) {
  return getActiveDeals().some((deal) =>
    key === "tool" ? dealToolNames(deal).length === 0 : !(deal[key] || "").trim()
  );
}

function getActiveDeals() {
  return deals.filter((deal) => deal.stage !== "dismissed");
}

function isDealPaused(deal) {
  return Boolean(deal?.pausedAt);
}

function isDealPinned(deal) {
  return Boolean(deal?.pinnedAt);
}

const MAX_PINNED_PER_STAGE = 10;

function countPinnedInStage(stage, { excludeId } = {}) {
  return deals.filter(
    (d) =>
      !d.dismissedAt &&
      d.stage === stage &&
      d.id !== excludeId &&
      isDealPinned(d)
  ).length;
}

function canPinDeal(deal) {
  if (!deal || deal.stage === "dismissed" || deal.dismissedAt) return false;
  if (isDealPinned(deal)) return true;
  return countPinnedInStage(deal.stage, { excludeId: deal.id }) < MAX_PINNED_PER_STAGE;
}

/**
 * Pin floats the deal to the top of its column. Returns false when the column
 * is already at the pin cap so the button can explain why nothing moved.
 */
function toggleDealPin(deal) {
  if (!deal || deal.stage === "dismissed" || deal.dismissedAt) return;
  if (isDealPinned(deal)) {
    delete deal.pinnedAt;
    if (Number.isFinite(deal.boardOrderBeforePin)) {
      deal.boardOrder = deal.boardOrderBeforePin;
      delete deal.boardOrderBeforePin;
    }
  } else if (!canPinDeal(deal)) {
    return false;
  } else {
    const others = getStageDeals(deal.stage, { excludeId: deal.id });
    const minOrder = others.reduce((min, item) => Math.min(min, item.boardOrder ?? 0), 0);
    deal.boardOrderBeforePin = deal.boardOrder;
    deal.pinnedAt = Date.now();
    // Lowest boardOrder in the pin group, so this card sorts to the top.
    deal.boardOrder = others.length ? minOrder - 1 : 0;
  }
  closeFilterMenus();
  saveDeals(deal.id);
  render();
  return true;
}

/** Pointerup can rebuild the board before the trailing click, which would open the card underneath. */
let suppressCardClick = false;

/**
 * Card drag listens for pointerdown on the whole card, and a press that turns
 * into a scroll cancels the later click. Activate overlay buttons on pointerup
 * so the pin and pause controls still fire.
 */
function bindCardOverlayButton(btn, action) {
  btn.addEventListener("pointerdown", (event) => {
    if (event.button != null && event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
  });
  btn.addEventListener("pointerup", (event) => {
    if (event.button != null && event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.target !== btn && !btn.contains(event.target)) return;
    suppressCardClick = true;
    window.setTimeout(() => {
      suppressCardClick = false;
    }, 0);
    action();
  });
  btn.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    // Pointer presses are handled on pointerup. detail 0 is keyboard activation.
    if (event.detail === 0) action();
  });
}

function nextCardSiblingId(el) {
  let sib = el?.nextElementSibling;
  while (sib) {
    if (sib.classList?.contains("card") && sib.dataset?.id) return sib.dataset.id;
    sib = sib.nextElementSibling;
  }
  return null;
}

function getDismissedDeals() {
  return deals
    .filter((deal) => deal.stage === "dismissed")
    .sort((a, b) => (b.dismissedAt || 0) - (a.dismissedAt || 0));
}

function getFilteredDismissedDeals() {
  const q = historySearchQuery.trim().toLowerCase();
  const dismissed = getDismissedDeals();
  if (!q) return dismissed;
  return dismissed.filter((deal) =>
    (deal.company || "").toLowerCase().includes(q)
  );
}

function getFieldMatches(
  fieldKey,
  query,
  { trackDismissed = false, trackPaused = false, activeOnly = false } = {}
) {
  const q = query.trim().toLowerCase();
  if (!q) return [];

  const byValue = new Map();
  for (const deal of deals) {
    if (activeOnly && deal.stage === "dismissed") continue;
    const values =
      fieldKey === "tool" ? dealToolNames(deal) : [(deal[fieldKey] || "").trim()].filter(Boolean);
    for (const value of values) {
      const key = value.toLowerCase();
      let entry = byValue.get(key);
      if (!entry) {
        entry = {
          name: value,
          hasActive: false,
          hasDismissed: false,
          hasPaused: false,
          hasUnpaused: false,
        };
        byValue.set(key, entry);
      }
      if (deal.stage === "dismissed") {
        entry.hasDismissed = true;
      } else {
        entry.hasActive = true;
        if (isDealPaused(deal)) entry.hasPaused = true;
        else entry.hasUnpaused = true;
      }
    }
  }

  return [...byValue.values()]
    .filter(({ name }) => name.toLowerCase().includes(q))
    .map(({ name, hasActive, hasDismissed, hasPaused, hasUnpaused }) => ({
      name,
      dismissed: trackDismissed && hasDismissed && !hasActive,
      paused: trackPaused && hasPaused && !hasUnpaused,
    }))
    .sort((a, b) => a.name.localeCompare(b.name))
    .slice(0, 8);
}

function appendSuggestionStatusBadge(item, { dismissed = false, paused = false } = {}) {
  if (dismissed) {
    const badge = document.createElement("span");
    badge.className = "combobox-suggestion-dismissed";
    badge.textContent = "(Dismissed)";
    item.appendChild(badge);
    return;
  }
  if (paused) {
    const badge = document.createElement("span");
    badge.className = "combobox-suggestion-paused";
    badge.textContent = "(Paused)";
    item.appendChild(badge);
  }
}

function highlightSuggestionMatch(name, query) {
  const q = query.trim();
  const idx = name.toLowerCase().indexOf(q.toLowerCase());
  if (idx === -1) return document.createTextNode(name);

  const fragment = document.createDocumentFragment();
  if (idx > 0) fragment.appendChild(document.createTextNode(name.slice(0, idx)));
  const strong = document.createElement("strong");
  strong.textContent = name.slice(idx, idx + q.length);
  fragment.appendChild(strong);
  if (idx + q.length < name.length) {
    fragment.appendChild(document.createTextNode(name.slice(idx + q.length)));
  }
  return fragment;
}

function closeFieldSuggestions(fieldKey) {
  const state = fieldSuggestionState.get(fieldKey);
  if (!state) return;
  state.listEl.hidden = true;
  state.listEl.innerHTML = "";
  state.listEl.classList.remove("is-floating");
  state.listEl.style.left = "";
  state.listEl.style.top = "";
  state.listEl.style.width = "";
  state.listEl.style.maxHeight = "";
  if (state.home && state.listEl.parentElement !== state.home) {
    state.home.appendChild(state.listEl);
  }
  state.activeIndex = -1;
  state.input?.setAttribute("aria-expanded", "false");
}

function fieldInputIsVisible(input) {
  const panel = input.closest(".modal-panel");
  if (!panel) return true;
  const inputRect = input.getBoundingClientRect();
  const panelRect = panel.getBoundingClientRect();
  return inputRect.bottom > panelRect.top + 4 && inputRect.top < panelRect.bottom - 4;
}

function placeFieldSuggestions(fieldKey) {
  const state = fieldSuggestionState.get(fieldKey);
  if (!state || state.listEl.hidden) return;
  if (state.listEl.parentElement !== document.body) {
    document.body.appendChild(state.listEl);
  }
  const list = state.listEl;
  const inputRect = state.input.getBoundingClientRect();
  list.classList.add("is-floating");
  list.style.left = `${Math.round(inputRect.left)}px`;
  list.style.width = `${Math.round(inputRect.width)}px`;
  list.style.maxHeight = "";
  const gap = 4;
  const margin = 8;
  const desired = list.scrollHeight;
  const spaceBelow = window.innerHeight - inputRect.bottom - gap - margin;
  const spaceAbove = inputRect.top - gap - margin;
  const openUp = spaceBelow < desired && spaceAbove > spaceBelow;
  const space = Math.max(openUp ? spaceAbove : spaceBelow, 34);
  list.style.maxHeight = `${Math.round(Math.min(desired, space))}px`;
  const height = list.offsetHeight;
  const top = openUp ? inputRect.top - gap - height : inputRect.bottom + gap;
  list.style.top = `${Math.round(Math.max(margin, top))}px`;
}

function repositionOpenFieldSuggestions(event) {
  const target = event?.target;
  if (target?.classList?.contains("combobox-suggestions")) return;
  for (const fieldKey of fieldSuggestionState.keys()) {
    const state = fieldSuggestionState.get(fieldKey);
    if (!state || state.listEl.hidden) continue;
    if (!fieldInputIsVisible(state.input)) {
      closeFieldSuggestions(fieldKey);
      continue;
    }
    placeFieldSuggestions(fieldKey);
  }
}

function closeAllFieldSuggestions() {
  for (const fieldKey of fieldSuggestionState.keys()) {
    closeFieldSuggestions(fieldKey);
  }
}

function selectFieldSuggestion(fieldKey, name) {
  const state = fieldSuggestionState.get(fieldKey);
  if (!state) return;
  state.input.value = name;
  closeFieldSuggestions(fieldKey);
  state.input.focus();
  if (fieldKey === "company") {
    applySharedCompanyProfile(name);
    renderCompanyHistory();
  }
  if (fieldKey === "tool") {
    collectDealToolRowsFromDom();
    updateModalTitleTool();
  }
}

function highlightFieldSuggestion(fieldKey, index) {
  const state = fieldSuggestionState.get(fieldKey);
  if (!state) return;
  const items = state.listEl.querySelectorAll(".combobox-suggestion");
  items.forEach((el, i) => el.classList.toggle("is-active", i === index));
  if (items[index]) items[index].scrollIntoView({ block: "nearest" });
  state.activeIndex = index;
}

function renderFieldSuggestions(fieldKey) {
  const state = fieldSuggestionState.get(fieldKey);
  if (!state) return;

  const query = state.input.value;
  const matches = getFieldMatches(fieldKey, query, {
    trackDismissed: state.trackDismissed,
    trackPaused: state.trackPaused,
  });
  state.listEl.innerHTML = "";
  state.activeIndex = -1;

  if (!matches.length) {
    closeFieldSuggestions(fieldKey);
    return;
  }

  for (const { name, dismissed, paused } of matches) {
    const item = document.createElement("li");
    item.className = "combobox-suggestion";
    item.role = "option";
    item.dataset.value = name;

    const label = document.createElement("span");
    label.className = "combobox-suggestion-name";
    label.appendChild(highlightSuggestionMatch(name, query));
    item.appendChild(label);
    appendSuggestionStatusBadge(item, { dismissed, paused });

    item.addEventListener("mousedown", (e) => {
      e.preventDefault();
      selectFieldSuggestion(fieldKey, name);
    });
    state.listEl.appendChild(item);
  }

  state.listEl.hidden = false;
  state.input.setAttribute("aria-expanded", "true");
  placeFieldSuggestions(fieldKey);
}

function setupToolSuggestions() {
  const listEl = document.getElementById("toolSuggestions");
  const rowsEl = document.getElementById("dealToolRows");
  if (!listEl || !rowsEl) return;

  fieldSuggestionState.set("tool", {
    input: null,
    listEl,
    home: listEl.parentElement,
    activeIndex: -1,
    trackDismissed: false,
    trackPaused: false,
  });

  const bindToolInput = (input) => {
    const state = fieldSuggestionState.get("tool");
    if (state) state.input = input;
  };

  rowsEl.addEventListener("focusin", (e) => {
    if (!e.target.matches("[data-tool-name]")) return;
    bindToolInput(e.target);
  });
  rowsEl.addEventListener("input", (e) => {
    if (e.target.matches("[data-tool-name]")) {
      bindToolInput(e.target);
      renderFieldSuggestions("tool");
      collectDealToolRowsFromDom();
      updateModalTitleTool();
    }
    if (e.target.matches("[data-tool-value], [data-tool-support]")) {
      updateDealToolsTotal();
    }
  });
  rowsEl.addEventListener(
    "blur",
    (e) => {
      if (!e.target.matches("[data-tool-name]")) return;
      setTimeout(() => closeFieldSuggestions("tool"), 150);
    },
    true
  );
  rowsEl.addEventListener("keydown", (e) => {
    if (!e.target.matches("[data-tool-name]")) return;
    bindToolInput(e.target);
    const state = fieldSuggestionState.get("tool");
    const items = state.listEl.querySelectorAll(".combobox-suggestion");
    const isOpen = !state.listEl.hidden && items.length > 0;

    if (e.key === "ArrowDown" && isOpen) {
      e.preventDefault();
      highlightFieldSuggestion("tool", Math.min(state.activeIndex + 1, items.length - 1));
    } else if (e.key === "ArrowUp" && isOpen) {
      e.preventDefault();
      highlightFieldSuggestion("tool", Math.max(state.activeIndex - 1, 0));
    } else if (e.key === "Enter" && isOpen && state.activeIndex >= 0) {
      e.preventDefault();
      selectFieldSuggestion("tool", items[state.activeIndex].dataset.value);
    } else if (e.key === "Escape" && isOpen) {
      e.preventDefault();
      closeFieldSuggestions("tool");
    }
  });
}

function setupFieldSuggestions(fieldKey, { trackDismissed = false, trackPaused = false } = {}) {
  const input = form.elements[fieldKey];
  const listEl = document.getElementById(`${fieldKey}Suggestions`);
  if (!input || !listEl) return;

  fieldSuggestionState.set(fieldKey, {
    input,
    listEl,
    home: listEl.parentElement,
    activeIndex: -1,
    trackDismissed,
    trackPaused,
  });

  input.addEventListener("input", () => renderFieldSuggestions(fieldKey));
  input.addEventListener("blur", () => {
    setTimeout(() => closeFieldSuggestions(fieldKey), 150);
  });
  input.addEventListener("keydown", (e) => {
    const state = fieldSuggestionState.get(fieldKey);
    const items = state.listEl.querySelectorAll(".combobox-suggestion");
    const isOpen = !state.listEl.hidden && items.length > 0;

    if (e.key === "ArrowDown" && isOpen) {
      e.preventDefault();
      highlightFieldSuggestion(
        fieldKey,
        Math.min(state.activeIndex + 1, items.length - 1)
      );
    } else if (e.key === "ArrowUp" && isOpen) {
      e.preventDefault();
      highlightFieldSuggestion(fieldKey, Math.max(state.activeIndex - 1, 0));
    } else if (e.key === "Enter" && isOpen && state.activeIndex >= 0) {
      e.preventDefault();
      selectFieldSuggestion(fieldKey, items[state.activeIndex].dataset.value);
    } else if (e.key === "Escape" && isOpen) {
      e.preventDefault();
      closeFieldSuggestions(fieldKey);
    }
  });
}

setupFieldSuggestions("company", { trackDismissed: true, trackPaused: true });
setupFieldSuggestions("industry");
setupFieldSuggestions("owner");
setupToolSuggestions();
document.addEventListener("scroll", repositionOpenFieldSuggestions, true);
window.addEventListener("resize", repositionOpenFieldSuggestions);

function matchesFilters(deal) {
  return FILTER_FIELDS.every(({ key }) => {
    const selected = filters[key];
    if (selected.size === 0) return true;
    if (key === "tool") {
      const names = dealToolNames(deal);
      if (!names.length) return selected.has(INCOMPLETE_FILTER);
      return names.some((name) => selected.has(name));
    }
    const value = (deal[key] || "").trim();
    if (!value) return selected.has(INCOMPLETE_FILTER);
    return selected.has(value);
  });
}

function matchesSearch(deal) {
  if (!searchQuery) return true;
  return fieldIncludesQuery(deal.company, searchQuery) || fieldIncludesQuery(deal.contact, searchQuery);
}

function fieldIncludesQuery(value, query) {
  return (value || "").toLowerCase().includes(query);
}

function getDealSearchMatches(query) {
  const byName = new Map();
  for (const match of [
    ...getFieldMatches("company", query, { activeOnly: true, trackPaused: true }),
    ...getFieldMatches("contact", query, { activeOnly: true, trackPaused: true }),
  ]) {
    const key = match.name.toLowerCase();
    const existing = byName.get(key);
    if (!existing) {
      byName.set(key, match);
      continue;
    }
    existing.paused = existing.paused || match.paused;
  }
  return [...byName.values()]
    .sort((a, b) => a.name.localeCompare(b.name))
    .slice(0, 8);
}

function getFilteredDeals() {
  return getActiveDeals().filter((deal) => matchesFilters(deal) && matchesSearch(deal));
}

function toggleFilterValue(key, value, checked) {
  if (checked) filters[key].add(value);
  else filters[key].delete(value);
  render();
}

function clearFilters() {
  for (const { key } of FILTER_FIELDS) filters[key].clear();
  openFilterKey = null;
  applySearch("", { skipSuggestions: true });
}

function closeFilterMenus() {
  openFilterKey = null;
  document.querySelectorAll(".filter-menu").forEach((menu) => {
    menu.style.boxShadow = "none";
    void menu.offsetWidth;
    menu.hidden = true;
  });
  document.querySelectorAll(".filter-trigger").forEach((trigger) => {
    trigger.classList.remove("is-open");
  });
  document.querySelectorAll(".toolbar-scroll").forEach((row) => {
    row.classList.remove("is-menu-open");
  });
}

function renderFilters(containerEl, clearBtn) {
  containerEl.innerHTML = "";

  for (const { key, label } of FILTER_FIELDS) {
    const { counts: optionCounts, incomplete: incompleteCount } = getFilterValueCounts(key);
    const options = getFilterOptions(key, optionCounts);
    const selectedCount = filters[key].size;

    const dropdown = document.createElement("div");
    dropdown.className = "filter-dropdown";
    dropdown.dataset.filter = key;

    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.className = "filter-trigger";
    trigger.classList.toggle("has-selection", selectedCount > 0);
    trigger.classList.toggle("is-active", selectedCount > 0);
    trigger.classList.toggle("is-open", openFilterKey === key);

    const triggerLabel = document.createElement("span");
    triggerLabel.className = "filter-trigger-label";
    triggerLabel.textContent = selectedCount > 0 ? `${label} (${selectedCount})` : label;

    const chevron = document.createElement("span");
    chevron.className = "filter-chevron";
    chevron.textContent = "▾";

    trigger.append(triggerLabel, chevron);

    const menu = document.createElement("div");
    menu.className = "filter-menu";
    menu.hidden = openFilterKey !== key;
    const menuBody = document.createElement("div");
    menuBody.className = "filter-menu-body";

    const showIncomplete =
      hasIncompleteValues(key) || filters[key].has(INCOMPLETE_FILTER);

    if (options.length === 0 && !showIncomplete) {
      const empty = document.createElement("div");
      empty.className = "filter-empty";
      empty.textContent = `No ${label.toLowerCase()} values yet`;
      menuBody.appendChild(empty);
    } else {
      if (showIncomplete) {
        const optionLabel = document.createElement("label");
        optionLabel.className = "filter-option filter-option-incomplete";

        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.checked = filters[key].has(INCOMPLETE_FILTER);

        const text = document.createElement("span");
        text.className = "filter-option-name";
        text.textContent = "Incomplete";

        checkbox.addEventListener("change", () => {
          toggleFilterValue(key, INCOMPLETE_FILTER, checkbox.checked);
        });

        optionLabel.append(checkbox, text);
        appendFilterOptionCount(optionLabel, incompleteCount);
        menuBody.appendChild(optionLabel);
      }

      for (const option of options) {
        const optionLabel = document.createElement("label");
        optionLabel.className = "filter-option";

        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.checked = filters[key].has(option);

        const text = document.createElement("span");
        text.className = "filter-option-name";
        text.textContent = option;

        checkbox.addEventListener("change", () => {
          toggleFilterValue(key, option, checkbox.checked);
        });

        optionLabel.append(checkbox, text);
        appendFilterOptionCount(optionLabel, optionCounts.get(option) || 0);
        menuBody.appendChild(optionLabel);
      }
    }

    menu.appendChild(menuBody);

    trigger.addEventListener("click", (e) => {
      e.stopPropagation();
      openFilterKey = openFilterKey === key ? null : key;
      renderFilters(containerEl, clearBtn);
    });

    menu.addEventListener("click", (e) => e.stopPropagation());

    dropdown.append(trigger, menu);
    containerEl.appendChild(dropdown);
  }

  clearBtn.hidden = !hasActiveFilters();
  const scrollRow = containerEl.closest(".toolbar-scroll");
  if (scrollRow) {
    scrollRow.classList.toggle("is-menu-open", openFilterKey !== null);
  }
  scrollClearFiltersIntoView(clearBtn);
}

document.addEventListener("click", closeFilterMenus);
clearFiltersBtn.addEventListener("click", clearFilters);
pipelineClearFiltersBtn.addEventListener("click", clearFilters);
dashboardClearFiltersBtn.addEventListener("click", clearFilters);

function isMousePointer(e) {
  return !e.pointerType || e.pointerType === "mouse";
}

function isOverFilterDropdown(target) {
  return Boolean(target instanceof Element && target.closest(".filter-dropdown"));
}

document.addEventListener("pointermove", (e) => {
  if (!isMousePointer(e)) return;
  if (openFilterKey && !isOverFilterDropdown(e.target)) {
    closeFilterMenus();
  }
});

/* ------------------------------ Search ------------------------- */

const searchBubble = document.getElementById("searchBubble");
const searchInput = document.getElementById("searchInput");
const searchClearBtn = document.getElementById("searchClearBtn");

const SEARCH_FIELDS = [
  { source: "board", input: searchInput, bubble: searchBubble, clearBtn: searchClearBtn, listId: "searchSuggestions" },
  { source: "pipeline", input: pipelineSearchInput, bubble: pipelineSearchBubble, clearBtn: pipelineSearchClearBtn, listId: "pipelineSearchSuggestions" },
  { source: "tasks", input: tasksSearchInput, bubble: tasksSearchBubble, clearBtn: tasksSearchClearBtn, listId: "tasksSearchSuggestions" },
  { source: "dashboard", input: dashboardSearchInput, bubble: dashboardSearchBubble, clearBtn: dashboardSearchClearBtn, listId: "dashboardSearchSuggestions" },
].filter((field) => field.input);

function applySearch(value, { source, skipSuggestions = false } = {}) {
  searchRawValue = value;
  searchQuery = value.trim().toLowerCase();
  const hasQuery = searchQuery.length > 0;

  for (const field of SEARCH_FIELDS) {
    if (field.source === source) continue;
    if (field.input.value !== searchRawValue) field.input.value = searchRawValue;
    updateSearchClearUi(field.bubble, field.clearBtn, hasQuery);
    if (hasQuery && isMobileViewport() && field.bubble) {
      field.bubble.classList.add("is-expanded", "is-expanded-settled");
    } else if (!hasQuery && field.bubble && document.activeElement !== field.input) {
      field.bubble.classList.remove("is-expanded", "is-expanded-settled");
    }
  }

  const activeField = SEARCH_FIELDS.find((f) => f.source === source);
  if (activeField) {
    updateSearchClearUi(activeField.bubble, activeField.clearBtn, hasQuery);
  }

  if (!skipSuggestions && source) {
    renderSearchSuggestions(source);
  } else if (skipSuggestions) {
    closeAllSearchSuggestions();
  }

  // Debounce board re-render so typing doesn't fight the caret / keyboard on iOS.
  clearTimeout(applySearch._timer);
  applySearch._timer = setTimeout(() => render(), 80);
}

function updateSearchClearUi(bubble, clearBtn, hasQuery) {
  if (!bubble || !clearBtn) return;
  bubble.classList.toggle("has-query", hasQuery);
  // Keep the clear control in layout; only toggle visibility so the bubble never grows.
  clearBtn.hidden = false;
  clearBtn.style.visibility = hasQuery ? "visible" : "hidden";
  clearBtn.setAttribute("aria-hidden", hasQuery ? "false" : "true");
  clearBtn.tabIndex = hasQuery ? 0 : -1;
}

function syncSearchInputsFromState() {
  const hasQuery = searchQuery.length > 0;
  for (const field of SEARCH_FIELDS) {
    if (field.input.value !== searchRawValue) field.input.value = searchRawValue;
    updateSearchClearUi(field.bubble, field.clearBtn, hasQuery);
    if (hasQuery && isMobileViewport() && field.bubble) {
      field.bubble.classList.add("is-expanded", "is-expanded-settled");
    }
  }
}

function setSearchSuggestionsOpen(source, isOpen) {
  const state = searchSuggestionState.get(source);
  if (!state) return;
  const scrollRow = state.input.closest(".toolbar-scroll");
  if (scrollRow) scrollRow.classList.toggle("is-suggestions-open", isOpen);
}

function closeSearchSuggestions(source) {
  const state = searchSuggestionState.get(source);
  if (!state) return;
  state.listEl.hidden = true;
  state.listEl.innerHTML = "";
  state.activeIndex = -1;
  state.input.setAttribute("aria-expanded", "false");
  setSearchSuggestionsOpen(source, false);
}

function closeAllSearchSuggestions() {
  for (const source of searchSuggestionState.keys()) {
    closeSearchSuggestions(source);
  }
}

function highlightSearchSuggestion(source, index) {
  const state = searchSuggestionState.get(source);
  if (!state) return;
  const items = state.listEl.querySelectorAll(".combobox-suggestion");
  items.forEach((el, i) => el.classList.toggle("is-active", i === index));
  if (items[index]) items[index].scrollIntoView({ block: "nearest" });
  state.activeIndex = index;
}

function selectSearchSuggestion(source, name) {
  const state = searchSuggestionState.get(source);
  if (!state) return;
  state.input.value = name;
  closeSearchSuggestions(source);
  applySearch(name, { source, skipSuggestions: true });
  state.input.focus({ preventScroll: true });
}

function renderSearchSuggestions(source) {
  const state = searchSuggestionState.get(source);
  if (!state) return;

  const query = state.input.value;
  const matches = getDealSearchMatches(query);
  state.listEl.innerHTML = "";
  state.activeIndex = -1;

  if (!matches.length) {
    closeSearchSuggestions(source);
    return;
  }

  for (const { name, paused } of matches) {
    const item = document.createElement("li");
    item.className = "combobox-suggestion";
    item.role = "option";
    item.dataset.value = name;

    const label = document.createElement("span");
    label.className = "combobox-suggestion-name";
    label.appendChild(highlightSuggestionMatch(name, query));
    item.appendChild(label);
    appendSuggestionStatusBadge(item, { paused });

    item.addEventListener("mousedown", (e) => {
      e.preventDefault();
      selectSearchSuggestion(source, name);
    });
    state.listEl.appendChild(item);
  }

  state.listEl.hidden = false;
  state.input.setAttribute("aria-expanded", "true");
  setSearchSuggestionsOpen(source, true);
}

function setupSearchSuggestions(source) {
  const field = SEARCH_FIELDS.find((f) => f.source === source);
  if (!field) return;
  const listEl = document.getElementById(field.listId);
  if (!listEl) return;

  searchSuggestionState.set(source, {
    input: field.input,
    listEl,
    activeIndex: -1,
  });

  field.input.addEventListener("blur", () => {
    setTimeout(() => closeSearchSuggestions(source), 150);
  });
}

function wireSearchField(source) {
  const field = SEARCH_FIELDS.find((f) => f.source === source);
  if (!field) return;

  setupSearchSuggestions(source);

  field.input.addEventListener("input", () => applySearch(field.input.value, { source }));
  field.input.addEventListener("keydown", (e) => {
    const state = searchSuggestionState.get(source);
    const items = state?.listEl.querySelectorAll(".combobox-suggestion") || [];
    const isOpen = state && !state.listEl.hidden && items.length > 0;

    if (e.key === "ArrowDown" && isOpen) {
      e.preventDefault();
      highlightSearchSuggestion(source, Math.min(state.activeIndex + 1, items.length - 1));
      return;
    }
    if (e.key === "ArrowUp" && isOpen) {
      e.preventDefault();
      highlightSearchSuggestion(source, Math.max(state.activeIndex - 1, 0));
      return;
    }
    if (e.key === "Enter" && isOpen && state.activeIndex >= 0) {
      e.preventDefault();
      selectSearchSuggestion(source, items[state.activeIndex].dataset.value);
      return;
    }
    if (e.key === "Escape") {
      if (isOpen) {
        e.preventDefault();
        e.stopPropagation();
        closeSearchSuggestions(source);
        return;
      }
      if (field.input.value) {
        e.stopPropagation();
        field.input.value = "";
        applySearch("", { source, skipSuggestions: true });
      }
    }
  });

  if (field.clearBtn) {
    field.clearBtn.addEventListener("click", () => {
      field.input.value = "";
      applySearch("", { source, skipSuggestions: true });
      field.input.focus({ preventScroll: true });
    });
  }

  if (field.bubble) {
    field.input.addEventListener("focus", () => expandSearch(field));
    field.input.addEventListener("blur", () => {
      if (!field.input.value) {
        field.bubble.classList.remove("is-expanded", "is-expanded-settled");
        if (field.clearBtn) field.clearBtn.style.visibility = "hidden";
      }
    });
    field.bubble.addEventListener("pointerdown", (e) => {
      if (isMobileViewport() && !field.bubble.classList.contains("is-expanded")) {
        e.preventDefault();
        expandSearch(field);
      }
    });
  }
}

function isMobileViewport() {
  return window.matchMedia("(max-width: 720px)").matches;
}

function scrollSearchIntoView(bubble) {
  if (!bubble) return;
  const row = bubble.closest(".toolbar-scroll");
  if (!row) return;
  const rowRect = row.getBoundingClientRect();
  const bubbleRect = bubble.getBoundingClientRect();
  const pad = 12;
  if (bubbleRect.right > rowRect.right - pad) {
    row.scrollBy({ left: bubbleRect.right - rowRect.right + pad, behavior: "smooth" });
  } else if (bubbleRect.left < rowRect.left + pad) {
    row.scrollBy({ left: bubbleRect.left - rowRect.left - pad, behavior: "smooth" });
  }
}

/** Keep the clear-filters chip fully visible inside the horizontal toolbar. */
function scrollClearFiltersIntoView(clearBtn) {
  if (!clearBtn || clearBtn.hidden) return;
  const row = clearBtn.closest(".toolbar-scroll");
  if (!row) return;
  requestAnimationFrame(() => {
    const rowRect = row.getBoundingClientRect();
    const btnRect = clearBtn.getBoundingClientRect();
    const pad = 12;
    if (btnRect.right > rowRect.right - pad) {
      row.scrollBy({ left: btnRect.right - rowRect.right + pad, behavior: "smooth" });
    } else if (btnRect.left < rowRect.left + pad) {
      row.scrollBy({ left: btnRect.left - rowRect.left - pad, behavior: "smooth" });
    }
  });
}

function expandSearch(field) {
  if (!field?.bubble) return;
  field.bubble.classList.add("is-expanded");
  if (field.clearBtn) {
    field.clearBtn.hidden = false;
    if (!field.input.value) {
      field.clearBtn.style.visibility = "hidden";
      field.clearBtn.tabIndex = -1;
    }
  }
  if (document.activeElement !== field.input) {
    field.input.focus({ preventScroll: true });
  }
  clearTimeout(expandSearch._settleTimer);
  expandSearch._settleTimer = setTimeout(() => {
    field.bubble.classList.add("is-expanded-settled");
    scrollSearchIntoView(field.bubble);
  }, 220);
}

for (const field of SEARCH_FIELDS) {
  wireSearchField(field.source);
}

/* ------------------------------ Rendering ---------------------- */

function render() {
  lastRenderedSignature = JSON.stringify(deals);
  syncSearchInputsFromState();
  if (activeTab === "board") {
    renderFilters(filtersEl, clearFiltersBtn);
    renderBoard();
  } else if (activeTab === "pipeline") {
    renderFilters(pipelineFiltersEl, pipelineClearFiltersBtn);
    renderPipeline();
  } else if (activeTab === "dashboard") {
    renderFilters(dashboardFiltersEl, dashboardClearFiltersBtn);
    renderDashboard();
  } else if (activeTab === "history") {
    renderHistory();
  } else if (activeTab === "knowledge") {
    renderKnowledge();
  } else if (activeTab === "tasks") {
    renderFilters(tasksFiltersEl, tasksClearFiltersBtn);
    renderTasksView();
  } else if (activeTab === "brand") {
    renderBrand();
  }
}

// Real weekly impressions for Mindaugas, from Zernio's daily aggregate.
// Held here so the live series can replace the example below. LinkedIn does
// not list personal posts, so this is the combined series for that account.
const BRAND_ZERNIO_WEEKLY = {
  name: "Mindaugas Katelynas",
  start: "2024-04-22",
  totals: {
    impressions: 1558,
    reach: 620,
    reactions: 14,
    comments: 3,
    shares: 0,
    sends: 2,
    engagementRate: 1.22,
  },
  weeklyImpressions: [0,7,0,0,2,4,0,0,0,0,0,1,0,0,2,0,0,0,1,0,0,0,0,0,0,0,0,0,0,0,0,2,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,381,18,7,14,8,1,4,3,0,0,0,1,0,0,5,7,1,0,0,2,0,3,5,0,6,0,0,5,9,5,6,0,5,3,125,12,29,13,12,5,5,12,4,2,4,35,0,13,5,25,10,12,5,17,695],
};

// Seeded 30-day example. Shapes are scaled to the account totals so the
// cards, the split bar, and the lines describe the same numbers.
// The unfiltered headline keeps two figures from the wireframe (+27% and
// +129 followers) that do not add up from the rows; filters derive from the rows.
const BRAND_DAYS = 30;
const BRAND_RANGE_START = new Date(2026, 9, 16);
const BRAND_PLOT = { w: 880, h: 292, l: 52, r: 40, t: 16, b: 32 };
const BRAND_SVG = "http://www.w3.org/2000/svg";

const BRAND_EXAMPLE = {
  previousImpressions: 15187,
  headline: {
    impressionDelta: "+27%",
    newFollowers: "+129",
    followerDelta: "+42%",
    engagement: "2.5%",
    engagementDelta: "+0.1 pp",
  },
  accounts: [
    {
      id: "labs",
      name: "MHN Labs",
      role: "Company page · @mhnlabs",
      color: "#8d887e",
      posts: { linkedin: 2, x: 1 },
      shape: [30,28,32,36,42,40,38,34,40,46,44,38,36,42,54,50,46,42,38,44,50,46,42,38,36,34,32,30,36,40],
      networks: {
        linkedin: { followers: 302, followerDelta: 19, impressions: 2183, impressionDelta: 19, engagement: 2.2, engagementDelta: -0.2, visits: 115, visitDelta: 21 },
        x: { followers: 117, followerDelta: 0, impressions: 366, impressionDelta: 59, engagement: 2.7, engagementDelta: -0.1, visits: 14, visitDelta: -27 },
      },
    },
    {
      id: "marius",
      name: "Marius Vaičiulis",
      role: "Chairman & CTO",
      color: "#c4543a",
      posts: { linkedin: 5, x: 4 },
      shape: [120,100,90,80,70,65,80,110,160,230,300,200,140,110,100,110,140,170,200,240,300,380,480,560,420,260,180,140,110,90],
      networks: {
        linkedin: { followers: 1294, followerDelta: 51, impressions: 6486, impressionDelta: 27, engagement: 2.6, engagementDelta: 0.4, visits: 227, visitDelta: 14 },
        x: { followers: 386, followerDelta: 21, impressions: 2532, impressionDelta: 12, engagement: 2.8, engagementDelta: 0.1, visits: 40, visitDelta: 18 },
      },
    },
    {
      id: "mindaugas",
      name: "Mindaugas Katelynas",
      role: "CEO",
      color: "#141413",
      posts: { linkedin: 5, x: 2 },
      shape: [50,60,90,140,220,340,300,180,130,100,80,70,65,60,70,80,90,75,65,60,70,90,110,100,85,70,60,55,50,48],
      networks: {
        linkedin: { followers: 657, followerDelta: 37, impressions: 6041, impressionDelta: -24, engagement: 2.5, engagementDelta: 0, visits: 210, visitDelta: 1 },
        x: { followers: 238, followerDelta: 11, impressions: 766, impressionDelta: -8, engagement: 2.2, engagementDelta: 0, visits: 20, visitDelta: 18 },
      },
    },
  ],
  signals: {
    searches: {
      name: "Branded searches “MHN Labs”",
      sourceMark: "google",
      fine: "Google search impressions of name queries",
      value: 259,
      previous: 140,
      shape: [12,13,12,11,12,11,10,11,10,9,8,9,8,7,8,9,8,7,7,8,9,10,9,8,10,12,14,16,15,13],
      color: "#c4543a",
    },
    visits: {
      name: "Direct website visits",
      source: "mhnlabs.com",
      fine: "Homepage + contact, excl. office IPs",
      value: 1249,
      previous: 1174,
      shape: [32,70,48,36,58,74,62,40,30,52,78,60,34,28,46,64,80,50,36,48,66,84,58,40,32,50,68,44,30,36],
      color: "#141413",
    },
    leads: {
      name: "Inbound leads",
      source: "Deals",
      fine: "New deals with source = inbound",
      value: 7,
      previous: 4,
      days: [0,0,0,0,0,0,0,0,0,0,1,0,1,0,0,1,0,0,1,0,0,1,0,1,0,1,0,0,0,0],
      color: "#141413",
    },
  },
  posts: [
    {
      id: "mk-li",
      accountId: "mindaugas",
      network: "linkedin",
      day: 5,
      time: "08:30",
      n: 1,
      sketch: true,
      text: "First line of the post text goes here, truncated after one line…",
      stats: { Impressions: "1,011", Reach: "505", Reactions: "20", Comments: "4", Shares: "2", Saves: "3", Engagement: "2.8%", "Followers gained": "+5" },
    },
    {
      id: "mv-li",
      accountId: "marius",
      network: "linkedin",
      day: 10,
      time: "09:15",
      n: 2,
      text: "Example post on the first Marius spike.",
    },
    {
      id: "mk-x",
      accountId: "mindaugas",
      network: "x",
      day: 20,
      time: "18:05",
      n: 3,
      text: "Example post on X.",
    },
    {
      id: "mv-x",
      accountId: "marius",
      network: "x",
      day: 24,
      time: "11:30",
      n: 4,
      sketch: true,
      text: "First line of the X post text goes here, truncated…",
      stats: { Impressions: "828", Likes: "16", Replies: "3", Reposts: "3", Quotes: "1", Bookmarks: "2", "Profile visits": "11", "Link clicks": "9", Engagement: "2.9%", "Followers gained": "+2" },
    },
    {
      id: "mv-li-2",
      accountId: "marius",
      network: "linkedin",
      day: 27,
      time: "13:40",
      n: 5,
      text: "Example post after the podcast.",
    },
  ],
  events: [
    { id: "conf", day: 9, type: "conference", mark: "C", name: "Conference talk — Event name", who: "Marius", linkedin: 60, x: 17, search: 68, leads: "3" },
    { id: "pod", day: 21, type: "podcast", mark: "P", name: "Podcast episode — Show name", who: "Both", linkedin: 162, x: 124, search: 62, leads: "3", leadsNote: "3 days so far", blurb: "Next 7 days: impressions +154%, followers +40, opens 3" },
  ],
};

const brandUi = {
  period: "30d",
  rangeStart: brandIsoDate(brandDay(0)),
  rangeEnd: brandIsoDate(brandDay(BRAND_DAYS - 1)),
  network: "all",
  account: "all",
  eventType: "all",
};

let brandPageBuilt = false;
let brandTipTimer = 0;
let brandRangeHideTimer = 0;

const BRAND_LINKEDIN_PATH = "M20.45 20.45h-3.55v-5.57c0-1.33-.03-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28zM5.34 7.43a2.06 2.06 0 1 1 0-4.12 2.06 2.06 0 0 1 0 4.12zM7.12 20.45H3.56V9h3.56v11.45zM22.23 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.46c.98 0 1.77-.77 1.77-1.73V1.73C24 .77 23.21 0 22.23 0z";
const BRAND_X_PATH = "M18.24 2.25h3.31l-7.23 8.26 8.5 11.24h-6.66l-5.09-6.72-5.83 6.72H1.94l7.73-8.91L1.25 2.25h6.83l4.71 6.23 5.45-6.23zm-1.16 17.52h1.83L7.08 4.13H5.12l11.96 15.64z";

function brandScaleShape(shape, total) {
  const sum = shape.reduce((totalWeight, weight) => totalWeight + weight, 0);
  const values = shape.map((weight) => Math.floor((weight / sum) * total));
  let drift = total - values.reduce((totalValue, value) => totalValue + value, 0);
  const order = values.map((_, index) => index).sort((a, b) => shape[b] - shape[a]);
  let step = 0;
  while (drift > 0) {
    values[order[step % order.length]] += 1;
    drift -= 1;
    step += 1;
  }
  return values;
}

function brandDailyImpressions() {
  const daily = {};
  for (const account of BRAND_EXAMPLE.accounts) {
    daily[account.id] = {
      linkedin: brandScaleShape(account.shape, account.networks.linkedin.impressions),
      x: brandScaleShape(account.shape, account.networks.x.impressions),
    };
  }
  return daily;
}

const BRAND_DAILY = brandDailyImpressions();
const BRAND_SEARCHES = brandScaleShape(BRAND_EXAMPLE.signals.searches.shape, BRAND_EXAMPLE.signals.searches.value);
const BRAND_VISITS = brandScaleShape(BRAND_EXAMPLE.signals.visits.shape, BRAND_EXAMPLE.signals.visits.value);

function brandDay(index) {
  const date = new Date(BRAND_RANGE_START);
  date.setDate(date.getDate() + index);
  return date;
}

function brandIsoDate(date) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function brandParseIso(value) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function brandRangeLabel(startIso, endIso) {
  const start = brandParseIso(startIso);
  const end = brandParseIso(endIso);
  const sameYear = start.getFullYear() === end.getFullYear();
  const startText = start.toLocaleDateString("en-GB", sameYear
    ? { day: "numeric", month: "short" }
    : { day: "numeric", month: "short", year: "numeric" });
  const endText = end.toLocaleDateString("en-GB", sameYear
    ? { day: "numeric", month: "short" }
    : { day: "numeric", month: "short", year: "numeric" });
  return `${startText} – ${endText}`;
}

function brandShiftRange(endIso, days) {
  const end = brandParseIso(endIso);
  const start = new Date(end);
  start.setDate(end.getDate() - (days - 1));
  return { start: brandIsoDate(start), end: endIso };
}

function brandYearRange(endIso) {
  const start = brandParseIso(endIso);
  start.setFullYear(start.getFullYear() - 1);
  start.setDate(start.getDate() + 1);
  return { start: brandIsoDate(start), end: endIso };
}

function brandPeriodForRange(start, end) {
  const seedEnd = brandIsoDate(brandDay(BRAND_DAYS - 1));
  if (end !== seedEnd) return "custom";
  if (start === brandIsoDate(brandDay(0))) return "30d";
  if (start === brandShiftRange(seedEnd, 90).start) return "90d";
  if (start === brandYearRange(seedEnd).start) return "12m";
  return "custom";
}

function brandApplyPeriod(id) {
  const end = brandIsoDate(brandDay(BRAND_DAYS - 1));
  if (id === "30d") {
    brandUi.rangeStart = brandIsoDate(brandDay(0));
    brandUi.rangeEnd = end;
  } else if (id === "90d") {
    const range = brandShiftRange(end, 90);
    brandUi.rangeStart = range.start;
    brandUi.rangeEnd = range.end;
  } else if (id === "12m") {
    const range = brandYearRange(end);
    brandUi.rangeStart = range.start;
    brandUi.rangeEnd = range.end;
  }
  brandUi.period = id;
}

function brandCommitRange() {
  const startInput = document.getElementById("brandRangeStart");
  const endInput = document.getElementById("brandRangeEnd");
  let start = startInput.value;
  let end = endInput.value;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end)) return;
  if (start > end) {
    [start, end] = [end, start];
    startInput.value = start;
    endInput.value = end;
  }
  brandUi.rangeStart = start;
  brandUi.rangeEnd = end;
  brandUi.period = brandPeriodForRange(start, end);
  brandPaint();
}

function brandOnRangePicked(event) {
  const input = event.currentTarget;
  brandCommitRange();
  const next = input.id === "brandRangeStart"
    ? document.getElementById("brandRangeEnd")
    : document.querySelector(".brand-range");
  setTimeout(() => {
    if (next) next.focus();
  }, 0);
}

function brandToggleRangeMenu() {
  const menu = document.querySelector("[data-brand-menu='brandRange']");
  const button = menu.querySelector(".brand-range");
  const willOpen = !menu.classList.contains("is-open");
  brandCloseMenus();
  if (!willOpen) return;
  menu.classList.add("is-open");
  button.setAttribute("aria-expanded", "true");
  document.getElementById("brandRangeStart").focus();
}

function brandDayLabel(index, withYear = false) {
  return brandDay(index).toLocaleDateString("en-GB", withYear
    ? { day: "numeric", month: "short", year: "numeric" }
    : { day: "numeric", month: "short" });
}

function brandNum(value) {
  return Math.round(value).toLocaleString("en-GB");
}

function brandSigned(value, suffix = "") {
  const body = `${brandNum(Math.abs(value))}${suffix}`;
  if (value > 0) return `+${body}`;
  if (value < 0) return `−${body}`;
  return `+0${suffix}`;
}

function brandDeltaClass(value) {
  if (value > 0) return "is-up";
  if (value < 0) return "is-down";
  return "is-flat";
}

function brandVisibleAccounts() {
  if (brandUi.account === "all") return BRAND_EXAMPLE.accounts;
  return BRAND_EXAMPLE.accounts.filter((account) => account.id === brandUi.account);
}

function brandVisibleNetworks() {
  if (brandUi.network === "all") return ["linkedin", "x"];
  return [brandUi.network];
}

function brandIsFullExample() {
  return brandUi.account === "all" && brandUi.network === "all";
}

function brandPostVisible(post) {
  if (brandUi.network !== "all" && post.network !== brandUi.network) return false;
  if (brandUi.account !== "all" && post.accountId !== brandUi.account) return false;
  return true;
}

function brandEventVisible(event) {
  return brandUi.eventType === "all" || event.type === brandUi.eventType;
}

function brandEl(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function brandMark(kind) {
  const names = { linkedin: "LinkedIn", x: "X", google: "Google" };
  const mark = brandEl("span", `brand-mark brand-mark-${kind}`);
  mark.setAttribute("role", "img");
  mark.setAttribute("aria-label", names[kind] || kind);
  const svg = brandSvg("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" });
  if (kind === "linkedin") {
    svg.append(brandSvg("path", { fill: "#0A66C2", d: BRAND_LINKEDIN_PATH }));
  } else if (kind === "x") {
    svg.append(brandSvg("path", { fill: "currentColor", d: BRAND_X_PATH }));
  } else if (kind === "google") {
    const parts = [
      ["#4285F4", "M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"],
      ["#34A853", "M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"],
      ["#FBBC05", "M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"],
      ["#EA4335", "M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"],
    ];
    for (const [fill, d] of parts) svg.append(brandSvg("path", { fill, d }));
  }
  mark.append(svg);
  return mark;
}

function brandMarked(kind, text) {
  const span = brandEl("span", "brand-with-mark");
  span.append(brandMark(kind));
  if (text) span.append(document.createTextNode(text));
  return span;
}

function brandSvg(name, attrs) {
  const node = document.createElementNS(BRAND_SVG, name);
  for (const [key, value] of Object.entries(attrs || {})) {
    if (value != null) node.setAttribute(key, String(value));
  }
  return node;
}

function brandDayStamp(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

function brandChartCount() {
  const start = brandDayStamp(brandParseIso(brandUi.rangeStart));
  const end = brandDayStamp(brandParseIso(brandUi.rangeEnd));
  return Math.max(1, Math.round((end - start) / 86400000) + 1);
}

function brandChartDate(offset) {
  const date = brandParseIso(brandUi.rangeStart);
  date.setDate(date.getDate() + offset);
  return date;
}

function brandChartOffset(date) {
  const diff = Math.round((brandDayStamp(date) - brandDayStamp(brandParseIso(brandUi.rangeStart))) / 86400000);
  if (diff < 0 || diff >= brandChartCount()) return null;
  return diff;
}

function brandSeedIndex(date) {
  const diff = Math.round((brandDayStamp(date) - brandDayStamp(brandDay(0))) / 86400000);
  if (diff < 0 || diff >= BRAND_DAYS) return null;
  return diff;
}

function brandRangeHasExample() {
  for (let offset = 0; offset < brandChartCount(); offset += 1) {
    if (brandSeedIndex(brandChartDate(offset)) != null) return true;
  }
  return false;
}

function brandAxisOffsets(count) {
  if (count <= 1) return [0];
  if (count <= 31) {
    const offsets = [];
    for (let index = 0; index < count; index += 5) offsets.push(index);
    return offsets;
  }
  const crossesYear = brandChartDate(0).getFullYear() !== brandChartDate(count - 1).getFullYear();
  const target = crossesYear ? 5 : 6;
  const offsets = [];
  for (let step = 0; step < target; step += 1) {
    offsets.push(Math.round((step * (count - 1)) / (target - 1)));
  }
  return [...new Set(offsets)];
}

function brandChartLabel(date) {
  const count = brandChartCount();
  const withYear = brandChartDate(0).getFullYear() !== brandChartDate(count - 1).getFullYear();
  return date.toLocaleDateString("en-GB", withYear
    ? { day: "numeric", month: "short", year: "numeric" }
    : { day: "numeric", month: "short" });
}

function brandX(offset) {
  const inner = BRAND_PLOT.w - BRAND_PLOT.l - BRAND_PLOT.r;
  const span = Math.max(1, brandChartCount() - 1);
  return BRAND_PLOT.l + (offset / span) * inner;
}

function brandY(value, max) {
  const inner = BRAND_PLOT.h - BRAND_PLOT.t - BRAND_PLOT.b;
  return BRAND_PLOT.t + (1 - value / max) * inner;
}

function brandAxisMax(peak) {
  const caps = [20, 50, 100, 150, 250, 400, 600, 800, 1000, 1250, 1500, 2000, 2500];
  return caps.find((cap) => cap >= peak * 1.12) || Math.ceil(peak / 250) * 250;
}

function brandSmoothPath(points) {
  if (!points.length) return "";
  const fmt = (n) => n.toFixed(1);
  let d = `M ${fmt(points[0].x)} ${fmt(points[0].y)}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const from = points[i];
    const to = points[i + 1];
    const mid = (from.x + to.x) / 2;
    d += ` C ${fmt(mid)} ${fmt(from.y)}, ${fmt(mid)} ${fmt(to.y)}, ${fmt(to.x)} ${fmt(to.y)}`;
  }
  return d;
}

function brandLine(values, max, color) {
  const points = [];
  for (let offset = 0; offset < brandChartCount(); offset += 1) {
    const seed = brandSeedIndex(brandChartDate(offset));
    if (seed == null || values[seed] == null) continue;
    points.push({ x: brandX(offset), y: brandY(values[seed], max) });
  }
  if (points.length === 1) {
    return brandSvg("circle", { cx: points[0].x, cy: points[0].y, r: 2.5, fill: color });
  }
  return brandSvg("path", {
    d: points.length ? brandSmoothPath(points) : "",
    fill: "none",
    stroke: color,
    "stroke-width": 2,
    "stroke-linejoin": "round",
    "stroke-linecap": "round",
    "vector-effect": "non-scaling-stroke",
  });
}

function brandFrame(svg, max, ticks, rightLabel) {
  const { w, h, l, r, t, b } = BRAND_PLOT;
  for (const tick of ticks) {
    const y = brandY(tick, max);
    svg.append(brandSvg("line", {
      x1: l, x2: w - r, y1: y, y2: y,
      stroke: "#e7e4da",
      "stroke-width": 1,
      "vector-effect": "non-scaling-stroke",
    }));
    const left = brandSvg("text", { x: l - 8, y: y + 4, "text-anchor": "end", "data-font-px": "12" });
    left.textContent = brandNum(tick);
    svg.append(left);
    if (rightLabel) {
      const rightValue = Math.round((tick / max) * rightLabel.max);
      const right = brandSvg("text", { x: w - r + 8, y: y + 4, "data-font-px": "12" });
      right.textContent = brandNum(rightValue);
      svg.append(right);
    }
  }
  for (const offset of brandAxisOffsets(brandChartCount())) {
    const label = brandSvg("text", { x: brandX(offset), y: h - 8, "text-anchor": "middle", "data-font-px": "12" });
    label.textContent = brandChartLabel(brandChartDate(offset));
    svg.append(label);
  }
  const cross = brandSvg("line", {
    class: "brand-crosshair",
    x1: 0, x2: 0, y1: t, y2: h - b,
    stroke: "#8a877e",
    "stroke-width": 1,
    "stroke-dasharray": "3 3",
    "vector-effect": "non-scaling-stroke",
    visibility: "hidden",
    "pointer-events": "none",
  });
  svg.append(cross);
}

function brandEventTime(event) {
  if (event.date) {
    const [year, month, day] = event.date.split("-").map(Number);
    return new Date(year, month - 1, day);
  }
  return brandDay(event.day);
}

function brandEventLabel(event) {
  return brandEventTime(event).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

function brandEventDateValue(event) {
  const date = brandEventTime(event);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function brandEventIndex(event) {
  return brandChartOffset(brandEventTime(event));
}

function brandEventMarks(svg) {
  const base = BRAND_PLOT.h - BRAND_PLOT.b;
  const seen = new Map();
  for (const event of BRAND_EXAMPLE.events) {
    if (!brandEventVisible(event)) continue;
    const index = brandEventIndex(event);
    if (index == null) continue;
    const slot = seen.get(index) || 0;
    seen.set(index, slot + 1);
    const x = brandX(index) + slot * 18;
    const group = brandSvg("g");
    const title = brandSvg("title");
    title.textContent = `${event.name} · ${brandEventLabel(event)}`;
    const line = brandSvg("line", {
      x1: x, x2: x, y1: BRAND_PLOT.t, y2: base,
      stroke: "#b7b2a6",
      "stroke-width": 1,
      "stroke-dasharray": "2 3",
      "vector-effect": "non-scaling-stroke",
      "pointer-events": "none",
    });
    const hit = brandSvg("g", { class: "brand-event-marker", tabindex: "0", role: "button" });
    hit.dataset.eventId = event.id;
    hit.append(brandSvg("circle", { cx: x, cy: base, r: 14, fill: "transparent" }));
    const circle = brandSvg("circle", {
      cx: x, cy: base, r: 8,
      fill: "#fff",
      stroke: "#141413",
      "stroke-width": 1.4,
      "vector-effect": "non-scaling-stroke",
    });
    const letter = brandSvg("text", {
      x, y: base + 3.5, "text-anchor": "middle",
      fill: "#141413", "font-size": 9, "font-weight": 700, "data-font-px": "9",
    });
    letter.textContent = event.mark;
    hit.append(title, circle, letter);
    group.append(line, hit);
    svg.append(group);
  }
}

function brandAccountSeries(account) {
  const linkedin = BRAND_DAILY[account.id].linkedin;
  const x = BRAND_DAILY[account.id].x;
  return linkedin.map((value, index) => {
    if (brandUi.network === "linkedin") return value;
    if (brandUi.network === "x") return x[index];
    return value + x[index];
  });
}

function brandMakeSvg(label) {
  const svg = brandSvg("svg", {
    viewBox: `0 0 ${BRAND_PLOT.w} ${BRAND_PLOT.h}`,
    role: "img",
    "aria-label": label,
  });
  return svg;
}

function brandMountMarkers(svg, seriesByAccount) {
  for (const post of BRAND_EXAMPLE.posts) {
    if (!brandPostVisible(post)) continue;
    const account = BRAND_EXAMPLE.accounts.find((item) => item.id === post.accountId);
    const offset = brandChartOffset(brandDay(post.day));
    if (offset == null) continue;
    const value = seriesByAccount[post.accountId][post.day];
    const max = svg.dataset.max;
    const x = brandX(offset);
    const y = brandY(value, Number(max));
    const group = brandSvg("g", { class: "brand-marker", tabindex: "0", role: "button" });
    group.dataset.postId = post.id;
    group.append(brandSvg("circle", { cx: x, cy: y, r: 12, fill: "transparent" }));
    group.append(brandSvg("circle", {
      cx: x,
      cy: y,
      r: 5,
      fill: "#fff",
      stroke: "#141413",
      "stroke-width": 1.2,
      "vector-effect": "non-scaling-stroke",
    }));
    const glyphSize = 6;
    const glyph = brandSvg("svg", {
      x: x - glyphSize / 2,
      y: y - glyphSize / 2,
      width: glyphSize,
      height: glyphSize,
      viewBox: "0 0 24 24",
      "aria-hidden": "true",
    });
    glyph.append(brandSvg("path", post.network === "x"
      ? { fill: "#141413", d: BRAND_X_PATH }
      : { fill: "#0A66C2", d: BRAND_LINKEDIN_PATH }));
    group.append(glyph);
    const title = brandSvg("title");
    title.textContent = `${account.name}, ${post.network === "x" ? "X" : "LinkedIn"} post, ${brandDayLabel(post.day, true)}`;
    group.append(title);
    svg.append(group);
  }
}

function brandTipNode(post) {
  const account = BRAND_EXAMPLE.accounts.find((item) => item.id === post.accountId);
  const tip = brandEl("article", `brand-tip${post.sketch ? " is-sketch" : ""}`);
  tip.dataset.postId = post.id;
  tip.hidden = true;
  tip.append(brandEl("h4", "brand-tip-who", account.name));
  const when = brandEl("p", "brand-tip-when");
  when.append(brandMark(post.network), document.createTextNode(` · ${brandDayLabel(post.day, true)}, ${post.time}`));
  tip.append(when);
  tip.append(brandEl("p", "brand-tip-text", post.text));
  const stats = brandEl("div", "brand-tip-stats");
  const rows = post.stats || {
    Impressions: brandNum(brandAccountSeries(account)[post.day]),
    Note: "Example marker",
  };
  for (const [label, value] of Object.entries(rows)) {
    const row = brandEl("div");
    row.append(brandEl("span", null, label));
    row.append(brandEl("b", null, value));
    stats.append(row);
  }
  tip.append(stats);
  const foot = brandEl("div", "brand-tip-foot");
  foot.append(brandMarked(post.network, " · example"));
  const open = brandEl("button", "brand-tip-open", "Open post");
  open.type = "button";
  open.addEventListener("click", (event) => {
    event.stopPropagation();
    brandShowSoon(open, "Post links will open the live post once the account is connected.");
  });
  foot.append(open);
  tip.append(foot);
  tip.addEventListener("mouseenter", () => clearTimeout(brandTipTimer));
  tip.addEventListener("mouseleave", brandScheduleHideTips);
  return tip;
}

function brandPlaceTip(tip, post, max) {
  const account = BRAND_EXAMPLE.accounts.find((item) => item.id === post.accountId);
  const offset = brandChartOffset(brandDay(post.day));
  if (offset == null) return;
  const value = brandAccountSeries(account)[post.day];
  const x = brandX(offset);
  const y = brandY(value, max);
  const xPercent = (x / BRAND_PLOT.w) * 100;
  const yPercent = (y / BRAND_PLOT.h) * 100;
  const shift = xPercent > 70 ? "-86%" : xPercent < 24 ? "-6%" : "-32%";
  const below = y < BRAND_PLOT.t + (BRAND_PLOT.h - BRAND_PLOT.t - BRAND_PLOT.b) * 0.62;
  tip.style.left = `${xPercent}%`;
  tip.style.top = `${yPercent}%`;
  tip.style.transform = below ? `translate(${shift}, 16px)` : `translate(${shift}, calc(-100% - 14px))`;
}

function brandHideTips() {
  const overlay = document.querySelector("#brandImprPlot .brand-overlay");
  if (!overlay) return;
  for (const tip of overlay.querySelectorAll(".brand-tip")) tip.hidden = true;
}

function brandShowMatchedTip(match) {
  clearTimeout(brandTipTimer);
  const overlay = document.querySelector("#brandImprPlot .brand-overlay");
  if (!overlay) return;
  for (const tip of overlay.querySelectorAll(".brand-tip")) tip.hidden = !match(tip);
}

function brandShowTip(id) {
  brandShowMatchedTip((tip) => tip.dataset.postId === id);
}

function brandShowEventTip(id) {
  brandShowMatchedTip((tip) => tip.dataset.eventId === id);
}

function brandScheduleHideTips() {
  clearTimeout(brandTipTimer);
  brandTipTimer = setTimeout(brandHideTips, 80);
}

function brandEventTipNode(event) {
  const tip = brandEl("article", "brand-tip");
  tip.dataset.eventId = event.id;
  tip.hidden = true;
  const when = brandEventTime(event).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  tip.append(brandEl("p", "brand-tip-when", `${brandEventTypeMeta(event.type).label} · ${when} · ${event.who}`));
  tip.append(brandEl("h4", "brand-tip-who", event.name));
  let body = event.blurb || "";
  if (!body) {
    const bits = [];
    if (typeof event.linkedin === "number") bits.push(`LinkedIn ${brandSigned(event.linkedin, "%")}`);
    if (typeof event.x === "number") bits.push(`X ${brandSigned(event.x, "%")}`);
    if (typeof event.search === "number") bits.push(`search ${brandSigned(event.search, "%")}`);
    if (event.leads != null && event.leads !== "") bits.push(`leads ${event.leads}${event.leadsNote ? ` (${event.leadsNote})` : ""}`);
    body = bits.length ? `Next 7 days: ${bits.join(", ")}` : "The 7-day change fills in from the timeline.";
  }
  tip.append(brandEl("p", "brand-tip-text", body));
  const foot = brandEl("div", "brand-tip-foot");
  const open = event.link ? document.createElement("a") : brandEl("button");
  open.className = "brand-tip-open";
  open.textContent = "Open source";
  if (event.link) {
    open.href = event.link;
    open.target = "_blank";
    open.rel = "noopener noreferrer";
    open.addEventListener("click", (click) => click.stopPropagation());
  } else {
    open.type = "button";
    open.addEventListener("click", (click) => {
      click.stopPropagation();
      brandShowSoon(open, "Event links will open the source once events are stored.");
    });
  }
  foot.append(open);
  tip.append(foot);
  tip.addEventListener("mouseenter", () => clearTimeout(brandTipTimer));
  tip.addEventListener("mouseleave", brandScheduleHideTips);
  return tip;
}

function brandPlaceEventTip(tip, event, slot) {
  const x = brandX(brandEventIndex(event)) + slot * 18;
  const y = BRAND_PLOT.h - BRAND_PLOT.b;
  const xPercent = (x / BRAND_PLOT.w) * 100;
  const shift = xPercent > 70 ? "-86%" : xPercent < 24 ? "-6%" : "-32%";
  tip.style.left = `${xPercent}%`;
  tip.style.top = `${(y / BRAND_PLOT.h) * 100}%`;
  tip.style.transform = `translate(${shift}, calc(-100% - 16px))`;
}

function brandIndexFromClient(clientX, rect) {
  const count = brandChartCount();
  if (!rect.width || count <= 1) return 0;
  const viewX = ((clientX - rect.left) / rect.width) * BRAND_PLOT.w;
  const inner = BRAND_PLOT.w - BRAND_PLOT.l - BRAND_PLOT.r;
  const ratio = (viewX - BRAND_PLOT.l) / inner;
  return Math.max(0, Math.min(count - 1, Math.round(ratio * (count - 1))));
}

function brandMoveCrosshair(clientX) {
  const source = document.querySelector("#brandImprPlot svg");
  if (!source) return;
  const rect = source.getBoundingClientRect();
  const index = brandIndexFromClient(clientX, rect);
  for (const svg of document.querySelectorAll(".brand-plot svg")) {
    const line = svg.querySelector(".brand-crosshair");
    if (!line) continue;
    const x = brandX(index);
    line.setAttribute("x1", x);
    line.setAttribute("x2", x);
    line.setAttribute("visibility", "visible");
  }
}

function brandClearCrosshair() {
  for (const line of document.querySelectorAll(".brand-crosshair")) {
    line.setAttribute("visibility", "hidden");
  }
}

function brandBindMarker(marker, show) {
  marker.addEventListener("mouseenter", () => {
    clearTimeout(brandTipTimer);
    show();
  });
  marker.addEventListener("focus", show);
  marker.addEventListener("mouseleave", brandScheduleHideTips);
  marker.addEventListener("blur", brandHideTips);
}

function brandBindPlot(plot) {
  plot.addEventListener("mousemove", (event) => {
    if (event.target.closest(".brand-tip")) return;
    brandMoveCrosshair(event.clientX);
  });
  plot.addEventListener("mouseleave", () => {
    brandClearCrosshair();
    clearTimeout(brandTipTimer);
    brandHideTips();
  });
  for (const marker of plot.querySelectorAll(".brand-marker")) {
    brandBindMarker(marker, () => brandShowTip(marker.dataset.postId));
  }
  for (const marker of plot.querySelectorAll(".brand-event-marker")) {
    brandBindMarker(marker, () => brandShowEventTip(marker.dataset.eventId));
  }
}

function brandLegendItem(label, swatch) {
  const item = brandEl("li");
  item.append(swatch);
  item.append(label instanceof Node ? label : document.createTextNode(label));
  return item;
}

function brandSwatchLine(color) {
  const swatch = brandEl("span", "brand-swatch");
  swatch.style.color = color;
  return swatch;
}

function brandKpiCard(label, value, noteHtml, extra) {
  const card = brandEl("article", "dash-card brand-kpi");
  const heading = brandEl("h3", "dash-label");
  heading.append(label);
  card.append(heading);
  card.append(brandEl("p", "brand-kpi-value", value));
  if (noteHtml) {
    const note = brandEl("p", "brand-kpi-note");
    note.append(noteHtml);
    card.append(note);
  }
  if (extra) card.append(extra);
  return card;
}

function brandNote(deltaClass, lead, rest) {
  const wrap = document.createDocumentFragment();
  wrap.append(brandEl("span", `brand-delta ${deltaClass}`, lead));
  if (rest) wrap.append(document.createTextNode(` ${rest}`));
  return wrap;
}

function brandPaintKpis() {
  const mount = document.getElementById("brandKpis");
  const accounts = brandVisibleAccounts();
  const networks = brandVisibleNetworks();
  let impressions = 0;
  let linkedinImpr = 0;
  let xImpr = 0;
  let followers = 0;
  let engagementWeight = 0;
  let postsLi = 0;
  let postsX = 0;
  for (const account of accounts) {
    for (const network of networks) {
      const row = account.networks[network];
      impressions += row.impressions;
      followers += row.followerDelta;
      engagementWeight += row.impressions * row.engagement;
      if (network === "linkedin") {
        linkedinImpr += row.impressions;
        postsLi += account.posts.linkedin;
      } else {
        xImpr += row.impressions;
        postsX += account.posts.x;
      }
    }
  }
  const full = brandIsFullExample();
  const engagement = impressions ? engagementWeight / impressions : 0;
  const reachLabel = document.createDocumentFragment();
  if (brandUi.account === "all") {
    reachLabel.append("Combined reach (");
    networks.forEach((network, index) => {
      if (index) reachLabel.append(" + ");
      reachLabel.append(brandMark(network));
    });
    reachLabel.append(") · 30d · impressions");
  } else {
    reachLabel.append(accounts[0].name);
    if (networks.length === 1) {
      reachLabel.append(" · ");
      reachLabel.append(brandMark(networks[0]));
    }
    reachLabel.append(" · 30d · impressions");
  }
  const imprNote = full
    ? brandNote("is-up", BRAND_EXAMPLE.headline.impressionDelta, `vs prev. 30d (${brandNum(BRAND_EXAMPLE.previousImpressions)})`)
    : null;
  const imprCard = brandKpiCard(reachLabel, brandNum(impressions), imprNote);
  if (networks.length === 2 && impressions) {
    const liShare = Math.round((linkedinImpr / impressions) * 100);
    const split = brandEl("div", "brand-split");
    const liBar = brandEl("span", "brand-split-li");
    const xBar = brandEl("span", "brand-split-x");
    liBar.style.width = `${liShare}%`;
    xBar.style.width = `${100 - liShare}%`;
    split.append(liBar, xBar);
    const key = brandEl("div", "brand-split-key");
    key.append(
      brandMarked("linkedin", ` ${brandNum(linkedinImpr)} (${liShare}%)`),
      brandMarked("x", ` ${brandNum(xImpr)} (${100 - liShare}%)`),
    );
    imprCard.append(split, key);
  }
  const followerNote = full
    ? brandNote("is-up", BRAND_EXAMPLE.headline.followerDelta, "")
    : null;
  const followerValue = full ? BRAND_EXAMPLE.headline.newFollowers : brandSigned(followers);
  const engagementNote = full
    ? brandNote("is-up", BRAND_EXAMPLE.headline.engagementDelta, "")
    : null;
  const postBits = document.createDocumentFragment();
  const postParts = [];
  if (networks.includes("linkedin")) postParts.push(["linkedin", postsLi]);
  if (networks.includes("x")) postParts.push(["x", postsX]);
  postParts.forEach(([network, count], index) => {
    if (index) postBits.append(" · ");
    postBits.append(brandMarked(network, ` ${count}`));
  });
  const events = BRAND_EXAMPLE.events.filter(brandEventVisible);
  mount.replaceChildren(
    imprCard,
    brandKpiCard(
      brandUi.account === "all" ? "New followers (all accounts)" : "New followers",
      followerValue,
      followerNote,
    ),
    brandKpiCard(
      "Avg engagement (posts)",
      full ? BRAND_EXAMPLE.headline.engagement : `${engagement.toFixed(1)}%`,
      engagementNote,
    ),
    brandKpiCard("Posts published", brandNum(postsLi + postsX), postBits),
    brandKpiCard("Events logged", String(events.length)),
  );
}

function brandStat(value, delta, suffix) {
  const stat = brandEl("span", "brand-stat");
  stat.append(brandEl("b", null, value));
  stat.append(brandEl("small", `brand-delta ${brandDeltaClass(delta)}`, suffix));
  return stat;
}

function brandPaintAccounts() {
  const mount = document.getElementById("brandAccounts");
  mount.replaceChildren();
  const networks = brandVisibleNetworks();
  for (const account of BRAND_EXAMPLE.accounts) {
    const selected = brandUi.account === account.id;
    const muted = brandUi.account !== "all" && !selected;
    const card = brandEl("button", `dash-card brand-account${selected ? " is-selected" : ""}${muted ? " is-muted" : ""}`);
    card.type = "button";
    card.setAttribute("aria-pressed", selected ? "true" : "false");
    const head = brandEl("div", "brand-account-head");
    head.append(brandEl("h3", "brand-account-name", account.name), brandEl("p", "brand-account-role", account.role));
    const grid = brandEl("div", "brand-account-grid");
    grid.append(brandEl("span"));
    for (const label of ["Followers", "Impr.", "Eng.", "Visits"]) {
      grid.append(brandEl("span", "brand-col", label));
    }
    for (const network of networks) {
      const row = account.networks[network];
      const net = brandEl("span", "brand-net");
      net.append(brandMark(network));
      grid.append(net);
      grid.append(brandStat(brandNum(row.followers), row.followerDelta, brandSigned(row.followerDelta)));
      grid.append(brandStat(brandNum(row.impressions), row.impressionDelta, brandSigned(row.impressionDelta, "%")));
      grid.append(brandStat(`${row.engagement.toFixed(1)}%`, row.engagementDelta, row.engagementDelta > 0 ? `+${row.engagementDelta.toFixed(1)} pp` : row.engagementDelta < 0 ? `−${Math.abs(row.engagementDelta).toFixed(1)} pp` : "+0.0 pp"));
      grid.append(brandStat(brandNum(row.visits), row.visitDelta, brandSigned(row.visitDelta, "%")));
    }
    card.append(head, grid);
    card.addEventListener("click", () => {
      brandUi.account = selected ? "all" : account.id;
      brandCloseMenus();
      brandPaint();
    });
    mount.append(card);
  }
}

function brandSpark(values, color, bars) {
  const svg = brandSvg("svg", { class: "brand-spark", viewBox: "0 0 128 42", "aria-hidden": "true" });
  const max = Math.max(...values, 1);
  if (bars) {
    values.forEach((value, index) => {
      if (!value) return;
      const x = 4 + (index / (values.length - 1)) * 120;
      svg.append(brandSvg("rect", {
        x: x - 1.2,
        y: 42 - 28,
        width: 2.4,
        height: 28,
        rx: 1,
        fill: color,
      }));
    });
    return svg;
  }
  const points = values.map((value, index) => ({
    x: 2 + (index / (values.length - 1)) * 124,
    y: 4 + (1 - value / max) * 34,
  }));
  svg.append(brandSvg("path", {
    d: brandSmoothPath(points),
    fill: "none",
    stroke: color,
    "stroke-width": 1.6,
    "stroke-linecap": "round",
  }));
  return svg;
}

function brandPaintSignals() {
  const mount = document.getElementById("brandSignals");
  const spec = [
    [BRAND_EXAMPLE.signals.searches, BRAND_SEARCHES, false],
    [BRAND_EXAMPLE.signals.visits, BRAND_VISITS, false],
    [BRAND_EXAMPLE.signals.leads, BRAND_EXAMPLE.signals.leads.days, true],
  ];
  mount.replaceChildren();
  for (const [signal, series, bars] of spec) {
    const card = brandEl("article", "dash-card brand-signal");
    const head = brandEl("div", "brand-signal-head");
    const source = brandEl("p", "brand-source");
    if (signal.sourceMark) source.append(brandMark(signal.sourceMark));
    else source.textContent = signal.source;
    head.append(brandEl("h3", "brand-signal-name", signal.name), source);
    const body = brandEl("div", "brand-signal-body");
    const copy = brandEl("div");
    copy.append(brandEl("p", "brand-signal-value", brandNum(signal.value)));
    const delta = (signal.value - signal.previous) / signal.previous;
    const note = brandEl("p", "brand-signal-note");
    note.append(brandNote("is-up", brandSigned(Math.round(delta * 100), "%"), `vs prev. 30d (${brandNum(signal.previous)})`));
    copy.append(note);
    body.append(copy, brandSpark(series, signal.color, bars));
    card.append(head, body, brandEl("p", "brand-signal-fine", signal.fine));
    mount.append(card);
  }
}

function brandPaintImprChart() {
  const panel = document.getElementById("brandImprPanel");
  const accounts = brandVisibleAccounts();
  const series = {};
  let peak = 1;
  for (const account of accounts) {
    series[account.id] = brandAccountSeries(account);
    const visible = [];
    for (let offset = 0; offset < brandChartCount(); offset += 1) {
      const seed = brandSeedIndex(brandChartDate(offset));
      if (seed != null) visible.push(series[account.id][seed]);
    }
    if (visible.length) peak = Math.max(peak, ...visible);
  }
  const max = brandAxisMax(peak);
  const ticks = [];
  const step = max <= 100 ? max / 4 : max <= 400 ? max / 4 : 250;
  for (let tick = 0; tick <= max; tick += step) ticks.push(tick);

  panel.replaceChildren();
  const head = brandEl("div", "brand-panel-head");
  const title = brandEl("h3", "brand-panel-title");
  title.append("Impressions per account (");
  brandVisibleNetworks().forEach((network, index) => {
    if (index) title.append(" + ");
    title.append(brandMark(network));
  });
  title.append(") · daily");
  head.append(title);
  const legend = brandEl("ul", "brand-legend");
  for (const account of BRAND_EXAMPLE.accounts) {
    const item = brandLegendItem(account.name.split(" ")[0] === "MHN" ? "MHN Labs" : account.name.split(" ")[0], brandSwatchLine(account.color));
    if (brandUi.account !== "all" && brandUi.account !== account.id) item.classList.add("is-muted");
    legend.append(item);
  }
  const liDot = brandEl("span", "brand-dot");
  liDot.style.color = "#141413";
  const xDot = brandEl("span", "brand-dot");
  xDot.style.color = "#141413";
  legend.append(
    brandLegendItem(brandMark("linkedin"), liDot),
    brandLegendItem(brandMark("x"), xDot),
    ...BRAND_EVENT_TYPES.map((type) => brandLegendItem(type.label, Object.assign(brandEl("span", "brand-event-key"), { textContent: type.mark }))),
  );
  head.append(legend);

  const plot = brandEl("div", "brand-plot");
  plot.id = "brandImprPlot";
  const svg = brandMakeSvg(`Daily impressions by account, ${brandRangeLabel(brandUi.rangeStart, brandUi.rangeEnd)}. Example data.`);
  svg.dataset.max = String(max);
  brandFrame(svg, max, ticks);
  brandEventMarks(svg);
  for (const account of accounts) svg.append(brandLine(series[account.id], max, account.color));
  brandMountMarkers(svg, series);
  svg.append(svg.querySelector(".brand-crosshair"));
  const overlay = brandEl("div", "brand-overlay");
  for (const post of BRAND_EXAMPLE.posts) {
    if (!brandPostVisible(post) || brandChartOffset(brandDay(post.day)) == null) continue;
    const tip = brandTipNode(post);
    brandPlaceTip(tip, post, max);
    overlay.append(tip);
  }
  const eventSlots = new Map();
  for (const event of BRAND_EXAMPLE.events) {
    if (!brandEventVisible(event) || brandEventIndex(event) == null) continue;
    const index = brandEventIndex(event);
    const slot = eventSlots.get(index) || 0;
    eventSlots.set(index, slot + 1);
    const tip = brandEventTipNode(event);
    brandPlaceEventTip(tip, event, slot);
    overlay.append(tip);
  }
  plot.append(svg, overlay);
  panel.append(
    head,
    plot,
    brandEl("p", "brand-chart-foot", "Hover a numbered post or an event marker for its card. The line moves with the account, network, and date filters."),
  );
  brandBindPlot(plot);
}

function brandPaintSignalChart() {
  const panel = document.getElementById("brandSignalPanel");
  const max = 100;
  panel.replaceChildren();
  const head = brandEl("div", "brand-panel-head");
  head.append(brandEl("h3", "brand-panel-title", "Business signals · same timeline"));
  const legend = brandEl("ul", "brand-legend");
  legend.append(
    brandLegendItem(brandMarked("google", " Branded searches"), brandSwatchLine("#c4543a")),
    brandLegendItem("mhnlabs.com", brandSwatchLine("#141413")),
    brandLegendItem("Inbound leads", brandSwatchLine("#141413")),
  );
  legend.lastElementChild.querySelector(".brand-swatch").style.borderTopWidth = "6px";
  head.append(legend);

  const plot = brandEl("div", "brand-plot");
  plot.id = "brandSignalPlot";
  const svg = brandMakeSvg("Branded searches, direct visits, and inbound leads on the same dates. Example data.");
  brandFrame(svg, max, [0, 20, 40, 60, 80, 100], { max: 20 });
  brandEventMarks(svg);
  const base = BRAND_PLOT.h - BRAND_PLOT.b;
  BRAND_EXAMPLE.signals.leads.days.forEach((count, index) => {
    if (!count) return;
    const offset = brandChartOffset(brandDay(index));
    if (offset == null) return;
    const x = brandX(offset);
    const height = 46;
    const bar = brandSvg("rect", {
      x: x - 2.5,
      y: base - height,
      width: 5,
      height,
      rx: 1,
      fill: "#141413",
    });
    const title = brandSvg("title");
    title.textContent = `${brandDayLabel(index, true)}: ${count} inbound lead`;
    bar.append(title);
    svg.append(bar);
  });
  svg.append(brandLine(BRAND_VISITS, max, "#141413"));
  svg.append(brandLine(BRAND_SEARCHES.map((value) => (value / 20) * max), max, "#c4543a"));
  svg.append(svg.querySelector(".brand-crosshair"));
  plot.append(svg);
  panel.append(
    head,
    plot,
    brandEl("p", "brand-chart-foot", "Visits use the left axis (0–100 a day). Branded searches use the right axis (0–20 a day). Black bars mark days with an inbound lead. Both charts share one date axis, so the hover line stays in step."),
  );
  brandBindPlot(plot);
}

function brandPaintEvents() {
  const card = document.getElementById("brandEventsCard");
  card.replaceChildren();
  const head = brandEl("div", "brand-events-head");
  head.append(brandEl("h3", "brand-events-title", "Marketing events · last 30 days"));
  head.append(brandEl("p", "brand-events-note", "Δ = 7 days after vs 7 days before (all accounts)"));
  const wrap = brandEl("div", "brand-table-wrap");
  const table = brandEl("table", "brand-table");
  const thead = brandEl("thead");
  const headRow = brandEl("tr");
  for (const [label, numeric] of [
    ["Date", false],
    ["Type", false],
    ["Event", false],
    ["Who", false],
    ["Link", false],
  ]) {
    headRow.append(brandEl("th", numeric ? "is-num" : "", label));
  }
  for (const [kind, label] of [
    ["linkedin", "LinkedIn impression change"],
    ["x", "X impression change"],
    ["google", "Branded search change"],
  ]) {
    const th = brandEl("th", "is-num");
    th.setAttribute("aria-label", label);
    th.append(brandMark(kind), document.createTextNode(" Δ"));
    headRow.append(th);
  }
  headRow.append(brandEl("th", "is-num", "Leads (14d)"));
  thead.append(headRow);
  const tbody = brandEl("tbody");
  const events = [...BRAND_EXAMPLE.events].sort((a, b) => brandEventTime(a) - brandEventTime(b));
  for (const event of events) {
    if (!brandEventVisible(event)) continue;
    const row = brandEl("tr");
    row.dataset.eventId = event.id;
    row.append(brandEl("td", null, brandEventLabel(event)));
    const type = brandEl("td");
    type.append(brandEl("span", "brand-event-mark", event.mark));
    row.append(type);
    const name = brandEl("td");
    const nameButton = brandEl("button", "brand-event-name", event.name);
    nameButton.type = "button";
    nameButton.setAttribute("aria-label", `Edit ${event.name}`);
    nameButton.addEventListener("click", () => brandOpenEventDialog(event.id));
    name.append(nameButton);
    if (brandEventIndex(event) == null) {
      name.append(brandEl("span", "brand-event-aside", "Outside the chart range"));
    }
    row.append(name);
    row.append(brandEl("td", null, event.who));
    const linkCell = brandEl("td");
    if (event.link) {
      const link = document.createElement("a");
      link.className = "brand-linkish";
      link.href = event.link;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = "open";
      linkCell.append(link);
    } else if (event.added) {
      linkCell.className = "brand-pending";
      linkCell.textContent = "—";
    } else {
      const link = brandEl("button", "brand-linkish", "open");
      link.type = "button";
      link.addEventListener("click", (click) => {
        click.stopPropagation();
        brandShowSoon(link, "Event links will open the source once events are stored.");
      });
      linkCell.append(link);
    }
    row.append(linkCell);
    for (const delta of [event.linkedin, event.x, event.search]) {
      if (typeof delta !== "number") {
        row.append(brandEl("td", "is-num brand-pending", "—"));
      } else {
        row.append(brandEl("td", `is-num brand-delta ${brandDeltaClass(delta)}`, brandSigned(delta, "%")));
      }
    }
    const leads = typeof event.leads === "number" || (typeof event.leads === "string" && event.leads !== "")
      ? brandEl("td", "is-num", String(event.leads))
      : brandEl("td", "is-num brand-pending", "—");
    if (event.leadsNote) leads.append(brandEl("span", "brand-event-aside", event.leadsNote));
    row.append(leads);
    tbody.append(row);
  }
  if (!tbody.childElementCount) {
    const empty = brandEl("tr");
    const cell = brandEl("td", null, "No example events of that type.");
    cell.colSpan = 9;
    empty.append(cell);
    tbody.append(empty);
  }
  table.append(thead, tbody);
  wrap.append(table);
  card.append(head, wrap);
}

function brandPaintControls() {
  const page = document.querySelector(".brand-page");
  for (const button of page.querySelectorAll("[data-brand-period]")) {
    const on = button.dataset.brandPeriod === brandUi.period;
    button.classList.toggle("is-active", on);
    button.setAttribute("aria-pressed", on ? "true" : "false");
  }
  for (const button of page.querySelectorAll("[data-brand-network]")) {
    const on = button.dataset.brandNetwork === brandUi.network;
    button.classList.toggle("is-active", on);
    button.setAttribute("aria-pressed", on ? "true" : "false");
  }
  const accountLabel = brandUi.account === "all"
    ? "All 3"
    : BRAND_EXAMPLE.accounts.find((account) => account.id === brandUi.account).name;
  page.querySelector("[data-brand-account-label]").textContent = `Accounts: ${accountLabel}`;
  const eventLabel = brandUi.eventType === "all"
    ? "All types"
    : brandEventTypeMeta(brandUi.eventType).label;
  page.querySelector("[data-brand-event-label]").textContent = `Events: ${eventLabel}`;
  for (const button of page.querySelectorAll("[data-brand-account]")) {
    button.classList.toggle("is-active", button.dataset.brandAccount === brandUi.account);
  }
  for (const button of page.querySelectorAll("[data-brand-event]")) {
    button.classList.toggle("is-active", button.dataset.brandEvent === brandUi.eventType);
  }
  const rangeLabel = page.querySelector("[data-brand-range-label]");
  if (rangeLabel) rangeLabel.textContent = brandRangeLabel(brandUi.rangeStart, brandUi.rangeEnd);
  const rangeStart = document.getElementById("brandRangeStart");
  const rangeEnd = document.getElementById("brandRangeEnd");
  if (rangeStart) rangeStart.value = brandUi.rangeStart;
  if (rangeEnd) rangeEnd.value = brandUi.rangeEnd;
  const note = document.getElementById("brandPeriodNote");
  const hasExample = brandRangeHasExample();
  note.hidden = hasExample;
  note.textContent = hasExample
    ? ""
    : "The example series covers 16 Oct – 14 Nov, so this range has no daily points.";
}

function brandFitChartText(svg) {
  const width = svg.getBoundingClientRect().width;
  const viewWidth = svg.viewBox.baseVal.width;
  if (!width || !viewWidth) return;
  const scale = width / viewWidth;
  for (const text of svg.querySelectorAll("text")) {
    const px = Number(text.dataset.fontPx) || 12;
    text.setAttribute("font-size", (px / scale).toFixed(3));
  }
}

function brandFitAllChartText() {
  for (const svg of document.querySelectorAll(".brand-plot > svg")) brandFitChartText(svg);
}

function brandPaint() {
  if (!document.querySelector(".brand-page")) return;
  brandPaintControls();
  brandPaintKpis();
  brandPaintAccounts();
  brandPaintSignals();
  brandPaintImprChart();
  brandPaintSignalChart();
  brandPaintEvents();
  brandFitAllChartText();
}

function brandCloseMenus() {
  clearTimeout(brandRangeHideTimer);
  for (const menu of document.querySelectorAll("[data-brand-menu].is-open")) {
    menu.classList.remove("is-open");
    menu.querySelector(".brand-select, .brand-range")?.setAttribute("aria-expanded", "false");
  }
}

function brandCancelRangeHide() {
  clearTimeout(brandRangeHideTimer);
}

function brandScheduleRangeHide() {
  clearTimeout(brandRangeHideTimer);
  brandRangeHideTimer = setTimeout(() => {
    const menu = document.querySelector("[data-brand-menu='brandRange']");
    if (!menu?.classList.contains("is-open")) return;
    menu.classList.remove("is-open");
    menu.querySelector(".brand-range")?.setAttribute("aria-expanded", "false");
  }, 320);
}

function brandShowSoon(anchor, message) {
  const pop = document.getElementById("brandSoon");
  const page = document.querySelector(".brand-page");
  pop.textContent = message;
  pop.hidden = false;
  const anchorRect = anchor.getBoundingClientRect();
  const pageRect = page.getBoundingClientRect();
  const top = anchorRect.bottom - pageRect.top + page.scrollTop + 8;
  let left = anchorRect.left - pageRect.left;
  const width = Math.min(280, pageRect.width - 32);
  if (left + width > pageRect.width - 16) left = pageRect.width - width - 16;
  pop.style.top = `${top}px`;
  pop.style.left = `${Math.max(16, left)}px`;
  pop.style.width = `${width}px`;
}

function brandMenu(labelAttr, panel) {
  const menu = brandEl("div", "brand-menu");
  menu.dataset.brandMenu = labelAttr;
  const button = brandEl("button", "brand-select");
  button.type = "button";
  button.setAttribute("aria-expanded", "false");
  button.setAttribute("aria-haspopup", "true");
  const label = brandEl("span");
  label.dataset[labelAttr] = "";
  button.append(label, brandEl("span", "brand-select-caret"));
  button.addEventListener("click", (event) => {
    event.stopPropagation();
    const willOpen = !menu.classList.contains("is-open");
    brandCloseMenus();
    document.getElementById("brandSoon").hidden = true;
    if (willOpen) {
      menu.classList.add("is-open");
      button.setAttribute("aria-expanded", "true");
    }
  });
  menu.append(button, panel);
  return menu;
}

function brandBuildPage() {
  const page = brandEl("div", "brand-page");
  const intro = brandEl("header", "brand-intro");
  const copy = brandEl("div");
  copy.append(
    brandEl("p", "brand-kicker", "Example data"),
    brandEl("h1", "brand-title", "Brand — overview + timeline + business signals"),
    (() => {
      const lede = brandEl("p", "brand-lede");
      const bit = (mark, text) => {
        const span = brandEl("span", "brand-lede-bit");
        span.append(mark, text);
        return span;
      };
      lede.append(
        "Every number on this page is a seeded example, so the layout can be judged before ",
        bit(brandMark("linkedin"), ", "),
        bit(brandMark("x"), ", "),
        bit(brandMark("google"), " search, "),
        "mhnlabs.com, and deals are connected.",
      );
      return lede;
    })(),
  );
  intro.append(copy, brandEl("p", "brand-flag", "Example data only"));

  const toolbar = brandEl("div", "brand-toolbar");
  const periods = brandEl("div", "brand-seg");
  periods.setAttribute("role", "group");
  periods.setAttribute("aria-label", "Range");
  for (const [id, label] of [["30d", "30d"], ["90d", "90d"], ["12m", "12m"], ["custom", "Custom"]]) {
    const button = brandEl("button", null, label);
    button.type = "button";
    button.dataset.brandPeriod = id;
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      brandCloseMenus();
      if (id === "custom") {
        brandToggleRangeMenu();
        return;
      }
      brandApplyPeriod(id);
      brandPaint();
    });
    periods.append(button);
  }
  const networks = brandEl("div", "brand-seg");
  networks.setAttribute("role", "group");
  networks.setAttribute("aria-label", "Network");
  for (const id of ["all", "linkedin", "x"]) {
    const button = brandEl("button");
    button.type = "button";
    button.dataset.brandNetwork = id;
    if (id === "all") button.textContent = "All";
    else button.append(brandMark(id));
    button.addEventListener("click", () => {
      brandUi.network = id;
      brandCloseMenus();
      brandPaint();
    });
    networks.append(button);
  }

  const accountPanel = brandEl("div", "brand-menu-panel");
  accountPanel.setAttribute("role", "menu");
  for (const [id, label] of [["all", "All 3"], ["labs", "MHN Labs"], ["marius", "Marius Vaičiulis"], ["mindaugas", "Mindaugas Katelynas"]]) {
    const button = brandEl("button", null, label);
    button.type = "button";
    button.dataset.brandAccount = id;
    button.addEventListener("click", () => {
      brandUi.account = id;
      brandCloseMenus();
      brandPaint();
    });
    accountPanel.append(button);
  }
  const metricPanel = brandEl("div", "brand-menu-panel");
  const impressions = brandEl("button", "is-active", "Impressions");
  impressions.type = "button";
  impressions.addEventListener("click", () => brandCloseMenus());
  metricPanel.append(impressions, brandEl("p", "brand-menu-note", "Engagement, followers, and visits are on the cards. The daily example series is impressions."));
  for (const label of ["Engagement", "Followers", "Profile visits"]) {
    const button = brandEl("button", null, label);
    button.type = "button";
    button.disabled = true;
    metricPanel.append(button);
  }
  const eventPanel = brandEl("div", "brand-menu-panel");
  for (const [id, label] of [["all", "All types"], ...BRAND_EVENT_TYPES.map((type) => [type.id, type.label])]) {
    const button = brandEl("button", null, label);
    button.type = "button";
    button.dataset.brandEvent = id;
    button.addEventListener("click", () => {
      brandUi.eventType = id;
      brandCloseMenus();
      brandPaint();
    });
    eventPanel.append(button);
  }

  const add = brandEl("button", "brand-action", "+ Add event");
  add.type = "button";
  add.id = "brandAddEventBtn";
  add.addEventListener("click", (event) => {
    event.stopPropagation();
    brandCloseMenus();
    const soon = document.getElementById("brandSoon");
    if (soon) soon.hidden = true;
    brandOpenEventDialog();
  });
  const importBtn = brandEl("button", "brand-action", "↓ Import CSV");
  importBtn.type = "button";
  importBtn.addEventListener("click", (event) => {
    event.stopPropagation();
    brandCloseMenus();
    brandShowSoon(importBtn, "CSV import is part of the layout. It will load posts and events once this tab is connected.");
  });

  const rangeMenu = brandEl("div", "brand-menu");
  rangeMenu.dataset.brandMenu = "brandRange";
  const rangeButton = brandEl("button", "brand-range");
  rangeButton.type = "button";
  rangeButton.setAttribute("aria-expanded", "false");
  rangeButton.setAttribute("aria-haspopup", "dialog");
  rangeButton.setAttribute("aria-label", "Edit date range");
  const rangeLabel = brandEl("span");
  rangeLabel.dataset.brandRangeLabel = "";
  rangeLabel.textContent = brandRangeLabel(brandUi.rangeStart, brandUi.rangeEnd);
  rangeButton.append(rangeLabel);
  rangeButton.addEventListener("click", (event) => {
    event.stopPropagation();
    const soon = document.getElementById("brandSoon");
    if (soon) soon.hidden = true;
    brandToggleRangeMenu();
  });
  const rangePanel = brandEl("div", "brand-menu-panel brand-range-panel");
  rangePanel.setAttribute("role", "dialog");
  rangePanel.setAttribute("aria-label", "Date range");
  const startField = brandEl("label", null, "Start");
  const startInput = brandEl("input");
  startInput.id = "brandRangeStart";
  startInput.type = "date";
  startInput.value = brandUi.rangeStart;
  startInput.addEventListener("change", brandOnRangePicked);
  startField.append(startInput);
  const endField = brandEl("label", null, "End");
  const endInput = brandEl("input");
  endInput.id = "brandRangeEnd";
  endInput.type = "date";
  endInput.value = brandUi.rangeEnd;
  endInput.addEventListener("change", brandOnRangePicked);
  endField.append(endInput);
  rangePanel.append(startField, endField);
  rangeMenu.append(rangeButton, rangePanel);
  rangeMenu.addEventListener("mouseenter", brandCancelRangeHide);
  rangeMenu.addEventListener("mouseleave", (event) => {
    if (!rangeMenu.classList.contains("is-open")) return;
    if (!event.relatedTarget) return;
    brandScheduleRangeHide();
  });

  toolbar.append(
    periods,
    networks,
    rangeMenu,
    brandMenu("brandAccountLabel", accountPanel),
    brandMenu("brandMetricLabel", metricPanel),
    brandMenu("brandEventLabel", eventPanel),
    brandEl("span", "brand-toolbar-spacer"),
    add,
    importBtn,
  );

  page.append(
    intro,
    toolbar,
    brandEl("p", "brand-period-note"),
    brandEl("div", "brand-kpis"),
    brandEl("div", "brand-accounts"),
    brandEl("h2", "brand-section", "Business signals"),
    brandEl("div", "brand-signals"),
    brandEl("article", "dash-card brand-panel"),
    brandEl("article", "dash-card brand-panel"),
    brandEl("p", "brand-defs", "Definitions, for when this is wired: account impressions are the daily sum of post views in the period. Engagement is engagements on posts published in the period, divided by their impressions. Followers are the count at the end of the period, and the delta is net new. A marker is one post. The conference and podcast lines are events. Branded search, direct visits, and inbound leads use the same dates. None of these figures are live."),
    brandEl("article", "dash-card brand-events-card"),
    brandEl("div", "brand-soon"),
  );
  page.querySelector(".brand-period-note").id = "brandPeriodNote";
  page.querySelector(".brand-kpis").id = "brandKpis";
  page.querySelector(".brand-accounts").id = "brandAccounts";
  page.querySelector(".brand-signals").id = "brandSignals";
  page.querySelectorAll(".brand-panel")[0].id = "brandImprPanel";
  page.querySelectorAll(".brand-panel")[1].id = "brandSignalPanel";
  page.querySelector(".brand-events-card").id = "brandEventsCard";
  page.querySelector(".brand-soon").id = "brandSoon";
  page.querySelector(".brand-soon").hidden = true;
  const metricButton = page.querySelectorAll(".brand-select")[1];
  metricButton.querySelector("span").textContent = "Metric: Impressions";
  return page;
}

function brandBindPage() {
  if (brandPageBuilt) return;
  brandPageBuilt = true;
  document.addEventListener("click", (event) => {
    if (!document.querySelector(".brand-page")) return;
    if (!event.target.closest("[data-brand-menu]")) brandCloseMenus();
    const soon = document.getElementById("brandSoon");
    if (soon && !soon.hidden && !event.target.closest("#brandSoon") && !event.target.closest(".brand-action") && !event.target.closest(".brand-linkish") && !event.target.closest(".brand-tip-open")) {
      soon.hidden = true;
    }
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !document.querySelector(".brand-page")) return;
    const dialog = document.getElementById("brandEventOverlay");
    if (dialog && !dialog.hidden) return;
    brandCloseMenus();
    const soon = document.getElementById("brandSoon");
    if (soon) soon.hidden = true;
  });
  const chartTextObserver = new ResizeObserver(() => brandFitAllChartText());
  for (const plot of document.querySelectorAll(".brand-plot")) chartTextObserver.observe(plot);
}

const BRAND_EVENTS_KEY = "mhn-brand-events";
let brandEventsLoaded = false;

function brandLoadAddedEvents() {
  let raw = [];
  try {
    raw = JSON.parse(localStorage.getItem(BRAND_EVENTS_KEY) || "[]");
  } catch {
    raw = [];
  }
  if (!Array.isArray(raw)) return;
  for (const event of raw) {
    if (!event || typeof event.name !== "string" || typeof event.date !== "string") continue;
    if (!BRAND_EVENT_TYPES.some((type) => type.id === event.type)) continue;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(event.date)) continue;
    const fields = {
      date: event.date,
      type: event.type,
      mark: brandEventTypeMeta(event.type).mark,
      name: event.name,
      who: typeof event.who === "string" && event.who ? event.who : "Both",
      link: typeof event.link === "string" ? event.link : "",
    };
    const existing = BRAND_EXAMPLE.events.find((item) => item.id === event.id);
    if (existing) {
      delete existing.day;
      Object.assign(existing, fields, { edited: true });
      continue;
    }
    BRAND_EXAMPLE.events.push({
      id: String(event.id || `event-${event.date}`),
      ...fields,
      added: true,
      linkedin: null,
      x: null,
      search: null,
      leads: null,
    });
  }
}

function brandSaveAddedEvents() {
  const stored = BRAND_EXAMPLE.events
    .filter((event) => event.added || event.edited)
    .map((event) => ({
      id: event.id,
      date: brandEventDateValue(event),
      type: event.type,
      name: event.name,
      who: event.who,
      link: event.link || "",
      added: Boolean(event.added),
    }));
  localStorage.setItem(BRAND_EVENTS_KEY, JSON.stringify(stored));
}

function brandTodayValue() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

function brandEventError(message) {
  const error = document.getElementById("brandEventError");
  if (!message) {
    error.hidden = true;
    error.textContent = "";
    return;
  }
  error.hidden = false;
  error.textContent = message;
}

function brandNormalizeLink(value) {
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (/\s/.test(trimmed)) return null;
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let url;
  try {
    url = new URL(withScheme);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (!url.hostname.includes(".")) return null;
  return url.href;
}

const BRAND_EVENT_TYPES = [
  { id: "media", label: "Media", mark: "M", placeholder: "Media appearance — Outlet name" },
  { id: "hosting", label: "Hosting", mark: "H", placeholder: "Hosting — Show name" },
  { id: "conference", label: "Conference", mark: "C", placeholder: "Conference talk — Event name" },
  { id: "podcast", label: "Podcast", mark: "P", placeholder: "Podcast episode — Show name" },
];

function brandEventTypeMeta(id) {
  return BRAND_EVENT_TYPES.find((type) => type.id === id) || BRAND_EVENT_TYPES[2];
}

function brandEnsureEventDialog() {
  if (document.getElementById("brandEventOverlay")) return;
  const overlay = brandEl("div", "modal-overlay");
  overlay.id = "brandEventOverlay";
  overlay.hidden = true;
  const modal = brandEl("div", "modal modal-sm brand-event-dialog");
  modal.setAttribute("role", "dialog");
  modal.setAttribute("aria-modal", "true");
  modal.setAttribute("aria-labelledby", "brandEventTitle");

  const header = brandEl("div", "modal-header");
  const title = brandEl("h2", null, "Add marketing event");
  title.id = "brandEventTitle";
  header.append(title);

  const form = brandEl("form", "brand-event-form");
  form.id = "brandEventForm";
  const lead = brandEl("p", "modal-lead", "A talk, podcast, or other moment to mark on the timeline.");
  lead.id = "brandEventLead";
  form.append(lead);

  const typeField = brandEl("div", "field");
  typeField.append(brandEl("span", "field-label", "Type"));
  const types = brandEl("div", "brand-seg");
  types.id = "brandEventTypes";
  types.setAttribute("role", "group");
  types.setAttribute("aria-label", "Event type");
  for (const type of BRAND_EVENT_TYPES) {
    const button = brandEl("button", type.id === "conference" ? "is-active" : "", type.label);
    button.type = "button";
    button.dataset.eventType = type.id;
    button.setAttribute("aria-pressed", type.id === "conference" ? "true" : "false");
    button.addEventListener("click", () => {
      for (const item of types.querySelectorAll("button")) {
        const on = item === button;
        item.classList.toggle("is-active", on);
        item.setAttribute("aria-pressed", on ? "true" : "false");
      }
      document.getElementById("brandEventName").placeholder = type.placeholder;
    });
    types.append(button);
  }
  typeField.append(types);

  const nameField = brandEl("label", "field");
  nameField.append(brandEl("span", "field-label", "Event"));
  const name = brandEl("input");
  name.id = "brandEventName";
  name.type = "text";
  name.maxLength = 120;
  name.placeholder = "Conference talk — Event name";
  name.autocomplete = "off";
  nameField.append(name);

  const dateField = brandEl("label", "field");
  dateField.append(brandEl("span", "field-label", "Date"));
  const date = brandEl("input");
  date.id = "brandEventDate";
  date.type = "date";
  dateField.append(date);

  const whoField = brandEl("label", "field");
  whoField.append(brandEl("span", "field-label", "Who"));
  const who = brandEl("select");
  who.id = "brandEventWho";
  for (const option of ["Marius", "Mindaugas", "Both", "MHN Labs"]) {
    const item = brandEl("option", null, option);
    item.value = option;
    who.append(item);
  }
  whoField.append(who);

  const linkField = brandEl("label", "field");
  linkField.append(brandEl("span", "field-label", "Link"));
  const link = brandEl("input");
  link.id = "brandEventLink";
  link.type = "text";
  link.inputMode = "url";
  link.placeholder = "Optional";
  link.autocomplete = "off";
  linkField.append(link);

  const error = brandEl("p", "brand-event-error");
  error.id = "brandEventError";
  error.hidden = true;
  error.setAttribute("role", "alert");

  const actions = brandEl("div", "modal-actions");
  const buttons = brandEl("div", "modal-actions-right");
  const cancel = brandEl("button", "btn btn-ghost", "Cancel");
  cancel.type = "button";
  cancel.addEventListener("click", brandCloseEventDialog);
  const save = brandEl("button", "btn btn-primary", "Add event");
  save.id = "brandEventSubmit";
  save.type = "submit";
  buttons.append(cancel, save);
  actions.append(buttons);

  form.append(
    typeField,
    nameField,
    dateField,
    whoField,
    linkField,
    brandEl("p", "field-hint", "The 7-day change and the lead count fill in from the timeline."),
    error,
    actions,
  );
  form.addEventListener("submit", brandSubmitEvent);
  modal.append(header, form);
  overlay.append(modal);
  document.body.append(overlay);
}

let brandEventEditingId = null;

function brandSetEventType(typeId) {
  const types = document.getElementById("brandEventTypes");
  for (const button of types.querySelectorAll("button")) {
    const on = button.dataset.eventType === typeId;
    button.classList.toggle("is-active", on);
    button.setAttribute("aria-pressed", on ? "true" : "false");
  }
  document.getElementById("brandEventName").placeholder = brandEventTypeMeta(typeId).placeholder;
}

function brandOpenEventDialog(eventId) {
  brandEnsureEventDialog();
  const form = document.getElementById("brandEventForm");
  form.reset();
  const existing = eventId
    ? BRAND_EXAMPLE.events.find((item) => item.id === eventId)
    : null;
  brandEventEditingId = existing ? existing.id : null;
  document.getElementById("brandEventTitle").textContent = existing
    ? "Edit marketing event"
    : "Add marketing event";
  document.getElementById("brandEventLead").textContent = existing
    ? "Change the type, name, date, or who is on this event."
    : "A talk, podcast, or other moment to mark on the timeline.";
  document.getElementById("brandEventSubmit").textContent = existing ? "Save" : "Add event";
  const typeId = existing?.type || "conference";
  brandSetEventType(typeId);
  const name = document.getElementById("brandEventName");
  name.value = existing?.name || "";
  document.getElementById("brandEventDate").value = existing
    ? brandEventDateValue(existing)
    : brandTodayValue();
  const who = document.getElementById("brandEventWho");
  if (existing && [...who.options].some((option) => option.value === existing.who)) {
    who.value = existing.who;
  }
  document.getElementById("brandEventLink").value = existing?.link || "";
  brandEventError("");
  document.getElementById("brandEventOverlay").hidden = false;
  name.focus();
  if (existing) name.select();
}

function brandCloseEventDialog() {
  const overlay = document.getElementById("brandEventOverlay");
  if (overlay) overlay.hidden = true;
}

function brandSubmitEvent(event) {
  event.preventDefault();
  const name = document.getElementById("brandEventName").value.trim();
  const date = document.getElementById("brandEventDate").value;
  const who = document.getElementById("brandEventWho").value;
  const type = document.querySelector("#brandEventTypes button.is-active")?.dataset.eventType || "conference";
  if (!name) {
    brandEventError("Enter the event name.");
    document.getElementById("brandEventName").focus();
    return;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    brandEventError("Choose a date.");
    document.getElementById("brandEventDate").focus();
    return;
  }
  const link = brandNormalizeLink(document.getElementById("brandEventLink").value);
  if (link == null) {
    brandEventError("Enter a valid link, or leave it blank.");
    document.getElementById("brandEventLink").focus();
    return;
  }
  const editing = brandEventEditingId
    ? BRAND_EXAMPLE.events.find((item) => item.id === brandEventEditingId)
    : null;
  let savedId;
  if (editing) {
    delete editing.day;
    editing.date = date;
    editing.type = type;
    editing.mark = brandEventTypeMeta(type).mark;
    editing.name = name;
    editing.who = who;
    editing.link = link;
    if (!editing.added) editing.edited = true;
    savedId = editing.id;
  } else {
    savedId = `event-${Date.now()}`;
    BRAND_EXAMPLE.events.push({
      id: savedId,
      date,
      type,
      mark: brandEventTypeMeta(type).mark,
      name,
      who,
      link,
      added: true,
      linkedin: null,
      x: null,
      search: null,
      leads: null,
    });
  }
  brandEventEditingId = null;
  brandSaveAddedEvents();
  if (brandUi.eventType !== "all" && brandUi.eventType !== type) brandUi.eventType = "all";
  brandCloseEventDialog();
  brandPaint();
  const row = document.querySelector(`[data-event-id="${savedId}"]`);
  if (row) row.classList.add("is-new");
  document.getElementById("brandEventsCard")?.scrollIntoView({ block: "nearest" });
  row?.querySelector(".brand-event-name")?.focus();
}

function renderBrand() {
  if (!brandEventsLoaded) {
    brandLoadAddedEvents();
    brandEventsLoaded = true;
  }
  const view = document.getElementById("view-brand");
  if (!view.querySelector(".brand-page")) {
    view.replaceChildren(brandBuildPage());
    brandBindPage();
  }
  brandPaint();
}

function renderHistory() {
  historyListEl.innerHTML = "";
  const allDismissed = getDismissedDeals();
  const dismissed = getFilteredDismissedDeals();
  const hasQuery = historySearchQuery.trim().length > 0;

  if (!allDismissed.length) {
    const empty = document.createElement("p");
    empty.className = "history-empty";
    empty.textContent = "No dismissed deals yet.";
    historyListEl.appendChild(empty);
    return;
  }

  if (!dismissed.length) {
    const empty = document.createElement("p");
    empty.className = "history-empty";
    empty.textContent = hasQuery
      ? "No dismissed deals match that company name."
      : "No dismissed deals yet.";
    historyListEl.appendChild(empty);
    return;
  }

  for (const deal of dismissed) {
    historyListEl.appendChild(renderHistoryItem(deal));
  }
}

function renderHistoryItem(deal) {
  const item = document.createElement("article");
  item.className = "history-item";
  item.tabIndex = 0;
  item.setAttribute("role", "button");
  item.setAttribute("aria-label", `View ${deal.company || "deal"} (read only)`);
  item.addEventListener("click", () => openModal({ deal, readOnly: true }));
  item.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      openModal({ deal, readOnly: true });
    }
  });

  const main = document.createElement("div");
  main.className = "history-item-main";

  const company = document.createElement("h3");
  company.className = "history-company";
  company.textContent = deal.company || "Untitled deal";

  const meta = document.createElement("p");
  meta.className = "history-meta";
  meta.textContent = [deal.contact, deal.email || deal.phone, deal.owner]
    .filter(Boolean)
    .join(" · ");

  const tags = document.createElement("div");
  tags.className = "history-tags";
  if (deal.industry) {
    const tag = document.createElement("span");
    tag.className = "tag tag-industry";
    tag.textContent = deal.industry;
    tags.appendChild(tag);
  }
  if (deal.tool) {
    const tag = document.createElement("span");
    tag.className = "tag tag-tool";
    tag.textContent = deal.tool;
    tags.appendChild(tag);
  }

  main.appendChild(company);
  if (meta.textContent) main.appendChild(meta);
  if (tags.childElementCount) main.appendChild(tags);

  const aside = document.createElement("div");
  aside.className = "history-item-aside";

  const date = document.createElement("time");
  date.className = "history-date";
  if (deal.dismissedAt) {
    date.dateTime = new Date(deal.dismissedAt).toISOString();
    date.textContent = `Dismissed ${formatShortDate(deal.dismissedAt)}`;
  } else {
    date.textContent = "Dismissed";
  }

  const restoreBtn = document.createElement("button");
  restoreBtn.type = "button";
  restoreBtn.className = "btn btn-ghost btn-sm";
  restoreBtn.textContent = "Restore to Prospects";
  restoreBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    restoreDealToProspects(deal.id);
  });

  aside.append(date, restoreBtn);
  item.append(main, aside);
  return item;
}

function restoreDealToProspects(dealId) {
  const deal = deals.find((d) => d.id === dealId);
  if (!deal || deal.stage !== "dismissed") return;
  deal.stage = "prospects";
  delete deal.dismissedAt;
  delete deal.pausedAt;
  deal.boardOrder = nextBoardOrder("prospects");
  saveDeals(deal.id);
  render();
}

function openPauseConfirm(deal) {
  if (!deal?.id) return;
  pendingPauseDealId = deal.id;
  pauseConfirmAction = isDealPaused(deal) ? "unpause" : "pause";
  syncPauseConfirmUi(deal);
  pauseOverlay.hidden = false;
}

function syncPauseConfirmUi(deal) {
  const name = deal?.company ? ` “${deal.company}”` : "";
  const pausing = pauseConfirmAction === "pause";
  pauseTitle.textContent = pausing ? "Pause deal" : "Unpause deal";
  pauseLead.textContent = pausing
    ? deal?.stage === "committed"
      ? `Are you sure you want to pause this deal${name}? It will move to Prospects and the implementation schedule will be reset.`
      : `Are you sure you want to pause this deal${name}? It will stay in Prospects until you unpause it.`
    : `Are you sure you want to unpause this deal${name}? It will return to the active Prospects list.`;
  pauseConfirmBtn.textContent = pausing ? "Yes, pause" : "Yes, unpause";
}

function closePauseModal() {
  pauseOverlay.hidden = true;
  pendingPauseDealId = null;
  pauseConfirmAction = "pause";
}

function confirmPauseAction() {
  if (!pendingPauseDealId) return;
  const deal = deals.find((d) => d.id === pendingPauseDealId);
  if (!deal) {
    closePauseModal();
    return;
  }

  if (pauseConfirmAction === "pause") {
    pauseDeal(deal);
  } else {
    unpauseDeal(deal);
  }
  closePauseModal();
}

function pauseDeal(deal) {
  if (!deal || deal.stage === "dismissed") return;
  const now = Date.now();
  const leavingCommitted = deal.stage === "committed";
  deal.pausedAt = now;
  if (deal.stage !== "prospects") {
    deal.boardOrder = nextBoardOrder("prospects");
    deal.stage = "prospects";
  }
  if (leavingCommitted) clearImplementationSchedule(deal);
  appendActivityNote(deal, makePauseActivityNote(true, now, stampCurrentUser(deal.owner)));
  saveDeals(deal.id);
  render();
}

function unpauseDeal(deal) {
  if (!deal || !isDealPaused(deal)) return;
  const now = Date.now();
  delete deal.pausedAt;
  deal.stage = "prospects";
  appendActivityNote(deal, makePauseActivityNote(false, now, stampCurrentUser(deal.owner)));
  const stillPaused = getActiveDeals().some((d) => isDealPaused(d));
  if (!stillPaused) showPausedProspectsOnly = false;
  saveDeals(deal.id);
  render();
}

function togglePausedProspectsView() {
  showPausedProspectsOnly = !showPausedProspectsOnly;
  if (showPausedProspectsOnly) showTouchedProspectsOnly = false;
  render();
}

function toggleTouchedProspectsView() {
  showTouchedProspectsOnly = !showTouchedProspectsOnly;
  if (showTouchedProspectsOnly) showPausedProspectsOnly = false;
  render();
}

function clearProspectsSubsetView() {
  if (!showPausedProspectsOnly && !showTouchedProspectsOnly) return;
  showPausedProspectsOnly = false;
  showTouchedProspectsOnly = false;
  render();
}

function renderBoard() {
  boardEl.innerHTML = "";
  const visibleDeals = getFilteredDeals();
  if (!visibleDeals.some((d) => isDealPaused(d))) {
    showPausedProspectsOnly = false;
  }
  if (!visibleDeals.some((d) => !isDealPaused(d) && isDealTouched(d))) {
    showTouchedProspectsOnly = false;
  }
  for (const stage of STAGES) {
    boardEl.appendChild(renderColumn(stage, visibleDeals));
  }
  // Wait for layout so we only enable vertical scroll when cards actually overflow.
  requestAnimationFrame(() => {
    syncColumnBodyScrolling();
    requestAnimationFrame(syncColumnBodyScrolling);
  });
}

/** Enable overflow scroll on a column body only when its cards don't fit. */
function syncColumnBodyScrolling() {
  boardEl.querySelectorAll(".column-body").forEach((body) => {
    // Clear inline overflow so class-based CSS can take over cleanly.
    body.style.overflowY = "";
    const canScroll = body.scrollHeight > body.clientHeight + 1;
    body.classList.toggle("is-scrollable", canScroll);
    if (!canScroll) body.scrollTop = 0;
  });
}

let pipelineResizeTimer = null;
window.addEventListener("resize", () => {
  if (activeTab === "board") syncColumnBodyScrolling();
  if (activeTab === "pipeline") {
    clearTimeout(pipelineResizeTimer);
    pipelineResizeTimer = setTimeout(() => renderPipeline(), 120);
    return;
  }
  if (activeTab === "tasks" && tasksViewMode === "pipeline") {
    clearTimeout(pipelineResizeTimer);
    pipelineResizeTimer = setTimeout(() => renderTasksView(), 120);
  }
});

/* ------------------------------ Touch overscroll guard (iOS) ---- */

let touchScrollGuard = null;

function columnBodyCanScroll(body, dy) {
  if (!body?.classList.contains("is-scrollable")) return false;
  const atTop = body.scrollTop <= 0;
  const atBottom = body.scrollTop + body.clientHeight >= body.scrollHeight - 1;
  if (dy > 0 && atTop) return false;
  if (dy < 0 && atBottom) return false;
  return true;
}

/** True when this element can still move in the finger's direction. */
function elementCanScroll(el, axis, delta) {
  if (!el || el === document.body || el === document.documentElement) return false;
  const style = getComputedStyle(el);
  if (axis === "x") {
    const overflow = style.overflowX;
    if (overflow !== "auto" && overflow !== "scroll") return false;
    if (el.scrollWidth <= el.clientWidth + 1) return false;
    if (delta > 0 && el.scrollLeft <= 0) return false;
    if (delta < 0 && el.scrollLeft + el.clientWidth >= el.scrollWidth - 1) return false;
    return true;
  }
  const overflow = style.overflowY;
  if (overflow !== "auto" && overflow !== "scroll") return false;
  if (el.scrollHeight <= el.clientHeight + 1) return false;
  if (delta > 0 && el.scrollTop <= 0) return false;
  if (delta < 0 && el.scrollTop + el.clientHeight >= el.scrollHeight - 1) return false;
  return true;
}

function hasScrollableAxis(start, axis) {
  let el = start;
  while (el && el !== document.body && el !== document.documentElement) {
    if (elementCanScroll(el, axis, 1) || elementCanScroll(el, axis, -1)) return true;
    el = el.parentElement;
  }
  return false;
}

function scrollableAncestor(start, axis, delta) {
  let el = start;
  while (el && el !== document.body && el !== document.documentElement) {
    if (elementCanScroll(el, axis, delta)) return el;
    el = el.parentElement;
  }
  return null;
}

document.addEventListener(
  "touchstart",
  (e) => {
    if (e.touches.length !== 1) {
      touchScrollGuard = null;
      return;
    }
    const t = e.touches[0];
    const el = (e.target instanceof Element ? e.target : null) || document.elementFromPoint(t.clientX, t.clientY);
    touchScrollGuard = {
      x: t.clientX,
      y: t.clientY,
      target: el instanceof Element ? el : null,
    };
  },
  { passive: true, capture: true }
);

document.addEventListener(
  "touchend",
  () => {
    touchScrollGuard = null;
  },
  { passive: true, capture: true }
);

document.addEventListener(
  "touchcancel",
  () => {
    touchScrollGuard = null;
  },
  { passive: true, capture: true }
);

function getPipelineDeals() {
  return getFilteredDeals().filter(
    (deal) =>
      deal.stage === "committed" &&
      deal.committedAt &&
      deal.implementationDays > 0
  );
}

function getPipelineVisibleSpan() {
  const today = startOfDay(new Date());
  return Math.max(
    shiftDateByMonths(today, pipelineState.periodMonths).getTime() -
      addDays(today, -PIPELINE_LOOKBACK_DAYS).getTime(),
    MS_DAY
  );
}

function getPipelinePeriodRange() {
  const today = startOfDay(new Date());
  const minStart = startOfMonth(addMonths(today, -PIPELINE_SCROLL_MAX_PAST_MONTHS)).getTime();
  const maxEnd = addMonths(startOfMonth(today), PIPELINE_SCROLL_MAX_FUTURE_MONTHS).getTime();
  let start = startOfMonth(addMonths(today, -PIPELINE_SCROLL_PAST_MONTHS)).getTime();
  let end = addMonths(startOfMonth(today), PIPELINE_SCROLL_FUTURE_MONTHS).getTime();

  for (const deal of getPipelineDeals()) {
    const dealStart = getImplementationStart(deal);
    const dealEnd = getImplementationEnd(deal);
    if (Number.isFinite(dealStart)) start = Math.min(start, startOfMonth(new Date(dealStart)).getTime());
    if (Number.isFinite(dealEnd)) end = Math.max(end, addMonths(startOfMonth(new Date(dealEnd)), 1).getTime());
  }

  start = Math.max(start, minStart);
  end = Math.min(Math.max(end, start + MS_DAY), maxEnd);
  return {
    start,
    end,
    span: Math.max(end - start, MS_DAY),
  };
}

function getPipelineViewportPx() {
  if (!pipelineChartEl) return 720;
  const styles = getComputedStyle(pipelineChartEl);
  const pad = (parseFloat(styles.paddingLeft) || 0) + (parseFloat(styles.paddingRight) || 0);
  return Math.max(pipelineChartEl.clientWidth - pad, 320);
}

function layoutPipelineTimeline(periodStart, span) {
  if (!pipelineChartEl || !pipelineScrollEl) return;
  const viewportPx = getPipelineViewportPx();
  const contentWidth = Math.max(viewportPx, (span / getPipelineVisibleSpan()) * viewportPx);
  pipelineScrollEl.style.width = `${contentWidth}px`;

  const empty = pipelineRowsEl.querySelector(".pipeline-empty");
  if (empty) empty.style.width = `${viewportPx}px`;

  const today = startOfDay(new Date()).getTime();
  const startMs =
    pipelineViewportStartMs == null
      ? today - PIPELINE_LOOKBACK_DAYS * MS_DAY
      : pipelineViewportStartMs;
  pipelineSyncingScroll = true;
  pipelineChartEl.scrollLeft = Math.max(0, ((startMs - periodStart) / span) * contentWidth);
  requestAnimationFrame(() => {
    pipelineSyncingScroll = false;
  });
}

function rememberPipelineScroll() {
  if (pipelineSyncingScroll || !pipelineChartEl || !pipelineScrollEl) return;
  const contentWidth = pipelineScrollEl.offsetWidth;
  if (!contentWidth) return;
  const { start, span } = getPipelinePeriodRange();
  pipelineViewportStartMs = start + (pipelineChartEl.scrollLeft / contentWidth) * span;
}

function assignPipelineRows(deals) {
  const sorted = [...deals].sort(
    (a, b) => getImplementationStart(a) - getImplementationStart(b)
  );
  const rowEnds = [];

  for (const deal of sorted) {
    const start = getImplementationStart(deal);
    const end = getImplementationEnd(deal);
    let row = 0;
    while (row < rowEnds.length && rowEnds[row] > start) row += 1;
    if (row === rowEnds.length) rowEnds.push(0);
    rowEnds[row] = end;
    deal._pipelineRow = row;
    deal._pipelineStart = start;
    deal._pipelineEnd = end;
  }

  return rowEnds.length;
}

function getImplementationStart(deal) {
  return startOfDay(new Date(deal.committedAt)).getTime();
}

function getImplementationEnd(deal) {
  return getImplementationStart(deal) + deal.implementationDays * MS_DAY;
}

function getDealEndMs(deal) {
  return getImplementationEnd(deal) - MS_DAY;
}

function getMonthRevenue(deals, monthStart, monthEnd) {
  const monthStartMs = monthStart.getTime();
  const monthEndMs = monthEnd.getTime();

  return deals.reduce((sum, deal) => {
    const endMs = getDealEndMs(deal);
    if (endMs >= monthStartMs && endMs < monthEndMs) {
      return sum + (Number(deal.value) || 0);
    }
    return sum;
  }, 0);
}

function formatMonthYear(date) {
  return date.toLocaleDateString("en-US", { month: "long", year: "numeric" });
}

function resolvePipelineTodayOverlaps(monthTicks) {
  const todayTick = pipelineAxisEl.querySelector(".pipeline-tick-today");
  const todayLabel = todayTick?.querySelector(".pipeline-tick-label");
  if (!todayLabel) return;

  const pad = 8;
  const todayRect = todayLabel.getBoundingClientRect();
  const todayLeft = todayRect.left - pad;
  const todayRight = todayRect.right + pad;
  const todayMid = (todayRect.left + todayRect.right) / 2;

  for (const { tick } of monthTicks) {
    const label = tick.querySelector(".pipeline-tick-label");
    const revenue = tick.querySelector(".pipeline-tick-revenue");

    for (const el of [label, revenue]) {
      if (!el) continue;
      el.style.transform = "";
      el.classList.remove("is-shifted-left", "is-shifted-right");
    }

    // Month names stay on the month mark. Only revenue dodges Today.
    pushPipelineAxisTextClear(revenue, todayLeft, todayRight, todayMid);
  }
}

function pushPipelineAxisTextClear(el, todayLeft, todayRight, todayMid) {
  if (!el) return;
  const r = el.getBoundingClientRect();
  const overlaps = r.left < todayRight && r.right > todayLeft;
  if (!overlaps) return;

  const elMid = (r.left + r.right) / 2;
  if (elMid <= todayMid) {
    const shift = Math.max(0, r.right - todayLeft);
    if (shift > 0) {
      el.style.transform = `translateX(-${shift}px)`;
      el.classList.add("is-shifted-left");
    }
  } else {
    const shift = Math.max(0, todayRight - r.left);
    if (shift > 0) {
      el.style.transform = `translateX(${shift}px)`;
      el.classList.add("is-shifted-right");
    }
  }
}

function hidePipelineTooltip() {
  const tip = document.getElementById("pipelineTooltip");
  if (tip) {
    tip.hidden = true;
    delete tip.dataset.tipKey;
  }
}

function showPipelineTooltip(bar, deal, barStart, barEnd, event) {
  let tip = document.getElementById("pipelineTooltip");
  if (!tip) {
    tip = document.createElement("div");
    tip.id = "pipelineTooltip";
    tip.className = "pipeline-tooltip";
    tip.setAttribute("role", "tooltip");
    document.body.appendChild(tip);
  }

  const tipKey = `${deal.id}:${barStart}:${barEnd}`;
  if (tip.dataset.tipKey !== tipKey) {
    tip.dataset.tipKey = tipKey;
    tip.innerHTML = "";

    const title = document.createElement("div");
    title.className = "pipeline-tooltip-title";
    title.textContent = deal.company || "Untitled deal";
    tip.appendChild(title);

    const rows = [
      deal.tool ? ["Tool", deal.tool] : null,
      deal.contractName ? ["Contract", deal.contractName] : null,
      ["Duration", `${deal.implementationDays} days`],
      [
        "Dates",
        `${formatMonthDay(new Date(barStart))} – ${formatMonthDay(new Date(barEnd - MS_DAY))}`,
      ],
    ].filter(Boolean);

    for (const [label, value] of rows) {
      const row = document.createElement("div");
      row.className = "pipeline-tooltip-row";

      const labelEl = document.createElement("span");
      labelEl.className = "pipeline-tooltip-label";
      labelEl.textContent = label;

      const valueEl = document.createElement("span");
      valueEl.className = "pipeline-tooltip-value";
      valueEl.textContent = value;

      row.append(labelEl, valueEl);
      tip.appendChild(row);
    }
  }

  tip.hidden = false;

  const rect = bar.getBoundingClientRect();
  const tipWidth = tip.offsetWidth || 220;
  const tipHeight = tip.offsetHeight || 96;
  const pointerX = Number.isFinite(event?.clientX) ? event.clientX : rect.left + rect.width / 2;
  const pointerY = Number.isFinite(event?.clientY) ? event.clientY : rect.top;
  let left = pointerX - tipWidth / 2;
  let top = pointerY - tipHeight - 12;
  left = Math.max(8, Math.min(left, window.innerWidth - tipWidth - 8));
  if (top < 8) top = pointerY + 16;
  tip.style.left = `${left}px`;
  tip.style.top = `${top}px`;
}

function renderPipeline() {
  hidePipelineTooltip();
  const { start: periodStart, end: periodEnd, span } = getPipelinePeriodRange();
  const deals = getPipelineDeals();

  if (pipelinePeriodLength) pipelinePeriodLength.value = String(pipelineState.periodMonths);

  pipelineAxisEl.innerHTML = "";
  const months = getOverlappingMonthStarts(periodStart, periodEnd);
  const monthTicks = [];
  for (const monthStart of months) {
    const monthEnd = addMonths(monthStart, 1);
    const visibleStart = Math.max(monthStart.getTime(), periodStart);
    const visibleEnd = Math.min(monthEnd.getTime(), periodEnd);
    if (visibleEnd <= visibleStart) continue;

    const revenue = getMonthRevenue(deals, monthStart, monthEnd);
    const left = ((visibleStart - periodStart) / span) * 100;
    const width = ((visibleEnd - visibleStart) / span) * 100;
    const visibleDays = (visibleEnd - visibleStart) / MS_DAY;
    const showMonthLabel = shouldShowMonthAxisLabel(
      monthStart,
      visibleStart,
      visibleDays,
      periodStart,
      PIPELINE_MIN_MONTH_LABEL_DAYS
    );

    const tick = document.createElement("div");
    tick.className = "pipeline-tick";
    tick.style.left = `${left}%`;
    tick.style.width = `${width}%`;

    if (showMonthLabel) {
      const label = document.createElement("span");
      label.className = "pipeline-tick-label";
      label.textContent = formatMonthLabel(monthStart);

      const revenueEl = document.createElement("span");
      revenueEl.className = "pipeline-tick-revenue";
      revenueEl.title = `Estimated revenue from deals ending in ${formatMonthYear(monthStart)}`;
      revenueEl.textContent = fmtEuro.format(revenue);

      tick.append(label, revenueEl);
    } else {
      tick.classList.add("is-sliver");
    }

    pipelineAxisEl.appendChild(tick);
    monthTicks.push({ tick, monthStart, monthEnd, left, width });
  }

  const today = startOfDay(new Date()).getTime();
  if (today >= periodStart && today < periodEnd) {
    const todayTick = document.createElement("div");
    todayTick.className = "pipeline-tick pipeline-tick-today";
    todayTick.style.left = `${((today - periodStart) / span) * 100}%`;
    todayTick.innerHTML = `<span class="pipeline-tick-label">Today</span>`;
    pipelineAxisEl.appendChild(todayTick);
    requestAnimationFrame(() => resolvePipelineTodayOverlaps(monthTicks));
  }

  pipelineRowsEl.innerHTML = "";
  const rowCount = Math.max(assignPipelineRows(deals), 1);
  pipelineRowsEl.style.height = `${rowCount * PIPELINE_ROW_HEIGHT}px`;

  for (const monthStart of months) {
    const monthMs = monthStart.getTime();
    if (monthMs <= periodStart || monthMs >= periodEnd) continue;
    const gridLine = document.createElement("div");
    gridLine.className = "pipeline-gridline";
    gridLine.style.left = `${((monthMs - periodStart) / span) * 100}%`;
    pipelineRowsEl.appendChild(gridLine);
  }

  for (let row = 1; row < rowCount; row += 1) {
    const divider = document.createElement("div");
    divider.className = "pipeline-row-divider";
    divider.style.top = `${row * PIPELINE_ROW_HEIGHT}px`;
    pipelineRowsEl.appendChild(divider);
  }

  if (today >= periodStart && today < periodEnd) {
    const todayLine = document.createElement("div");
    todayLine.className = "pipeline-today-line";
    todayLine.style.left = `${((today - periodStart) / span) * 100}%`;
    pipelineRowsEl.appendChild(todayLine);
  }

  if (deals.length === 0) {
    const empty = document.createElement("div");
    empty.className = "pipeline-empty";
    empty.textContent = hasActiveFilters()
      ? "No matching committed deals on the timeline"
      : "No committed deals yet — drag a deal to Committed on the Deals tab";
    pipelineRowsEl.appendChild(empty);
    layoutPipelineTimeline(periodStart, span);
    requestAnimationFrame(() => fitPipelineBarLabels());
    return;
  }

  for (const deal of deals) {
    const barStart = deal._pipelineStart;
    const barEnd = deal._pipelineEnd;

    if (barEnd <= periodStart || barStart >= periodEnd) continue;
    // Carry-over that only touches the first visible day has no tail to show.
    if (barStart < periodStart && barEnd <= periodStart + MS_DAY) continue;

    const visibleStart = Math.max(barStart, periodStart);
    const visibleEnd = Math.min(barEnd, periodEnd);
    if (visibleEnd <= visibleStart) continue;
    const left = ((visibleStart - periodStart) / span) * 100;
    const width = ((visibleEnd - visibleStart) / span) * 100;

    const bar = document.createElement("button");
    bar.type = "button";
    bar.className = "pipeline-bar";
    const continuesStart = barStart < periodStart;
    const continuesEnd = barEnd > periodEnd;
    if (continuesStart) bar.classList.add("continues-start");
    if (continuesEnd) bar.classList.add("continues-end");
    bar.style.top = `${deal._pipelineRow * PIPELINE_ROW_HEIGHT + PIPELINE_BAR_TOP}px`;

    // Place bars on the date axis so tails from earlier periods stay visible.
    // Flat continues-* edges are clipped by `.pipeline-rows` overflow.
    if (continuesStart && continuesEnd) {
      bar.style.left = "0";
      bar.style.right = "0";
      bar.style.width = "auto";
    } else if (continuesEnd) {
      bar.style.left = `${left}%`;
      bar.style.right = "0";
      bar.style.width = "auto";
    } else if (continuesStart) {
      bar.style.left = "0";
      bar.style.width = `${left + width}%`;
    } else {
      bar.style.left = `${left}%`;
      bar.style.width = `${width}%`;
    }

    const text = document.createElement("span");
    text.className = "pipeline-bar-text";

    const label = document.createElement("span");
    label.className = "pipeline-bar-label";

    const companyName = document.createElement("span");
    companyName.className = "pipeline-bar-company";
    companyName.textContent = deal.company;
    label.appendChild(companyName);

    if (deal.tool) {
      const tool = document.createElement("span");
      tool.className = "pipeline-bar-tool";
      tool.textContent = deal.tool;
      label.appendChild(tool);
    }

    const duration = document.createElement("span");
    duration.className = "pipeline-bar-duration";
    duration.textContent = `${deal.implementationDays} days`;

    text.append(label, duration);
    bar.append(text);
    bar.addEventListener("mouseenter", (e) => showPipelineTooltip(bar, deal, barStart, barEnd, e));
    bar.addEventListener("mousemove", (e) => showPipelineTooltip(bar, deal, barStart, barEnd, e));
    bar.addEventListener("mouseleave", hidePipelineTooltip);
    bar.addEventListener("focus", () => showPipelineTooltip(bar, deal, barStart, barEnd));
    bar.addEventListener("blur", hidePipelineTooltip);
    bar.addEventListener("click", () => openModal({ deal }));
    pipelineRowsEl.appendChild(bar);
  }

  layoutPipelineTimeline(periodStart, span);
  requestAnimationFrame(() => fitPipelineBarLabels());
}

function fitPipelineBarLabels() {
  pipelineRowsEl.querySelectorAll(".pipeline-bar").forEach((bar) => {
    const duration = bar.querySelector(".pipeline-bar-duration");
    if (!duration) return;
    duration.hidden = false;
    // Keep duration only when the bubble is wide enough to show it with padding.
    const minForDuration = duration.scrollWidth + 36;
    if (bar.clientWidth < minForDuration) duration.hidden = true;
  });
}

function renderColumn(stage, visibleDeals) {
  // Paused deals always belong under Prospects, even if stage drifted.
  const liveDeals = visibleDeals
    .filter((d) => d.stage === stage.id && !isDealPaused(d))
    .sort(compareColumnOrder);
  const touchedDeals =
    stage.id === "prospects" ? liveDeals.filter((d) => isDealTouched(d)) : [];
  const activeDeals =
    stage.id === "prospects" ? liveDeals.filter((d) => !isDealTouched(d)) : liveDeals;
  const pausedDeals =
    stage.id === "prospects"
      ? visibleDeals.filter((d) => isDealPaused(d)).sort(compareColumnOrder)
      : [];
  const pausedView =
    stage.id === "prospects" && showPausedProspectsOnly && pausedDeals.length > 0;
  const touchedView =
    stage.id === "prospects" && showTouchedProspectsOnly && touchedDeals.length > 0;
  const subsetView = pausedView || touchedView;
  const shownDeals = pausedView ? pausedDeals : touchedView ? touchedDeals : activeDeals;
  const activeTotal = activeDeals.reduce((sum, d) => sum + (Number(d.value) || 0), 0);
  const touchedTotal = touchedDeals.reduce((sum, d) => sum + (Number(d.value) || 0), 0);
  const pausedTotal = pausedDeals.reduce((sum, d) => sum + (Number(d.value) || 0), 0);
  const total = pausedView ? pausedTotal : touchedView ? touchedTotal : activeTotal;
  const supportTotalStages = new Set(["interested", "committed", "paid", "failed"]);
  const supportTotal = supportTotalStages.has(stage.id)
    ? shownDeals.reduce((sum, deal) => sum + annualSupportValue(deal), 0)
    : 0;
  const filtersActive = hasActiveFilters();

  const col = document.createElement("section");
  col.className = "column";
  col.dataset.stage = stage.id;

  const header = document.createElement("div");
  header.className = "column-header";

  const titleGroup = document.createElement("div");
  titleGroup.className = "column-heading";

  const title = document.createElement("h2");
  title.className = "column-title";
  title.textContent = stage.label;

  const count = document.createElement("span");
  count.className = "column-count";
  count.textContent = activeDeals.length;

  titleGroup.append(title, count);
  header.appendChild(titleGroup);

  const canCreateInStage = stage.id === "prospects" || stage.id === "interested";
  const hasProspectSubsets =
    stage.id === "prospects" && (touchedDeals.length > 0 || pausedDeals.length > 0);

  if (hasProspectSubsets) {
    header.classList.add("has-subsets");
    titleGroup.classList.add("column-view-toggle");
    titleGroup.title = "Show untouched prospects";
    titleGroup.addEventListener("click", clearProspectsSubsetView);
    if (!subsetView) titleGroup.classList.add("is-active");
  }

  if (canCreateInStage) {
    const addBtn = document.createElement("button");
    addBtn.className = "column-add";
    addBtn.title = `Add deal to ${stage.label}`;
    addBtn.textContent = "+";
    addBtn.addEventListener("click", () => openModal({ stage: stage.id }));
    header.appendChild(addBtn);
  }

  if (hasProspectSubsets) {
    const subsets = document.createElement("div");
    subsets.className = "column-subsets";

    if (touchedDeals.length > 0) {
      const touchedToggle = document.createElement("button");
      touchedToggle.type = "button";
      touchedToggle.className = "column-touched-toggle";
      if (touchedView) touchedToggle.classList.add("is-active");
      touchedToggle.title = touchedView ? "Show untouched prospects" : "Show touched deals only";
      touchedToggle.setAttribute("aria-pressed", touchedView ? "true" : "false");

      const touchedLabel = document.createElement("span");
      touchedLabel.className = "column-touched-label";
      touchedLabel.textContent = "Touched";

      const touchedCount = document.createElement("span");
      touchedCount.className = "column-count column-touched-count";
      touchedCount.textContent = touchedDeals.length;

      touchedToggle.append(touchedLabel, touchedCount);
      touchedToggle.addEventListener("click", toggleTouchedProspectsView);
      subsets.appendChild(touchedToggle);
    }

    if (pausedDeals.length > 0) {
      const pausedToggle = document.createElement("button");
      pausedToggle.type = "button";
      pausedToggle.className = "column-paused-toggle";
      if (pausedView) pausedToggle.classList.add("is-active");
      pausedToggle.title = pausedView ? "Show untouched prospects" : "Show paused deals only";
      pausedToggle.setAttribute("aria-pressed", pausedView ? "true" : "false");

      const pausedLabel = document.createElement("span");
      pausedLabel.className = "column-paused-label";
      pausedLabel.textContent = "Paused";

      const pausedCount = document.createElement("span");
      pausedCount.className = "column-count column-paused-count";
      pausedCount.textContent = pausedDeals.length;

      pausedToggle.append(pausedLabel, pausedCount);
      pausedToggle.addEventListener("click", togglePausedProspectsView);
      subsets.appendChild(pausedToggle);
    }

    header.appendChild(subsets);
  }

  const body = document.createElement("div");
  body.className = "column-body";

  const stack = document.createElement("div");
  stack.className = "column-stack";

  if (shownDeals.length === 0) {
    const hint = document.createElement("div");
    hint.className = "empty-hint";
    if (pausedView) {
      hint.textContent = "No paused deals";
    } else if (touchedView) {
      hint.textContent = "No touched deals";
    } else {
      hint.textContent = (filtersActive || searchQuery) ? "No matching deals" : "Drop deals here";
    }
    stack.appendChild(hint);
  } else {
    for (const deal of shownDeals) {
      stack.appendChild(renderCard(deal));
    }
  }
  body.appendChild(stack);

  const footer = document.createElement("div");
  footer.className = "column-footer";

  const totalLabel = document.createElement("span");
  totalLabel.className = "total-label";
  totalLabel.textContent = "Total";

  const totalRight = document.createElement("div");
  totalRight.className = "total-right";

  const totalValue = document.createElement("span");
  totalValue.className = "total-value";
  totalValue.textContent = fmtEuro.format(total);
  totalRight.appendChild(totalValue);

  if (stage.id === "prospects" && pausedTotal > 0 && !pausedView) {
    const pausedNote = document.createElement("span");
    pausedNote.className = "total-paused";
    pausedNote.textContent = `(paused ${fmtEuro.format(pausedTotal)})`;
    totalRight.appendChild(pausedNote);
  }

  if (supportTotal > 0) {
    const support = document.createElement("span");
    support.className = "total-support";
    support.textContent = `(Support ARR ${fmtEuro.format(supportTotal)})`;
    totalRight.appendChild(support);
  }

  footer.append(totalLabel, totalRight);

  col.append(header, body, footer);
  return col;
}

function renderCard(deal) {
  const card = document.createElement("article");
  card.className = "card";
  card.dataset.id = deal.id;
  if (isDealPaused(deal)) card.classList.add("is-paused");
  if (isDealPinned(deal)) card.classList.add("is-pinned");

  if (dealShowsProgress(deal)) {
    card.classList.add("has-progress");
    const filled = dealProgressFilled(deal);
    const flags = milestonesFromNotes(deal.notes);
    const doneLabels = DEAL_MILESTONES.filter((milestone) => flags[milestone.id]).map(
      (milestone) => milestone.label
    );
    const progress = document.createElement("div");
    progress.className = "card-progress";
    progress.setAttribute("role", "img");
    progress.setAttribute(
      "aria-label",
      doneLabels.length
        ? `${filled} of ${CARD_PROGRESS_STEPS} stages complete: ${doneLabels.join(", ")}`
        : `0 of ${CARD_PROGRESS_STEPS} stages complete`
    );
    progress.title = progress.getAttribute("aria-label");
    for (let i = 0; i < CARD_PROGRESS_STEPS; i += 1) {
      const segment = document.createElement("span");
      segment.className = "card-progress-seg";
      if (i < filled) segment.classList.add("is-done");
      progress.appendChild(segment);
    }
    card.appendChild(progress);
  }

  const pinBtn = document.createElement("button");
  pinBtn.type = "button";
  pinBtn.className = "card-pin-btn";
  pinBtn.setAttribute("aria-pressed", isDealPinned(deal) ? "true" : "false");
  const pinAllowed = canPinDeal(deal);
  pinBtn.setAttribute(
    "aria-label",
    isDealPinned(deal)
      ? "Unpin deal"
      : pinAllowed
        ? "Pin deal"
        : `Maximum ${MAX_PINNED_PER_STAGE} pinned deals in this column`
  );
  if (!isDealPinned(deal) && !pinAllowed) pinBtn.classList.add("is-capped");
  pinBtn.innerHTML = `<svg class="card-pin-icon" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M16 9V4h1c.55 0 1-.45 1-1s-.45-1-1-1H7c-.55 0-1 .45-1 1s.45 1 1 1h1v5c0 1.86-1.28 3.41-3 3.86V14h5.2v7h1.6v-7H19v-1.14C17.28 12.41 16 10.86 16 9z"/></svg>`;

  const pinTip = document.createElement("span");
  pinTip.className = "card-pin-tip";
  pinTip.textContent = isDealPinned(deal)
    ? "Unpin deal"
    : pinAllowed
      ? "Pin deal"
      : `Maximum ${MAX_PINNED_PER_STAGE} pinned in this column`;
  pinBtn.appendChild(pinTip);

  bindCardOverlayButton(pinBtn, () => {
    const pinned = toggleDealPin(deal);
    if (pinned === false) {
      pinBtn.classList.add("is-showing-tip");
      window.setTimeout(() => pinBtn.classList.remove("is-showing-tip"), 1400);
    }
  });

  const pauseBtn = document.createElement("button");
  pauseBtn.type = "button";
  pauseBtn.className = "card-pause-btn";
  pauseBtn.setAttribute("aria-label", isDealPaused(deal) ? "Unpause deal" : "Pause deal");
  pauseBtn.innerHTML = isDealPaused(deal)
    ? `<svg class="card-pause-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.6"/><polygon points="10,8 17,12 10,16" fill="currentColor"/></svg>`
    : `<svg class="card-pause-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.6"/><rect x="8.5" y="8" width="2.2" height="8" rx="0.6" fill="currentColor"/><rect x="13.3" y="8" width="2.2" height="8" rx="0.6" fill="currentColor"/></svg>`;

  const tip = document.createElement("span");
  tip.className = "card-pause-tip";
  tip.textContent = isDealPaused(deal) ? "Unpause deal" : "Pause deal";
  pauseBtn.appendChild(tip);

  bindCardOverlayButton(pauseBtn, () => openPauseConfirm(deal));

  const company = document.createElement("h3");
  company.className = "card-company";

  const companyName = document.createElement("span");
  companyName.className = "card-company-name";
  companyName.textContent = deal.company;
  company.appendChild(companyName);

  if (deal.tool) {
    const tool = document.createElement("span");
    tool.className = "card-company-tool";
    tool.textContent = deal.tool;
    company.appendChild(tool);
  }

  const meta = document.createElement("p");
  meta.className = "card-meta";
  meta.textContent = [deal.contact, deal.email || deal.phone].filter(Boolean).join(" · ");

  const tags = document.createElement("div");
  tags.className = "card-tags";
  if (deal.industry) {
    const tag = document.createElement("span");
    tag.className = "tag tag-industry";
    tag.textContent = deal.industry;
    tags.appendChild(tag);
  }
  if (deal.contractName) {
    const contract = document.createElement("span");
    contract.className = "tag tag-contract";
    contract.textContent = deal.contractName;
    tags.appendChild(contract);
  }
  if (deal.implementationDays && deal.committedAt && !isDealPaused(deal)) {
    const impl = document.createElement("span");
    impl.className = "tag tag-impl";
    impl.textContent = `${formatShortDate(deal.committedAt)} · ${deal.implementationDays} days`;
    tags.appendChild(impl);
  }

  const row = document.createElement("div");
  row.className = "card-row";

  const value = document.createElement("span");
  value.className = "card-value";
  value.textContent = fmtEuro.format(Number(deal.value) || 0);
  const annualSupport = annualSupportValue(deal);
  if (annualSupport) {
    const support = document.createElement("span");
    support.className = "card-support";
    support.textContent = ` (${fmtEuro.format(annualSupport)})`;
    value.append(support);
  }
  row.appendChild(value);

  if (deal.owner) {
    const owner = document.createElement("span");
    owner.className = "card-owner";
    owner.textContent = deal.owner;
    owner.title = deal.owner;
    row.appendChild(owner);
  }

  card.append(pinBtn, pauseBtn, company);
  if (meta.textContent) card.append(meta);
  if (tags.childElementCount) card.append(tags);
  card.append(row);

  card.addEventListener("click", (e) => {
    if (suppressCardClick || card.dataset.suppressClick === "1") {
      e.preventDefault();
      e.stopPropagation();
      delete card.dataset.suppressClick;
      return;
    }
    if (e.target.closest(".card-pause-btn, .card-pin-btn")) return;
    openModal({ deal });
  });

  attachCardPointerDrag(card, deal);

  return card;
}

/* ------------------------------ Dashboard ---------------------- */

const DISMISSED_STAGE = { id: "dismissed", label: "Dismissed" };

const DASH_OUTCOME_STAGES = STAGES.filter((stage) => stage.id !== "prospects");

function sumDealValue(list) {
  return list.reduce((sum, deal) => sum + (Number(deal.value) || 0), 0);
}

/** Sales value plus one year of service support. */
function dealMoneyWithSupport(deal) {
  return (Number(deal?.value) || 0) + annualSupportValue(deal);
}

function sumDealMoneyWithSupport(list) {
  return list.reduce((sum, deal) => sum + dealMoneyWithSupport(deal), 0);
}

function getDismissedDealsMatchingFilters() {
  return getDismissedDeals().filter((deal) => matchesFilters(deal) && matchesSearch(deal));
}

function formatShare(part, total) {
  if (!total) return "0%";
  const pct = (part / total) * 100;
  if (pct > 0 && pct < 1) return "<1%";
  return `${Math.round(pct)}%`;
}

function touchedDealsInStages(deals, stageIds) {
  const ids = new Set(stageIds);
  return deals.filter((deal) => ids.has(deal.stage) && isDealTouched(deal));
}

function stageMetric(id, label, deals) {
  return { id, label, count: deals.length, value: sumDealValue(deals) };
}

function getDashboardStats() {
  const active = getFilteredDeals();
  const dismissedDeals = getDismissedDealsMatchingFilters();
  const touchedDeals = [...active, ...dismissedDeals].filter(isDealTouched);
  const untouchedProspects = active.filter((deal) => deal.stage === "prospects" && !isDealTouched(deal));

  return {
    activeCount: active.length,
    totalCount: active.length + dismissedDeals.length,
    touchedCount: touchedDeals.length,
    touchedValue: sumDealValue(touchedDeals),
    outcomeStages: DASH_OUTCOME_STAGES.map(({ id, label }) =>
      stageMetric(id, label, touchedDealsInStages(active, [id]))
    ),
    touchedDismissed: stageMetric(
      DISMISSED_STAGE.id,
      "Dismissed",
      dismissedDeals.filter(isDealTouched)
    ),
    untouchedProspects: stageMetric("prospects", "Untouched prospects", untouchedProspects),
    dismissed: stageMetric(DISMISSED_STAGE.id, DISMISSED_STAGE.label, dismissedDeals),
  };
}

function dashEl(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

function dashCard(modifier) {
  return dashEl("section", `dash-card ${modifier}`);
}

function dashFigure(count) {
  const figure = dashEl("div", "dash-figure");
  figure.append(
    dashEl("span", "dash-figure-value", String(count)),
    dashEl("span", "dash-figure-unit", count === 1 ? "card" : "cards")
  );
  return figure;
}

function renderDashboard() {
  dashboardBodyEl.innerHTML = "";
  const stats = getDashboardStats();
  const totalCards = stats.activeCount + stats.dismissed.count;

  if (!totalCards) {
    dashDrill = null;
    const narrowed = hasActiveFilters() || searchQuery;
    dashboardBodyEl.appendChild(
      dashEl(
        "p",
        "dash-empty",
        narrowed
          ? "No deals match the current filters."
          : "No deals yet — create one on the Deals tab and the numbers will show up here."
      )
    );
    return;
  }

  syncDashDrill(getOutreachSnapshot());

  const stack = dashEl("div", "dashboard-stack");
  const grid = dashEl("div", "dashboard-grid");
  const side = dashEl("div", "dashboard-side");
  side.append(
    renderDashCountCard({
      modifier: "dash-card-untouched",
      stageId: "prospects",
      title: "Untouched prospects",
      metric: stats.untouchedProspects,
      totalCards,
    }),
    renderDashCountCard({
      modifier: "dash-card-dismissed",
      stageId: DISMISSED_STAGE.id,
      title: "Dismissed deals",
      metric: stats.dismissed,
      totalCards,
    })
  );
  grid.append(renderDashActiveCard(stats), side);
  const upper = dashEl("div", "dashboard-upper");
  upper.append(renderDashTrendCard(), renderDashKpiColumn());
  stack.append(upper);
  const drillPanel = renderDashDrillPanel();
  if (drillPanel) stack.append(drillPanel);
  stack.append(grid);
  dashboardBodyEl.appendChild(stack);
  layoutDashTrend();
}

function layoutDashTrend() {
  const canvas = dashboardBodyEl.querySelector(".dash-trend-canvas");
  if (!canvas) return;
  canvas.replaceChildren();
  canvas.style.width = "";
  renderDashTrendChart(canvas, getOutreachSnapshot());
}

let trendResizeTimer = null;
window.addEventListener("resize", () => {
  if (activeTab !== "dashboard") return;
  clearTimeout(trendResizeTimer);
  trendResizeTimer = setTimeout(layoutDashTrend, 120);
});

function renderDashActiveCard(stats) {
  const card = dashCard("dash-card-hero");

  const head = dashEl("header", "dash-card-head");
  head.append(
    dashEl("h2", "dash-label", "Touched deals"),
    dashEl("span", "dash-card-note", fmtEuro.format(stats.touchedValue))
  );

  card.append(head, renderDashTouchedFigure(stats), renderDashStageBar(stats));

  const list = dashEl("ul", "dash-stage-list");
  for (const stage of touchedStageRows(stats)) {
    list.appendChild(renderDashStageRow(stage, stats.touchedCount));
  }
  card.appendChild(list);

  return card;
}

function renderDashTouchedFigure(stats) {
  const figure = dashEl("div", "dash-figure");
  const share = formatShare(stats.touchedCount, stats.totalCount);
  const caption = `${share} of all ${stats.totalCount} deal cards ever created`;
  figure.title = `${stats.touchedCount} touched, ${caption}`;
  figure.append(
    dashEl("span", "dash-figure-value", String(stats.touchedCount)),
    dashEl("span", "dash-figure-unit", `(${caption})`)
  );
  return figure;
}

function touchedStageRows(stats) {
  return [...stats.outcomeStages, stats.touchedDismissed];
}

function renderDashStageBar(stats) {
  const bar = dashEl("div", "dash-bar");
  const total = stats.touchedCount;
  const rows = touchedStageRows(stats);
  bar.setAttribute("role", "img");
  bar.setAttribute(
    "aria-label",
    rows
      .map((stage) => `${stage.label}: ${stage.count} of ${total} touched`)
      .join(", ")
  );

  for (const stage of rows) {
    if (!stage.count || !total) continue;
    const segment = dashEl("span", "dash-bar-seg");
    segment.dataset.stage = stage.id;
    segment.style.flex = `0 0 ${(stage.count / total) * 100}%`;
    segment.title = `${stage.label} — ${stage.count} of ${total} touched (${formatShare(stage.count, total)})`;
    bar.appendChild(segment);
  }

  return bar;
}

function renderDashStageRow(stage, total) {
  const item = dashEl("li", "dash-stage");
  item.dataset.stage = stage.id;

  const dot = dashEl("span", "dash-dot");
  const track = dashEl("div", "dash-stage-track");
  const fill = dashEl("span", "dash-stage-fill");
  fill.style.width = total ? `${(stage.count / total) * 100}%` : "0%";
  track.appendChild(fill);

  item.append(
    dot,
    dashEl("span", "dash-stage-label", stage.label),
    track,
    dashEl("span", "dash-stage-count", String(stage.count)),
    dashEl("span", "dash-stage-share", formatShare(stage.count, total)),
    dashEl("span", "dash-stage-value", fmtEuro.format(stage.value))
  );
  return item;
}

function renderDashCountCard({ modifier, stageId, title, metric, totalCards }) {
  const card = dashCard(modifier);
  card.dataset.stage = stageId;

  const head = dashEl("header", "dash-card-head");
  head.append(
    dashEl("h2", "dash-label", title),
    dashEl("span", "dash-card-note", fmtEuro.format(metric.value))
  );

  const track = dashEl("div", "dash-stage-track");
  const fill = dashEl("span", "dash-stage-fill");
  fill.style.width = totalCards ? `${(metric.count / totalCards) * 100}%` : "0%";
  track.appendChild(fill);

  card.append(
    head,
    dashFigure(metric.count),
    track,
    dashEl(
      "p",
      "dash-note",
      `${formatShare(metric.count, totalCards)} of all ${totalCards} deal cards ever created.`
    )
  );
  return card;
}

/* Outreach chart.
   Touched = earliest completed task (not the automatic "Deal card created" note).
   Bars use the deal's current column. A move back changes the segment.
   Cohort month = month of that first completion.
   Cumulative places each deal in the month it entered its current column. */

let trendBucketMode = "cohort";

function taskCompletedAt(task) {
  if (!task?.done) return null;
  const text = String(task.text || "").trim();
  if (!text || text === DEAL_CREATION_NOTE_TEXT) return null;
  return positiveTimestamp(task.completedAt);
}

function firstTouchAt(deal) {
  let earliest = null;
  for (const task of deal.tasks || []) {
    const at = taskCompletedAt(task);
    if (at == null) continue;
    if (earliest == null || at < earliest) earliest = at;
  }
  return earliest;
}

function isDealTouched(deal) {
  return firstTouchAt(deal) != null;
}

function monthIndex(date) {
  return date.getFullYear() * 12 + date.getMonth();
}

function dateFromMonthIndex(index) {
  return new Date(Math.floor(index / 12), index % 12, 1);
}

function getDashboardDeals() {
  return [...getFilteredDeals(), ...getDismissedDealsMatchingFilters()];
}

function positiveTimestamp(value) {
  const at = Number(value);
  return Number.isFinite(at) && at > 0 ? at : null;
}

function stageNoteTimes(deal, stageId) {
  return (deal.notes || [])
    .filter((note) => note.kind === "stage" && note.stage === stageId)
    .map((note) => positiveTimestamp(note.createdAt))
    .filter((at) => at != null);
}

function minOrNull(list) {
  const nums = list.filter((value) => value != null);
  return nums.length ? Math.min(...nums) : null;
}

function outreachSegment(deal) {
  if (deal.stage === "dismissed" || deal.stage === "failed" || positiveTimestamp(deal.dismissedAt) != null) {
    return "lost";
  }
  if (deal.stage === "committed" || deal.stage === "paid") return "committed";
  if (deal.stage === "interested") return "interestedOnly";
  return "open";
}

/** Once committed, and not in Committed or Paid now. Informational only. */
function droppedFromCommitted(deal) {
  const once = positiveTimestamp(deal.committedEnteredAt) != null
    || stageNoteTimes(deal, "committed").length > 0;
  return once && deal.stage !== "committed" && deal.stage !== "paid";
}

/** Month the deal first entered its current column. Missing date → first touch. */
function statusEnteredAt(deal, segment, touchedAt) {
  let times = [];
  if (segment === "committed") {
    times = [
      positiveTimestamp(deal.committedEnteredAt),
      ...stageNoteTimes(deal, "committed"),
      ...stageNoteTimes(deal, "paid"),
    ];
  } else if (segment === "interestedOnly") {
    times = [
      positiveTimestamp(deal.interestedAt),
      ...stageNoteTimes(deal, "interested"),
    ];
  } else if (segment === "lost") {
    times = [
      positiveTimestamp(deal.dismissedAt),
      ...stageNoteTimes(deal, "dismissed"),
      ...stageNoteTimes(deal, "failed"),
    ];
  } else {
    times = stageNoteTimes(deal, deal.stage);
  }
  return minOrNull(times) ?? touchedAt;
}

function describeOutreachDeal(deal) {
  const touchedAt = firstTouchAt(deal);
  const segment = outreachSegment(deal);
  const statusAt = touchedAt == null ? null : statusEnteredAt(deal, segment, touchedAt);
  return {
    deal,
    touchedAt,
    touchedMonth: touchedAt == null ? null : monthIndex(new Date(touchedAt)),
    statusMonth: statusAt == null ? null : monthIndex(new Date(statusAt)),
    segment,
    dropped: droppedFromCommitted(deal),
  };
}

function blankOutreachMonth(start) {
  return {
    start,
    touched: 0,
    committed: 0,
    interestedOnly: 0,
    open: 0,
    lost: 0,
    rateCommitted: 0,
    rateInterested: 0,
    dropped: 0,
  };
}

function cohortMonth(rows, index) {
  const month = blankOutreachMonth(dateFromMonthIndex(index));
  for (const row of rows) {
    if (row.touchedMonth !== index) continue;
    month.touched += 1;
    month[row.segment] += 1;
    if (row.dropped) month.dropped += 1;
  }
  month.rateCommitted = month.committed;
  month.rateInterested = month.committed + month.interestedOnly;
  return month;
}

function cumulativeMonth(rows, index) {
  const month = blankOutreachMonth(dateFromMonthIndex(index));
  for (const row of rows) {
    if (row.statusMonth == null || row.statusMonth > index) continue;
    month.touched += 1;
    month[row.segment] += 1;
  }
  month.rateCommitted = month.committed;
  month.rateInterested = month.committed + month.interestedOnly;
  return month;
}

function buildOutreachMonths(rows) {
  if (!rows.length) return [];
  const now = monthIndex(startOfMonth(new Date()));
  const touchMonths = rows.map((row) => row.touchedMonth);
  const statusMonths = rows.map((row) => row.statusMonth).filter((index) => index != null);
  const cumulative = trendBucketMode === "cumulative";
  const first = Math.min(...(cumulative ? [...touchMonths, ...statusMonths] : touchMonths));
  const last = Math.max(now, ...(cumulative ? [...touchMonths, ...statusMonths] : touchMonths));
  const months = [];
  for (let index = first; index <= last; index += 1) {
    months.push(cumulative ? cumulativeMonth(rows, index) : cohortMonth(rows, index));
  }
  return months;
}

function getOutreachSnapshot() {
  const population = getDashboardDeals();
  const rows = population.map(describeOutreachDeal).filter((row) => row.touchedAt != null);
  const committed = rows.filter((row) => row.segment === "committed").length;
  const interestedOnly = rows.filter((row) => row.segment === "interestedOnly").length;
  const moneyRows = rows.filter((row) => isMoneyOutcomeDeal(row.deal));
  const committedValue = sumDealMoneyWithSupport(
    moneyRows.filter((row) => row.deal.stage === "committed" || row.deal.stage === "paid").map((row) => row.deal)
  );
  const failedValue = sumDealMoneyWithSupport(
    moneyRows.filter((row) => row.deal.stage === "failed").map((row) => row.deal)
  );
  return {
    months: buildOutreachMonths(rows),
    mode: trendBucketMode,
    rows,
    kpis: {
      touched: rows.length,
      interested: interestedOnly + committed,
      committed,
      totalCards: population.length,
      committedValue,
      failedValue,
    },
  };
}

/** Touched deals still in Committed, Paid, or Failed. Dismissed cards stay out. */
function isMoneyOutcomeDeal(deal) {
  if (!deal || deal.stage === "dismissed" || deal.dismissedAt) return false;
  return deal.stage === "committed" || deal.stage === "paid" || deal.stage === "failed";
}

/* Click-to-drill-down for the outreach chart and KPI tiles.
   Uses the same touched / current-column buckets as the bars. */
let dashDrill = null;
let dashTrendTipLock = false;
let dashTrendTipLockPoint = null;

function lockDashTrendTip(event) {
  dashTrendTipLock = true;
  dashTrendTipLockPoint = event
    ? { x: event.clientX, y: event.clientY }
    : null;
}

function unlockDashTrendTip() {
  dashTrendTipLock = false;
  dashTrendTipLockPoint = null;
}

const DASH_DRILL_STAGES = [
  { id: "all", label: "All" },
  { id: "committed", label: "Committed" },
  { id: "interestedOnly", label: "Interested" },
  { id: "open", label: "Open" },
  { id: "lost", label: "Lost" },
];

function dashDrillSegmentLabel(segment) {
  return DASH_DRILL_STAGES.find((stage) => stage.id === segment)?.label || "Touched";
}

function dealDisplayName(deal) {
  return String(deal?.company || "").trim() || "Untitled deal";
}

function outreachRowInMonth(row, index, mode) {
  if (mode === "cumulative") return row.statusMonth != null && row.statusMonth <= index;
  return row.touchedMonth === index;
}

function outreachRowsForMonth(rows, index, mode, segment = "all") {
  return (rows || []).filter((row) => {
    if (!outreachRowInMonth(row, index, mode)) return false;
    if (!segment || segment === "all") return true;
    return row.segment === segment;
  });
}

function outreachRowsForKpi(rows, kpi) {
  const list = rows || [];
  if (kpi === "commit") return list.filter((row) => row.segment === "committed");
  if (kpi === "interest") {
    return list.filter((row) => row.segment === "committed" || row.segment === "interestedOnly");
  }
  if (kpi === "money") return list.filter((row) => isMoneyOutcomeDeal(row.deal));
  return list.slice();
}

function sortOutreachRows(rows) {
  return [...rows].sort((a, b) => {
    const byTouch = (b.touchedAt || 0) - (a.touchedAt || 0);
    if (byTouch) return byTouch;
    return dealDisplayName(a.deal).localeCompare(dealDisplayName(b.deal));
  });
}

function previewOutreachNames(rows, limit = 4) {
  const names = sortOutreachRows(rows).map((row) => dealDisplayName(row.deal));
  if (!names.length) return "No matching deals";
  if (names.length <= limit) return names.join(", ");
  return `${names.slice(0, limit).join(", ")}, +${names.length - limit} more — click to view all`;
}

function dashDrillSourceKey(drill) {
  if (!drill) return "";
  if (drill.kind === "kpi") return `kpi:${drill.kpi}`;
  return `month:${drill.monthIndex}:${drill.sourceStage || "all"}`;
}

function dashDrillPopulation(snapshot) {
  if (!dashDrill || !snapshot) return [];
  if (dashDrill.kind === "month") {
    return outreachRowsForMonth(snapshot.rows, dashDrill.monthIndex, snapshot.mode, "all");
  }
  return outreachRowsForKpi(snapshot.rows, dashDrill.kpi);
}

function dashDrillVisibleRows(snapshot) {
  const population = dashDrillPopulation(snapshot);
  if (!dashDrill || dashDrill.stage === "all") return population;
  return population.filter((row) => row.segment === dashDrill.stage);
}

function syncDashDrill(snapshot) {
  if (!dashDrill) return;
  if (dashDrill.kind !== "month") return;
  const month = (snapshot.months || []).find(
    (item) => monthIndex(item.start) === dashDrill.monthIndex && item.touched
  );
  if (!month) dashDrill = null;
}

function refreshDashboardKeepingScroll() {
  const scrollTop = dashboardBodyEl.scrollTop;
  renderDashboard();
  dashboardBodyEl.scrollTop = scrollTop;
}

function closeDashDrill() {
  if (!dashDrill) return;
  dashDrill = null;
  refreshDashboardKeepingScroll();
}

function setDashDrill(next) {
  const same = Boolean(dashDrill && next && dashDrillSourceKey(dashDrill) === dashDrillSourceKey(next));
  dashDrill = same ? null : next;
  refreshDashboardKeepingScroll();
}

function openDashDrillMonth(month, segment = "all") {
  if (!month?.touched) return;
  setDashDrill({
    kind: "month",
    monthIndex: monthIndex(month.start),
    sourceStage: segment || "all",
    stage: segment || "all",
    kpi: null,
  });
}

function openDashDrillKpi(kpi) {
  const stage = kpi === "commit" ? "committed" : "all";
  setDashDrill({
    kind: "kpi",
    monthIndex: null,
    sourceStage: stage,
    stage,
    kpi,
  });
}

function setDashDrillStage(stage) {
  if (!dashDrill) return;
  dashDrill = { ...dashDrill, stage: stage || "all" };
  refreshDashboardKeepingScroll();
}

function formatDealDay(timestamp) {
  if (!timestamp) return "—";
  return new Date(timestamp).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function dealCurrentStageId(deal) {
  if (!deal) return "prospects";
  if (deal.stage === "dismissed" || deal.dismissedAt) return "dismissed";
  return deal.stage || "prospects";
}

function dealCurrentStageLabel(deal) {
  const id = dealCurrentStageId(deal);
  if (id === "dismissed") return "Dismissed";
  return stageLabel(id) || "Prospects";
}

function dealLastUpdateSummary(deal) {
  const notes = (deal?.notes || [])
    .filter((note) =>
      !isBriefNote(note) &&
      !isValueNote(note) &&
      !isMilestoneNote(note) &&
      !isToolFileNote(note) &&
      !isDealToolsNote(note) &&
      String(note.text || "").trim()
    )
    .sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0));
  const latest = notes[0];
  if (latest) {
    const text = String(latest.text).trim().replace(/\s+/g, " ");
    const clipped = text.length > 72 ? `${text.slice(0, 69)}…` : text;
    const at = latest.updatedAt || latest.createdAt;
    return at ? `${clipped} · ${formatShortDate(at)}` : clipped;
  }
  const tags = [deal?.industry, deal?.tool].map((value) => String(value || "").trim()).filter(Boolean);
  if (tags.length) return tags.join(" · ");
  return "—";
}

function openDashboardDeal(deal) {
  if (!deal) return;
  const live = deals.find((item) => item.id === deal.id) || deal;
  const readOnly = live.stage === "dismissed" || Boolean(live.dismissedAt);
  openModal({ deal: live, readOnly });
}

function dashDrillTitle(snapshot) {
  const visible = dashDrillVisibleRows(snapshot);
  const count = visible.length;
  let bucket = "Touched deals";
  if (dashDrill.stage !== "all") bucket = `${dashDrillSegmentLabel(dashDrill.stage)} deals`;
  else if (dashDrill.kind === "kpi" && dashDrill.kpi === "interest") bucket = "Interested or Committed";
  else if (dashDrill.kind === "kpi" && dashDrill.kpi === "commit") bucket = "Committed";
  else if (dashDrill.kind === "kpi" && dashDrill.kpi === "money") bucket = "Committed vs. Failed";
  if (dashDrill.kind === "month") {
    const month = snapshot.months.find((item) => monthIndex(item.start) === dashDrill.monthIndex);
    const when = month ? formatMonthYear(month.start) : "Selected month";
    return `${when} · ${bucket} (${count})`;
  }
  return `All time · ${bucket} (${count})`;
}

function renderDashDrillPanel() {
  if (!dashDrill) return null;
  const snapshot = getOutreachSnapshot();
  syncDashDrill(snapshot);
  if (!dashDrill) return null;

  const population = dashDrillPopulation(snapshot);
  const visible = sortOutreachRows(dashDrillVisibleRows(snapshot));
  const card = dashCard("dash-drill");
  card.setAttribute("role", "region");
  card.setAttribute("aria-label", dashDrillTitle(snapshot));

  const head = dashEl("header", "dash-drill-head");
  const titleWrap = dashEl("div", "dash-drill-title-wrap");
  titleWrap.append(dashEl("h2", "dash-drill-title", dashDrillTitle(snapshot)));
  const closeBtn = dashEl("button", "dash-drill-close", "Close ×");
  closeBtn.type = "button";
  closeBtn.setAttribute("aria-label", "Close deal list");
  closeBtn.addEventListener("click", closeDashDrill);
  head.append(titleWrap, closeBtn);

  const pills = dashEl("div", "dash-drill-pills");
  pills.setAttribute("role", "tablist");
  pills.setAttribute("aria-label", "Filter deals by stage");
  for (const stage of DASH_DRILL_STAGES) {
    const count = stage.id === "all"
      ? population.length
      : population.filter((row) => row.segment === stage.id).length;
    const pill = dashEl("button", "dash-drill-pill", `${stage.label} (${count})`);
    pill.type = "button";
    pill.setAttribute("role", "tab");
    const on = dashDrill.stage === stage.id;
    pill.classList.toggle("is-active", on);
    pill.setAttribute("aria-selected", on ? "true" : "false");
    pill.addEventListener("click", () => setDashDrillStage(stage.id));
    pills.append(pill);
  }

  card.append(head, pills);

  if (!visible.length) {
    card.append(dashEl("p", "dash-note", "No deals in this bucket."));
    return card;
  }

  const tableWrap = dashEl("div", "dash-drill-table-wrap");
  const table = dashEl("table", "dash-drill-table");
  const thead = document.createElement("thead");
  const headRow = document.createElement("tr");
  for (const label of ["Deal name", "Current stage", "First touched", "Last update / note"]) {
    const th = document.createElement("th");
    th.scope = "col";
    th.textContent = label;
    headRow.append(th);
  }
  thead.append(headRow);
  const tbody = document.createElement("tbody");
  for (const row of visible) {
    const deal = row.deal;
    const tr = document.createElement("tr");
    tr.tabIndex = 0;
    tr.setAttribute("role", "button");
    tr.setAttribute("aria-label", `Open ${dealDisplayName(deal)}`);
    tr.addEventListener("click", () => openDashboardDeal(deal));
    tr.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        openDashboardDeal(deal);
      }
    });

    const nameCell = document.createElement("td");
    nameCell.className = "dash-drill-name";
    const name = dashEl("span", "dash-drill-deal", dealDisplayName(deal));
    const openCue = dashEl("span", "dash-drill-open", "open card");
    nameCell.append(name, openCue);

    const stageCell = document.createElement("td");
    const stagePill = dashEl("span", "dash-drill-stage", dealCurrentStageLabel(deal));
    stagePill.dataset.stage = dealCurrentStageId(deal);
    stageCell.append(stagePill);

    const touchedCell = document.createElement("td");
    touchedCell.textContent = formatDealDay(row.touchedAt);

    const noteCell = document.createElement("td");
    noteCell.className = "dash-drill-note";
    noteCell.textContent = dealLastUpdateSummary(deal);

    tr.append(nameCell, stageCell, touchedCell, noteCell);
    tbody.append(tr);
  }
  table.append(thead, tbody);
  tableWrap.append(table);
  card.append(tableWrap, dashEl("p", "dash-drill-foot", "Click any row to open that deal card."));
  return card;
}

function formatWholePct(part, total) {
  if (!total) return null;
  return Math.round((part / total) * 100);
}

function formatKpiPct(part, total) {
  const pct = formatWholePct(part, total);
  return pct == null ? "—" : `${pct}%`;
}

function formatRateText(part, total) {
  const pct = formatWholePct(part, total);
  if (pct == null) return "—";
  return `${part}/${total} = ${pct}%`;
}

function formatTrendMonth(date, { withYear }) {
  const month = date.toLocaleDateString("en-US", { month: "short" });
  if (!withYear) return month;
  const year = String(date.getFullYear()).slice(-2);
  return `${month} ’${year}`;
}

const OUTREACH_FOOTNOTE = "Bars show where each month's touched deals stand today. Deals moved back from a column are counted by their current column.";

function renderCohortFootnote() {
  return dashEl("p", "dash-note", OUTREACH_FOOTNOTE);
}

function renderCumulativeFootnote() {
  return dashEl(
    "p",
    "dash-note",
    `${OUTREACH_FOOTNOTE} Cumulative places each deal in the month it entered its current column and keeps it in the running total. A missing date uses the first-touch month.`
  );
}

function renderDashTrendCard() {
  const snapshot = getOutreachSnapshot();
  const card = dashCard("dash-card-trend");
  const head = dashEl("header", "dash-card-head");
  const mode = dashEl("div", "dash-trend-mode");
  mode.setAttribute("role", "group");
  mode.setAttribute("aria-label", "Cohort or cumulative");
  for (const option of [
    { id: "cohort", label: "Cohort" },
    { id: "cumulative", label: "Cumulative" },
  ]) {
    const button = dashEl("button", "dash-trend-mode-btn");
    button.type = "button";
    const on = trendBucketMode === option.id;
    button.classList.toggle("is-active", on);
    button.setAttribute("aria-pressed", on ? "true" : "false");
    button.textContent = option.label;
    button.addEventListener("click", () => {
      if (trendBucketMode === option.id) return;
      trendBucketMode = option.id;
      render();
    });
    mode.append(button);
  }
  head.append(
    dashEl("h2", "dash-label", "Touched deals → Interested → Committed, by month first touched"),
    mode
  );
  card.append(head, renderOutreachLegend());

  if (!snapshot.months.length) {
    card.append(dashEl(
      "p",
      "dash-note",
      "Nothing to plot yet. Complete a task to count a deal as touched."
    ));
    return card;
  }

  const chart = dashEl("div", "dash-trend");
  chart.append(dashEl("div", "dash-trend-canvas"));
  card.append(chart);
  card.append(snapshot.mode === "cumulative"
    ? renderCumulativeFootnote()
    : renderCohortFootnote());
  card.append(dashEl("p", "dash-trend-drill-hint", "Click any bar, segment, or KPI tile to inspect deal names."));
  return card;
}

function renderOutreachLegend() {
  const legend = dashEl("ul", "dash-legend");
  legend.setAttribute("aria-label", "How to read the chart");
  const items = [
    { swatch: "is-square is-open", text: "Open · still active, no outcome yet" },
    { swatch: "is-square is-lost", text: "Lost · dismissed or failed" },
    { swatch: "is-square is-interested", text: "Interested, not committed" },
    { swatch: "is-square is-committed", text: "Committed" },
    { swatch: "is-commit-line", text: "Commit rate (committed ÷ touched)", tone: "is-commit" },
    { swatch: "is-interest-line", text: "Interest rate (interested or committed ÷ touched)", tone: "is-interest" },
  ];
  for (const item of items) {
    const li = dashEl("li", `dash-legend-item${item.tone ? ` ${item.tone}` : ""}`);
    const swatch = dashEl("span", `dash-legend-swatch ${item.swatch}`);
    li.append(swatch, document.createTextNode(item.text));
    legend.append(li);
  }
  return legend;
}

function dealsAxis(peak) {
  const max = Math.max(40, Math.ceil(Math.max(peak, 0) / 10) * 10);
  const ticks = [];
  for (let value = 0; value <= max; value += 10) ticks.push(value);
  return { max, ticks };
}

function outreachTextBox(x, y, anchor, text, fontSize) {
  const width = Math.max(12, text.length * fontSize * 0.62);
  const left = anchor === "start" ? x : anchor === "end" ? x - width : x - width / 2;
  return { l: left, t: y - fontSize, r: left + width, b: y + 3 };
}

function outreachBoxesHit(a, b, pad = 3) {
  return !(a.r + pad < b.l || b.r + pad < a.l || a.b + pad < b.t || b.b + pad < a.t);
}

function outreachLabelCandidates(point) {
  const bar = point.bar;
  const inBar = bar && point.y >= bar.t && point.y <= bar.b;
  const list = [];
  if (point.kind === "interest") {
    list.push({ x: point.x, y: point.y - 13, anchor: "middle" });
  }
  if (inBar && bar) {
    list.push({ x: bar.r + 7, y: point.y + 4, anchor: "start" });
    list.push({ x: bar.l - 7, y: point.y + 4, anchor: "end" });
  }
  list.push({ x: point.x + 12, y: point.y + 4, anchor: "start" });
  list.push({ x: point.x - 12, y: point.y + 4, anchor: "end" });
  if (point.kind !== "interest") list.push({ x: point.x, y: point.y - 13, anchor: "middle" });
  list.push({ x: point.x, y: point.y + 16, anchor: "middle" });
  return list;
}

function placeOutreachRateLabel(point, obstacles, bounds) {
  const fontSize = 12;
  const candidates = outreachLabelCandidates(point);
  let best = null;
  let bestHits = Infinity;
  for (const candidate of candidates) {
    const box = outreachTextBox(candidate.x, candidate.y, candidate.anchor, point.text, fontSize);
    if (box.l < bounds.l || box.r > bounds.r || box.t < bounds.t || box.b > bounds.b) continue;
    const hits = obstacles.reduce((count, obstacle) => count + (outreachBoxesHit(box, obstacle) ? 1 : 0), 0);
    if (hits < bestHits) {
      best = { ...candidate, box };
      bestHits = hits;
      if (hits === 0) break;
    }
  }
  if (!best) {
    const fallback = candidates[0];
    best = {
      ...fallback,
      box: outreachTextBox(fallback.x, fallback.y, fallback.anchor, point.text, fontSize),
    };
    bestHits = 1;
  }
  let guard = 0;
  while (bestHits > 0 && guard < 5) {
    best.y -= 9;
    best.box = outreachTextBox(best.x, best.y, best.anchor, point.text, fontSize);
    bestHits = obstacles.reduce((count, obstacle) => count + (outreachBoxesHit(best.box, obstacle) ? 1 : 0), 0);
    guard += 1;
  }
  obstacles.push(best.box);
  return best;
}

function renderDashTrendChart(canvas, snapshot) {
  const months = snapshot.months;
  const mode = snapshot.mode;
  const hostW = Math.max(canvas.parentElement?.clientWidth || 0, 320);
  const padL = 42;
  const padR = 46;
  const padT = 34;
  const padB = 28;
  const svgH = 320;
  const plotH = svgH - padT - padB;
  const minSlot = 108;
  const plotW = Math.max(hostW - padL - padR, months.length * minSlot);
  const svgW = padL + plotW + padR;
  const slot = plotW / months.length;
  const barW = Math.min(58, Math.max(36, slot - 46));
  const peak = months.reduce((max, month) => Math.max(max, month.touched), 0);
  const scale = dealsAxis(peak);
  const yForCount = (value) => padT + plotH - (value / scale.max) * plotH;
  const yForRate = (pct) => padT + plotH - (pct / 100) * plotH;
  const xFor = (index) => padL + index * slot + slot / 2;
  const baseline = padT + plotH;

  const svg = createSvgEl("svg", {
    width: String(svgW),
    height: String(svgH),
    viewBox: `0 0 ${svgW} ${svgH}`,
    role: "img",
    "aria-label": months
      .map((month) => {
        const name = formatMonthYear(month.start);
        if (!month.touched) return `${name}: no touches`;
        return `${name}: touched ${month.touched}, interested ${month.rateInterested}, committed ${month.rateCommitted}`;
      })
      .join(". "),
  });

  const defs = createSvgEl("defs");
  const pattern = createSvgEl("pattern", {
    id: "dashOpenHatch",
    width: "6",
    height: "6",
    patternUnits: "userSpaceOnUse",
    patternTransform: "rotate(45)",
  });
  pattern.append(
    createSvgEl("rect", { width: "6", height: "6", fill: "#f3f0e7" }),
    createSvgEl("line", { x1: "0", y1: "0", x2: "0", y2: "6", stroke: "#d9d4c5", "stroke-width": "2" })
  );
  defs.append(pattern);
  svg.append(defs);

  const shadeCount = Math.min(2, months.length);
  const shadeStart = months.length - shadeCount;
  const bandX = padL + shadeStart * slot;
  const bandW = shadeCount * slot;
  svg.append(createSvgEl("rect", {
    class: "dash-trend-maturing",
    x: String(bandX),
    y: String(padT),
    width: String(bandW),
    height: String(plotH),
  }));
  const maturing = createSvgEl("text", {
    class: "dash-trend-maturing-label",
    x: String(bandX + bandW / 2),
    y: String(padT + 14),
    "text-anchor": "middle",
    "letter-spacing": "0.08em",
  });
  maturing.textContent = "STILL MATURING";
  svg.append(maturing);

  const dealsName = createSvgEl("text", {
    class: "dash-trend-axis-name",
    x: "2",
    y: "14",
  });
  dealsName.textContent = "deals";
  const rateName = createSvgEl("text", {
    class: "dash-trend-axis-name",
    x: String(svgW - 2),
    y: "14",
    "text-anchor": "end",
  });
  rateName.textContent = "rate";
  svg.append(dealsName, rateName);

  for (const tick of scale.ticks) {
    const y = yForCount(tick);
    svg.append(createSvgEl("line", {
      class: "dash-trend-grid",
      x1: String(padL),
      x2: String(svgW - padR),
      y1: String(y),
      y2: String(y),
    }));
    const label = createSvgEl("text", {
      class: "dash-trend-tick",
      x: String(padL - 8),
      y: String(y + 3),
      "text-anchor": "end",
    });
    label.textContent = String(tick);
    svg.append(label);
  }
  for (const tick of [0, 20, 40, 60, 80, 100]) {
    const label = createSvgEl("text", {
      class: "dash-trend-tick",
      x: String(svgW - padR + 8),
      y: String(yForRate(tick) + 3),
      "text-anchor": "start",
    });
    label.textContent = `${tick}%`;
    svg.append(label);
  }

  const obstacles = [{
    l: bandX + bandW / 2 - 62,
    t: padT + 1,
    r: bandX + bandW / 2 + 62,
    b: padT + 18,
  }];
  const ratePoints = [];
  const monthBars = [];
  const segmentHits = [];

  months.forEach((month, index) => {
    const slotX = padL + index * slot;
    const hit = createSvgEl("rect", {
      class: month.touched ? "dash-trend-hit is-clickable" : "dash-trend-hit",
      x: String(slotX),
      y: "0",
      width: String(slot),
      height: String(svgH - padB),
    });
    hit.dataset.index = String(index);
    if (
      dashDrill?.kind === "month" &&
      dashDrill.monthIndex === monthIndex(month.start) &&
      (dashDrill.sourceStage || "all") === "all"
    ) {
      hit.classList.add("is-selected");
    }
    svg.append(hit);

    const label = createSvgEl("text", {
      class: "dash-trend-label",
      x: String(xFor(index)),
      y: String(svgH - 8),
      "text-anchor": "middle",
    });
    label.textContent = formatTrendMonth(month.start, {
      withYear: index === 0 || month.start.getMonth() === 0,
    });
    svg.append(label);
  });

  const segmentFill = {
    committed: "#5f9e6f",
    interestedOnly: "#5a7a95",
    open: "url(#dashOpenHatch)",
    lost: "#a08a86",
  };

  months.forEach((month, index) => {
    const center = xFor(index);
    if (!month.touched) {
      const empty = createSvgEl("text", {
        class: "dash-trend-empty-month",
        x: String(center),
        y: String(baseline - 10),
        "text-anchor": "middle",
      });
      empty.textContent = "no touches";
      svg.append(empty);
      obstacles.push(outreachTextBox(center, baseline - 10, "middle", "no touches", 11));
      return;
    }

    const keys = ["committed", "interestedOnly", "open", "lost"];
    const parts = keys
      .map((key) => ({ key, count: month[key] }))
      .filter((part) => part.count > 0);
    const gap = 2;
    const full = (month.touched / scale.max) * plotH;
    const usable = Math.max(full - gap * Math.max(0, parts.length - 1), parts.length);
    const barLeft = center - barW / 2;
    let cursor = baseline;
    parts.forEach((part, partIndex) => {
      part.h = (part.count / month.touched) * usable;
      cursor -= part.h;
      part.y = cursor;
      if (partIndex < parts.length - 1) cursor -= gap;
    });
    const barTop = parts.length
      ? parts.reduce((top, part) => Math.min(top, part.y), baseline)
      : baseline;

    const barBox = { l: barLeft - 2, t: barTop - 2, r: barLeft + barW + 2, b: baseline + 2 };
    obstacles.push(barBox);
    monthBars[index] = { barLeft, barTop, barW, baseline, parts };

    for (const part of parts) {
      const attrs = {
        class: "dash-trend-bar",
        x: String(barLeft),
        y: String(part.y),
        width: String(barW),
        height: String(Math.max(part.h, 1)),
        rx: String(Math.min(3, part.h / 2)),
        fill: segmentFill[part.key],
      };
      if (part.key === "lost") {
        attrs.stroke = "#8f7d79";
        attrs["stroke-width"] = "1";
      }
      svg.append(createSvgEl("rect", attrs));
      segmentHits.push({
        index,
        month,
        key: part.key,
        x: barLeft,
        y: part.y,
        w: barW,
        h: Math.max(part.h, 1),
      });

      const showInside = part.h >= 12 && !(part.key === "lost" && part.count === 1);
      if (showInside) {
        const inside = createSvgEl("text", {
          class: part.key === "open" ? "dash-trend-seg-label is-open" : "dash-trend-seg-label",
          x: String(center),
          y: String(part.y + part.h / 2 + 4),
          "text-anchor": "middle",
        });
        inside.textContent = String(part.count);
        svg.append(inside);
      }
      if (part.key === "lost" && part.count === 1) {
        const calloutX = barLeft - 6;
        const calloutY = part.y + part.h / 2 + 4;
        const callout = createSvgEl("text", {
          class: "dash-trend-lost-callout",
          x: String(calloutX),
          y: String(calloutY),
          "text-anchor": "end",
        });
        callout.textContent = "1 lost";
        svg.append(callout);
        obstacles.push(outreachTextBox(calloutX, calloutY, "end", "1 lost", 11));
      }
    }

    const totalY = barTop - 6;
    const total = createSvgEl("text", {
      class: "dash-trend-total",
      x: String(center),
      y: String(totalY),
      "text-anchor": "middle",
    });
    total.textContent = String(month.touched);
    svg.append(total);
    obstacles.push(outreachTextBox(center, totalY, "middle", String(month.touched), 13));

    const commitPct = formatWholePct(month.rateCommitted, month.touched);
    const interestPct = formatWholePct(month.rateInterested, month.touched);
    if (commitPct != null) {
      ratePoints.push({
        kind: "commit",
        x: center,
        y: yForRate(commitPct),
        text: `${commitPct}%`,
        bar: barBox,
      });
    }
    if (interestPct != null) {
      ratePoints.push({
        kind: "interest",
        x: center,
        y: yForRate(interestPct),
        text: `${interestPct}%`,
        bar: barBox,
      });
    }
  });

  const lineFor = (kind) => {
    const pts = [];
    months.forEach((month, index) => {
      if (!month.touched) return;
      const pct = kind === "commit"
        ? formatWholePct(month.rateCommitted, month.touched)
        : formatWholePct(month.rateInterested, month.touched);
      if (pct == null) return;
      pts.push({ x: xFor(index), y: yForRate(pct) });
    });
    return pts;
  };
  const interestPts = lineFor("interest");
  const commitPts = lineFor("commit");
  const pathOf = (pts) => pts.map((pt, index) => `${index ? "L" : "M"}${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`).join(" ");
  if (interestPts.length > 1) {
    svg.append(createSvgEl("path", {
      class: "dash-trend-line is-interest",
      d: pathOf(interestPts),
      fill: "none",
    }));
  }
  if (commitPts.length > 1) {
    svg.append(createSvgEl("path", {
      class: "dash-trend-line is-commit",
      d: pathOf(commitPts),
      fill: "none",
    }));
  }
  for (const pt of interestPts) {
    svg.append(createSvgEl("circle", {
      class: "dash-trend-dot is-interest",
      cx: String(pt.x),
      cy: String(pt.y),
      r: "4.5",
    }));
  }
  for (const pt of commitPts) {
    svg.append(createSvgEl("circle", {
      class: "dash-trend-dot is-commit",
      cx: String(pt.x),
      cy: String(pt.y),
      r: "6",
    }));
  }

  const bounds = { l: 2, t: 16, r: svgW - 2, b: baseline - 2 };
  ratePoints.sort((a, b) => a.y - b.y || (a.kind === "interest" ? -1 : 1));
  for (const point of ratePoints) {
    const placed = placeOutreachRateLabel(point, obstacles, bounds);
    const label = createSvgEl("text", {
      class: `dash-trend-rate-label is-${point.kind}`,
      x: String(placed.x),
      y: String(placed.y),
      "text-anchor": placed.anchor,
    });
    label.textContent = point.text;
    svg.append(label);
  }

  if (dashDrill?.kind === "month") {
    const selectedIndex = months.findIndex((month) => monthIndex(month.start) === dashDrill.monthIndex);
    const selectedBar = selectedIndex >= 0 ? monthBars[selectedIndex] : null;
    if (selectedBar) {
      svg.append(createSvgEl("rect", {
        class: "dash-trend-bar-select",
        x: String(selectedBar.barLeft - 4),
        y: String(selectedBar.barTop - 4),
        width: String(selectedBar.barW + 8),
        height: String(selectedBar.baseline - selectedBar.barTop + 8),
        rx: "6",
      }));
    }
  }

  for (const part of segmentHits) {
    const selected =
      dashDrill?.kind === "month" &&
      dashDrill.monthIndex === monthIndex(part.month.start) &&
      dashDrill.sourceStage === part.key;
    const hit = createSvgEl("rect", {
      class: selected ? "dash-trend-seg-hit is-selected" : "dash-trend-seg-hit",
      x: String(part.x),
      y: String(part.y),
      width: String(part.w),
      height: String(part.h),
    });
    hit.dataset.index = String(part.index);
    hit.dataset.segment = part.key;
    svg.append(hit);
  }

  canvas.style.width = `${svgW}px`;
  canvas.append(svg);

  const card = canvas.closest(".dash-card-trend");
  card?.querySelectorAll(":scope > .dash-trend-tip").forEach((el) => el.remove());
  const tip = dashEl("div", "dash-trend-tip");
  tip.hidden = true;
  (card || canvas).append(tip);

  const hideTip = () => {
    tip.hidden = true;
    svg.querySelectorAll(".dash-trend-hit.is-active").forEach((el) => el.classList.remove("is-active"));
    svg.querySelectorAll(".dash-trend-seg-hit.is-active").forEach((el) => el.classList.remove("is-active"));
  };

  const showTip = (month, index, hit, segment = null) => {
    if (dashTrendTipLock) return;
    svg.querySelectorAll(".dash-trend-hit.is-active").forEach((el) => el.classList.remove("is-active"));
    svg.querySelectorAll(".dash-trend-seg-hit.is-active").forEach((el) => el.classList.remove("is-active"));
    const monthHit = svg.querySelector(`.dash-trend-hit[data-index="${index}"]`);
    monthHit?.classList.add("is-active");
    hit?.classList.add("is-active");
    tip.replaceChildren();
    const cohort = mode !== "cumulative";
    const titleBase = `${formatMonthYear(month.start)} · ${cohort ? "touched cohort" : "cumulative to date"}`;
    const titleText = segment ? `${titleBase} · ${dashDrillSegmentLabel(segment)}` : titleBase;
    tip.append(dashEl("div", "dash-trend-tip-title", titleText));
    const rows = [
      ["", `Touched ${month.touched}`],
      ["is-committed", `Committed ${month.committed}`],
      ["is-interested", `Interested, not committed ${month.interestedOnly}`],
      ["is-open", `Open ${month.open}`],
      ["is-lost", `Lost ${month.lost}`],
    ];
    for (const [swatch, text] of rows) {
      const row = dashEl("div", "dash-trend-tip-row");
      row.append(dashEl("span", `dash-trend-tip-dot ${swatch}`), document.createTextNode(text));
      tip.append(row);
    }
    tip.append(dashEl("div", "dash-trend-tip-rule"));
    const commitLine = dashEl("div", "dash-trend-tip-rate is-commit", `Commit rate ${formatRateText(month.rateCommitted, month.touched)}`);
    const interestLine = dashEl(
      "div",
      "dash-trend-tip-rate is-interest",
      month.touched
        ? `Interest rate ${formatRateText(month.rateInterested, month.touched)} (incl. committed)`
        : "Interest rate —"
    );
    const flowLine = dashEl(
      "div",
      "dash-trend-tip-rate is-flow",
      `Interested → Committed ${formatRateText(month.rateCommitted, month.rateInterested)}`
    );
    tip.append(commitLine, interestLine, flowLine);
    if (cohort && month.dropped > 0) {
      tip.append(dashEl("div", "dash-trend-tip-rate is-flow", `Dropped from Committed: ${month.dropped}`));
    }
    if (month.touched) {
      const previewRows = outreachRowsForMonth(
        snapshot.rows,
        monthIndex(month.start),
        mode,
        segment || "all"
      );
      tip.append(dashEl("div", "dash-trend-tip-rule"));
      tip.append(dashEl(
        "div",
        "dash-trend-tip-deals",
        `Deals: ${previewOutreachNames(previewRows)}`
      ));
      tip.append(dashEl("div", "dash-trend-tip-hint", "Click to view all below"));
    }
    tip.hidden = false;
    const tipW = tip.offsetWidth;
    const tipH = tip.offsetHeight;
    const cardRect = (card || canvas).getBoundingClientRect();
    const canvasRect = canvas.getBoundingClientRect();
    const gap = 10;
    let left = canvasRect.left + xFor(index) - tipW / 2;
    const minLeft = cardRect.left + 8;
    const maxLeft = Math.max(minLeft, cardRect.right - tipW - 8);
    left = Math.min(Math.max(left, minLeft), maxLeft);
    // Keep the card above the plot so bar totals and rate labels stay visible,
    // and inside the chart column so it does not cover the tiles on the right.
    let top = canvasRect.top - tipH - gap;
    const below = canvasRect.bottom + gap;
    if (top < 8 && below + tipH <= window.innerHeight - 8) top = below;
    tip.style.left = `${Math.round(left)}px`;
    tip.style.top = `${Math.round(top)}px`;
  };

  svg.querySelectorAll(".dash-trend-hit").forEach((hit) => {
    const index = Number(hit.dataset.index);
    const month = months[index];
    hit.addEventListener("pointerenter", (event) => {
      if (event.pointerType === "touch") return;
      showTip(month, index, hit);
    });
    hit.addEventListener("click", (event) => {
      lockDashTrendTip(event);
      hideTip();
      openDashDrillMonth(month, "all");
    });
  });
  svg.querySelectorAll(".dash-trend-seg-hit").forEach((hit) => {
    const index = Number(hit.dataset.index);
    const month = months[index];
    const segment = hit.dataset.segment;
    hit.addEventListener("pointerenter", (event) => {
      if (event.pointerType === "touch") return;
      event.stopPropagation();
      showTip(month, index, hit, segment);
    });
    hit.addEventListener("click", (event) => {
      event.stopPropagation();
      lockDashTrendTip(event);
      hideTip();
      openDashDrillMonth(month, segment);
    });
  });
  svg.addEventListener("pointermove", (event) => {
    if (event.pointerType === "touch" || !dashTrendTipLock) return;
    if (dashTrendTipLockPoint) {
      const moved = Math.hypot(
        event.clientX - dashTrendTipLockPoint.x,
        event.clientY - dashTrendTipLockPoint.y
      );
      if (moved < 8) return;
    }
    unlockDashTrendTip();
    const target = event.target;
    const segmentHit = target?.classList?.contains("dash-trend-seg-hit") ? target : null;
    const monthHit = target?.classList?.contains("dash-trend-hit") ? target : null;
    if (segmentHit) {
      const index = Number(segmentHit.dataset.index);
      showTip(months[index], index, segmentHit, segmentHit.dataset.segment);
    } else if (monthHit) {
      const index = Number(monthHit.dataset.index);
      showTip(months[index], index, monthHit);
    }
  });
  svg.addEventListener("pointerleave", (event) => {
    if (event.pointerType === "touch") return;
    unlockDashTrendTip();
    hideTip();
  });
  canvas.closest(".dash-trend")?.addEventListener("scroll", hideTip, { passive: true });
  canvas.closest(".dashboard-body")?.addEventListener("scroll", hideTip, { passive: true });
}

function renderDashKpiColumn() {
  const { kpis } = getOutreachSnapshot();
  const column = dashEl("div", "dashboard-kpis");
  const touchedWord = kpis.touched === 1 ? "deal" : "deals";
  const interestedWord = kpis.interested === 1 ? "deal" : "deals";
  const share = kpis.totalCards ? `${Math.round((kpis.touched / kpis.totalCards) * 100)}%` : "0%";
  const split = dashEl("div", "dash-kpi-split");
  split.append(
    renderDashKpiTile({
      modifier: "dash-kpi-headline",
      label: "Commit rate · headline",
      value: formatKpiPct(kpis.committed, kpis.touched),
      sub: kpis.touched
        ? `${kpis.committed} of ${kpis.touched} touched ${touchedWord} are Committed`
        : "No touched deals yet",
      drillKpi: kpis.touched ? "commit" : null,
    }),
    renderDashMoneyTile(kpis)
  );
  column.append(
    split,
    renderDashKpiTile({
      label: "Interest rate",
      value: formatKpiPct(kpis.interested, kpis.touched),
      sub: kpis.touched
        ? `${kpis.interested} of ${kpis.touched} touched are Interested or Committed`
        : "No touched deals yet",
      drillKpi: kpis.touched ? "interest" : null,
    }),
    renderDashKpiTile({
      label: "Interested → Committed",
      value: formatKpiPct(kpis.committed, kpis.interested),
      sub: kpis.interested
        ? `${kpis.committed} of ${kpis.interested} interested ${interestedWord} are Committed`
        : "No touched deal is Interested or Committed",
    }),
    renderDashKpiTile({
      label: "Touched, all time",
      value: String(kpis.touched),
      sub: `of ${kpis.totalCards} deal ${kpis.totalCards === 1 ? "card" : "cards"} (${share})`,
      drillKpi: kpis.touched ? "touched" : null,
    })
  );
  return column;
}

function renderDashMoneyTile(kpis) {
  const committedValue = Number(kpis.committedValue) || 0;
  const failedValue = Number(kpis.failedValue) || 0;
  const total = committedValue + failedValue;
  const wonPct = total ? Math.round((committedValue / total) * 100) : null;
  const lostPct = wonPct == null ? null : 100 - wonPct;
  const card = dashCard("dash-kpi dash-kpi-money");
  const canDrill = total > 0;
  if (canDrill) {
    const selected = dashDrill?.kind === "kpi" && dashDrill.kpi === "money";
    card.classList.add("is-clickable");
    card.classList.toggle("is-selected", selected);
    card.tabIndex = 0;
    card.setAttribute("role", "button");
    card.setAttribute("aria-pressed", selected ? "true" : "false");
    card.setAttribute(
      "aria-label",
      `Committed vs. Failed, including service ARR: ${wonPct}% won, ${fmtEuro.format(committedValue)} committed, ${fmtEuro.format(failedValue)} failed. Click to inspect deals.`
    );
    const activate = (event) => {
      lockDashTrendTip(event);
      openDashDrillKpi("money");
    };
    card.addEventListener("click", activate);
    card.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        activate();
      }
    });
  }

  const head = dashEl("div", "dash-kpi-head");
  const title = dashEl("h2", "dash-label", "Committed vs. Failed ");
  title.append(dashEl("span", "dash-label-note", "(incl. service ARR)"));
  head.append(title);
  if (canDrill) {
    const cue = dashEl("span", "dash-kpi-cue", "↗");
    cue.setAttribute("aria-hidden", "true");
    head.append(cue);
  }

  const rates = dashEl("div", "dash-money-rates");
  const won = dashEl("p", "dash-money-rate is-won", wonPct == null ? "—" : `${wonPct}% won`);
  const lost = dashEl("p", "dash-money-rate is-lost", lostPct == null ? "" : `lost ${lostPct}%`);
  rates.append(won, lost);

  const bar = dashEl("div", "dash-money-bar");
  bar.setAttribute("role", "img");
  bar.setAttribute(
    "aria-label",
    total
      ? `Committed ${fmtEuro.format(committedValue)}, failed ${fmtEuro.format(failedValue)}, including service ARR`
      : "No committed or failed money yet"
  );
  const track = dashEl("div", "dash-money-track");
  if (total) {
    const wonFill = dashEl("span", "dash-money-fill is-won");
    const lostFill = dashEl("span", "dash-money-fill is-lost");
    wonFill.style.width = `${(committedValue / total) * 100}%`;
    lostFill.style.width = `${(failedValue / total) * 100}%`;
    track.append(wonFill, lostFill);
  }
  const tick = dashEl("span", "dash-money-tick");
  tick.setAttribute("aria-hidden", "true");
  bar.append(track, tick);

  const amounts = dashEl("div", "dash-money-amounts");
  amounts.append(
    dashEl("span", "dash-money-amount is-won", `Committed · ${fmtEuro.format(committedValue)}`),
    dashEl("span", "dash-money-mid", "50/50"),
    dashEl("span", "dash-money-amount is-lost", `Failed · ${fmtEuro.format(failedValue)}`)
  );

  card.append(head, rates, bar, amounts);
  if (!total) card.append(dashEl("p", "dash-note", "No committed or failed money yet"));
  return card;
}

function renderDashKpiTile({ modifier, label, value, sub, drillKpi = null }) {
  const card = dashCard(modifier ? `dash-kpi ${modifier}` : "dash-kpi");
  const selected = Boolean(drillKpi && dashDrill?.kind === "kpi" && dashDrill.kpi === drillKpi);
  if (drillKpi) {
    card.classList.add("is-clickable");
    card.classList.toggle("is-selected", selected);
    card.tabIndex = 0;
    card.setAttribute("role", "button");
    card.setAttribute("aria-pressed", selected ? "true" : "false");
    card.setAttribute("aria-label", `${label}: ${value}. Click to inspect deals.`);
    const head = dashEl("div", "dash-kpi-head");
    const cue = dashEl("span", "dash-kpi-cue", "↗");
    cue.setAttribute("aria-hidden", "true");
    head.append(dashEl("h2", "dash-label", label), cue);
    card.append(head);
    const activate = (event) => {
      lockDashTrendTip(event);
      openDashDrillKpi(drillKpi);
    };
    card.addEventListener("click", activate);
    card.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        activate();
      }
    });
  } else {
    card.append(dashEl("h2", "dash-label", label));
  }
  card.append(
    dashEl("p", "dash-kpi-value", value),
    dashEl("p", "dash-note", sub)
  );
  return card;
}

/* ------------------------------ Drag & drop -------------------- */

const DRAG_HOLD_MS = 180;
const DRAG_MOVE_CANCEL_PX = 28;
const DRAG_MOUSE_ACTIVATE_PX = 6;
const DRAG_SCROLL_EDGE = 52;
const DRAG_SCROLL_SPEED = 14;

let dragState = null;

function clearDropIndicators() {
  document
    .querySelectorAll(".card.drop-before, .card.drop-after, .column-body.is-drop-active")
    .forEach((el) => {
      el.classList.remove("drop-before", "drop-after", "is-drop-active");
    });
}

function cleanupDrag() {
  if (!dragState) return;
  if (dragState.timer) clearTimeout(dragState.timer);
  if (dragState.scrollRaf) cancelAnimationFrame(dragState.scrollRaf);
  if (dragState.sourceEl) {
    dragState.sourceEl.classList.remove("is-drag-source", "dragging", "is-drag-pending");
  }
  removeDragGhost();
  clearDropIndicators();
  document.body.classList.remove("is-card-dragging");
  dragState = null;
  // A remote update may have arrived while dragging — apply it now.
  if (pendingRemoteRefresh) {
    pendingRemoteRefresh = false;
    refreshDealsFromRemote();
  }
}

function createDragGhost(card, clientX, clientY) {
  // Defensive: never leave a stray ghost behind from a previous drag.
  document.querySelectorAll(".card-drag-ghost").forEach((el) => el.remove());
  const rect = card.getBoundingClientRect();
  const ghost = card.cloneNode(true);
  ghost.classList.add("card-drag-ghost");
  ghost.classList.remove("is-drag-source", "dragging", "is-drag-pending", "drop-before", "drop-after");
  ghost.style.width = `${rect.width}px`;
  ghost.style.height = `${rect.height}px`;
  document.body.appendChild(ghost);
  dragState.ghost = ghost;
  dragState.ghostOffsetX = clientX - rect.left;
  dragState.ghostOffsetY = clientY - rect.top;
  moveDragGhost(clientX, clientY);
}

function moveDragGhost(clientX, clientY) {
  const ghost = dragState?.ghost;
  if (!ghost) return;
  const x = clientX - dragState.ghostOffsetX;
  const y = clientY - dragState.ghostOffsetY;
  ghost.style.transform = `translate(${x}px, ${y}px) scale(1.04)`;
}

function removeDragGhost() {
  if (dragState?.ghost) {
    dragState.ghost = null;
  }
  document.querySelectorAll(".card-drag-ghost").forEach((el) => el.remove());
}

function getDropTargetAt(clientX, clientY) {
  // Hide the floating ghost so it can't steal hit-testing (Safari can still
  // report pointer-events:none clones under elementsFromPoint in some cases).
  const ghost = dragState?.ghost;
  const prevVisibility = ghost ? ghost.style.visibility : "";
  if (ghost) ghost.style.visibility = "hidden";

  const stack = document.elementsFromPoint(clientX, clientY);
  if (ghost) ghost.style.visibility = prevVisibility;

  let card = null;
  let column = null;
  for (const el of stack) {
    if (el.classList?.contains("card-drag-ghost")) continue;
    if (el.closest?.(".card-drag-ghost")) continue;
    if (
      !card &&
      el.classList?.contains("card") &&
      !el.classList.contains("is-drag-source")
    ) {
      card = el;
    }
    if (!column && el.classList?.contains("column")) {
      column = el;
    }
    if (!column && el.classList?.contains("column-body")) {
      column = el.closest(".column");
    }
    if (card && column) break;
  }
  if (!column) return null;

  const stage = column.dataset.stage;
  if (card) {
    const rect = card.getBoundingClientRect();
    const before = clientY < rect.top + rect.height / 2;
    return {
      stage,
      insertBeforeId: before ? card.dataset.id : nextCardSiblingId(card),
      indicatorCard: card,
      before,
    };
  }

  return { stage, insertBeforeId: null, indicatorCard: null, before: false };
}

function updateDropIndicators(target) {
  clearDropIndicators();
  if (dragState) dragState.dropTarget = target || null;
  if (!target) return;
  // Highlight the whole placeholder the card is currently hovering over.
  const body = document.querySelector(`.column[data-stage="${target.stage}"] .column-body`);
  if (body) body.classList.add("is-drop-active");
  // Plus a precise insertion line when hovering over an existing card.
  if (target.indicatorCard) {
    target.indicatorCard.classList.add(target.before ? "drop-before" : "drop-after");
  }
}

/**
 * Returns a signed scroll delta that grows smoothly the deeper the pointer sits
 * inside an edge zone (0 in the middle, up to ±DRAG_SCROLL_SPEED at the very edge).
 */
function edgeScrollDelta(pos, min, max) {
  const zone = DRAG_SCROLL_EDGE;
  if (pos < min + zone) {
    const factor = Math.min(1, (min + zone - pos) / zone);
    return -DRAG_SCROLL_SPEED * factor * factor;
  }
  if (pos > max - zone) {
    const factor = Math.min(1, (pos - (max - zone)) / zone);
    return DRAG_SCROLL_SPEED * factor * factor;
  }
  return 0;
}

function autoScrollDuringDrag(clientX, clientY) {
  if (!dragState?.activated) return;

  const boardRect = boardEl.getBoundingClientRect();
  const dx = edgeScrollDelta(clientX, boardRect.left, boardRect.right);
  if (dx) boardEl.scrollLeft += dx;

  // Vertical scroll on whichever column body the pointer is currently over.
  const stack = document.elementsFromPoint(clientX, clientY);
  const body = stack.find((el) => el.classList?.contains("column-body"));
  if (body) {
    const rect = body.getBoundingClientRect();
    const dy = edgeScrollDelta(clientY, rect.top, rect.bottom);
    if (dy) body.scrollTop += dy;
  }

  if (dx || body) {
    moveDragGhost(dragState.lastX, dragState.lastY);
    updateDropIndicators(getDropTargetAt(dragState.lastX, dragState.lastY));
  }

  dragState.scrollRaf = requestAnimationFrame(() => {
    if (!dragState?.activated) return;
    autoScrollDuringDrag(dragState.lastX, dragState.lastY);
  });
}

function activateDrag() {
  if (!dragState || dragState.activated) return;
  dragState.activated = true;
  dragState.sourceEl.classList.remove("is-drag-pending");
  dragState.sourceEl.classList.add("is-drag-source", "dragging");
  document.body.classList.add("is-card-dragging");
  try {
    dragState.sourceEl.setPointerCapture(dragState.pointerId);
  } catch {
    /* ignore */
  }
  try {
    navigator.vibrate?.(12);
  } catch {
    /* ignore */
  }
  createDragGhost(dragState.sourceEl, dragState.lastX, dragState.lastY);
  updateDropIndicators(getDropTargetAt(dragState.lastX, dragState.lastY));
  autoScrollDuringDrag(dragState.lastX, dragState.lastY);
}

function commitDragDrop(clientX, clientY) {
  if (!dragState?.activated) return;
  const deal = deals.find((d) => d.id === dragState.dealId);
  if (!deal) return;

  // Prefer the last highlighted target (what the user saw), then re-probe.
  const target = dragState.dropTarget || getDropTargetAt(clientX, clientY);
  if (!target?.stage) return;

  if (prospectNeedsTouch(deal, target.stage)) {
    openNeedsTouchModal(deal, target.stage);
    return;
  }

  if (
    target.stage === "committed" &&
    deal.stage !== "committed" &&
    !hasImplementationSchedule(deal)
  ) {
    openCommitModal(deal);
    return;
  }

  const ordered = getStageDeals(deal.stage);
  const oldIndex = ordered.findIndex((d) => d.id === deal.id);
  const nextId = ordered[oldIndex + 1]?.id || null;
  if (deal.stage === target.stage && target.insertBeforeId === nextId) return;

  if (deal.stage === "committed" && (target.stage === "interested" || target.stage === "prospects")) {
    openLeaveCommitModal(deal, target.stage, target.insertBeforeId);
    return;
  }

  applyStageMove(deal, target.stage, target.insertBeforeId);
}

function attachCardPointerDrag(card, deal) {
  card.addEventListener("pointerdown", (e) => {
    if (e.button != null && e.button !== 0) return;
    if (e.isPrimary === false) return;
    if (e.target.closest(".card-pause-btn, .card-pin-btn")) return;
    if (dragState) cleanupDrag();

    dragState = {
      dealId: deal.id,
      pointerId: e.pointerId,
      pointerType: e.pointerType || "mouse",
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      activated: false,
      sourceEl: card,
      timer: null,
      scrollRaf: null,
      dropTarget: null,
      ghost: null,
    };

    const isTouch = dragState.pointerType === "touch" || dragState.pointerType === "pen";
    if (isTouch) {
      card.classList.add("is-drag-pending");
      dragState.timer = setTimeout(activateDrag, DRAG_HOLD_MS);
    }
  });
}

document.addEventListener("pointermove", (e) => {
  if (!dragState || e.pointerId !== dragState.pointerId) return;

  dragState.lastX = e.clientX;
  dragState.lastY = e.clientY;
  const dist = Math.hypot(e.clientX - dragState.startX, e.clientY - dragState.startY);

  if (!dragState.activated) {
    if (dragState.pointerType === "mouse") {
      if (dist >= DRAG_MOUSE_ACTIVATE_PX) activateDrag();
    } else if (dist >= DRAG_MOVE_CANCEL_PX) {
      cleanupDrag();
    }
    return;
  }

  e.preventDefault();
  moveDragGhost(e.clientX, e.clientY);
  updateDropIndicators(getDropTargetAt(e.clientX, e.clientY));
}, { passive: false });

document.addEventListener("pointerup", (e) => {
  if (!dragState || e.pointerId !== dragState.pointerId) return;
  const { activated, sourceEl } = dragState;
  const x = Number.isFinite(e.clientX) ? e.clientX : dragState.lastX;
  const y = Number.isFinite(e.clientY) ? e.clientY : dragState.lastY;
  dragState.lastX = x;
  dragState.lastY = y;
  if (activated) commitDragDrop(x, y);
  cleanupDrag();
  if (activated && sourceEl) {
    sourceEl.dataset.suppressClick = "1";
    setTimeout(() => {
      delete sourceEl.dataset.suppressClick;
    }, 0);
  }
});

document.addEventListener("pointercancel", (e) => {
  if (!dragState || e.pointerId !== dragState.pointerId) return;
  cleanupDrag();
});

/* --------------------------- Commit modal ----------------------- */

function hasImplementationSchedule(deal) {
  return Boolean(deal?.committedAt) && Number(deal?.implementationDays) > 0;
}

function prospectNeedsTouch(deal, targetStage) {
  return deal?.stage === "prospects"
    && (targetStage === "interested" || targetStage === "committed")
    && !isDealTouched(deal);
}

function openNeedsTouchModal(deal, targetStage) {
  const name = deal?.company ? ` “${deal.company}”` : "";
  const destination = stageLabel(targetStage);
  needsTouchLead.textContent = `This deal${name} has no completed task. Complete a task before moving it to ${destination}. A prospect has to be touched first.`;
  needsTouchOverlay.hidden = false;
}

function closeNeedsTouchModal() {
  needsTouchOverlay.hidden = true;
}

function clearImplementationSchedule(deal) {
  if (!deal) return;
  delete deal.committedAt;
  delete deal.implementationDays;
}

function applyStageMove(deal, targetStage, insertBeforeId) {
  moveDealToStage(deal, targetStage, insertBeforeId);
  if (
    isDealPinned(deal) &&
    countPinnedInStage(deal.stage, { excludeId: deal.id }) >= MAX_PINNED_PER_STAGE
  ) {
    delete deal.pinnedAt;
  }
  saveDeals(getStageDeals(targetStage).map((d) => d.id));
  render();
}

function openLeaveCommitModal(deal, targetStage, insertBeforeId) {
  pendingLeaveCommit = {
    dealId: deal.id,
    targetStage,
    insertBeforeId: insertBeforeId || null,
  };
  const name = deal.company ? ` “${deal.company}”` : "";
  const destination = stageLabel(targetStage);
  leaveCommitTitle.textContent = `Move to ${destination}`;
  leaveCommitLead.textContent = `Are you sure you want to move this deal${name} to ${destination}? The implementation schedule will be reset.`;
  leaveCommitConfirmBtn.textContent = "Yes, move";
  leaveCommitOverlay.hidden = false;
}

function closeLeaveCommitModal() {
  leaveCommitOverlay.hidden = true;
  pendingLeaveCommit = null;
}

function confirmLeaveCommit() {
  if (!pendingLeaveCommit) return;
  const { dealId, targetStage, insertBeforeId } = pendingLeaveCommit;
  const deal = deals.find((d) => d.id === dealId);
  closeLeaveCommitModal();
  if (!deal || deal.stage !== "committed") return;
  if (targetStage !== "interested" && targetStage !== "prospects") return;
  clearImplementationSchedule(deal);
  applyStageMove(deal, targetStage, insertBeforeId);
}

function syncAttachedFileButton(btn, {
  fileName = "",
  path = "",
  pendingFile = null,
  emptyLabel = "Upload file",
  emptyTitle = "Upload file",
  openNoun = "file",
} = {}) {
  if (!btn) return;
  const attached = Boolean(pendingFile || path || fileName);
  btn.classList.toggle("is-attached", attached);
  const label = attached
    ? `Open ${openNoun}${fileName ? ` (${fileName})` : ""}`
    : emptyLabel;
  btn.setAttribute("aria-label", label);
  btn.title = attached ? `${label}. Shift-click to replace.` : emptyTitle;
}

function syncContractFileButton(btn, details = {}) {
  syncAttachedFileButton(btn, {
    ...details,
    emptyLabel: "Upload contract file",
    emptyTitle: "Upload contract file (PDF or Word)",
    openNoun: "contract",
  });
}

function syncToolFileButton() {
  renderDealToolRows();
}

function resetDealToolFileState(deal = null) {
  loadDealToolRows(deal);
}

function resetDealContractFileState(deal = null) {
  modalContractFile = null;
  modalContractFilePath = deal?.contractFilePath || "";
  modalContractFileName = deal?.contractFileName || "";
  if (dealContractFileInput) dealContractFileInput.value = "";
  syncContractFileButton(dealContractFileBtn, {
    fileName: modalContractFileName,
    path: modalContractFilePath,
    pendingFile: modalContractFile,
  });
}

function resetCommitContractFileState(deal = null) {
  commitContractFile = null;
  commitContractFilePath = deal?.contractFilePath || "";
  commitContractFileName = deal?.contractFileName || "";
  if (commitContractFileInput) commitContractFileInput.value = "";
  syncContractFileButton(commitContractFileBtn, {
    fileName: commitContractFileName,
    path: commitContractFilePath,
    pendingFile: commitContractFile,
  });
}

async function openContractPreview({ pendingFile = null, path = "", fileName = "", noun = "contract" } = {}) {
  if (pendingFile) {
    const url = URL.createObjectURL(pendingFile);
    window.open(url, "_blank", "noopener,noreferrer");
    // Revoke after the browser has a chance to load the blob tab.
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return;
  }

  // Open during the click so the browser keeps the tab after the signed URL is fetched.
  const previewTab = path ? window.open("", "_blank") : null;

  const showInTab = (url) => {
    if (previewTab && !previewTab.closed) {
      previewTab.location.href = url;
      return;
    }
    window.open(url, "_blank", "noopener,noreferrer");
  };

  if (!path) return;
  const api = window.MHN_DB;
  const title = noun.charAt(0).toUpperCase() + noun.slice(1);
  if (!api?.getContractFilePreviewUrl) {
    previewTab?.close();
    showSyncStatus(`${title} preview unavailable offline`, true, true);
    return;
  }
  try {
    const url = await api.getContractFilePreviewUrl(path, fileName);
    if (!url) throw new Error("No preview URL");
    showInTab(url);
  } catch (err) {
    previewTab?.close();
    console.error(err);
    showSyncStatus(
      `Could not open ${noun}${fileName ? ` “${fileName}”` : ""}${syncErrorDetail(err)}`,
      true,
      true
    );
  }
}

async function ensureContractFileUploaded(dealId, { pendingFile, path, fileName, label = "Contract" }) {
  if (!pendingFile) {
    return { path: path || "", fileName: fileName || "" };
  }
  const api = window.MHN_DB;
  if (!api?.uploadContractFile) {
    throw new Error(`${label} upload unavailable`);
  }
  if (!api.cloudWriteEnabled) {
    throw new Error(`${label} upload needs the deployed app while signed in`);
  }
  const previousPath = path || "";
  const uploaded = await api.uploadContractFile(dealId, pendingFile);
  if (previousPath && previousPath !== uploaded.path && api.removeContractFile) {
    api.removeContractFile(previousPath).catch(() => {});
  }
  return { path: uploaded.path, fileName: uploaded.fileName };
}

function openCommitModal(deal) {
  pendingCommitDeal = deal;
  commitDealName.textContent = deal.company;
  commitForm.reset();
  commitForm.elements.startDate.value = deal.committedAt
    ? toDateInputValue(deal.committedAt)
    : toDateInputValue(Date.now());
  if (deal.implementationDays) {
    commitForm.elements.days.value = deal.implementationDays;
  }
  commitForm.elements.contractName.value = deal.contractName || "";
  resetCommitContractFileState(deal);
  commitOverlay.hidden = false;
  commitForm.elements.startDate.focus();
}

function closeCommitModal() {
  commitOverlay.hidden = true;
  pendingCommitDeal = null;
  resetCommitContractFileState(null);
}

commitForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!pendingCommitDeal) return;

  const startDate = parseDateInput(commitForm.elements.startDate.value);
  const days = Number(commitForm.elements.days.value);
  if (!startDate || !days || days < 1) return;

  const submitBtn = commitForm.querySelector('button[type="submit"]');
  if (submitBtn) submitBtn.disabled = true;
  try {
    const uploaded = await ensureContractFileUploaded(pendingCommitDeal.id, {
      pendingFile: commitContractFile,
      path: commitContractFilePath,
      fileName: commitContractFileName,
    });
    pendingCommitDeal.committedAt = startDate;
    pendingCommitDeal.implementationDays = days;
    pendingCommitDeal.contractName = toTitleCase(commitForm.elements.contractName.value);
    pendingCommitDeal.contractFilePath = uploaded.path;
    pendingCommitDeal.contractFileName = uploaded.fileName;
    moveDealToStage(pendingCommitDeal, "committed", null);
    saveDeals(getStageDeals("committed").map((d) => d.id));
    render();
    closeCommitModal();
  } catch (err) {
    console.error(err);
    showSyncStatus(`Could not save contract file${syncErrorDetail(err)}`, true, true);
  } finally {
    if (submitBtn) submitBtn.disabled = false;
  }
});

function acceptContractFile(file, mode) {
  const api = window.MHN_DB;
  if (api?.isAllowedContractFile && !api.isAllowedContractFile(file)) {
    showSyncStatus("Choose a PDF or Word file under 20 MB", true, true);
    return;
  }
  if (mode === "commit") {
    commitContractFile = file;
    commitContractFileName = file.name;
    syncContractFileButton(commitContractFileBtn, {
      fileName: commitContractFileName,
      path: commitContractFilePath,
      pendingFile: commitContractFile,
    });
    return;
  }
  if (mode === "tool") {
    collectDealToolRowsFromDom();
    const row = modalToolRows.find((item) => item.id === modalToolPickId) || modalToolRows[0];
    if (!row) return;
    row.pendingFile = file;
    row.fileName = file.name;
    renderDealToolRows();
    return;
  }
  modalContractFile = file;
  modalContractFileName = file.name;
  syncContractFileButton(dealContractFileBtn, {
    fileName: modalContractFileName,
    path: modalContractFilePath,
    pendingFile: modalContractFile,
  });
}

dealContractFileBtn?.addEventListener("click", (e) => {
  const hasFile = Boolean(modalContractFile || modalContractFilePath);
  if (hasFile && (modalReadOnly || !e.shiftKey)) {
    openContractPreview({
      pendingFile: modalContractFile,
      path: modalContractFilePath,
      fileName: modalContractFileName,
    });
    return;
  }
  if (modalReadOnly) return;
  dealContractFileInput?.click();
});

commitContractFileBtn?.addEventListener("click", (e) => {
  const hasFile = Boolean(commitContractFile || commitContractFilePath);
  if (hasFile && !e.shiftKey) {
    openContractPreview({
      pendingFile: commitContractFile,
      path: commitContractFilePath,
      fileName: commitContractFileName,
    });
    return;
  }
  commitContractFileInput?.click();
});

dealContractFileInput?.addEventListener("change", () => {
  const file = dealContractFileInput.files?.[0];
  if (file) acceptContractFile(file, "deal");
  dealContractFileInput.value = "";
});

dealToolRowsEl?.addEventListener("click", (e) => {
  const fileBtn = e.target.closest("[data-tool-file]");
  if (fileBtn) {
    e.preventDefault();
    e.stopPropagation();
    collectDealToolRowsFromDom();
    const row = modalToolRows.find((item) => item.id === fileBtn.dataset.toolFile);
    if (!row) return;
    modalToolPickId = row.id;
    const hasFile = Boolean(row.pendingFile || row.filePath);
    if (hasFile && (modalReadOnly || !e.shiftKey)) {
      openContractPreview({
        pendingFile: row.pendingFile,
        path: row.filePath,
        fileName: row.fileName,
        noun: "document",
      });
      return;
    }
    if (modalReadOnly) return;
    dealToolFileInput?.click();
    return;
  }

  const removeBtn = e.target.closest("[data-tool-remove]");
  if (!removeBtn || modalReadOnly) return;
  collectDealToolRowsFromDom();
  if (modalToolRows.length < 2) return;
  modalToolRows = modalToolRows.filter((row) => row.id !== removeBtn.dataset.toolRemove);
  renderDealToolRows();
  updateModalTitleTool();
});

addDealToolBtn?.addEventListener("click", () => {
  if (modalReadOnly) return;
  collectDealToolRowsFromDom();
  modalToolRows.push(normalizeToolRow());
  renderDealToolRows();
  const lastName = dealToolRowsEl?.querySelector(".deal-tool-row:last-child [data-tool-name]");
  lastName?.focus();
  addDealToolBtn.scrollIntoView({ block: "nearest" });
});

dealToolFileInput?.addEventListener("change", () => {
  const file = dealToolFileInput.files?.[0];
  if (file) acceptContractFile(file, "tool");
  dealToolFileInput.value = "";
});

commitContractFileInput?.addEventListener("change", () => {
  const file = commitContractFileInput.files?.[0];
  if (file) acceptContractFile(file, "commit");
  commitContractFileInput.value = "";
});

document.getElementById("commitCloseBtn").addEventListener("click", closeCommitModal);
document.getElementById("commitCancelBtn").addEventListener("click", closeCommitModal);
commitOverlay.addEventListener("click", (e) => {
  if (e.target === commitOverlay) closeCommitModal();
});

function formatNoteTimestamp(timestamp) {
  return new Date(timestamp).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
}

function formatTaskDueDate(timestamp) {
  return new Date(timestamp).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

/** Format hour/minute as "9:00" or "13:30". */
function formatTaskTime(hours, minutes) {
  return `${hours}:${String(minutes).padStart(2, "0")}`;
}

/**
 * Parse shorthand time: "9" → "9:00", "1330" → "13:30", "9:30" stays.
 * Returns "" for empty, null for invalid.
 */
function parseTaskTimeInput(raw) {
  const value = String(raw || "").trim();
  if (!value) return "";

  const colon = value.match(/^(\d{1,2}):(\d{1,2})$/);
  if (colon) {
    const hours = Number(colon[1]);
    const minutes = Number(colon[2]);
    if (hours > 23 || minutes > 59) return null;
    return formatTaskTime(hours, minutes);
  }

  const dotted = value.match(/^(\d{1,2})[.\s](\d{1,2})$/);
  if (dotted) {
    const hours = Number(dotted[1]);
    const minutes = Number(dotted[2]);
    if (hours > 23 || minutes > 59) return null;
    return formatTaskTime(hours, minutes);
  }

  if (!/^\d{1,4}$/.test(value)) return null;

  let hours;
  let minutes;
  if (value.length <= 2) {
    hours = Number(value);
    minutes = 0;
  } else if (value.length === 3) {
    hours = Number(value.slice(0, 1));
    minutes = Number(value.slice(1));
  } else {
    hours = Number(value.slice(0, 2));
    minutes = Number(value.slice(2));
  }
  if (hours > 23 || minutes > 59) return null;
  return formatTaskTime(hours, minutes);
}

function normalizeTaskTime(value) {
  if (value == null || value === "") return "";
  if (typeof value === "number" && Number.isFinite(value)) {
    const minutes = Math.max(0, Math.min(23 * 60 + 59, Math.round(value)));
    return formatTaskTime(Math.floor(minutes / 60), minutes % 60);
  }
  return parseTaskTimeInput(value) || "";
}

function taskDueTimeMinutes(task) {
  const time = normalizeTaskTime(task?.dueTime);
  if (!time) return null;
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

/** Sort key: date first, then timed tasks before untimed, then by time. */
function compareTasksByDue(a, b) {
  const dueCmp = (a.dueAt || 0) - (b.dueAt || 0);
  if (dueCmp) return dueCmp;
  const aMin = taskDueTimeMinutes(a);
  const bMin = taskDueTimeMinutes(b);
  if (aMin == null && bMin == null) return 0;
  if (aMin == null) return 1;
  if (bMin == null) return -1;
  return aMin - bMin;
}

function commitTaskTimeInput(input, { previous = "" } = {}) {
  const parsed = parseTaskTimeInput(input.value);
  if (parsed == null) {
    input.classList.add("is-invalid");
    input.value = previous;
    return previous;
  }
  input.classList.remove("is-invalid");
  input.value = parsed;
  return parsed;
}

function isTaskOverdue(task, now = Date.now()) {
  if (!task || task.done || task.dueAt == null) return false;
  return task.dueAt < startOfDay(new Date(now)).getTime();
}

function normalizeTaskType(value) {
  const id = String(value || "").trim().toLowerCase();
  return TASK_TYPES.some((entry) => entry.id === id) ? id : "";
}

function taskTypeLabel(type) {
  const id = normalizeTaskType(type);
  return TASK_TYPES.find((entry) => entry.id === id)?.label || "";
}

function taskTypeSortIndex(type) {
  const id = normalizeTaskType(type);
  const index = TASK_TYPES.findIndex((entry) => entry.id === id);
  return index === -1 ? TASK_TYPES.length : index;
}

function createSvgEl(name, attrs = {}) {
  const el = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
  return el;
}

/** Two arrows pointing inward at a center dot — “focus this week”. */
function createWeekFocusIcon() {
  const svg = createSvgEl("svg", {
    viewBox: "0 0 16 16",
    fill: "none",
    "aria-hidden": "true",
  });
  const stroke = {
    fill: "none",
    stroke: "currentColor",
    "stroke-width": "1.45",
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
  };
  svg.appendChild(createSvgEl("path", { ...stroke, d: "M1.4 8h2.6" }));
  svg.appendChild(createSvgEl("path", { ...stroke, d: "M2.4 5.5 4.9 8 2.4 10.5" }));
  svg.appendChild(createSvgEl("circle", { cx: "8", cy: "8", r: "1.05", fill: "currentColor" }));
  svg.appendChild(createSvgEl("path", { ...stroke, d: "M14.6 8h-2.6" }));
  svg.appendChild(createSvgEl("path", { ...stroke, d: "M13.6 5.5 11.1 8 13.6 10.5" }));
  return svg;
}

function createTaskTypeIcon(type) {
  const svg = createSvgEl("svg", {
    viewBox: "0 0 24 24",
    fill: "none",
    "aria-hidden": "true",
  });
  const stroke = {
    fill: "none",
    stroke: "currentColor",
    "stroke-width": "1.8",
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
  };
  const id = normalizeTaskType(type);
  if (id === "call") {
    svg.appendChild(
      createSvgEl("path", {
        ...stroke,
        transform: "translate(0 1.7)",
        d: "M8.1 4.6c.4-.8 1.4-1.1 2.2-.7l1.2.6c.6.3.9 1.1.6 1.8l-.4 1c-.2.4 0 .8.3 1.1l1.9 1.9c.3.3.7.5 1.1.3l1-.4c.7-.3 1.5 0 1.8.6l.6 1.2c.4.8.1 1.8-.7 2.2-1.4.7-4.1.3-7.3-2.9S7.4 6 8.1 4.6z",
      })
    );
  } else if (id === "meet") {
    svg.appendChild(createSvgEl("circle", { ...stroke, cx: "9", cy: "8", r: "3.1" }));
    svg.appendChild(
      createSvgEl("path", { ...stroke, d: "M4.2 19c.7-2.6 2.6-4 4.8-4s4.1 1.4 4.8 4" })
    );
    svg.appendChild(createSvgEl("circle", { ...stroke, cx: "16.6", cy: "8.4", r: "2.4" }));
    svg.appendChild(
      createSvgEl("path", { ...stroke, d: "M20.6 19c-.5-1.9-1.8-3-3.5-3.4" })
    );
  } else if (id === "ticket") {
    svg.appendChild(
      createSvgEl("path", {
        ...stroke,
        d: "M4 8.2h16v2.2c-1.3 0-2.2.8-2.2 2.1s.9 2.1 2.2 2.1v2.2H4v-2.2c1.3 0 2.2-.8 2.2-2.1S5.3 10.4 4 10.4V8.2z",
      })
    );
    svg.appendChild(createSvgEl("path", { ...stroke, d: "M9.5 8.2v7.6" }));
  } else if (id === "email") {
    svg.appendChild(
      createSvgEl("rect", {
        ...stroke,
        x: "3.6",
        y: "5.6",
        width: "16.8",
        height: "12.8",
        rx: "1.8",
      })
    );
    svg.appendChild(
      createSvgEl("path", { ...stroke, d: "M4.2 7.4l7.8 6.1 7.8-6.1" })
    );
  }
  return svg;
}

function createTaskTypeMark(type) {
  const id = normalizeTaskType(type);
  if (!id) return null;
  const mark = document.createElement("span");
  mark.className = "task-type-mark";
  mark.dataset.taskType = id;
  mark.title = taskTypeLabel(id);
  mark.setAttribute("aria-hidden", "true");
  mark.append(createTaskTypeIcon(id));
  return mark;
}

function createTaskTypePicker({ selected = "", disabled = false, onChange } = {}) {
  const picker = document.createElement("div");
  picker.className = "task-type-picker";
  picker.setAttribute("role", "radiogroup");
  picker.setAttribute("aria-label", "Task type");

  const selectType = (id) => {
    picker.querySelectorAll(".task-type-btn").forEach((btn) => {
      const on = btn.dataset.taskType === id;
      btn.classList.toggle("is-selected", on);
      btn.setAttribute("aria-pressed", on ? "true" : "false");
    });
    onChange?.(id);
  };

  for (const { id, label } of TASK_TYPES) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "task-type-btn";
    btn.dataset.taskType = id;
    btn.disabled = disabled;
    btn.setAttribute("aria-pressed", selected === id ? "true" : "false");
    if (selected === id) btn.classList.add("is-selected");

    const caption = document.createElement("span");
    caption.className = "task-type-btn-label";
    caption.textContent = label;

    const glyph = document.createElement("span");
    glyph.className = "task-type-glyph";
    glyph.append(createTaskTypeIcon(id));

    btn.append(caption, glyph);
    btn.addEventListener("click", () => {
      if (disabled) return;
      selectType(id);
    });
    picker.append(btn);
  }
  return picker;
}

function mountComposerTaskTypePicker() {
  if (!newTaskTypePickerEl) return;
  newTaskTypePickerEl.innerHTML = "";
  newTaskTypePickerEl.append(
    createTaskTypePicker({
      selected: newTaskType,
      disabled: modalReadOnly,
      onChange: (id) => {
        newTaskType = id;
      },
    })
  );
}

function renderTaskTypeFilter() {
  if (!taskTypeFilterEl) return;
  taskTypeFilterEl.innerHTML = "";
  for (const { id, label } of TASK_TYPES) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "task-type-filter-btn";
    btn.dataset.taskType = id;
    const pressed = taskTypeFilters.has(id);
    btn.classList.toggle("is-active", pressed);
    btn.setAttribute("aria-pressed", pressed ? "true" : "false");
    btn.setAttribute("aria-label", `Show ${label.toLowerCase()} tasks`);
    btn.title = label;
    const glyph = document.createElement("span");
    glyph.className = "task-type-glyph";
    glyph.append(createTaskTypeIcon(id));
    btn.append(glyph);
    btn.addEventListener("click", () => {
      if (taskTypeFilters.has(id)) taskTypeFilters.delete(id);
      else taskTypeFilters.add(id);
      if (activeTab === "tasks") renderTasksView();
      else renderTaskTypeFilter();
    });
    taskTypeFilterEl.append(btn);
  }
}

function normalizeTask(task) {
  const dueRaw = task?.dueAt;
  const dueAt =
    dueRaw == null || dueRaw === ""
      ? null
      : Number(dueRaw);
  return {
    id: task.id || crypto.randomUUID(),
    text: (task.text || "").trim(),
    dueAt: Number.isFinite(dueAt) ? dueAt : null,
    dueTime: normalizeTaskTime(task?.dueTime),
    type: normalizeTaskType(task.type),
    done: Boolean(task.done),
    completedAt: task.completedAt ?? null,
    createdAt: Number(task.createdAt) || Date.now(),
    updatedAt: task.updatedAt == null ? null : Number(task.updatedAt),
    createdBy: String(task.createdBy || "").trim(),
    updatedBy: String(task.updatedBy || "").trim(),
  };
}

function serializeModalTasks() {
  return modalTasks
    .map((task) => normalizeTask(task))
    .filter((task) => task.text && task.dueAt != null);
}

function updateModalTitleTool() {
  const company = form.elements.company.value.trim();
  collectDealToolRowsFromDom();
  const tool = modalToolRows.map((row) => row.name.trim()).filter(Boolean).join(" · ");
  modalTitleCompany.hidden = !company;
  modalTitleCompany.textContent = company;
  modalTitleTool.hidden = !tool;
  modalTitleTool.textContent = tool;
  modalTitleMeta.hidden = !company && !tool;
}

function companyHistoryStageLabel(deal) {
  if (deal?.stage === "dismissed" || deal?.dismissedAt) return "Dismissed";
  if (isDealPaused(deal)) return "Paused";
  return STAGES.find((stage) => stage.id === deal?.stage)?.label || "Prospects";
}

function renderCompanyHistoryItem(deal) {
  const current = deal.id === editingId;
  const item = document.createElement("button");
  item.type = "button";
  item.className = "company-history-item";
  if (current) item.classList.add("is-current");

  const title = document.createElement("p");
  title.className = "company-history-title";
  const stage = document.createElement("span");
  stage.textContent = companyHistoryStageLabel(deal);
  title.append(stage);
  if (current) {
    const badge = document.createElement("span");
    badge.className = "company-history-current";
    badge.textContent = "This deal";
    title.append(badge);
  }

  const detail = document.createElement("p");
  detail.className = "company-history-detail";
  detail.textContent = [
    deal.tool || "No tool",
    deal.owner,
    fmtEuro.format(Number(deal.value) || 0),
    deal.createdAt ? formatShortDate(deal.createdAt) : "",
  ]
    .filter(Boolean)
    .join(" · ");

  item.append(title, detail);
  if (!current) {
    item.addEventListener("click", () => {
      const fresh = deals.find((entry) => entry.id === deal.id) || deal;
      const readOnly = fresh.stage === "dismissed" || Boolean(fresh.dismissedAt);
      openModal({ deal: fresh, readOnly });
      setCompanyDetailTab("history");
    });
  }
  return item;
}

function renderCompanyHistory() {
  if (!companyHistoryFields) return;
  companyHistoryFields.innerHTML = "";
  const key = normalizeCompanyKey(form.elements.company.value);
  if (!key) {
    const empty = document.createElement("p");
    empty.className = "company-history-empty";
    empty.textContent = "Enter a company name to see its deals.";
    companyHistoryFields.append(empty);
    return;
  }

  const matches = deals
    .filter((deal) => normalizeCompanyKey(deal.company) === key)
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

  if (!matches.length) {
    const empty = document.createElement("p");
    empty.className = "company-history-empty";
    empty.textContent = "No deals for this company yet.";
    companyHistoryFields.append(empty);
    return;
  }

  for (const deal of matches) {
    companyHistoryFields.append(renderCompanyHistoryItem(deal));
  }
}

function setCompanyDetailTab(tab) {
  const next = tab === "brief" || tab === "history" ? tab : "details";
  companyDetailsFields.hidden = next !== "details";
  companyBriefFields.hidden = next !== "brief";
  companyHistoryFields.hidden = next !== "history";
  document.querySelectorAll(".detail-tab").forEach((button) => {
    const active = button.dataset.detailTab === next;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-selected", active ? "true" : "false");
  });
  if (next === "history") renderCompanyHistory();
}

function briefNoteText(notes) {
  return (notes || []).find(isBriefNote)?.text || "";
}

function valueNoteText(notes) {
  return (notes || []).find(isValueNote)?.text || "";
}

function renderDealMilestones() {
  if (!dealMilestonesEl) return;
  for (const button of dealMilestonesEl.querySelectorAll(".deal-milestone")) {
    const on = Boolean(modalMilestones[button.dataset.milestone]);
    button.classList.toggle("is-on", on);
    button.setAttribute("aria-pressed", on ? "true" : "false");
    button.disabled = modalReadOnly;
  }
}

function syncMilestonesNote() {
  const flags = emptyMilestones();
  for (const milestone of DEAL_MILESTONES) flags[milestone.id] = Boolean(modalMilestones[milestone.id]);
  const any = DEAL_MILESTONES.some((milestone) => flags[milestone.id]);
  const existing = modalNotes.find(isMilestoneNote);
  if (!any) {
    if (existing) modalNotes = modalNotes.filter((note) => note !== existing);
    return;
  }
  const text = JSON.stringify(flags);
  if (existing) {
    if (existing.text !== text) {
      existing.text = text;
      existing.updatedAt = Date.now();
      existing.updatedBy = stampCurrentUser(existing.createdBy);
    }
    return;
  }
  modalNotes.push({
    id: crypto.randomUUID(),
    kind: MILESTONE_NOTE_KIND,
    text,
    createdAt: Date.now(),
    updatedAt: null,
    createdBy: stampCurrentUser(),
    updatedBy: "",
  });
}

function syncKindNote(kind, text) {
  const trimmed = String(text || "").trim();
  const existing = modalNotes.find((note) => note?.kind === kind);
  if (!trimmed) {
    if (existing) modalNotes = modalNotes.filter((note) => note !== existing);
    return;
  }
  if (existing) {
    if (existing.text !== trimmed) {
      existing.text = trimmed;
      existing.updatedAt = Date.now();
      existing.updatedBy = stampCurrentUser(existing.createdBy);
    }
    return;
  }
  modalNotes.push({
    id: crypto.randomUUID(),
    kind,
    text: trimmed,
    createdAt: Date.now(),
    updatedAt: null,
    createdBy: stampCurrentUser(),
    updatedBy: "",
  });
}

function syncBriefNote() {
  syncKindNote(BRIEF_NOTE_KIND, dealBriefInput.value);
}

function syncValueNote() {
  syncKindNote(VALUE_NOTE_KIND, dealValueInput.value);
}

function setModalPanel(panel) {
  modalPanel = panel;

  modalPanelDetails.hidden = panel !== "details";
  modalPanelDeal.hidden = panel !== "deal";
  modalPanelActivity.hidden = panel !== "activity";
  modalPanelTasks.hidden = panel !== "tasks";

  document.querySelectorAll(".modal-tab").forEach((tab) => {
    const active = tab.dataset.modalTab === panel;
    tab.classList.toggle("is-active", active);
    tab.setAttribute("aria-selected", active ? "true" : "false");
  });

  // Content rendered while a panel was hidden reports scrollHeight 0.
  // Re-render now that the panel is visible so text is measured correctly.
  if (panel === "activity") {
    renderActivityNotes();
  } else if (panel === "tasks") {
    renderDealTasks();
  }
}

function noteWasEdited(note) {
  return Boolean(note.updatedAt && note.updatedAt > note.createdAt);
}

function taskWasEdited(task) {
  return Boolean(task.updatedAt && task.updatedAt > task.createdAt);
}

function updateActivityNoteTime(note, timeEl) {
  timeEl.dateTime = new Date(note.createdAt).toISOString();
  let text = formatNoteTimestamp(note.createdAt) + formatActorStamp(note.createdBy);
  if (noteWasEdited(note)) {
    text += ` · edited ${formatNoteTimestamp(note.updatedAt)}${formatActorStamp(note.updatedBy || note.createdBy)}`;
  }
  timeEl.textContent = text;
}

function updateDealTaskMeta(task, metaEl) {
  const dueLabel = task.dueAt != null ? formatTaskDueDate(task.dueAt) : "No date";
  const time = normalizeTaskTime(task.dueTime);
  let text = (time ? `${dueLabel} · ${time}` : dueLabel) + formatActorStamp(task.createdBy);
  if (task.done) text += " · completed";
  else if (isTaskOverdue(task)) text += " · overdue";
  if (taskWasEdited(task)) {
    text += ` · edited ${formatNoteTimestamp(task.updatedAt)}${formatActorStamp(task.updatedBy || task.createdBy)}`;
  }
  metaEl.textContent = text;
}

function resizeActivityNote(textarea) {
  textarea.style.width = "100%";
  textarea.style.height = "auto";
  textarea.style.height = `${Math.max(textarea.scrollHeight, 0)}px`;
}

function activityNoteLineHeight(el) {
  const style = getComputedStyle(el);
  const fontSize = parseFloat(style.fontSize) || 14;
  const parsed = parseFloat(style.lineHeight);
  if (style.lineHeight.endsWith("px") && Number.isFinite(parsed)) return parsed;
  if (Number.isFinite(parsed)) return parsed * fontSize;
  return fontSize * 1.45;
}

function syncActivityNoteExpand(button, expanded) {
  button.setAttribute("aria-expanded", expanded ? "true" : "false");
  const label = button.querySelector(".activity-note-expand-label");
  if (label) label.textContent = expanded ? "Show less" : "Show more";
}

function createActivityNoteExpand(noteId, card) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "activity-note-expand";
  const icon = createSvgEl("svg", {
    class: "activity-note-expand-icon",
    viewBox: "0 0 16 16",
    fill: "none",
    "aria-hidden": "true",
  });
  icon.appendChild(
    createSvgEl("path", {
      d: "M4 6.5 8 10.5 12 6.5",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.6",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
    })
  );
  const label = document.createElement("span");
  label.className = "activity-note-expand-label";
  button.append(icon, label);
  button.addEventListener("mousedown", (event) => {
    event.preventDefault();
  });
  button.addEventListener("click", () => {
    const expanded = !card.classList.contains("is-expanded");
    card.classList.toggle("is-expanded", expanded);
    if (expanded) expandedActivityNoteIds.add(noteId);
    else expandedActivityNoteIds.delete(noteId);
    syncActivityNoteExpand(button, expanded);
    const field = card.querySelector(".note-textarea");
    if (field) resizeActivityNote(field);
  });
  syncActivityNoteExpand(button, card.classList.contains("is-expanded"));
  return button;
}

function fitActivityNote(card, body) {
  const noteId = card.dataset.noteId || "";
  if (body.scrollHeight <= 0) return;

  const style = getComputedStyle(body);
  const borderTop = parseFloat(style.borderTopWidth) || 0;
  const limit = activityNoteLineHeight(body) * ACTIVITY_NOTE_FOLD_ROWS + borderTop;
  const overflows = body.scrollHeight > limit + 4;

  const foldBody = body.parentElement?.classList.contains("activity-note-fold-body")
    ? body.parentElement
    : null;
  const fold = foldBody?.parentElement?.classList.contains("activity-note-fold")
    ? foldBody.parentElement
    : null;

  if (!overflows) {
    expandedActivityNoteIds.delete(noteId);
    card.classList.remove("is-clamped", "is-expanded");
    card.style.removeProperty("--activity-note-clamp");
    if (fold) fold.replaceWith(body);
    return;
  }

  let foldEl = fold;
  if (!foldEl) {
    foldEl = document.createElement("div");
    foldEl.className = "activity-note-fold";
    const nextBody = document.createElement("div");
    nextBody.className = "activity-note-fold-body";
    nextBody.id = `activity-note-body-${noteId}`;
    body.replaceWith(foldEl);
    foldEl.appendChild(nextBody);
    nextBody.appendChild(body);
    const button = createActivityNoteExpand(noteId, card);
    button.setAttribute("aria-controls", nextBody.id);
    foldEl.appendChild(button);
  }

  card.classList.add("is-clamped");
  card.style.setProperty("--activity-note-clamp", `${limit}px`);
  const expanded = expandedActivityNoteIds.has(noteId);
  card.classList.toggle("is-expanded", expanded);
  const button = foldEl.querySelector(".activity-note-expand");
  if (button) syncActivityNoteExpand(button, expanded);
}

function createActivityNoteDelete(note) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "activity-note-delete";
  button.setAttribute("aria-label", "Delete note");
  button.title = "Delete note";
  const icon = createSvgEl("svg", {
    width: "14",
    height: "14",
    viewBox: "0 0 24 24",
    fill: "none",
    "aria-hidden": "true",
  });
  icon.appendChild(
    createSvgEl("path", {
      d: "M7 7l10 10M17 7 7 17",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.7",
      "stroke-linecap": "round",
    })
  );
  button.appendChild(icon);
  button.addEventListener("click", () => openDeleteNoteModal(note.id));
  return button;
}

function createActivityNoteHead(note, time, { canDelete = false } = {}) {
  const head = document.createElement("div");
  head.className = "activity-note-head";
  head.append(time);
  if (canDelete) head.append(createActivityNoteDelete(note));
  return head;
}

function openDeleteNoteModal(noteId) {
  if (modalReadOnly || !noteId || !deleteNoteOverlay) return;
  pendingDeleteNoteId = noteId;
  deleteNoteOverlay.hidden = false;
}

function closeDeleteNoteModal() {
  if (!deleteNoteOverlay) return;
  deleteNoteOverlay.hidden = true;
  pendingDeleteNoteId = null;
}

function confirmDeleteNote() {
  const id = pendingDeleteNoteId;
  if (!id) return;
  modalNotes = modalNotes.filter((note) => note.id !== id);
  expandedActivityNoteIds.delete(id);
  closeDeleteNoteModal();
  renderActivityNotes();
}

function renderActivityNotes() {
  activityNotesEl.innerHTML = "";

  const activityEntries = modalNotes.filter(
    (note) =>
      !isBriefNote(note) &&
      !isValueNote(note) &&
      !isMilestoneNote(note) &&
      !isToolFileNote(note) &&
      !isDealToolsNote(note)
  );
  const sorted = [...activityEntries].sort((a, b) => {
    const aBirth = isDealCreationNote(a) ? 1 : 0;
    const bBirth = isDealCreationNote(b) ? 1 : 0;
    if (aBirth !== bBirth) return aBirth - bBirth;
    return (b.createdAt || 0) - (a.createdAt || 0);
  });
  let visible = activityNotesOnly
    ? sorted.filter((note) => !isAutomaticActivityNote(note))
    : sorted;
  if (activityAttachmentsOnly) visible = visible.filter(noteHasFiles);

  if (!visible.length) {
    const empty = document.createElement("p");
    empty.className = "activity-empty";
    if (!activityEntries.length) empty.textContent = "No notes yet. Add the first one below.";
    else if (activityAttachmentsOnly) empty.textContent = "No notes with files.";
    else empty.textContent = "Automatic activity is hidden.";
    activityNotesEl.appendChild(empty);
    return;
  }

  for (const note of visible) {
    const card = document.createElement("article");
    card.className = "activity-note";
    card.dataset.noteId = note.id;

    const time = document.createElement("time");
    time.className = "activity-note-time";
    updateActivityNoteTime(note, time);

    const filesEl = createNoteFilesEl(savedNoteFiles(note));
    const isSystem = isAutomaticActivityNote(note);
    const head = createActivityNoteHead(note, time, { canDelete: !isSystem && !modalReadOnly });
    if (!isSystem && !(note.text || "").trim() && filesEl) {
      card.append(head, filesEl);
      activityNotesEl.appendChild(card);
      continue;
    }
    if (isSystem) {
      card.classList.add("is-system");
      const body = document.createElement("p");
      body.className = "activity-note-text";
      body.textContent = note.text;
      card.append(head, body);
      if (filesEl) card.append(filesEl);
      activityNotesEl.appendChild(card);
      fitActivityNote(card, body);
      continue;
    }

    const textarea = document.createElement("textarea");
    textarea.className = "note-textarea";
    textarea.rows = 1;
    textarea.value = note.text;
    textarea.readOnly = modalReadOnly;
    textarea.setAttribute("aria-label", "Note text");

    const initialText = note.text;

    textarea.addEventListener("input", () => {
      note.text = textarea.value;
      if (textarea.value !== initialText) {
        note.updatedAt = Date.now();
        note.updatedBy = stampCurrentUser(note.createdBy);
      }
      updateActivityNoteTime(note, time);
      resizeActivityNote(textarea);
    });
    textarea.addEventListener("focus", () => {
      card.classList.add("is-editing");
      textarea.style.width = "100%";
      resizeActivityNote(textarea);
    });
    textarea.addEventListener("blur", () => {
      card.classList.remove("is-editing");
      if (textarea.value !== initialText && !noteWasEdited(note)) {
        note.updatedAt = Date.now();
        note.updatedBy = stampCurrentUser(note.createdBy);
        updateActivityNoteTime(note, time);
      }
      requestAnimationFrame(() => {
        resizeActivityNote(textarea);
        fitActivityNote(card, textarea);
      });
    });

    card.append(head, textarea);
    activityNotesEl.appendChild(card);
    resizeActivityNote(textarea);
    fitActivityNote(card, textarea);
    if (filesEl) card.append(filesEl);
  }
}

async function addActivityNote() {
  const text = newNoteInput.value.trim();
  const attachments = pendingNoteFiles.slice();
  if (!text && !attachments.length) {
    newNoteInput.focus();
    return false;
  }
  if (noteFileUploadBusy) return false;

  let storedFiles = [];
  if (attachments.length) {
    const api = window.MHN_DB;
    if (!api?.uploadNoteFile) {
      showSyncStatus("File upload unavailable", true, true);
      return false;
    }
    if (!api.cloudWriteEnabled) {
      showSyncStatus("File upload needs the deployed app while signed in", true, true);
      return false;
    }
    const dealId = ensureDraftDealId();
    const addBtn = document.getElementById("addNoteBtn");
    noteFileUploadBusy = true;
    if (addBtn) {
      addBtn.disabled = true;
      addBtn.textContent = "Adding…";
    }
    if (noteAttachBtn) noteAttachBtn.disabled = true;
    if (noteWhenBtn) noteWhenBtn.disabled = true;
    try {
      for (const item of attachments) {
        const uploaded = await api.uploadNoteFile(dealId, item.localFile);
        storedFiles.push({
          path: uploaded.path,
          fileName: uploaded.fileName || item.fileName,
          mime: uploaded.mime || item.mime,
          size: uploaded.size || item.size || 0,
        });
      }
    } catch (err) {
      console.error(err);
      showSyncStatus(`Could not upload file${syncErrorDetail(err)}`, true, true);
      return false;
    } finally {
      noteFileUploadBusy = false;
      if (addBtn) {
        addBtn.disabled = false;
        addBtn.textContent = "Add note";
      }
      if (noteAttachBtn) noteAttachBtn.disabled = false;
      if (noteWhenBtn) noteWhenBtn.disabled = false;
    }
  }

  modalNotes.push({
    id: crypto.randomUUID(),
    text,
    createdAt: noteWhenValue() ?? Date.now(),
    updatedAt: null,
    createdBy: stampCurrentUser(),
    updatedBy: "",
    ...(storedFiles.length ? { files: storedFiles } : {}),
  });
  newNoteInput.value = "";
  clearNoteWhen();
  clearPendingNoteFiles();
  renderActivityNotes();
  return true;
}

function renderDealTasks() {
  dealTasksListEl.innerHTML = "";

  const visible = [...modalTasks].sort((a, b) => {
    if (a.done !== b.done) return a.done ? 1 : -1;
    return compareTasksByDue(a, b);
  });

  if (!visible.length) {
    const empty = document.createElement("p");
    empty.className = "deal-tasks-empty";
    empty.textContent = "No tasks yet. Add the first one below.";
    dealTasksListEl.appendChild(empty);
    return;
  }

  for (const task of visible) {
    const card = document.createElement("article");
    card.className = "deal-task";
    card.dataset.taskId = task.id;
    if (task.done) card.classList.add("is-done");
    if (isTaskOverdue(task)) card.classList.add("is-overdue");

    const top = document.createElement("div");
    top.className = "deal-task-top";

    const completeBtn = document.createElement("button");
    completeBtn.type = "button";
    completeBtn.className = "task-complete-btn";
    completeBtn.setAttribute("aria-pressed", task.done ? "true" : "false");
    completeBtn.setAttribute("aria-label", task.done ? "Mark task incomplete" : "Complete task");
    completeBtn.disabled = modalReadOnly;
    completeBtn.addEventListener("click", () => {
      const completing = !task.done;
      task.done = !task.done;
      task.completedAt = task.done ? Date.now() : null;
      task.updatedAt = Date.now();
      task.updatedBy = stampCurrentUser(task.createdBy);
      if (completing) appendTaskCompletedNote(modalNotes, task, task.completedAt);
      renderDealTasks();
    });

    const fields = document.createElement("div");
    fields.className = "deal-task-fields";

    const nameInput = document.createElement("input");
    nameInput.type = "text";
    nameInput.className = "task-name-input deal-task-name";
    nameInput.value = task.text || "";
    nameInput.defaultValue = task.text || "";
    nameInput.readOnly = modalReadOnly;
    nameInput.setAttribute("aria-label", "Task name");
    // Keep task editors out of deal-form constraint validation / reset ownership quirks.
    nameInput.setAttribute("form", "mhn-task-composer-unbound");
    const initialText = task.text || "";

    const dueRow = document.createElement("div");
    dueRow.className = "deal-task-due-row";

    const dueInput = document.createElement("input");
    dueInput.type = "date";
    dueInput.className = "deal-task-due";
    dueInput.value = task.dueAt != null ? toDateInputValue(task.dueAt) : "";
    dueInput.defaultValue = dueInput.value;
    dueInput.readOnly = modalReadOnly;
    dueInput.disabled = modalReadOnly;
    dueInput.setAttribute("aria-label", "Task due date");
    dueInput.setAttribute("form", "mhn-task-composer-unbound");
    const initialDue = dueInput.value;

    const timeInput = document.createElement("input");
    timeInput.type = "text";
    timeInput.className = "deal-task-time";
    timeInput.inputMode = "numeric";
    timeInput.placeholder = "e.g. 1430 or 14:30";
    timeInput.autocomplete = "off";
    timeInput.value = normalizeTaskTime(task.dueTime);
    timeInput.defaultValue = timeInput.value;
    timeInput.readOnly = modalReadOnly;
    timeInput.disabled = modalReadOnly;
    timeInput.setAttribute("aria-label", "Task time");
    timeInput.setAttribute("form", "mhn-task-composer-unbound");
    let committedTime = timeInput.value;

    const typePicker = createTaskTypePicker({
      selected: task.type,
      disabled: modalReadOnly,
      onChange: (id) => {
        task.type = id;
        task.updatedAt = Date.now();
        task.updatedBy = stampCurrentUser(task.createdBy);
        const existingMark = card.querySelector(".task-type-mark");
        if (existingMark) existingMark.remove();
        const nextMark = createTaskTypeMark(id);
        if (nextMark) card.append(nextMark);
      },
    });

    dueRow.append(dueInput, timeInput, typePicker);

    const meta = document.createElement("p");
    meta.className = "deal-task-meta";
    updateDealTaskMeta(task, meta);

    nameInput.addEventListener("input", () => {
      task.text = nameInput.value;
      if (nameInput.value !== initialText) {
        task.updatedAt = Date.now();
        task.updatedBy = stampCurrentUser(task.createdBy);
      }
      updateDealTaskMeta(task, meta);
    });
    nameInput.addEventListener("blur", () => {
      if (nameInput.value !== initialText && !taskWasEdited(task)) {
        task.updatedAt = Date.now();
        task.updatedBy = stampCurrentUser(task.createdBy);
        updateDealTaskMeta(task, meta);
      }
    });

    dueInput.addEventListener("change", () => {
      const nextDue = parseDateInput(dueInput.value);
      if (nextDue == null) {
        dueInput.value = initialDue;
        dueInput.blur();
        return;
      }
      task.dueAt = nextDue;
      if (dueInput.value !== initialDue) {
        task.updatedAt = Date.now();
        task.updatedBy = stampCurrentUser(task.createdBy);
      }
      // Close the native date picker, then re-sort by date/time.
      dueInput.blur();
      renderDealTasks();
    });

    const applyTaskTime = () => {
      const next = commitTaskTimeInput(timeInput, { previous: committedTime });
      if (next === committedTime) {
        updateDealTaskMeta(task, meta);
        return;
      }
      committedTime = next;
      task.dueTime = next;
      task.updatedAt = Date.now();
      task.updatedBy = stampCurrentUser(task.createdBy);
      renderDealTasks();
    };
    timeInput.addEventListener("blur", applyTaskTime);
    timeInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        applyTaskTime();
      }
    });

    fields.append(nameInput, dueRow, meta);
    const rail = document.createElement("div");
    rail.className = "deal-task-rail";
    rail.append(completeBtn);
    if (!modalReadOnly) rail.append(createDealTaskDelete(task));
    top.append(rail, fields);
    card.append(top);
    const typeMark = createTaskTypeMark(task.type);
    if (typeMark) card.append(typeMark);
    dealTasksListEl.appendChild(card);
  }
}

function createDealTaskDelete(task) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "deal-task-delete";
  button.setAttribute("aria-label", "Delete task");
  button.title = "Delete task";
  const icon = createSvgEl("svg", {
    width: "16.8",
    height: "16.8",
    viewBox: "0 0 16 16",
    fill: "none",
    "aria-hidden": "true",
  });
  const stroke = {
    fill: "none",
    stroke: "currentColor",
    "stroke-width": "1",
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
  };
  icon.append(
    createSvgEl("path", { ...stroke, d: "M3.2 4.4h9.6" }),
    createSvgEl("path", { ...stroke, d: "M6.4 4.4V3.3a.7.7 0 0 1 .7-.7h1.8a.7.7 0 0 1 .7.7v1.1" }),
    createSvgEl("path", { ...stroke, d: "M4.4 4.4l.55 8.1a.9.9 0 0 0 .9.8h4.3a.9.9 0 0 0 .9-.8l.55-8.1" }),
    createSvgEl("path", { ...stroke, d: "M6.7 7v3.4M9.3 7v3.4" })
  );
  button.appendChild(icon);
  button.addEventListener("click", () => openDeleteTaskModal(task.id));
  return button;
}

function openDeleteTaskModal(taskId) {
  if (modalReadOnly || !taskId || !deleteTaskOverlay) return;
  const task = modalTasks.find((item) => item.id === taskId);
  if (!task) return;
  pendingDeleteTaskId = taskId;
  const lead = document.getElementById("deleteTaskLead");
  const name = (task.text || "").trim();
  if (lead) {
    lead.textContent = name
      ? `Are you sure you want to delete “${name}”?`
      : "Are you sure you want to delete this task?";
  }
  deleteTaskOverlay.hidden = false;
}

function closeDeleteTaskModal() {
  if (!deleteTaskOverlay) return;
  deleteTaskOverlay.hidden = true;
  pendingDeleteTaskId = null;
}

function confirmDeleteTask() {
  const id = pendingDeleteTaskId;
  if (!id) return;
  modalTasks = modalTasks.filter((task) => task.id !== id);
  closeDeleteTaskModal();
  renderDealTasks();
}

function addDealTask() {
  if (modalReadOnly) return;
  const text = newTaskNameInput.value.trim();
  const dueAt = parseDateInput(newTaskDueInput.value);
  let dueTime = "";
  if (newTaskTimeInput) {
    const rawTime = newTaskTimeInput.value.trim();
    if (rawTime) {
      const parsedTime = parseTaskTimeInput(rawTime);
      if (parsedTime == null) {
        newTaskTimeInput.classList.add("is-invalid");
        newTaskTimeInput.focus();
        return;
      }
      dueTime = parsedTime;
      newTaskTimeInput.value = parsedTime;
      newTaskTimeInput.classList.remove("is-invalid");
    }
  }
  const type = normalizeTaskType(newTaskType);
  if (!text) {
    newTaskNameInput.focus();
    return;
  }
  if (dueAt == null) {
    newTaskDueInput.focus();
    return;
  }
  if (!type) {
    newTaskTypePickerEl?.querySelector(".task-type-btn")?.focus();
    return;
  }

  modalTasks.push({
    id: crypto.randomUUID(),
    text,
    dueAt,
    dueTime,
    type,
    done: false,
    completedAt: null,
    createdAt: Date.now(),
    updatedAt: null,
    createdBy: stampCurrentUser(),
    updatedBy: "",
  });
  newTaskNameInput.value = "";
  newTaskDueInput.value = "";
  if (newTaskTimeInput) {
    newTaskTimeInput.value = "";
    newTaskTimeInput.classList.remove("is-invalid");
  }
  newTaskType = "";
  mountComposerTaskTypePicker();
  renderDealTasks();
  newTaskNameInput.focus();
}

/* ------------------------------ Tasks view ---------------------- */

function getAllTaskEntries({ includeCompleted = showCompletedTasks } = {}) {
  const entries = [];
  for (const deal of getFilteredDeals()) {
    for (const task of deal.tasks || []) {
      if (!task?.text || task.dueAt == null) continue;
      if (!includeCompleted && task.done) continue;
      const normalized = normalizeTask(task);
      if (taskTypeFilters.size && !taskTypeFilters.has(normalized.type)) continue;
      entries.push({ deal, task: normalized });
    }
  }
  entries.sort((a, b) => {
    if (a.task.done !== b.task.done) return a.task.done ? 1 : -1;
    // Same day: earlier times first; tasks with no time sink to the bottom of that day.
    const dueCmp = compareTasksByDue(a.task, b.task);
    if (dueCmp) return dueCmp;
    if (taskTypeFilters.size) {
      const typeCmp = taskTypeSortIndex(a.task.type) - taskTypeSortIndex(b.task.type);
      if (typeCmp) return typeCmp;
    }
    return (a.task.createdAt || 0) - (b.task.createdAt || 0);
  });
  return entries;
}

function getTasksForSelectedDate(entries) {
  if (tasksCalendarState.selectedDate == null) return entries;
  return entries.filter((entry) => entry.task.dueAt === tasksCalendarState.selectedDate);
}

function setDealTaskDone(dealId, taskId, done) {
  const deal = deals.find((d) => d.id === dealId);
  if (!deal) return;
  if (!Array.isArray(deal.tasks)) deal.tasks = [];
  const task = deal.tasks.find((t) => t.id === taskId);
  if (!task) return;
  task.done = done;
  task.completedAt = done ? Date.now() : null;
  task.updatedAt = Date.now();
  task.updatedBy = stampCurrentUser(task.createdBy);
  if (done) {
    if (!Array.isArray(deal.notes)) deal.notes = [];
    const note = appendTaskCompletedNote(deal.notes, task, task.completedAt);
    if (editingId === dealId && note) modalNotes.push({ ...note });
  }
  saveDeals(dealId);
  render();
}

function renderTasksCalendar(entries) {
  tasksCalendarEl.innerHTML = "";

  const monthStart = tasksCalendarState.monthStart || startOfMonth(new Date());
  const monthLabel = monthStart.toLocaleDateString("en-US", {
    month: "short",
    year: "numeric",
  });

  const header = document.createElement("div");
  header.className = "tasks-cal-header";

  const prevBtn = document.createElement("button");
  prevBtn.type = "button";
  prevBtn.className = "period-nav";
  prevBtn.setAttribute("aria-label", "Previous month");
  prevBtn.textContent = "‹";
  prevBtn.addEventListener("click", () => {
    tasksCalendarState.monthStart = addMonths(monthStart, -1);
    renderTasksView();
  });

  const nextBtn = document.createElement("button");
  nextBtn.type = "button";
  nextBtn.className = "period-nav";
  nextBtn.setAttribute("aria-label", "Next month");
  nextBtn.textContent = "›";
  nextBtn.addEventListener("click", () => {
    tasksCalendarState.monthStart = addMonths(monthStart, 1);
    renderTasksView();
  });

  const title = document.createElement("span");
  title.className = "tasks-cal-month";
  title.textContent = monthLabel;

  header.append(prevBtn, title, nextBtn);

  const clearBtn = document.createElement("button");
  clearBtn.type = "button";
  clearBtn.className = "btn btn-ghost btn-sm tasks-cal-clear";
  clearBtn.textContent = "All dates";
  clearBtn.hidden = tasksCalendarState.selectedDate == null;
  clearBtn.addEventListener("click", () => {
    tasksCalendarState.selectedDate = null;
    renderTasksView();
  });

  const weekdayRow = document.createElement("div");
  weekdayRow.className = "tasks-cal-weekdays";
  for (const label of ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"]) {
    const cell = document.createElement("span");
    cell.textContent = label;
    weekdayRow.appendChild(cell);
  }

  const grid = document.createElement("div");
  grid.className = "tasks-cal-grid";

  const year = monthStart.getFullYear();
  const month = monthStart.getMonth();
  const firstDay = new Date(year, month, 1);
  // Monday-first offset
  const startOffset = (firstDay.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const todayStart = startOfDay(new Date()).getTime();

  const dueCounts = new Map();
  for (const { task } of entries) {
    if (task.dueAt == null) continue;
    dueCounts.set(task.dueAt, (dueCounts.get(task.dueAt) || 0) + 1);
  }

  for (let i = 0; i < startOffset; i++) {
    const empty = document.createElement("span");
    empty.className = "tasks-cal-day is-empty";
    grid.appendChild(empty);
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const dateTs = startOfDay(new Date(year, month, day)).getTime();
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "tasks-cal-day";
    btn.textContent = String(day);
    if (dateTs === todayStart) btn.classList.add("is-today");
    if (tasksCalendarState.selectedDate === dateTs) btn.classList.add("is-selected");
    if (dueCounts.has(dateTs)) {
      btn.classList.add("has-tasks");
      btn.title = `${dueCounts.get(dateTs)} task${dueCounts.get(dateTs) === 1 ? "" : "s"}`;
    }
    btn.addEventListener("click", () => {
      tasksCalendarState.selectedDate =
        tasksCalendarState.selectedDate === dateTs ? null : dateTs;
      renderTasksView();
    });
    grid.appendChild(btn);
  }

  tasksCalendarEl.append(header, clearBtn, weekdayRow, grid);
}

function renderTasksView() {
  const allEntries = getAllTaskEntries();

  tasksShowCompletedBtn.setAttribute("aria-pressed", showCompletedTasks ? "true" : "false");
  tasksShowCompletedBtn.textContent = showCompletedTasks ? "Hide completed" : "Show completed";
  tasksShowCompletedBtn.classList.toggle("is-active", showCompletedTasks);
  renderTaskTypeFilter();

  document.querySelectorAll(".tasks-view-btn").forEach((btn) => {
    const active = btn.dataset.tasksView === tasksViewMode;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-pressed", active ? "true" : "false");
  });

  const isPipeline = tasksViewMode === "pipeline";
  if (tasksListLayout) tasksListLayout.hidden = isPipeline;
  if (tasksPipelineLayout) tasksPipelineLayout.hidden = !isPipeline;
  if (tasksPipelinePeriod) tasksPipelinePeriod.hidden = !isPipeline;

  if (isPipeline) {
    renderTasksPipeline(allEntries);
    return;
  }

  const entries = getTasksForSelectedDate(allEntries);

  if (tasksCalendarState.selectedDate != null) {
    tasksListTitle.textContent = formatTaskDueDate(tasksCalendarState.selectedDate);
    tasksListLead.textContent = showCompletedTasks
      ? "Tasks due on this day, including completed."
      : "Open tasks due on this day.";
  } else {
    tasksListTitle.textContent = "Tasks";
    tasksListLead.textContent = showCompletedTasks
      ? "All tasks sorted by due date."
      : "Open tasks sorted by due date.";
  }

  renderTasksCalendar(allEntries);

  tasksListEl.innerHTML = "";

  if (!entries.length) {
    const empty = document.createElement("p");
    empty.className = "tasks-empty";
    const filtersActive = hasActiveFilters() || searchQuery || taskTypeFilters.size;
    if (tasksCalendarState.selectedDate != null) {
      empty.textContent = "No tasks on this date.";
    } else if (taskTypeFilters.size) {
      empty.textContent = "No tasks match the selected types.";
    } else if (filtersActive) {
      empty.textContent = "No tasks match the current filters.";
    } else {
      empty.textContent = showCompletedTasks
        ? "No tasks yet. Add tasks from a deal’s Tasks tab."
        : "No open tasks. Add tasks from a deal’s Tasks tab.";
    }
    tasksListEl.appendChild(empty);
    return;
  }

  for (const { deal, task } of entries) {
    tasksListEl.appendChild(renderTaskCard(deal, task));
  }
}

function getTasksPipelineVisibleSpan() {
  const today = startOfDay(new Date());
  return Math.max(
    shiftDateByMonths(today, tasksPipelineState.periodMonths).getTime() -
      addDays(today, -TASKS_PIPELINE_LOOKBACK_DAYS).getTime(),
    MS_DAY
  );
}

function getTasksPipelinePeriodRange(entries) {
  const today = startOfDay(new Date());
  const minStart = startOfMonth(addMonths(today, -PIPELINE_SCROLL_MAX_PAST_MONTHS)).getTime();
  const maxEnd = addMonths(startOfMonth(today), PIPELINE_SCROLL_MAX_FUTURE_MONTHS).getTime();
  let start = startOfMonth(addMonths(today, -PIPELINE_SCROLL_PAST_MONTHS)).getTime();
  let end = addMonths(startOfMonth(today), PIPELINE_SCROLL_FUTURE_MONTHS).getTime();

  for (const { task } of entries || []) {
    const due = task.dueAt;
    if (!Number.isFinite(due)) continue;
    start = Math.min(start, startOfMonth(new Date(due)).getTime());
    end = Math.max(end, addMonths(startOfMonth(new Date(due)), 1).getTime());
  }

  start = Math.max(start, minStart);
  end = Math.min(Math.max(end, start + MS_DAY), maxEnd);
  return {
    start,
    end,
    span: Math.max(end - start, MS_DAY),
  };
}

function getTasksPipelineViewportPx() {
  if (!tasksPipelineLayout) return 720;
  const styles = getComputedStyle(tasksPipelineLayout);
  const pad = (parseFloat(styles.paddingLeft) || 0) + (parseFloat(styles.paddingRight) || 0);
  return Math.max(tasksPipelineLayout.clientWidth - pad, 320);
}

function layoutTasksPipelineTimeline(periodStart, span, contentWidth, viewportPx) {
  if (!tasksPipelineLayout || !tasksPipelineScrollEl) return;
  const width = contentWidth || tasksPipelineScrollEl.offsetWidth;
  if (width) tasksPipelineScrollEl.style.width = `${width}px`;

  const empty = tasksPipelineRowsEl.querySelector(".tasks-pipeline-empty");
  if (empty) empty.style.width = `${viewportPx || getTasksPipelineViewportPx()}px`;

  const today = startOfDay(new Date()).getTime();
  const startMs =
    tasksViewportStartMs == null
      ? today - TASKS_PIPELINE_LOOKBACK_DAYS * MS_DAY
      : tasksViewportStartMs;
  const usedWidth = tasksPipelineScrollEl.offsetWidth || width;
  if (!usedWidth || !span) return;
  tasksPipelineSyncingScroll = true;
  tasksPipelineLayout.scrollLeft = Math.max(0, ((startMs - periodStart) / span) * usedWidth);
  requestAnimationFrame(() => {
    tasksPipelineSyncingScroll = false;
  });
}

function rememberTasksPipelineScroll() {
  if (tasksPipelineSyncingScroll || !tasksPipelineLayout || !tasksPipelineScrollEl) return;
  const contentWidth = tasksPipelineScrollEl.offsetWidth;
  if (!contentWidth || !tasksPipelineRange) return;
  const { start, span } = tasksPipelineRange;
  tasksViewportStartMs = start + (tasksPipelineLayout.scrollLeft / contentWidth) * span;
}

function getOverlappingMonthStarts(rangeStartMs, rangeEndMs) {
  const months = [];
  let cursor = startOfMonth(new Date(rangeStartMs));
  while (cursor.getTime() < rangeEndMs) {
    months.push(new Date(cursor));
    cursor = addMonths(cursor, 1);
  }
  return months;
}

function getISOWeekNumber(date) {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d - yearStart) / MS_DAY + 1) / 7);
}

function startOfISOWeek(date) {
  const d = startOfDay(date);
  const day = d.getDay(); // 0 Sun … 6 Sat
  const offset = day === 0 ? -6 : 1 - day; // Monday-start
  return addDays(d, offset);
}

function isoWeekRange(weekStartMs) {
  const start = startOfISOWeek(new Date(weekStartMs)).getTime();
  return { start, end: addDays(new Date(start), 7).getTime() };
}

function forEachVisibleISOWeek(periodStart, periodEnd, fn) {
  let cursor = startOfISOWeek(new Date(periodStart));
  while (cursor.getTime() < periodEnd) {
    const start = cursor.getTime();
    const end = addDays(cursor, 7).getTime();
    if (end > periodStart && start < periodEnd) {
      fn({
        start,
        end,
        weekNo: getISOWeekNumber(cursor),
        continuesStart: start < periodStart,
        continuesEnd: end > periodEnd,
      });
    }
    cursor = addDays(cursor, 7);
  }
}

function forEachVisibleWeekend(periodStart, periodEnd, fn) {
  let cursor = startOfDay(new Date(periodStart));
  const day = cursor.getDay();
  if (day === 0) cursor = addDays(cursor, -1);
  else if (day !== 6) cursor = addDays(cursor, 6 - day);

  while (cursor.getTime() < periodEnd) {
    const sat = cursor.getTime();
    const sun = addDays(cursor, 1).getTime();
    const mon = addDays(cursor, 2).getTime();
    if (mon > periodStart && sat < periodEnd) {
      fn({
        sat,
        sun,
        mon,
        continuesStart: sat < periodStart,
        continuesEnd: mon > periodEnd,
      });
    }
    cursor = addDays(cursor, 7);
  }
}

function appendTasksPipelineWeekends(container, periodStart, periodEnd, span, extraClass) {
  if (!container || tasksPipelineState.periodMonths >= 12) return;
  // Day numbers are centered on midnight. Run the weekend shading to the
  // midpoint between Friday and Saturday, and between Sunday and Monday.
  const tickPad = 0.5 * MS_DAY;
  forEachVisibleWeekend(periodStart, periodEnd, (weekend) => {
    const bandStart = weekend.sat - tickPad;
    const bandEnd = weekend.sun + tickPad;
    const continuesStart = weekend.continuesStart;
    const continuesEnd = weekend.continuesEnd;
    const visibleStart = continuesStart ? periodStart : Math.max(bandStart, periodStart);
    const visibleEnd = continuesEnd ? periodEnd : Math.min(bandEnd, periodEnd);
    if (visibleEnd <= visibleStart) return;

    const el = document.createElement("div");
    el.className = extraClass
      ? `tasks-pipeline-weekend ${extraClass}`
      : "tasks-pipeline-weekend";
    el.setAttribute("aria-hidden", "true");
    if (continuesStart) el.classList.add("continues-start");
    if (continuesEnd) el.classList.add("continues-end");

    const left = ((visibleStart - periodStart) / span) * 100;
    const width = ((visibleEnd - visibleStart) / span) * 100;
    if (continuesStart && continuesEnd) {
      el.style.left = "0";
      el.style.right = "0";
      el.style.width = "auto";
    } else if (continuesEnd) {
      el.style.left = `${left}%`;
      el.style.right = "0";
      el.style.width = "auto";
    } else if (continuesStart) {
      el.style.left = "0";
      el.style.width = `${left + width}%`;
    } else {
      el.style.left = `${left}%`;
      el.style.width = `${width}%`;
    }
    container.appendChild(el);
  });
}

function renderTasksPipelineScale(periodStart, periodEnd, span) {
  const scale = document.createElement("div");
  scale.className = "tasks-pipeline-axis-scale";
  scale.setAttribute("aria-hidden", "true");
  appendTasksPipelineWeekends(scale, periodStart, periodEnd, span);

  if (tasksPipelineState.periodMonths <= 1) {
    // Day markers for the one-month view.
    let cursor = startOfDay(new Date(periodStart));
    while (cursor.getTime() < periodEnd) {
      const ts = cursor.getTime();
      const left = ((ts - periodStart) / span) * 100;
      const tick = document.createElement("span");
      tick.className = "tasks-pipeline-scale-tick tasks-pipeline-scale-day";
      tick.style.left = `${left}%`;
      tick.textContent = String(cursor.getDate());
      scale.appendChild(tick);
      cursor = addDays(cursor, 1);
    }
  } else if (tasksPipelineState.periodMonths < 12) {
    // Week markers for 3- and 6-month views (ISO week numbers).
    const seen = new Set();
    let cursor = startOfISOWeek(new Date(periodStart));
    while (cursor.getTime() < periodEnd) {
      const weekStart = cursor.getTime();
      const weekNo = getISOWeekNumber(cursor);
      const key = `${cursor.getFullYear()}-W${weekNo}`;
      if (!seen.has(key)) {
        seen.add(key);
        const leftMs = Math.max(weekStart, periodStart);
        const left = ((leftMs - periodStart) / span) * 100;
        const tick = document.createElement("span");
        tick.className = "tasks-pipeline-scale-tick tasks-pipeline-scale-week";
        tick.style.left = `${left}%`;
        tick.textContent = `week ${weekNo}`;
        scale.appendChild(tick);
      }
      cursor = addDays(cursor, 7);
    }
  } else {
    return null;
  }

  return scale;
}

function appendTasksPipelineWeekFocus(container, periodStart, periodEnd, span) {
  if (!container || tasksPipelineState.periodMonths >= 12) return;
  const selected =
    tasksPipelineState.selectedWeekStart == null
      ? null
      : startOfISOWeek(new Date(tasksPipelineState.selectedWeekStart)).getTime();

  forEachVisibleISOWeek(periodStart, periodEnd, (week) => {
    const visibleStart = Math.max(week.start, periodStart);
    const visibleEnd = Math.min(week.end, periodEnd);
    const visibleDays = (visibleEnd - visibleStart) / MS_DAY;
    if (visibleDays < 2.5) return;

    // Day labels sit at midnight, so Wednesday 00:00 lands on the middle weekday number.
    const wednesday = addDays(new Date(week.start), 2).getTime();
    const center =
      wednesday >= visibleStart && wednesday < visibleEnd
        ? wednesday
        : (visibleStart + visibleEnd) / 2;
    const left = ((center - periodStart) / span) * 100;
    const isActive = selected === week.start;

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "tasks-pipeline-week-focus";
    if (isActive) btn.classList.add("is-active");
    btn.style.left = `${left}%`;
    btn.setAttribute("aria-pressed", isActive ? "true" : "false");
    const weekLabel = `week ${week.weekNo}`;
    btn.setAttribute(
      "aria-label",
      isActive ? `Show all weeks (currently ${weekLabel})` : `Show only ${weekLabel}`
    );
    btn.title = isActive ? "Show all weeks" : `Show only ${weekLabel}`;
    btn.append(createWeekFocusIcon());
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      tasksPipelineState.selectedWeekStart = isActive ? null : week.start;
      if (activeTab === "tasks") renderTasksView();
    });
    container.appendChild(btn);
  });
}

function renderTasksPipelineWeekFocusRow(periodStart, periodEnd, span) {
  if (tasksPipelineState.periodMonths >= 12) return null;
  const row = document.createElement("div");
  row.className = "tasks-pipeline-axis-weeks";
  appendTasksPipelineWeekFocus(row, periodStart, periodEnd, span);
  return row.childElementCount ? row : null;
}

function truncateTaskPipelineLabel(text) {
  const value = (text || "").trim();
  if (value.length <= TASKS_PIPELINE_LABEL_MAX) return value;
  return `${value.slice(0, TASKS_PIPELINE_LABEL_MAX)}...`;
}

/** Days from due date to today: +2 overdue, 0 today, -3 upcoming. */
function getTaskDayOffset(dueAt) {
  const today = startOfDay(new Date()).getTime();
  const due = startOfDay(new Date(dueAt)).getTime();
  return Math.round((today - due) / MS_DAY);
}

function formatTaskDayOffset(dueAt) {
  const days = getTaskDayOffset(dueAt);
  if (days === 0) return "";
  if (days > 0) return `+${days}`;
  return String(days);
}

/** Short weekday of the due date, e.g. "Thu". */
function formatTaskWeekday(dueAt) {
  return new Date(dueAt).toLocaleDateString("en-US", { weekday: "short" });
}

function taskPipelineDayStart(dueAt) {
  return startOfDay(new Date(dueAt)).getTime();
}

function taskPipelineCompanyKey(entry) {
  return (entry?.deal?.company || "").trim().toLowerCase();
}

function taskPipelineCompanyLabel(deal) {
  const name = (deal?.company || "").trim();
  return name || "Untitled deal";
}

function hashTaskPipelineCompanyKey(key) {
  let hash = 0;
  for (let i = 0; i < key.length; i += 1) {
    hash = (hash * 31 + key.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

/** Pastel tones for companies that have 2+ tasks on the current timeline. */
function assignVisibleCompanyTones(entries) {
  const counts = new Map();
  for (const entry of entries) {
    const key = taskPipelineCompanyKey(entry);
    counts.set(key, (counts.get(key) || 0) + 1);
  }

  const grouped = [...counts.entries()]
    .filter(([, count]) => count >= 2)
    .map(([key]) => key)
    .sort();

  const used = new Set();
  const tones = new Map();
  const paletteSize = TASKS_PIPELINE_COMPANY_TONES.length;
  for (const company of grouped) {
    let index = hashTaskPipelineCompanyKey(company) % paletteSize;
    let hops = 0;
    while (used.has(index) && hops < paletteSize) {
      index = (index + 1) % paletteSize;
      hops += 1;
    }
    used.add(index);
    tones.set(company, TASKS_PIPELINE_COMPANY_TONES[index]);
  }
  return tones;
}

/** Estimate how far a fit-content task bar extends in timeline ms. */
function estimateTaskBarWidthMs(entry, span, rowWidthPx) {
  const labelLen = Math.max(
    1,
    truncateTaskPipelineLabel(entry.task.text).length,
    taskPipelineCompanyLabel(entry.deal).length
  );
  // Rough match to CSS: chars + date-cap + bar padding, against the visible rows width.
  const approxPx = labelLen * 8.5 + 44;
  const widthMs = (approxPx / Math.max(rowWidthPx, 1)) * span;
  const gapMs = (8 / Math.max(rowWidthPx, 1)) * span; // small breathing room
  return Math.max(MS_DAY, widthMs) + gapMs;
}

function measureTaskPipelineEntryInterval(entry, span, rowWidthPx) {
  const due = taskPipelineDayStart(entry.task.dueAt);
  const barEnd = due + estimateTaskBarWidthMs(entry, span, rowWidthPx);
  return { start: due, end: barEnd };
}

function measureTaskPipelineItemInterval(item, rowWidthPx) {
  const leftPct = parseFloat(item.style.left) || 0;
  const leftPx = (leftPct / 100) * rowWidthPx;
  const widthPx = Math.max(item.offsetWidth, 1);
  return {
    start: leftPx,
    end: leftPx + widthPx + 8,
  };
}

/** Due date and booked time for a pipeline entry or a rendered timeline item. */
function pipelineItemDueFields(item) {
  if (item && item.task) {
    return { dueAt: Number(item.task.dueAt) || 0, dueTime: item.task.dueTime || "" };
  }
  return {
    dueAt: Number(item?.dataset?.dueAt) || 0,
    dueTime: item?.dataset?.dueTime || "",
  };
}

function pipelineItemIsDone(item) {
  if (item && item.task) return Boolean(item.task.done);
  return Boolean(item.querySelector?.(".tasks-pipeline-bar.is-done"));
}

function tasksPipelineWeekFocused() {
  return tasksPipelineState.selectedWeekStart != null;
}

/** Open tasks first, then weekday, then booked time so the earliest time sits on top. */
function comparePipelineStackOrder(a, b) {
  const aDone = pipelineItemIsDone(a);
  const bDone = pipelineItemIsDone(b);
  if (aDone !== bDone) return aDone ? 1 : -1;
  return compareTasksByDue(pipelineItemDueFields(a), pipelineItemDueFields(b));
}

/** Share a row whenever two bubbles do not overlap, so the eye can follow the week. */
function packIntervalsEfficient(intervals) {
  const rowEnds = [];
  for (const item of intervals) {
    let row = 0;
    while (row < rowEnds.length && rowEnds[row] > item.start) row += 1;
    if (row === rowEnds.length) rowEnds.push(0);
    rowEnds[row] = item.end;
    item.relRow = row;
  }
  return rowEnds.length;
}

/** One row per task, in weekday then time order, when a single week is focused. */
function packIntervalsAsList(intervals) {
  intervals.forEach((item, index) => {
    item.relRow = index;
  });
  return intervals.length;
}

function packTaskPipelineIntervals(intervals) {
  return tasksPipelineWeekFocused()
    ? packIntervalsAsList(intervals)
    : packIntervalsEfficient(intervals);
}

/** Pack the open calendar by due date. A focused week lists tasks by weekday, then time. */
function assignTaskPipelineRows(entries, span, rowWidthPx = 720) {
  const members = entries.map((entry) => {
    const interval = measureTaskPipelineEntryInterval(entry, span, rowWidthPx);
    return { item: entry, start: interval.start, end: interval.end };
  });
  members.sort((a, b) => comparePipelineStackOrder(a.item, b.item));
  const rowCount = packTaskPipelineIntervals(members);
  for (const member of members) {
    member.item._pipelineRow = member.relRow;
    member.item._pipelineStart = taskPipelineDayStart(member.item.task.dueAt);
    member.item._pipelineEnd = member.end;
  }
  return rowCount;
}

/** After items are in the DOM, re-pack from measured widths so nothing overlaps. */
function relayoutTaskPipelineBars() {
  const items = [...tasksPipelineRowsEl.querySelectorAll(".tasks-pipeline-item")];
  if (!items.length) return;

  const rowWidthPx = Math.max(tasksPipelineRowsEl.clientWidth || 720, 1);
  const ordered = [...items].sort(comparePipelineStackOrder);
  const members = ordered.map((item) => {
    const { start, end } = measureTaskPipelineItemInterval(item, rowWidthPx);
    return { item, start, end };
  });
  packTaskPipelineIntervals(members);
  const laidOut = members.map((member) => ({ item: member.item, row: member.relRow }));

  let maxRow = -1;
  for (const member of laidOut) {
    member.item.style.top = `${member.row * TASKS_PIPELINE_ROW_HEIGHT + TASKS_PIPELINE_BAR_TOP}px`;
    member.item.dataset.pipelineRow = String(member.row);
    if (member.row > maxRow) maxRow = member.row;
  }

  const finalRows = Math.max(maxRow + 1, 2);
  tasksPipelineRowsEl.style.height = `${finalRows * TASKS_PIPELINE_ROW_HEIGHT}px`;

  tasksPipelineRowsEl.querySelectorAll(".tasks-pipeline-row-divider").forEach((el) => el.remove());
  for (let row = 1; row < finalRows; row += 1) {
    const divider = document.createElement("div");
    divider.className = "tasks-pipeline-row-divider";
    divider.style.top = `${row * TASKS_PIPELINE_ROW_HEIGHT}px`;
    tasksPipelineRowsEl.appendChild(divider);
  }
}

function getMonthTaskCount(entries, monthStart, monthEnd) {
  const monthStartMs = monthStart.getTime();
  const monthEndMs = monthEnd.getTime();
  return entries.reduce((count, { task }) => {
    if (task.dueAt >= monthStartMs && task.dueAt < monthEndMs) return count + 1;
    return count;
  }, 0);
}

function setTasksViewMode(mode) {
  if (mode !== "list" && mode !== "pipeline") return;
  hideTasksPipelineTooltip();
  tasksViewMode = mode;
  if (mode === "pipeline") {
    // Opening pipeline always recenters on today so the lookback + forward span is clear.
    tasksViewportStartMs = null;
  }
  if (activeTab === "tasks") renderTasksView();
}

function hideTasksPipelineTooltip() {
  const tip = document.getElementById("tasksPipelineTooltip");
  if (tip) tip.hidden = true;
}

function showTasksPipelineTooltip(bar, deal, task) {
  let tip = document.getElementById("tasksPipelineTooltip");
  if (!tip) {
    tip = document.createElement("div");
    tip.id = "tasksPipelineTooltip";
    tip.className = "tasks-pipeline-tooltip";
    tip.setAttribute("role", "tooltip");
    document.body.appendChild(tip);
  }

  const owner = (deal.owner || "").trim() || "Unassigned";
  const company = (deal.company || "").trim() || "Untitled deal";
  tip.innerHTML = "";

  const title = document.createElement("div");
  title.className = "tasks-pipeline-tooltip-title";
  title.textContent = task.text;

  const dealRow = document.createElement("div");
  dealRow.className = "tasks-pipeline-tooltip-row";
  dealRow.innerHTML = `<span class="tasks-pipeline-tooltip-label">Company</span>`;
  const dealVal = document.createElement("span");
  dealVal.textContent = company;
  dealRow.appendChild(dealVal);

  const toolRow = document.createElement("div");
  toolRow.className = "tasks-pipeline-tooltip-row";
  toolRow.innerHTML = `<span class="tasks-pipeline-tooltip-label">Tool</span>`;
  const toolVal = document.createElement("span");
  toolVal.textContent = (deal.tool || "").trim() || "—";
  toolRow.appendChild(toolVal);

  const ownerRow = document.createElement("div");
  ownerRow.className = "tasks-pipeline-tooltip-row";
  ownerRow.innerHTML = `<span class="tasks-pipeline-tooltip-label">Owner</span>`;
  const ownerVal = document.createElement("span");
  ownerVal.textContent = owner;
  ownerRow.appendChild(ownerVal);

  const dueRow = document.createElement("div");
  dueRow.className = "tasks-pipeline-tooltip-row";
  dueRow.innerHTML = `<span class="tasks-pipeline-tooltip-label">Due</span>`;
  const dueVal = document.createElement("span");
  const dueTime = normalizeTaskTime(task.dueTime);
  dueVal.textContent = dueTime
    ? `${formatTaskDueDate(task.dueAt)} · ${dueTime}`
    : formatTaskDueDate(task.dueAt);
  dueRow.appendChild(dueVal);

  tip.append(title, dealRow, toolRow, ownerRow, dueRow);
  const typeLabel = taskTypeLabel(task.type);
  if (typeLabel) {
    const typeRow = document.createElement("div");
    typeRow.className = "tasks-pipeline-tooltip-row";
    typeRow.innerHTML = `<span class="tasks-pipeline-tooltip-label">Type</span>`;
    const typeVal = document.createElement("span");
    typeVal.textContent = typeLabel;
    typeRow.appendChild(typeVal);
    tip.append(typeRow);
  }

  const contactRow = document.createElement("div");
  contactRow.className = "tasks-pipeline-tooltip-row";
  contactRow.innerHTML = `<span class="tasks-pipeline-tooltip-label">Contact</span>`;
  const contactVal = document.createElement("span");
  contactVal.textContent = (deal.contact || "").trim() || "—";
  contactRow.appendChild(contactVal);
  tip.append(contactRow);
  tip.hidden = false;

  const rect = bar.getBoundingClientRect();
  const tipWidth = tip.offsetWidth || 220;
  const tipHeight = tip.offsetHeight || 96;
  const gap = 10;
  let left = rect.right + gap;
  if (left + tipWidth > window.innerWidth - 8) {
    left = rect.left - tipWidth - gap;
  }
  left = Math.max(8, Math.min(left, window.innerWidth - tipWidth - 8));
  let top = rect.top + rect.height / 2 - tipHeight / 2;
  top = Math.max(8, Math.min(top, window.innerHeight - tipHeight - 8));
  tip.style.left = `${left}px`;
  tip.style.top = `${top}px`;
}

function renderTasksPipeline(entries) {
  hideTasksPipelineTooltip();

  const { start: periodStart, end: periodEnd, span } = getTasksPipelinePeriodRange(entries);
  tasksPipelineRange = { start: periodStart, end: periodEnd, span };

  if (tasksPipelinePeriodLength) {
    tasksPipelinePeriodLength.value = String(tasksPipelineState.periodMonths);
  }

  const viewportPx = getTasksPipelineViewportPx();
  const contentWidth = Math.max(viewportPx, (span / getTasksPipelineVisibleSpan()) * viewportPx);
  if (tasksPipelineScrollEl) tasksPipelineScrollEl.style.width = `${contentWidth}px`;

  const weekRange =
    tasksPipelineState.selectedWeekStart != null
      ? isoWeekRange(tasksPipelineState.selectedWeekStart)
      : null;
  const visibleEntries = entries
    .filter((entry) => {
      const due = entry.task.dueAt;
      if (!Number.isFinite(due) || due < periodStart || due >= periodEnd) return false;
      if (weekRange && (due < weekRange.start || due >= weekRange.end)) return false;
      return true;
    })
    .sort((a, b) => {
      if (a.task.done !== b.task.done) return a.task.done ? 1 : -1;
      const dueCmp = compareTasksByDue(a.task, b.task);
      if (dueCmp) return dueCmp;
      return (a.task.createdAt || 0) - (b.task.createdAt || 0);
    });

  const months = getOverlappingMonthStarts(periodStart, periodEnd);

  tasksPipelineAxisEl.innerHTML = "";
  tasksPipelineAxisEl.classList.toggle(
    "is-day-scale",
    tasksPipelineState.periodMonths <= 1
  );
  tasksPipelineAxisEl.classList.toggle(
    "is-week-scale",
    tasksPipelineState.periodMonths > 1 && tasksPipelineState.periodMonths < 12
  );

  const monthsRow = document.createElement("div");
  monthsRow.className = "tasks-pipeline-axis-months";

  for (const monthStart of months) {
    const monthEnd = addMonths(monthStart, 1);
    const visibleStart = Math.max(monthStart.getTime(), periodStart);
    const visibleEnd = Math.min(monthEnd.getTime(), periodEnd);
    if (visibleEnd <= visibleStart) continue;

    const count = getMonthTaskCount(entries, monthStart, monthEnd);
    const left = ((visibleStart - periodStart) / span) * 100;
    const width = ((visibleEnd - visibleStart) / span) * 100;
    const visibleDays = (visibleEnd - visibleStart) / MS_DAY;
    const showMonthLabel = shouldShowMonthAxisLabel(
      monthStart,
      visibleStart,
      visibleDays,
      periodStart,
      TASKS_PIPELINE_MIN_MONTH_LABEL_DAYS
    );

    const tick = document.createElement("div");
    tick.className = "tasks-pipeline-tick";
    tick.style.left = `${left}%`;
    tick.style.width = `${width}%`;

    if (showMonthLabel) {
      const label = document.createElement("span");
      label.className = "tasks-pipeline-tick-label";
      label.textContent = formatMonthLabel(monthStart);

      const countEl = document.createElement("span");
      countEl.className = "tasks-pipeline-tick-count";
      countEl.title = `${count} task${count === 1 ? "" : "s"} due in ${formatMonthYear(monthStart)}`;
      countEl.textContent = count === 0 ? "—" : `${count} task${count === 1 ? "" : "s"}`;

      tick.append(label, countEl);
    }

    monthsRow.appendChild(tick);
  }

  const today = startOfDay(new Date()).getTime();
  const todayInPeriod = today >= periodStart && today < periodEnd;
  if (todayInPeriod) {
    const todayPct = ((today - periodStart) / span) * 100;
    const todayTick = document.createElement("div");
    todayTick.className = "tasks-pipeline-tick tasks-pipeline-tick-today";
    todayTick.style.left = `${todayPct}%`;
    todayTick.innerHTML = `<span class="tasks-pipeline-tick-label">Today</span>`;
    monthsRow.appendChild(todayTick);
  }

  const weekFocusRow = renderTasksPipelineWeekFocusRow(periodStart, periodEnd, span);
  const scale = renderTasksPipelineScale(periodStart, periodEnd, span);
  tasksPipelineAxisEl.append(monthsRow);
  if (weekFocusRow) tasksPipelineAxisEl.append(weekFocusRow);
  if (scale) tasksPipelineAxisEl.append(scale);

  tasksPipelineRowsEl.innerHTML = "";
  appendTasksPipelineWeekends(
    tasksPipelineRowsEl,
    periodStart,
    periodEnd,
    span,
    "is-grid"
  );
  const rowCount = Math.max(
    assignTaskPipelineRows(visibleEntries, span, contentWidth),
    1
  );
  tasksPipelineRowsEl.style.height = `${Math.max(rowCount, 2) * TASKS_PIPELINE_ROW_HEIGHT}px`;

  for (const monthStart of months) {
    const monthMs = monthStart.getTime();
    if (monthMs <= periodStart || monthMs >= periodEnd) continue;
    const gridLine = document.createElement("div");
    gridLine.className = "tasks-pipeline-gridline";
    gridLine.style.left = `${((monthMs - periodStart) / span) * 100}%`;
    tasksPipelineRowsEl.appendChild(gridLine);
  }

  for (let row = 1; row < Math.max(rowCount, 2); row += 1) {
    const divider = document.createElement("div");
    divider.className = "tasks-pipeline-row-divider";
    divider.style.top = `${row * TASKS_PIPELINE_ROW_HEIGHT}px`;
    tasksPipelineRowsEl.appendChild(divider);
  }

  if (todayInPeriod) {
    const todayPct = ((today - periodStart) / span) * 100;
    const todayLine = document.createElement("div");
    todayLine.className = "tasks-pipeline-today-line";
    todayLine.style.left = `${todayPct}%`;
    // Line only — the axis already shows the Today label.
    tasksPipelineRowsEl.appendChild(todayLine);
  }

  if (!visibleEntries.length) {
    const empty = document.createElement("div");
    empty.className = "tasks-pipeline-empty";
    const filtersActive = hasActiveFilters() || searchQuery || taskTypeFilters.size;
    empty.textContent = weekRange
      ? "No tasks in this week."
      : taskTypeFilters.size
      ? "No matching tasks of the selected types on the timeline"
      : filtersActive
      ? "No matching tasks on the timeline"
      : showCompletedTasks
        ? "No tasks on the timeline — add tasks from a deal’s Tasks tab"
        : "No open tasks on the timeline";
    tasksPipelineRowsEl.appendChild(empty);
    layoutTasksPipelineTimeline(periodStart, span, contentWidth, viewportPx);
    return;
  }

  const companyTones = assignVisibleCompanyTones(visibleEntries);

  for (const entry of visibleEntries) {
    const { deal, task } = entry;
    const left = ((entry._pipelineStart - periodStart) / span) * 100;

    const item = document.createElement("div");
    item.className = "tasks-pipeline-item";
    item.dataset.company = taskPipelineCompanyKey(entry);
    item.dataset.dueAt = String(task.dueAt);
    item.dataset.dueTime = task.dueTime || "";
    item.style.left = `${left}%`;
    item.style.top = `${entry._pipelineRow * TASKS_PIPELINE_ROW_HEIGHT + TASKS_PIPELINE_BAR_TOP}px`;

    const dayOffsetDays = getTaskDayOffset(task.dueAt);
    const dayOffsetLabel = formatTaskDayOffset(task.dueAt);
    const dueTime = normalizeTaskTime(task.dueTime);

    const bar = document.createElement("button");
    bar.type = "button";
    bar.className = "tasks-pipeline-bar";
    if (task.done) bar.classList.add("is-done");
    if (isTaskOverdue(task)) bar.classList.add("is-overdue");
    const companyTone = companyTones.get(taskPipelineCompanyKey(entry));
    if (companyTone) bar.dataset.companyTone = companyTone;
    bar.classList.add(dayOffsetDays > 0 ? "has-meta-end" : "has-meta-start");
    bar.setAttribute(
      "aria-label",
      `${task.text}, ${deal.company || "Untitled deal"}, ${taskTypeLabel(task.type) || "task"}, due ${formatTaskDueDate(task.dueAt)}${dueTime ? `, ${dueTime}` : ""}`
    );

    const meta = document.createElement("span");
    meta.className = "tasks-pipeline-bar-meta";

    if (dayOffsetLabel) {
      const count = document.createElement("span");
      count.className = "tasks-pipeline-day-count";
      count.textContent = dayOffsetLabel;
      meta.append(count);
    }

    const weekday = document.createElement("span");
    weekday.className = "tasks-pipeline-weekday";
    weekday.textContent = formatTaskWeekday(task.dueAt);
    meta.append(weekday);

    if (dueTime) {
      const time = document.createElement("span");
      time.className = "tasks-pipeline-bar-time";
      time.textContent = dueTime;
      meta.append(time);
    }

    const text = document.createElement("span");
    text.className = "tasks-pipeline-bar-text";

    const label = document.createElement("span");
    label.className = "tasks-pipeline-bar-label";
    label.textContent = truncateTaskPipelineLabel(taskPipelineCompanyLabel(deal));

    const company = document.createElement("span");
    company.className = "tasks-pipeline-bar-company";
    company.textContent = `(${truncateTaskPipelineLabel(task.text)})`;

    text.append(label, company);
    bar.append(meta, text);
    const typeMark = createTaskTypeMark(task.type);
    if (typeMark) bar.append(typeMark);
    bar.addEventListener("mouseenter", () => showTasksPipelineTooltip(bar, deal, task));
    bar.addEventListener("mousemove", () => showTasksPipelineTooltip(bar, deal, task));
    bar.addEventListener("mouseleave", hideTasksPipelineTooltip);
    bar.addEventListener("focus", () => showTasksPipelineTooltip(bar, deal, task));
    bar.addEventListener("blur", hideTasksPipelineTooltip);
    bar.addEventListener("click", () => {
      hideTasksPipelineTooltip();
      openModal({ deal, initialPanel: "tasks", focusTaskId: task.id });
    });

    item.append(bar);
    tasksPipelineRowsEl.appendChild(item);
  }

  layoutTasksPipelineTimeline(periodStart, span, contentWidth, viewportPx);
  // Measure real bubble widths and push colliding tasks onto lower rows.
  requestAnimationFrame(() => relayoutTaskPipelineBars());
}

function renderTaskCard(deal, task) {
  const card = document.createElement("article");
  card.className = "task-card";
  if (task.done) card.classList.add("is-done");
  if (isTaskOverdue(task)) card.classList.add("is-overdue");

  const main = document.createElement("div");
  main.className = "task-card-main";

  const completeBtn = document.createElement("button");
  completeBtn.type = "button";
  completeBtn.className = "task-complete-btn";
  completeBtn.setAttribute("aria-pressed", task.done ? "true" : "false");
  completeBtn.setAttribute("aria-label", task.done ? "Mark task incomplete" : "Complete task");
  completeBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    setDealTaskDone(deal.id, task.id, !task.done);
  });

  const body = document.createElement("div");
  body.className = "task-card-body";

  const name = document.createElement("h3");
  name.className = "task-card-name";
  name.textContent = task.text;

  const company = document.createElement("p");
  company.className = "task-card-company";
  company.textContent = deal.company || "Untitled deal";

  const meta = document.createElement("p");
  meta.className = "task-card-meta";
  const dueTime = normalizeTaskTime(task.dueTime);
  const bits = [
    dueTime ? `${formatTaskDueDate(task.dueAt)} · ${dueTime}` : formatTaskDueDate(task.dueAt),
  ];
  const typeLabel = taskTypeLabel(task.type);
  if (typeLabel) bits.push(typeLabel);
  if (task.createdBy) bits.push(`by ${task.createdBy}`);
  if (deal.owner && deal.owner !== task.createdBy) bits.push(deal.owner);
  if (task.done) bits.push("Completed");
  else if (isTaskOverdue(task)) bits.push("Overdue");
  if (taskWasEdited(task)) {
    bits.push(`edited ${formatNoteTimestamp(task.updatedAt)}${formatActorStamp(task.updatedBy || task.createdBy)}`);
  }
  meta.textContent = bits.join(" · ");

  body.append(name, company, meta);
  main.append(completeBtn, body);

  const openBtn = document.createElement("button");
  openBtn.type = "button";
  openBtn.className = "btn btn-ghost btn-sm";
  openBtn.textContent = "Edit";
  openBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    openModal({ deal, initialPanel: "tasks", focusTaskId: task.id });
  });

  card.append(main, openBtn);
  const typeMark = createTaskTypeMark(task.type);
  if (typeMark) card.append(typeMark);
  card.addEventListener("click", () =>
    openModal({ deal, initialPanel: "tasks", focusTaskId: task.id })
  );
  card.tabIndex = 0;
  card.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      openModal({ deal, initialPanel: "tasks", focusTaskId: task.id });
    }
  });

  return card;
}

/* ------------------------------ Modal --------------------------- */

function openModal({
  deal = null,
  stage = "prospects",
  readOnly = false,
  initialPanel = "details",
  focusTaskId = null,
} = {}) {
  editingId = deal ? deal.id : null;
  draftDealId = deal ? null : crypto.randomUUID();
  modalReadOnly = readOnly && Boolean(deal);
  expandedActivityNoteIds.clear();
  createStage = stage;
  modalNotes = deal
    ? (deal.notes || []).map((note) => ({
        ...note,
        ...(Array.isArray(note.files)
          ? { files: note.files.map((file) => ({ ...file })) }
          : {}),
      }))
    : [];
  modalMilestones = milestonesFromNotes(modalNotes);
  modalTasks = deal
    ? (deal.tasks || []).map((task) => normalizeTask(task))
    : [];

  // Reset first so later-rendered task inputs are not wiped back to empty defaults.
  form.reset();

  if (deal) {
    form.elements.company.value = deal.company || "";
    form.elements.contact.value = deal.contact || "";
    form.elements.phone.value = deal.phone || "";
    form.elements.email.value = deal.email || "";
    form.elements.industry.value = deal.industry || "";
    form.elements.owner.value = deal.owner || "";
    dealBriefInput.value = briefNoteText(deal.notes);
    dealValueInput.value = valueNoteText(deal.notes);
    applySharedCompanyProfile(deal.company);

    const showImplementation =
      deal.stage === "committed" || deal.stage === "paid" || deal.stage === "failed";
    implementationFields.hidden = !showImplementation;
    form.elements.implementationStart.required = deal.stage === "committed";
    form.elements.implementationDuration.required = deal.stage === "committed";

    if (showImplementation) {
      form.elements.implementationStart.value = deal.committedAt
        ? toDateInputValue(deal.committedAt)
        : "";
      form.elements.implementationDuration.value = deal.implementationDays || "";
      form.elements.contractName.value = deal.contractName || "";
      resetDealContractFileState(deal);
    } else {
      form.elements.implementationStart.value = "";
      form.elements.implementationDuration.value = "";
      form.elements.contractName.value = "";
      resetDealContractFileState(null);
    }
  } else {
    implementationFields.hidden = true;
    form.elements.implementationStart.required = false;
    form.elements.implementationDuration.required = false;
    form.elements.implementationStart.value = "";
    form.elements.implementationDuration.value = "";
    form.elements.contractName.value = "";
    resetDealContractFileState(null);
    form.elements.owner.value = getCurrentUserName();
    dealBriefInput.value = "";
    dealValueInput.value = "";
  }
  resetDealToolFileState(deal);
  setCompanyDetailTab("details");

  newNoteInput.value = "";
  clearNoteWhen();
  clearPendingNoteFiles();
  newTaskNameInput.value = "";
  newTaskDueInput.value = "";
  if (newTaskTimeInput) {
    newTaskTimeInput.value = "";
    newTaskTimeInput.classList.remove("is-invalid");
  }
  newTaskType = "";
  mountComposerTaskTypePicker();
  setModalPanel(initialPanel);
  renderActivityNotes();
  renderDealTasks();

  modalTitle.textContent = modalReadOnly
    ? "View deal"
    : deal
      ? "Edit deal"
      : "New deal";
  updateModalTitleTool();
  saveBtn.textContent = deal ? "Save changes" : "Create deal";
  deleteBtn.hidden = !deal;

  applyModalReadOnly(modalReadOnly);

  overlay.hidden = false;

  if (focusTaskId) {
    const taskCard = dealTasksListEl.querySelector(`[data-task-id="${focusTaskId}"]`);
    const taskNameInput = taskCard?.querySelector(".deal-task-name");
    if (taskNameInput && !modalReadOnly) {
      taskCard.scrollIntoView({ block: "nearest" });
      taskNameInput.focus();
      taskNameInput.select?.();
    }
  } else if (!modalReadOnly && initialPanel === "details") {
    form.elements.company.focus();
  } else if (!modalReadOnly && initialPanel === "tasks" && !modalTasks.length) {
    newTaskNameInput.focus();
  }
}

function applyModalReadOnly(isReadOnly) {
  modalEl.classList.toggle("is-readonly", isReadOnly);

  for (const el of form.elements) {
    if (el.tagName === "BUTTON") continue;
    if (el.type === "checkbox" || el.type === "radio") {
      el.disabled = isReadOnly;
    } else {
      el.readOnly = isReadOnly;
    }
  }

  saveBtn.hidden = isReadOnly;
  deleteBtn.hidden = isReadOnly || !editingId;
  activityComposer.hidden = isReadOnly;
  dealTasksComposer.hidden = isReadOnly;
  newTaskNameInput.readOnly = isReadOnly;
  newTaskDueInput.disabled = isReadOnly;
  if (newTaskTimeInput) {
    newTaskTimeInput.readOnly = isReadOnly;
    newTaskTimeInput.disabled = isReadOnly;
  }
  if (dealContractFileBtn) {
    // Keep preview available in read-only; only block choosing a new file.
    dealContractFileBtn.disabled = false;
  }
  dealToolRowsEl?.querySelectorAll("[data-tool-file]").forEach((btn) => {
    btn.disabled = false;
  });
  if (addDealToolBtn) addDealToolBtn.hidden = isReadOnly;
  mountComposerTaskTypePicker();
  renderDealMilestones();
  renderDealToolRows();
  cancelBtn.textContent = isReadOnly ? "Close" : "Cancel";
}

function closeModal() {
  closeAllFieldSuggestions();
  closePendingDraftModal();
  closeDeleteNoteModal();
  closeDeleteTaskModal();
  overlay.hidden = true;
  editingId = null;
  draftDealId = null;
  modalReadOnly = false;
  applyModalReadOnly(false);
  modalNotes = [];
  clearPendingNoteFiles();
  modalMilestones = emptyMilestones();
  modalTasks = [];
  resetDealContractFileState(null);
  resetDealToolFileState(null);
  newNoteInput.value = "";
  clearNoteWhen();
  newTaskNameInput.value = "";
  newTaskDueInput.value = "";
  if (newTaskTimeInput) {
    newTaskTimeInput.value = "";
    newTaskTimeInput.classList.remove("is-invalid");
  }
  newTaskType = "";
  mountComposerTaskTypePicker();
  setModalPanel("details");
}

function openDismissModal() {
  if (!editingId) return;
  const deal = deals.find((d) => d.id === editingId);
  const name = deal?.company ? ` “${deal.company}”` : "";
  dismissLead.textContent = `Are you sure you want to dismiss this deal${name}?`;
  dismissOverlay.hidden = false;
}

function closeDismissModal() {
  dismissOverlay.hidden = true;
}

function dismissDeal() {
  if (!editingId) return;
  const deal = deals.find((d) => d.id === editingId);
  if (!deal) return;
  deal.stage = "dismissed";
  deal.dismissedAt = Date.now();
  delete deal.pausedAt;
  delete deal.pinnedAt;
  saveDeals(deal.id);
  render();
  closeDismissModal();
  closeModal();
}

historySearchInput.addEventListener("input", () => {
  historySearchQuery = historySearchInput.value;
  if (activeTab === "history") renderHistory();
});

function permanentlyDeleteDeal() {
  if (!editingId) return;
  const id = editingId;
  deals = deals.filter((d) => d.id !== id);

  const api = window.MHN_DB;
  const finishUi = () => {
    render();
    closeDismissModal();
    closeModal();
  };

  // Local cache + single-row cloud delete (never a full-table rewrite).
  if (api?.deleteDealAsync) {
    api
      .deleteDealAsync(id, deals)
      .then((result) => {
        if (result?.writeBlocked && result.reason === "not-hydrated") {
          showSyncStatus(
            "Offline — deal removed locally; cloud delete pending reconnect.",
            true,
            true
          );
        }
      })
      .catch((err) => {
        console.error(err);
        showSyncStatus(
          `Could not delete deal from cloud${syncErrorDetail(err)}`,
          true,
          true
        );
      });
  } else {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(deals));
  }

  finishUi();
}

function hasPendingNoteDraft() {
  return Boolean(newNoteInput?.value.trim() || pendingNoteFiles.length);
}

function hasPendingTaskDraft() {
  return Boolean(newTaskNameInput?.value.trim());
}

function closePendingDraftModal() {
  if (!pendingDraftOverlay) return;
  pendingDraftOverlay.hidden = true;
  pendingDraftKind = null;
}

function openPendingDraftModal(kind) {
  pendingDraftKind = kind;
  if (kind === "task") {
    pendingDraftTitle.textContent = "Unadded task";
    pendingDraftLead.textContent =
      "You wrote a task name that hasn’t been added yet. Add it before saving this deal?";
    pendingDraftConfirmBtn.textContent = "Yes, add task";
  } else {
    pendingDraftTitle.textContent = "Unadded note";
    pendingDraftLead.textContent =
      "You have a note that hasn’t been added yet. Add it before saving this deal?";
    pendingDraftConfirmBtn.textContent = "Yes, add note";
  }
  pendingDraftOverlay.hidden = false;
}

async function confirmPendingDraft() {
  if (pendingDraftKind === "note") {
    const added = await addActivityNote();
    if (!added) return;
    closePendingDraftModal();
    if (hasPendingTaskDraft()) {
      openPendingDraftModal("task");
      return;
    }
    await saveDealFromForm();
    return;
  }

  if (pendingDraftKind === "task") {
    if (newTaskDueInput && parseDateInput(newTaskDueInput.value) == null) {
      newTaskDueInput.value = toDateInputValue(Date.now());
    }
    if (!normalizeTaskType(newTaskType)) {
      newTaskType = "call";
      mountComposerTaskTypePicker();
    }
    addDealTask();
    if (hasPendingTaskDraft()) {
      closePendingDraftModal();
      setModalPanel("tasks");
      if (parseDateInput(newTaskDueInput?.value) == null) newTaskDueInput?.focus();
      else newTaskNameInput?.focus();
      return;
    }
    closePendingDraftModal();
    await saveDealFromForm();
  }
}

function dealsSharingCompany(name) {
  const key = normalizeCompanyKey(name);
  if (!key) return [];
  return deals.filter((deal) => normalizeCompanyKey(deal.company) === key);
}

function latestFilledCompanyField(related, read) {
  let best = "";
  let bestTime = -1;
  for (const deal of related) {
    const value = String(read(deal) || "").trim();
    if (!value) continue;
    const time = Number(deal.createdAt) || 0;
    if (time >= bestTime) {
      best = value;
      bestTime = time;
    }
  }
  return best;
}

function latestKindNoteText(related, kind) {
  let best = "";
  let bestTime = -1;
  for (const deal of related) {
    const note = (deal.notes || []).find((item) => item?.kind === kind);
    const text = String(note?.text || "").trim();
    if (!text) continue;
    const time = Number(note.updatedAt || note.createdAt || 0);
    if (time >= bestTime) {
      best = text;
      bestTime = time;
    }
  }
  return best;
}

function sharedCompanyProfile(name) {
  const related = dealsSharingCompany(name);
  if (!related.length) return null;
  return {
    company: latestFilledCompanyField(related, (deal) => deal.company),
    contact: latestFilledCompanyField(related, (deal) => deal.contact),
    phone: latestFilledCompanyField(related, (deal) => deal.phone),
    email: latestFilledCompanyField(related, (deal) => deal.email),
    industry: latestFilledCompanyField(related, (deal) => deal.industry),
    brief: latestKindNoteText(related, BRIEF_NOTE_KIND),
    value: latestKindNoteText(related, VALUE_NOTE_KIND),
  };
}

function applySharedCompanyProfile(name) {
  const profile = sharedCompanyProfile(name);
  if (!profile) return;
  if (profile.company) form.elements.company.value = profile.company;
  form.elements.contact.value = profile.contact;
  form.elements.phone.value = profile.phone;
  form.elements.email.value = profile.email;
  form.elements.industry.value = profile.industry;
  dealBriefInput.value = profile.brief;
  dealValueInput.value = profile.value;
  updateModalTitleTool();
}

function setDealKindNote(deal, kind, text) {
  if (!Array.isArray(deal.notes)) deal.notes = [];
  const trimmed = String(text || "").trim();
  const existing = deal.notes.find((note) => note?.kind === kind);
  if (!trimmed) {
    if (!existing) return false;
    deal.notes = deal.notes.filter((note) => note !== existing);
    return true;
  }
  if (existing) {
    if (existing.text === trimmed) return false;
    existing.text = trimmed;
    existing.updatedAt = Date.now();
    existing.updatedBy = stampCurrentUser(existing.createdBy);
    return true;
  }
  deal.notes.push({
    id: crypto.randomUUID(),
    kind,
    text: trimmed,
    createdAt: Date.now(),
    updatedAt: null,
    createdBy: stampCurrentUser(),
    updatedBy: "",
  });
  return true;
}

function writeSharedCompanyProfile(profile) {
  const key = normalizeCompanyKey(profile.company);
  if (!key) return [];
  const changed = [];
  for (const deal of deals) {
    if (normalizeCompanyKey(deal.company) !== key) continue;
    let dirty = false;
    if ((deal.company || "") !== profile.company) {
      deal.company = profile.company;
      dirty = true;
    }
    if ((deal.contact || "") !== profile.contact) {
      deal.contact = profile.contact;
      dirty = true;
    }
    if ((deal.phone || "") !== profile.phone) {
      deal.phone = profile.phone;
      dirty = true;
    }
    if ((deal.email || "") !== profile.email) {
      deal.email = profile.email;
      dirty = true;
    }
    if ((deal.industry || "") !== profile.industry) {
      deal.industry = profile.industry;
      dirty = true;
    }
    if (setDealKindNote(deal, BRIEF_NOTE_KIND, profile.brief)) dirty = true;
    if (setDealKindNote(deal, VALUE_NOTE_KIND, profile.value)) dirty = true;
    if (dirty) changed.push(deal.id);
  }
  return changed;
}

async function saveDealFromForm() {
  if (editingId) {
    const existing = deals.find((d) => d.id === editingId);
    if (existing?.stage === "committed") {
      const startDate = parseDateInput(form.elements.implementationStart.value);
      const days = Number(form.elements.implementationDuration.value);
      if (!startDate || !days || days < 1) {
        setModalPanel("deal");
        const missing = !startDate
          ? form.elements.implementationStart
          : form.elements.implementationDuration;
        missing.reportValidity();
        missing.focus();
        return;
      }
    }
  }

  const fileDealId = editingId || draftDealId || crypto.randomUUID();
  collectDealToolRowsFromDom();
  const savedTools = [];
  try {
    for (const row of modalToolRows) {
      const name = toTitleCase(row.name);
      const value = Number(row.value) || 0;
      const supportMonthly = parseSupportMonthly(row.supportMonthly);
      if (!name && !value && !supportMonthly && !row.pendingFile && !row.filePath) continue;
      const uploaded = await ensureContractFileUploaded(fileDealId, {
        pendingFile: row.pendingFile,
        path: row.filePath,
        fileName: row.fileName,
        label: "Document",
      });
      row.pendingFile = null;
      row.filePath = uploaded.path;
      row.fileName = uploaded.fileName;
      savedTools.push({
        name,
        value,
        supportMonthly,
        filePath: uploaded.path,
        fileName: uploaded.fileName,
      });
    }
  } catch (err) {
    console.error(err);
    showSyncStatus(`Could not save document${syncErrorDetail(err)}`, true, true);
    return;
  }

  const toolLabel = savedTools.map((row) => row.name).filter(Boolean).join(" · ");
  const toolValue = savedTools.reduce((sum, row) => sum + (Number(row.value) || 0), 0);
  const toolSupport = savedTools.reduce((sum, row) => sum + (Number(row.supportMonthly) || 0), 0);
  const firstToolFile = savedTools.find((row) => row.filePath || row.fileName);
  syncDealToolsNote(savedTools);
  syncToolFileNote(firstToolFile?.filePath || "", firstToolFile?.fileName || "");

  syncBriefNote();
  syncValueNote();
  syncMilestonesNote();
  const data = {
    company: toTitleCase(form.elements.company.value),
    contact: toTitleCase(form.elements.contact.value),
    phone: form.elements.phone.value.trim(),
    email: form.elements.email.value.trim(),
    industry: toTitleCase(form.elements.industry.value),
    tool: toolLabel,
    value: toolValue,
    supportMonthly: toolSupport,
    owner: toTitleCase(form.elements.owner.value),
    notes: modalNotes
      .map((note) => {
        const files = savedNoteFiles(note).map((file) => ({
          path: String(file.path),
          fileName: String(file.fileName || "file"),
          mime: String(file.mime || ""),
          size: Number(file.size) > 0 ? Number(file.size) : 0,
        }));
        return {
          id: note.id,
          text: (note.text || "").trim(),
          createdAt: note.createdAt,
          updatedAt: noteWasEdited(note) ? note.updatedAt : note.createdAt,
          createdBy: String(note.createdBy || "").trim(),
          updatedBy: noteWasEdited(note)
            ? String(note.updatedBy || stampCurrentUser(note.createdBy)).trim()
            : String(note.createdBy || "").trim(),
          ...(note.kind ? { kind: note.kind } : {}),
          ...(note.stage ? { stage: note.stage } : {}),
          ...(files.length ? { files } : {}),
        };
      })
      .filter((note) => note.text || (note.files && note.files.length)),
    tasks: serializeModalTasks().map((task) => ({
      ...task,
      updatedAt: taskWasEdited(task) ? task.updatedAt : task.createdAt,
      updatedBy: taskWasEdited(task)
        ? String(task.updatedBy || stampCurrentUser(task.createdBy)).trim()
        : String(task.createdBy || "").trim(),
    })),
  };

  let savedDealId = null;
  if (editingId) {
    const deal = deals.find((d) => d.id === editingId);
    Object.assign(deal, data);

    if (deal.stage === "committed" || deal.stage === "paid" || deal.stage === "failed") {
      const startDate = parseDateInput(form.elements.implementationStart.value);
      const days = Number(form.elements.implementationDuration.value);
      const scheduleRequired = deal.stage === "committed";
      if (scheduleRequired && (!startDate || !days || days < 1)) {
        setModalPanel("deal");
        const missing = !startDate
          ? form.elements.implementationStart
          : form.elements.implementationDuration;
        missing.reportValidity();
        missing.focus();
        return;
      }
      if (startDate && days >= 1) {
        deal.committedAt = startDate;
        deal.implementationDays = days;
      }
      deal.contractName = toTitleCase(form.elements.contractName.value);
      try {
        const uploaded = await ensureContractFileUploaded(deal.id, {
          pendingFile: modalContractFile,
          path: modalContractFilePath,
          fileName: modalContractFileName,
        });
        deal.contractFilePath = uploaded.path;
        deal.contractFileName = uploaded.fileName;
      } catch (err) {
        console.error(err);
        showSyncStatus(`Could not save contract file${syncErrorDetail(err)}`, true, true);
        return;
      }
    }
    savedDealId = deal.id;
  } else {
    const createdAt = Date.now();
    const newDeal = {
      id: fileDealId,
      stage: createStage,
      createdAt,
      ...data,
      boardOrder: nextBoardOrder(createStage),
      notes: [
        makeDealCreationNote(createdAt),
        ...(createStage !== "prospects"
          ? [makeStagePlacementNote(createStage, createdAt, data.owner)]
          : []),
        ...(data.notes || []),
      ],
      tasks: data.tasks || [],
    };
    if (createStage === "interested") newDeal.interestedAt = createdAt;
    if (createStage === "committed" || createStage === "paid") newDeal.committedEnteredAt = createdAt;
    deals.push(newDeal);
    savedDealId = newDeal.id;
  }

  const profile = {
    company: data.company,
    contact: data.contact,
    phone: data.phone,
    email: data.email,
    industry: data.industry,
    brief: briefNoteText(data.notes),
    value: valueNoteText(data.notes),
  };
  if (!editingId) {
    const existing = sharedCompanyProfile(profile.company);
    if (existing) {
      if (!profile.contact) profile.contact = existing.contact;
      if (!profile.phone) profile.phone = existing.phone;
      if (!profile.email) profile.email = existing.email;
      if (!profile.industry) profile.industry = existing.industry;
      if (!profile.brief) profile.brief = existing.brief;
      if (!profile.value) profile.value = existing.value;
      if (existing.company) profile.company = existing.company;
    }
  }
  const mirrored = writeSharedCompanyProfile(profile);
  saveDeals([savedDealId, ...mirrored]);

  render();
  closeModal();
}

function revealInvalidDealField() {
  const company = form.elements.company;
  const email = form.elements.email;
  const valueInputs = [...(dealToolRowsEl?.querySelectorAll("[data-tool-value]") || [])];
  valueInputs.forEach((input) => input.setCustomValidity(""));
  const value = valueInputs.find((input) => {
    const amount = parseDealAmount(input.value);
    return !input.value.trim() || !Number.isFinite(amount) || amount < 0;
  });
  const owner = form.elements.owner;

  if (!company.value.trim() || !company.checkValidity()) {
    setModalPanel("details");
    setCompanyDetailTab("details");
    company.reportValidity();
    company.focus();
    return true;
  }
  if (email.value && !email.checkValidity()) {
    setModalPanel("details");
    setCompanyDetailTab("details");
    email.reportValidity();
    email.focus();
    return true;
  }
  if (value) {
    const amount = parseDealAmount(value.value);
    value.setCustomValidity(
      !value.value.trim() || !Number.isFinite(amount) || amount < 0 ? "Enter a valid value" : ""
    );
    setModalPanel("deal");
    value.reportValidity();
    value.focus();
    return true;
  }
  if (!owner.value.trim()) {
    setModalPanel("deal");
    owner.reportValidity();
    owner.focus();
    return true;
  }
  return false;
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (modalReadOnly) return;
  if (revealInvalidDealField()) return;
  if (hasPendingNoteDraft()) {
    openPendingDraftModal("note");
    return;
  }
  if (hasPendingTaskDraft()) {
    openPendingDraftModal("task");
    return;
  }
  saveBtn.disabled = true;
  try {
    await saveDealFromForm();
  } finally {
    saveBtn.disabled = false;
  }
});

form.elements.company.addEventListener("input", () => {
  updateModalTitleTool();
  if (!companyHistoryFields.hidden) renderCompanyHistory();
});

document.querySelectorAll(".modal-tab").forEach((tab) => {
  tab.addEventListener("click", () => setModalPanel(tab.dataset.modalTab));
});
dealMilestonesEl?.querySelectorAll(".deal-milestone").forEach((button) => {
  button.addEventListener("click", () => {
    if (modalReadOnly) return;
    const id = button.dataset.milestone;
    if (!DEAL_MILESTONES.some((milestone) => milestone.id === id)) return;
    modalMilestones[id] = !modalMilestones[id];
    renderDealMilestones();
  });
});

document.querySelectorAll(".detail-tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    setCompanyDetailTab(tab.dataset.detailTab);
    if (tab.dataset.detailTab === "brief" && !modalReadOnly) dealBriefInput.focus();
  });
});
if (activityNotesOnlyInput) {
  activityNotesOnlyInput.checked = activityNotesOnly;
  activityNotesOnlyInput.addEventListener("change", () => {
    activityNotesOnly = activityNotesOnlyInput.checked;
    try {
      localStorage.setItem(ACTIVITY_NOTES_ONLY_KEY, activityNotesOnly ? "1" : "0");
    } catch {
      /* preference is optional */
    }
    renderActivityNotes();
  });
}
if (activityAttachmentsOnlyInput) {
  activityAttachmentsOnlyInput.checked = activityAttachmentsOnly;
  activityAttachmentsOnlyInput.addEventListener("change", () => {
    activityAttachmentsOnly = activityAttachmentsOnlyInput.checked;
    try {
      localStorage.setItem(ACTIVITY_ATTACHMENTS_ONLY_KEY, activityAttachmentsOnly ? "1" : "0");
    } catch {
      /* preference is optional */
    }
    renderActivityNotes();
  });
}

noteAttachBtn?.addEventListener("click", () => {
  if (modalReadOnly || noteFileUploadBusy) return;
  noteFileInput?.click();
});
if (noteWhenHour && !noteWhenHour.options.length) {
  const empty = document.createElement("option");
  empty.value = "";
  empty.textContent = "Hour";
  noteWhenHour.append(empty);
  for (let hour = 0; hour < 24; hour += 1) {
    const option = document.createElement("option");
    option.value = String(hour);
    option.textContent = String(hour).padStart(2, "0");
    noteWhenHour.append(option);
  }
}
noteWhenBtn?.addEventListener("click", (event) => {
  event.stopPropagation();
  if (modalReadOnly || noteFileUploadBusy) return;
  toggleNoteWhenPopover();
});
noteWhenPopover?.addEventListener("click", (event) => event.stopPropagation());
noteWhenDate?.addEventListener("change", onNoteWhenChange);
noteWhenHour?.addEventListener("change", onNoteWhenChange);
noteWhenClearBtn?.addEventListener("click", () => {
  clearNoteWhen();
});
document.addEventListener("click", () => {
  if (noteWhenPopover && !noteWhenPopover.hidden) closeNoteWhenPopover();
});
document.querySelector("#modalOverlay .modal")?.addEventListener("scroll", () => {
  closeNoteWhenPopover();
});
activityNotesEl?.addEventListener("scroll", () => {
  closeNoteWhenPopover();
});
noteFileInput?.addEventListener("change", () => {
  const files = noteFileInput.files;
  if (files?.length) acceptNoteFiles(files);
  noteFileInput.value = "";
});

document.getElementById("addNoteBtn").addEventListener("click", () => {
  addActivityNote();
});
document.getElementById("addTaskBtn").addEventListener("click", addDealTask);
newTaskNameInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    addDealTask();
  }
});
if (newTaskDueInput) {
  newTaskDueInput.addEventListener("change", () => {
    // Dismiss the native date picker as soon as a date is chosen.
    newTaskDueInput.blur();
  });
}
if (newTaskTimeInput) {
  newTaskTimeInput.addEventListener("blur", () => {
    commitTaskTimeInput(newTaskTimeInput, { previous: "" });
  });
  newTaskTimeInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      commitTaskTimeInput(newTaskTimeInput, { previous: "" });
      addDealTask();
    }
  });
}
if (tasksShowCompletedBtn) {
  tasksShowCompletedBtn.addEventListener("click", () => {
    showCompletedTasks = !showCompletedTasks;
    if (activeTab === "tasks") renderTasksView();
  });
}
mountComposerTaskTypePicker();
renderTaskTypeFilter();
if (tasksClearFiltersBtn) {
  tasksClearFiltersBtn.addEventListener("click", clearFilters);
}

document.querySelectorAll(".tasks-view-btn").forEach((btn) => {
  btn.addEventListener("click", () => setTasksViewMode(btn.dataset.tasksView));
});

if (tasksPipelinePeriodLength) {
  tasksPipelinePeriodLength.addEventListener("change", () => {
    tasksPipelineState.periodMonths = Number(tasksPipelinePeriodLength.value) || 1;
    tasksViewportStartMs = null;
    if (activeTab === "tasks") renderTasksView();
  });
}
if (tasksPipelineLayout) {
  tasksPipelineLayout.addEventListener(
    "scroll",
    () => {
      hideTasksPipelineTooltip();
      rememberTasksPipelineScroll();
    },
    { passive: true }
  );
  tasksPipelineLayout.addEventListener(
    "wheel",
    (e) => {
      hideTasksPipelineTooltip();
      const canScrollX = tasksPipelineLayout.scrollWidth > tasksPipelineLayout.clientWidth + 1;
      const canScrollY = tasksPipelineLayout.scrollHeight > tasksPipelineLayout.clientHeight + 1;
      if (!canScrollX) return;
      // Bars sit in an overflow:hidden row, which swallows a sideways wheel.
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        e.preventDefault();
        tasksPipelineLayout.scrollLeft += e.deltaX;
        return;
      }
      if (canScrollY && !e.shiftKey) return;
      e.preventDefault();
      tasksPipelineLayout.scrollLeft += e.deltaY;
    },
    { passive: false }
  );
}

deleteBtn.addEventListener("click", openDismissModal);

document.getElementById("dismissConfirmBtn").addEventListener("click", dismissDeal);
document.getElementById("dismissCancelBtn").addEventListener("click", closeDismissModal);
document.getElementById("dismissCloseBtn").addEventListener("click", closeDismissModal);
document.getElementById("deleteForeverBtn").addEventListener("click", permanentlyDeleteDeal);
dismissOverlay.addEventListener("click", (e) => {
  if (e.target === dismissOverlay) closeDismissModal();
});

document.getElementById("needsTouchOkBtn").addEventListener("click", closeNeedsTouchModal);
document.getElementById("needsTouchCloseBtn").addEventListener("click", closeNeedsTouchModal);
needsTouchOverlay.addEventListener("click", (e) => {
  if (e.target === needsTouchOverlay) closeNeedsTouchModal();
});

leaveCommitConfirmBtn.addEventListener("click", confirmLeaveCommit);
document.getElementById("leaveCommitCancelBtn").addEventListener("click", closeLeaveCommitModal);
document.getElementById("leaveCommitCloseBtn").addEventListener("click", closeLeaveCommitModal);
leaveCommitOverlay.addEventListener("click", (e) => {
  if (e.target === leaveCommitOverlay) closeLeaveCommitModal();
});

pauseConfirmBtn.addEventListener("click", confirmPauseAction);
document.getElementById("pauseCancelBtn").addEventListener("click", closePauseModal);
document.getElementById("pauseCloseBtn").addEventListener("click", closePauseModal);
pauseOverlay.addEventListener("click", (e) => {
  if (e.target === pauseOverlay) closePauseModal();
});

document.getElementById("deleteTaskConfirmBtn").addEventListener("click", confirmDeleteTask);
document.getElementById("deleteTaskCancelBtn").addEventListener("click", closeDeleteTaskModal);
document.getElementById("deleteTaskCloseBtn").addEventListener("click", closeDeleteTaskModal);
deleteTaskOverlay?.addEventListener("click", (e) => {
  if (e.target === deleteTaskOverlay) closeDeleteTaskModal();
});

document.getElementById("deleteNoteConfirmBtn").addEventListener("click", confirmDeleteNote);
document.getElementById("deleteNoteCancelBtn").addEventListener("click", closeDeleteNoteModal);
document.getElementById("deleteNoteCloseBtn").addEventListener("click", closeDeleteNoteModal);
deleteNoteOverlay?.addEventListener("click", (e) => {
  if (e.target === deleteNoteOverlay) closeDeleteNoteModal();
});

document.getElementById("pendingDraftConfirmBtn").addEventListener("click", confirmPendingDraft);
document.getElementById("pendingDraftCancelBtn").addEventListener("click", closePendingDraftModal);
document.getElementById("pendingDraftCloseBtn").addEventListener("click", closePendingDraftModal);
pendingDraftOverlay.addEventListener("click", (e) => {
  if (e.target === pendingDraftOverlay) closePendingDraftModal();
});

document.getElementById("newDealBtn").addEventListener("click", () => openModal());
document.getElementById("modalCloseBtn").addEventListener("click", closeModal);
document.getElementById("cancelBtn").addEventListener("click", closeModal);
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  if (noteWhenPopover && !noteWhenPopover.hidden) {
    closeNoteWhenPopover();
    return;
  }
  if (!knowledgeDeleteOverlay.hidden) closeKnowledgeDeleteModal();
  else if (deleteTaskOverlay && !deleteTaskOverlay.hidden) closeDeleteTaskModal();
  else if (deleteNoteOverlay && !deleteNoteOverlay.hidden) closeDeleteNoteModal();
  else if (!pendingDraftOverlay.hidden) closePendingDraftModal();
  else if (needsTouchOverlay && !needsTouchOverlay.hidden) closeNeedsTouchModal();
  else if (leaveCommitOverlay && !leaveCommitOverlay.hidden) closeLeaveCommitModal();
  else if (!pauseOverlay.hidden) closePauseModal();
  else if (!dismissOverlay.hidden) closeDismissModal();
  else if (!commitOverlay.hidden) closeCommitModal();
  else if (!overlay.hidden) closeModal();
  else if (!importOverlay.hidden) closeImportModal();
});

/* -------------------- Import prospects (Excel / CSV) ------------------- */

const SHEETJS_SRC = "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js";
const IMPORT_MAX_ROWS = 300;
const IMPORT_MAX_FILE_BYTES = 5 * 1024 * 1024;
const IMPORT_CHUNK_SIZE = 25;

const IMPORT_COLUMNS = [
  {
    key: "company",
    label: "Company name",
    aliases: ["company", "account", "organisation", "organization", "business", "firm", "prospect", "ettevote", "nimi"],
  },
  {
    key: "contact",
    label: "Contact name",
    aliases: ["contact", "contact person", "person", "kontakt", "kontaktisik"],
  },
  {
    key: "phone",
    label: "Phone",
    aliases: ["phone number", "telephone", "tel", "mobile", "telefon"],
  },
  {
    key: "email",
    label: "Email",
    aliases: ["e mail", "email address", "mail", "e post"],
  },
  {
    key: "industry",
    label: "Industry",
    aliases: ["sector", "vertical", "valdkond", "tegevusala"],
  },
  {
    key: "tool",
    label: "Tool",
    aliases: ["product", "service", "toode", "teenus"],
  },
  {
    key: "owner",
    label: "Owner",
    aliases: ["deal owner", "sales owner", "sales rep", "responsible", "assignee", "omanik", "vastutaja"],
  },
  {
    key: "brief",
    label: "Brief",
    aliases: ["note", "notes", "description", "comment", "comments", "summary", "background", "kirjeldus", "markus"],
  },
  {
    key: "value",
    label: "Sales value",
    aliases: ["value", "deal value", "amount", "revenue", "vaartus", "summa"],
  },
];

/** Legal-form words ignored when deciding whether two company names are the same. */
const COMPANY_SUFFIX_WORDS = new Set([
  "ou", "as", "uab", "sia", "ab", "oy", "oyj", "aps", "asa", "ehf",
  "ltd", "limited", "llc", "llp", "lp", "inc", "incorporated", "corp", "corporation",
  "company", "co", "plc",
  "gmbh", "mbh", "ag", "kg", "kgaa", "ug", "se", "gbr", "ohg",
  "bv", "nv", "cv", "vof", "sa", "sas", "sarl", "srl", "spa", "sl", "slu",
  "kft", "zoo", "sp", "doo", "ead", "ood", "eood", "tov",
]);

const importOverlay = document.getElementById("importOverlay");
const importLocalWarning = document.getElementById("importLocalWarning");
const importDropZone = document.getElementById("importDropZone");
const importFileInput = document.getElementById("importFileInput");
const importFileError = document.getElementById("importFileError");
const importFileNameEl = document.getElementById("importFileName");
const importSummaryEl = document.getElementById("importSummary");
const importPreviewBody = document.getElementById("importPreviewBody");
const importSelectAll = document.getElementById("importSelectAll");
const importConfirmBtn = document.getElementById("importConfirmBtn");
const importProgressEl = document.getElementById("importProgress");
const importProgressBar = document.getElementById("importProgressBar");
const importProgressLabel = document.getElementById("importProgressLabel");
const importResultEl = document.getElementById("importResult");
const importUndoBtn = document.getElementById("importUndoBtn");
const importSteps = {
  file: document.getElementById("importStepFile"),
  preview: document.getElementById("importStepPreview"),
  result: document.getElementById("importStepResult"),
};

let importRows = [];
let importTruncated = false;
let importBusy = false;
let lastImport = null; // { ids: string[], count: number }
let sheetJsPromise = null;

function normalizeHeaderKey(raw) {
  return String(raw ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const IMPORT_HEADER_LOOKUP = new Map();
for (const column of IMPORT_COLUMNS) {
  IMPORT_HEADER_LOOKUP.set(normalizeHeaderKey(column.label), column.key);
  for (const alias of column.aliases) {
    IMPORT_HEADER_LOOKUP.set(normalizeHeaderKey(alias), column.key);
  }
}

/** "Acme Holding OÜ" and "acme holding" collapse to the same key. */
function normalizeCompanyKey(name) {
  const words = String(name || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean);
  while (words.length > 1 && COMPANY_SUFFIX_WORDS.has(words[words.length - 1])) {
    words.pop();
  }
  return words.join(" ");
}

/** Reuse the spelling already on the board so the Owner filter doesn't fragment. */
function resolveImportOwner(raw) {
  const value = String(raw || "").trim();
  if (!value) return getCurrentUserName();
  const target = value.toLowerCase();
  for (const deal of deals) {
    const existing = (deal.owner || "").trim();
    if (existing && existing.toLowerCase() === target) return existing;
  }
  return value;
}

function parseImportValue(raw) {
  const text = String(raw ?? "").trim();
  if (!text) return null;
  let cleaned = text.replace(/[^0-9.,-]/g, "");
  if (!cleaned) return null;

  const lastComma = cleaned.lastIndexOf(",");
  const lastDot = cleaned.lastIndexOf(".");
  if (lastComma > -1 && lastDot > -1) {
    // Rightmost separator is the decimal point; the other one groups thousands.
    const decimal = lastComma > lastDot ? "," : ".";
    const grouping = decimal === "," ? "." : ",";
    cleaned = cleaned.split(grouping).join("").replace(decimal, ".");
  } else if (lastComma > -1) {
    const decimals = cleaned.length - lastComma - 1;
    cleaned = decimals === 3 ? cleaned.split(",").join("") : cleaned.replace(",", ".");
  }

  const number = Number(cleaned);
  return Number.isFinite(number) && number >= 0 ? number : null;
}

function looksLikeEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);
}

function countDigits(value) {
  return (String(value).match(/\d/g) || []).length;
}

function loadSheetJs() {
  if (window.XLSX) return Promise.resolve(window.XLSX);
  if (!sheetJsPromise) {
    sheetJsPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = SHEETJS_SRC;
      script.async = true;
      script.onload = () =>
        window.XLSX ? resolve(window.XLSX) : reject(new Error("Spreadsheet reader did not load"));
      script.onerror = () => reject(new Error("Spreadsheet reader could not be downloaded"));
      document.head.appendChild(script);
    }).catch((err) => {
      sheetJsPromise = null;
      throw err;
    });
  }
  return sheetJsPromise;
}

function detectCsvDelimiter(line) {
  const counts = [",", ";", "\t"].map((sep) => {
    let count = 0;
    let quoted = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') quoted = !quoted;
      else if (ch === sep && !quoted) count++;
    }
    return { sep, count };
  });
  counts.sort((a, b) => b.count - a.count);
  return counts[0].count ? counts[0].sep : ",";
}

function parseCsvText(text) {
  const clean = text.replace(/^\uFEFF/, "");
  const firstBreak = clean.search(/\r?\n/);
  const delimiter = detectCsvDelimiter(firstBreak < 0 ? clean : clean.slice(0, firstBreak));

  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (quoted) {
      if (ch !== '"') field += ch;
      else if (clean[i + 1] === '"') {
        field += '"';
        i++;
      } else quoted = false;
      continue;
    }
    if (ch === '"') quoted = true;
    else if (ch === delimiter) {
      row.push(field);
      field = "";
    } else if (ch === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (ch !== "\r") field += ch;
  }
  row.push(field);
  rows.push(row);
  return rows;
}

async function readSheetRows(file) {
  const isCsv = /\.csv$/i.test(file.name || "") || file.type === "text/csv";
  let XLSX = null;
  try {
    XLSX = await loadSheetJs();
  } catch (err) {
    console.warn("SheetJS unavailable:", err);
    if (!isCsv) {
      throw new Error(
        "Could not load the spreadsheet reader. Check your connection, or save the file as .csv and try again."
      );
    }
  }

  if (!XLSX) return parseCsvText(await file.text());

  const book = XLSX.read(await file.arrayBuffer(), { type: "array", cellDates: true });
  const sheetName = book.SheetNames?.[0];
  const sheet = sheetName ? book.Sheets[sheetName] : null;
  if (!sheet) throw new Error("That file has no sheets to read.");
  // raw:false keeps phone numbers, leading zeros and dates as the text you see in Excel.
  // blankrows:true keeps row numbers aligned with the spreadsheet.
  return XLSX.utils.sheet_to_json(sheet, { header: 1, blankrows: true, defval: "", raw: false });
}

function importCellText(value) {
  if (value == null) return "";
  if (value instanceof Date) return toDateInputValue(value.getTime());
  return String(value).replace(/\s+/g, " ").trim();
}

function buildImportRows(rawRows) {
  const table = (rawRows || []).map((row) => (Array.isArray(row) ? row.map(importCellText) : []));
  const headerIndex = table.findIndex((row) => row.some((cell) => cell));
  if (headerIndex < 0) throw new Error("That file looks empty.");

  const mapping = new Map();
  const mapped = new Set();
  table[headerIndex].forEach((cell, index) => {
    const key = IMPORT_HEADER_LOOKUP.get(normalizeHeaderKey(cell));
    if (key && !mapped.has(key)) {
      mapping.set(index, key);
      mapped.add(key);
    }
  });

  if (!mapped.has("company")) {
    throw new Error(
      "No “Company name” column in the first row. Rename that column, or download the template."
    );
  }

  const rows = [];
  let truncated = false;
  for (let i = headerIndex + 1; i < table.length; i++) {
    const cells = table[i];
    if (!cells.some((cell) => cell)) continue;
    if (rows.length >= IMPORT_MAX_ROWS) {
      truncated = true;
      break;
    }
    const values = {};
    for (const [index, key] of mapping) values[key] = cells[index] || "";
    rows.push({
      rowNumber: i + 1,
      values,
      value: parseImportValue(values.value),
      errors: [],
      warnings: [],
      duplicate: null,
      status: "new",
      include: true,
    });
  }

  return { rows, truncated };
}

function classifyImportRows(rows) {
  const existing = new Map();
  for (const deal of deals) {
    const key = normalizeCompanyKey(deal.company);
    if (!key) continue;
    const entry = existing.get(key) || { active: null, dismissed: null };
    if (deal.stage === "dismissed") entry.dismissed = entry.dismissed || deal;
    else entry.active = entry.active || deal;
    existing.set(key, entry);
  }

  const seenInFile = new Map();
  for (const row of rows) {
    row.errors = [];
    row.warnings = [];
    row.duplicate = null;

    if (!row.values.company) row.errors.push("Missing company name");
    if (row.values.email && !looksLikeEmail(row.values.email)) {
      row.warnings.push("Email looks invalid");
    }
    if (row.values.phone && countDigits(row.values.phone) < 6) {
      row.warnings.push("Phone looks incomplete");
    }
    if (row.values.value && row.value == null) {
      row.warnings.push("Unreadable value — using €10,000");
    }

    const key = normalizeCompanyKey(row.values.company);
    if (key) {
      const earlierRow = seenInFile.get(key);
      if (earlierRow) {
        row.duplicate = { kind: "file", row: earlierRow };
      } else {
        const entry = existing.get(key);
        if (entry?.active) row.duplicate = { kind: "board", deal: entry.active };
        else if (entry?.dismissed) row.duplicate = { kind: "history", deal: entry.dismissed };
        seenInFile.set(key, row.rowNumber);
      }
    }

    row.status = row.errors.length ? "error" : row.duplicate ? "duplicate" : "new";
    row.include = row.status === "new";
  }
  return rows;
}

function importStatusLabel(row) {
  if (row.status === "error") return "Error";
  if (row.status === "duplicate") return "Duplicate";
  return row.warnings.length ? "Check" : "New";
}

function importStatusDetail(row) {
  if (row.errors.length) return row.errors.join(" · ");
  const parts = [];
  if (row.duplicate?.kind === "file") {
    parts.push(`Same company as row ${row.duplicate.row}`);
  } else if (row.duplicate?.kind === "board") {
    const deal = row.duplicate.deal;
    const stage = STAGES.find((s) => s.id === deal.stage)?.label || deal.stage;
    parts.push(deal.owner ? `Already on the board — ${stage} · ${deal.owner}` : `Already on the board — ${stage}`);
  } else if (row.duplicate?.kind === "history") {
    parts.push("Dismissed earlier — see History");
  }
  parts.push(...row.warnings);
  return parts.join(" · ");
}

function setImportStep(step) {
  for (const [name, el] of Object.entries(importSteps)) {
    if (el) el.hidden = name !== step;
  }
}

function showImportError(message) {
  importFileError.textContent = message || "";
  importFileError.hidden = !message;
}

function importSelectableRows() {
  return importRows.filter((row) => row.status !== "error");
}

function renderImportSummary() {
  const counts = { new: 0, duplicate: 0, error: 0 };
  for (const row of importRows) counts[row.status]++;

  importSummaryEl.innerHTML = "";
  const chips = [
    { cls: "is-new", label: `${counts.new} new`, show: true },
    { cls: "is-duplicate", label: `${counts.duplicate} duplicate${counts.duplicate === 1 ? "" : "s"}`, show: counts.duplicate > 0 },
    { cls: "is-error", label: `${counts.error} error${counts.error === 1 ? "" : "s"}`, show: counts.error > 0 },
  ];
  for (const chip of chips) {
    if (!chip.show) continue;
    const el = document.createElement("span");
    el.className = `import-chip ${chip.cls}`;
    el.textContent = chip.label;
    importSummaryEl.appendChild(el);
  }

  const hints = [];
  if (counts.duplicate) hints.push("Duplicates are unticked — tick one to import it anyway.");
  if (counts.error) hints.push("Rows without a company name cannot be imported.");
  if (importTruncated) hints.push(`Only the first ${IMPORT_MAX_ROWS} rows were read.`);
  if (hints.length) {
    const hint = document.createElement("span");
    hint.className = "import-summary-hint";
    hint.textContent = hints.join(" ");
    importSummaryEl.appendChild(hint);
  }
}

function updateImportConfirmState() {
  const selected = importRows.filter((row) => row.include && row.status !== "error");
  importConfirmBtn.textContent = selected.length
    ? `Import ${selected.length} prospect${selected.length === 1 ? "" : "s"}`
    : "Import";
  importConfirmBtn.disabled = importBusy || !selected.length;

  const selectable = importSelectableRows();
  const checked = selectable.filter((row) => row.include).length;
  importSelectAll.disabled = importBusy || !selectable.length;
  importSelectAll.checked = Boolean(selectable.length) && checked === selectable.length;
  importSelectAll.indeterminate = checked > 0 && checked < selectable.length;
}

function renderImportPreview() {
  importPreviewBody.innerHTML = "";

  for (const row of importRows) {
    const tr = document.createElement("tr");
    tr.className = `import-row is-${row.status}`;

    const checkCell = document.createElement("td");
    checkCell.className = "import-col-check";
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = row.include && row.status !== "error";
    checkbox.disabled = row.status === "error";
    checkbox.setAttribute("aria-label", `Import row ${row.rowNumber}`);
    checkbox.addEventListener("change", () => {
      row.include = checkbox.checked;
      tr.classList.toggle("is-excluded", !checkbox.checked);
      updateImportConfirmState();
    });
    checkCell.appendChild(checkbox);
    tr.classList.toggle("is-excluded", !checkbox.checked);

    const rowCell = document.createElement("td");
    rowCell.className = "import-col-row";
    rowCell.textContent = row.rowNumber;

    const companyCell = document.createElement("td");
    const companyName = document.createElement("span");
    companyName.className = "import-company";
    companyName.textContent = row.values.company || "—";
    companyCell.appendChild(companyName);
    const meta = [row.values.email, row.values.phone, row.values.industry, row.values.tool]
      .filter(Boolean)
      .join(" · ");
    if (meta) {
      const metaEl = document.createElement("span");
      metaEl.className = "import-cell-meta";
      metaEl.textContent = meta;
      companyCell.appendChild(metaEl);
    }

    const contactCell = document.createElement("td");
    contactCell.textContent = row.values.contact || "—";

    const ownerCell = document.createElement("td");
    ownerCell.textContent = resolveImportOwner(row.values.owner) || "—";

    const briefCell = document.createElement("td");
    briefCell.className = "import-col-brief";
    if (row.values.brief) {
      briefCell.textContent = row.values.brief;
      briefCell.title = row.values.brief;
    } else {
      briefCell.textContent = "—";
    }

    const statusCell = document.createElement("td");
    const badge = document.createElement("span");
    badge.className = `import-badge is-${row.status}`;
    badge.textContent = importStatusLabel(row);
    statusCell.appendChild(badge);
    const detail = importStatusDetail(row);
    if (detail) {
      const detailEl = document.createElement("span");
      detailEl.className = "import-cell-meta";
      detailEl.textContent = detail;
      statusCell.appendChild(detailEl);
    }

    tr.append(checkCell, rowCell, companyCell, contactCell, ownerCell, briefCell, statusCell);
    importPreviewBody.appendChild(tr);
  }

  renderImportSummary();
  updateImportConfirmState();
}

function setImportProgress(done, total) {
  importProgressEl.hidden = false;
  const percent = total ? Math.round((done / total) * 100) : 0;
  importProgressBar.style.width = `${percent}%`;
  importProgressLabel.textContent = `Uploaded ${done} of ${total}`;
}

function setImportBusy(busy) {
  importBusy = busy;
  for (const id of ["importBackBtn", "importPreviewCancelBtn", "importCloseBtn", "importDoneBtn"]) {
    const btn = document.getElementById(id);
    if (btn) btn.disabled = busy;
  }
  importUndoBtn.disabled = busy;
  importDropZone.classList.toggle("is-busy", busy);
  updateImportConfirmState();
}

async function runImport() {
  if (importBusy) return;
  const rows = importRows.filter((row) => row.include && row.status !== "error");
  if (!rows.length) return;

  setImportBusy(true);
  importConfirmBtn.textContent = "Importing…";

  const baseOrder = nextBoardOrder("prospects");
  const created = rows.map((row, index) => {
    const createdAt = Date.now();
    const notes = [makeDealCreationNote(createdAt)];
    if (row.values.brief) {
      // +1ms so migrateDeals doesn't mistake the brief for the creation note.
      notes.push({
        id: crypto.randomUUID(),
        text: row.values.brief,
        createdAt: createdAt + 1,
        updatedAt: createdAt + 1,
        createdBy: stampCurrentUser(row.values.owner),
        updatedBy: stampCurrentUser(row.values.owner),
      });
    }
    return {
      id: crypto.randomUUID(),
      company: row.values.company,
      contact: row.values.contact || "",
      phone: row.values.phone || "",
      email: row.values.email || "",
      industry: row.values.industry || "",
      tool: row.values.tool || "",
      value: row.value != null ? row.value : DEFAULT_VALUE,
      owner: resolveImportOwner(row.values.owner),
      stage: "prospects",
      createdAt,
      boardOrder: baseOrder + index,
      notes,
      tasks: [],
    };
  });

  deals.push(...created);
  render();

  const ids = created.map((deal) => deal.id);
  const api = window.MHN_DB;
  let uploaded = 0;
  let syncError = null;

  if (api?.upsertDealsAsync) {
    setImportProgress(0, created.length);
    for (let i = 0; i < created.length; i += IMPORT_CHUNK_SIZE) {
      const chunk = created.slice(i, i + IMPORT_CHUNK_SIZE);
      // Cloud rows are written one by one; keep realtime echoes from rebuilding mid-upload.
      suppressRemoteRefreshUntil = Date.now() + 5000;
      try {
        applySaveResult(await api.upsertDealsAsync(chunk, deals));
      } catch (err) {
        console.error(err);
        syncError = err;
        break;
      }
      uploaded += chunk.length;
      setImportProgress(uploaded, created.length);
    }
  } else {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(deals));
  }

  suppressRemoteRefreshUntil = Date.now() + 1500;
  lastImport = { ids, count: created.length };
  setImportBusy(false);
  importProgressEl.hidden = true;
  render();

  const skipped = importRows.length - created.length;
  showImportResult({ created: created.length, skipped, syncError, uploaded });
}

function showImportResult({ created, skipped, syncError, uploaded }) {
  importResultEl.innerHTML = "";

  const headline = document.createElement("p");
  headline.className = "import-result-headline";
  headline.textContent = `${created} prospect${created === 1 ? "" : "s"} added to Prospects.`;
  importResultEl.appendChild(headline);

  const lines = [];
  if (skipped > 0) {
    lines.push(`${skipped} row${skipped === 1 ? "" : "s"} skipped (duplicates or errors).`);
  }
  const api = window.MHN_DB;
  if (syncError) {
    lines.push(
      `${created - uploaded} card${created - uploaded === 1 ? "" : "s"} could not be uploaded — ` +
        "they are saved locally and will sync when the cloud reconnects."
    );
  } else if (api?.isRemote && api.cloudWriteAllowedByOrigin === false) {
    lines.push("Local / preview mode — the cards were not uploaded to the cloud.");
  } else if (api?.isRemote) {
    lines.push("All cards synced to the cloud.");
  }

  for (const text of lines) {
    const p = document.createElement("p");
    p.className = "import-result-line";
    p.textContent = text;
    importResultEl.appendChild(p);
  }

  importUndoBtn.hidden = !lastImport;
  importUndoBtn.textContent = "Undo this import";
  setImportStep("result");
}

async function undoLastImport() {
  if (!lastImport || importBusy) return;
  const { ids, count } = lastImport;

  setImportBusy(true);
  importUndoBtn.textContent = "Undoing…";

  const removing = new Set(ids);
  deals = deals.filter((deal) => !removing.has(deal.id));
  render();

  const api = window.MHN_DB;
  let failed = 0;
  if (api?.deleteDealAsync) {
    for (const id of ids) {
      suppressRemoteRefreshUntil = Date.now() + 5000;
      try {
        await api.deleteDealAsync(id, deals);
      } catch (err) {
        console.error(err);
        failed++;
      }
    }
  } else {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(deals));
  }

  suppressRemoteRefreshUntil = Date.now() + 1500;
  lastImport = null;
  setImportBusy(false);
  render();
  closeImportModal({ force: true });
  showSyncStatus(
    failed
      ? `Import undone locally — ${failed} card${failed === 1 ? "" : "s"} still pending removal in the cloud.`
      : `Import undone — ${count} card${count === 1 ? "" : "s"} removed.`,
    Boolean(failed),
    Boolean(failed)
  );
}

function csvCell(value) {
  const text = String(value ?? "");
  return /[",;\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function downloadBlob(filename, blob) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

async function downloadImportTemplate() {
  const headers = IMPORT_COLUMNS.map((column) => column.label);
  const example = [
    "Acme GmbH",
    "Jane Doe",
    "+49 170 000 0000",
    "jane@acme.com",
    "Manufacturing",
    "Obsidian",
    getCurrentUserName(),
    "Met at the trade fair — wants a demo after summer.",
    String(DEFAULT_VALUE),
  ];

  try {
    const XLSX = await loadSheetJs();
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([headers, example]), "Prospects");
    const buffer = XLSX.write(book, { type: "array", bookType: "xlsx" });
    downloadBlob(
      "mhn-prospects-template.xlsx",
      new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      })
    );
    return;
  } catch (err) {
    console.warn("Falling back to a CSV template:", err);
  }

  const csv = [headers, example].map((row) => row.map(csvCell).join(",")).join("\r\n");
  downloadBlob(
    "mhn-prospects-template.csv",
    new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" })
  );
}

async function handleImportFile(file) {
  if (!file || importBusy) return;
  showImportError("");

  if (!/\.(xlsx|xlsm|xls|csv)$/i.test(file.name || "")) {
    showImportError("Unsupported file type. Use .xlsx, .xls or .csv.");
    return;
  }
  if (file.size > IMPORT_MAX_FILE_BYTES) {
    showImportError("That file is over 5 MB. Split it into smaller batches.");
    return;
  }

  importDropZone.classList.add("is-busy");
  try {
    const { rows, truncated } = buildImportRows(await readSheetRows(file));
    if (!rows.length) {
      showImportError("No data rows found under the header row.");
      return;
    }
    importRows = classifyImportRows(rows);
    importTruncated = truncated;
    importFileNameEl.textContent = file.name;
    renderImportPreview();
    setImportStep("preview");
  } catch (err) {
    console.error(err);
    showImportError(err?.message || "Could not read that file.");
  } finally {
    importDropZone.classList.remove("is-busy");
    importFileInput.value = "";
  }
}

function resetImportState() {
  importRows = [];
  importTruncated = false;
  lastImport = null;
  importFileInput.value = "";
  importPreviewBody.innerHTML = "";
  importProgressEl.hidden = true;
  importProgressBar.style.width = "0%";
  showImportError("");
  setImportBusy(false);
}

function openImportModal() {
  resetImportState();
  const api = window.MHN_DB;
  importLocalWarning.hidden = !(api?.isRemote && api.cloudWriteAllowedByOrigin === false);
  setImportStep("file");
  importOverlay.hidden = false;
  importDropZone.focus();
}

function closeImportModal({ force = false } = {}) {
  if (importBusy && !force) return;
  importOverlay.hidden = true;
  resetImportState();
  setImportStep("file");
}

document.getElementById("importDealsBtn").addEventListener("click", openImportModal);
document.getElementById("importCloseBtn").addEventListener("click", () => closeImportModal());
document.getElementById("importCancelBtn").addEventListener("click", () => closeImportModal());
document.getElementById("importPreviewCancelBtn").addEventListener("click", () => closeImportModal());
document.getElementById("importDoneBtn").addEventListener("click", () => closeImportModal());
document.getElementById("importTemplateBtn").addEventListener("click", downloadImportTemplate);
document.getElementById("importBackBtn").addEventListener("click", () => {
  if (importBusy) return;
  resetImportState();
  setImportStep("file");
});
importConfirmBtn.addEventListener("click", runImport);
importUndoBtn.addEventListener("click", undoLastImport);

importOverlay.addEventListener("click", (e) => {
  if (e.target === importOverlay) closeImportModal();
});

importSelectAll.addEventListener("change", () => {
  const checked = importSelectAll.checked;
  for (const row of importSelectableRows()) row.include = checked;
  renderImportPreview();
});

importDropZone.addEventListener("click", () => importFileInput.click());
importDropZone.addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    importFileInput.click();
  }
});
importFileInput.addEventListener("change", () => {
  const file = importFileInput.files?.[0];
  if (file) handleImportFile(file);
});

for (const type of ["dragenter", "dragover"]) {
  importDropZone.addEventListener(type, (e) => {
    e.preventDefault();
    importDropZone.classList.add("is-dragover");
  });
}
for (const type of ["dragleave", "dragend"]) {
  importDropZone.addEventListener(type, () => importDropZone.classList.remove("is-dragover"));
}
importDropZone.addEventListener("drop", (e) => {
  e.preventDefault();
  importDropZone.classList.remove("is-dragover");
  const file = e.dataTransfer?.files?.[0];
  if (file) handleImportFile(file);
});

/* ---------------------------- Knowledge ------------------------- */

const KNOWLEDGE_COLUMNS = [
  { key: "web", label: "Web", placeholder: "website" },
  { key: "founded", label: "Founded", placeholder: "year" },
  { key: "size", label: "Size", placeholder: "headcount" },
  { key: "revenue", label: "Revenue", placeholder: "revenue" },
  { key: "valuation", label: "Valuation", placeholder: "valuation" },
  { key: "origin", label: "Origin", placeholder: "city or country" },
  { key: "market", label: "Market", placeholder: "market" },
  { key: "owners", label: "Owners", placeholder: "owners" },
];

const knowledgeBody = document.getElementById("knowledgeBody");
const knowledgeSearchInput = document.getElementById("knowledgeSearchInput");
const knowledgeSearchBubble = document.getElementById("knowledgeSearchBubble");
const knowledgeSearchClearBtn = document.getElementById("knowledgeSearchClearBtn");
const knowledgeAddBtn = document.getElementById("knowledgeAddBtn");

let knowledgeEntries = [];
let knowledgeSearchQuery = "";
const knowledgeExpanded = new Set();
const knowledgeDirty = new Set();
let knowledgeRenderKey = "";
let knowledgeSaveTimer = 0;
let knowledgeSaveInFlight = false;
let knowledgeRefreshQueued = false;
let knowledgeSaveChain = Promise.resolve();
let knowledgeWebEditingId = "";
let knowledgeWebFocus = false;
let knowledgeOwnerEditor = null;
let knowledgeOwnerFocus = false;

function knowledgeLinkUrl(value) {
  const raw = String(value || "").trim();
  if (!raw || /\s/.test(raw)) return "";
  const withProtocol = /^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`;
  let url;
  try {
    url = new URL(withProtocol);
  } catch {
    return "";
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return "";
  const host = url.hostname;
  if (!host || host.includes("%") || (!host.includes(".") && host !== "localhost")) return "";
  return url.href;
}

function knowledgeOwnerList(value) {
  const parse = window.MHN_DB?.parseKnowledgeOwners;
  const list = typeof parse === "function" ? parse(value) : [];
  return list.map((owner) => ({ name: owner.name, url: owner.url }));
}

function knowledgeOwnerSearchText(value) {
  return knowledgeOwnerList(value)
    .map((owner) => `${owner.name} ${owner.url}`)
    .join("\n");
}

function knowledgeIcon(path, className) {
  const svg = createSvgEl("svg", {
    class: className,
    viewBox: "0 0 16 16",
    fill: "none",
    "aria-hidden": "true",
  });
  svg.appendChild(
    createSvgEl("path", {
      d: path,
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.6",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
    })
  );
  return svg;
}

function knowledgeViewKey() {
  return JSON.stringify({
    q: knowledgeSearchQuery,
    open: [...knowledgeExpanded].sort(),
    webEdit: knowledgeWebEditingId,
    ownerEdit: knowledgeOwnerEditor,
    rows: knowledgeEntries.map((row) => [
      row.id,
      row.web,
      row.founded,
      row.size,
      row.valuation,
      row.revenue,
      row.origin,
      row.market,
      row.owners,
      row.notes,
    ]),
  });
}

function knowledgeSearchWords(query) {
  return String(query || "")
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
}

function knowledgeRowMatches(row, query) {
  const words = knowledgeSearchWords(query);
  if (!words.length) return true;
  const haystack = [
    row.web,
    row.founded,
    row.size,
    row.valuation,
    row.revenue,
    row.origin,
    row.market,
    knowledgeOwnerSearchText(row.owners),
    row.notes,
  ]
    .join("\n")
    .toLowerCase();
  return words.every((word) => haystack.includes(word));
}

function enqueueKnowledgeWork(work) {
  knowledgeSaveChain = knowledgeSaveChain.then(work).catch((err) => {
    console.error(err);
  });
}

function scheduleKnowledgeSave(id) {
  if (id) knowledgeDirty.add(id);
  clearTimeout(knowledgeSaveTimer);
  knowledgeSaveTimer = setTimeout(() => {
    knowledgeSaveTimer = 0;
    enqueueKnowledgeWork(flushKnowledgeSave);
  }, 400);
}

async function flushKnowledgeSave() {
  const api = window.MHN_DB;
  const ids = [...knowledgeDirty];
  knowledgeDirty.clear();
  const rows = ids
    .map((id) => knowledgeEntries.find((row) => row.id === id))
    .filter(Boolean);
  knowledgeSaveInFlight = true;
  try {
    if (api?.saveKnowledgeAsync) await api.saveKnowledgeAsync(rows, knowledgeEntries);
    else api?.saveKnowledgeLocal?.(knowledgeEntries);
  } finally {
    knowledgeSaveInFlight = false;
    if (knowledgeRefreshQueued && !knowledgeDirty.size && !knowledgeSaveTimer) {
      knowledgeRefreshQueued = false;
      refreshKnowledgeFromRemote();
    }
  }
}

function persistKnowledgeNow() {
  clearTimeout(knowledgeSaveTimer);
  knowledgeSaveTimer = 0;
  window.MHN_DB?.saveKnowledgeLocal?.(knowledgeEntries);
  const rows = [...knowledgeDirty]
    .map((id) => knowledgeEntries.find((row) => row.id === id))
    .filter(Boolean);
  knowledgeDirty.clear();
  if (rows.length) window.MHN_DB?.saveKnowledgeAsync?.(rows, knowledgeEntries);
}

async function refreshKnowledgeFromRemote() {
  const api = window.MHN_DB;
  if (!api?.fetchKnowledgeAsync) return;
  if (knowledgeDirty.size || knowledgeSaveTimer || knowledgeSaveInFlight) {
    knowledgeRefreshQueued = true;
    return;
  }
  if (
    document.activeElement?.closest?.(".knowledge-table") ||
    document.activeElement?.closest?.(".knowledge-owner-form") ||
    knowledgeOwnerEditor
  ) {
    knowledgeRefreshQueued = true;
    return;
  }
  try {
    const remote = await api.fetchKnowledgeAsync();
    if (!Array.isArray(remote)) return;
    if (knowledgeDirty.size || knowledgeSaveInFlight || knowledgeSaveTimer) {
      knowledgeRefreshQueued = true;
      return;
    }
    knowledgeEntries = remote;
    knowledgeRenderKey = "";
    if (activeTab === "knowledge") renderKnowledge();
  } catch (err) {
    console.warn("Knowledge refresh failed:", err);
  }
}

function setKnowledgeSearch(value) {
  knowledgeSearchQuery = value;
  const hasQuery = value.trim().length > 0;
  updateSearchClearUi(knowledgeSearchBubble, knowledgeSearchClearBtn, hasQuery);
  if (!hasQuery) knowledgeSearchBubble?.classList.remove("has-query");
  knowledgeRenderKey = "";
  if (activeTab === "knowledge") renderKnowledge();
}

function addKnowledgeEntry() {
  const now = new Date().toISOString();
  const entry = {
    id: crypto.randomUUID(),
    web: "",
    founded: "",
    size: "",
    valuation: "",
    revenue: "",
    origin: "",
    market: "",
    owners: [],
    notes: "",
    createdAt: now,
    updatedAt: now,
  };
  knowledgeEntries.push(entry);
  if (knowledgeSearchInput && knowledgeSearchQuery) {
    knowledgeSearchInput.value = "";
    knowledgeSearchQuery = "";
    updateSearchClearUi(knowledgeSearchBubble, knowledgeSearchClearBtn, false);
    knowledgeSearchBubble?.classList.remove("has-query");
  }
  window.MHN_DB?.saveKnowledgeLocal?.(knowledgeEntries);
  scheduleKnowledgeSave(entry.id);
  knowledgeRenderKey = "";
  renderKnowledge();
  const input = knowledgeBody?.querySelector(
    `[data-knowledge-id="${entry.id}"][data-knowledge-field="web"]`
  );
  input?.focus();
}

function openKnowledgeDeleteModal(id) {
  const entry = knowledgeEntries.find((row) => row.id === id);
  if (!entry || !knowledgeDeleteOverlay) return;
  knowledgeDeleteId = id;
  const label = String(entry.web || "").trim();
  knowledgeDeleteLead.textContent = label
    ? `Are you sure you want to delete this entry “${label}”?`
    : "Are you sure you want to delete this entry?";
  knowledgeDeleteOverlay.hidden = false;
}

function closeKnowledgeDeleteModal() {
  knowledgeDeleteId = "";
  if (knowledgeDeleteOverlay) knowledgeDeleteOverlay.hidden = true;
}

function confirmKnowledgeDelete() {
  const id = knowledgeDeleteId;
  if (!id) return;
  closeKnowledgeDeleteModal();
  deleteKnowledgeEntry(id);
}

function deleteKnowledgeEntry(id) {
  const entry = knowledgeEntries.find((row) => row.id === id);
  if (!entry) return;
  knowledgeEntries = knowledgeEntries.filter((row) => row.id !== id);
  knowledgeExpanded.delete(id);
  knowledgeDirty.delete(id);
  knowledgeRenderKey = "";
  enqueueKnowledgeWork(async () => {
    const api = window.MHN_DB;
    knowledgeSaveInFlight = true;
    try {
      if (api?.deleteKnowledgeAsync) await api.deleteKnowledgeAsync(id, knowledgeEntries);
      else api?.saveKnowledgeLocal?.(knowledgeEntries);
    } finally {
      knowledgeSaveInFlight = false;
    }
  });
  renderKnowledge();
}

function fitKnowledgeNotes(textarea) {
  if (!textarea) return;
  textarea.style.height = "0px";
  const border = textarea.offsetHeight - textarea.clientHeight;
  textarea.style.height = `${textarea.scrollHeight + border}px`;
}

function touchKnowledgeEntry(entry) {
  entry.updatedAt = new Date().toISOString();
  window.MHN_DB?.saveKnowledgeLocal?.(knowledgeEntries);
  scheduleKnowledgeSave(entry.id);
}

function renderKnowledgeWebCell(td, row) {
  const value = String(row.web || "");
  const editing = knowledgeWebEditingId === row.id || !value.trim();
  if (editing) {
    const input = document.createElement("input");
    input.type = "text";
    input.className = "knowledge-cell-input";
    input.value = value;
    input.placeholder = "website";
    input.autocomplete = "off";
    input.setAttribute("aria-label", "Web");
    input.dataset.knowledgeId = row.id;
    input.dataset.knowledgeField = "web";
    td.appendChild(input);
    return;
  }

  const wrap = document.createElement("div");
  wrap.className = "knowledge-web";
  const href = knowledgeLinkUrl(value);
  const label = href ? document.createElement("a") : document.createElement("span");
  label.className = href ? "knowledge-web-link" : "knowledge-web-text";
  label.textContent = value.trim();
  if (href) {
    label.href = href;
    label.target = "_blank";
    label.rel = "noopener noreferrer";
    label.title = href;
  }
  const editBtn = document.createElement("button");
  editBtn.type = "button";
  editBtn.className = "knowledge-inline-btn";
  editBtn.dataset.knowledgeAction = "web-edit";
  editBtn.dataset.knowledgeId = row.id;
  editBtn.setAttribute("aria-label", "Edit website");
  editBtn.appendChild(knowledgeIcon("M11.2 2.6a1.5 1.5 0 0 1 2.1 2.1L5.7 12.3 2.6 13.4l1.1-3.1 7.5-7.7z", "knowledge-inline-icon"));
  wrap.append(label, editBtn);
  td.appendChild(wrap);
}

function renderKnowledgeOwnersCell(td, row) {
  const people = knowledgeOwnerList(row.owners);
  const wrap = document.createElement("div");
  wrap.className = "knowledge-owners";
  const names = document.createElement("div");
  names.className = "knowledge-owner-names";
  people.forEach((owner) => {
    const chip = document.createElement("span");
    chip.className = "knowledge-owner";
    const href = knowledgeLinkUrl(owner.url);
    const name = href ? document.createElement("a") : document.createElement("span");
    name.className = href ? "knowledge-owner-link" : "knowledge-owner-name";
    name.textContent = owner.name;
    name.title = href || owner.name;
    if (href) {
      name.href = href;
      name.target = "_blank";
      name.rel = "noopener noreferrer";
    }
    chip.appendChild(name);
    names.appendChild(chip);
  });
  const editBtn = document.createElement("button");
  editBtn.type = "button";
  editBtn.className = "knowledge-inline-btn knowledge-owners-edit";
  editBtn.dataset.knowledgeAction = "owner-edit";
  editBtn.dataset.knowledgeId = row.id;
  editBtn.setAttribute("aria-label", "Edit owners");
  editBtn.appendChild(knowledgeIcon("M11.2 2.6a1.5 1.5 0 0 1 2.1 2.1L5.7 12.3 2.6 13.4l1.1-3.1 7.5-7.7z", "knowledge-inline-icon"));
  wrap.append(names, editBtn);
  td.appendChild(wrap);
}

function closeKnowledgeOwnerEditor() {
  knowledgeOwnerEditor = null;
  document.querySelector(".knowledge-owner-form")?.remove();
  knowledgeRenderKey = "";
  renderKnowledge();
}

function appendKnowledgeOwnerDraft(list, person) {
  const row = document.createElement("div");
  row.className = "knowledge-owner-form-person";
  const nameRow = document.createElement("div");
  nameRow.className = "knowledge-owner-form-name";
  const nameInput = document.createElement("input");
  nameInput.type = "text";
  nameInput.className = "knowledge-owner-input";
  nameInput.placeholder = "Name";
  nameInput.setAttribute("aria-label", "Owner name");
  nameInput.dataset.ownerInput = "name";
  nameInput.value = person?.name || "";
  nameInput.autocomplete = "off";
  const removeBtn = document.createElement("button");
  removeBtn.type = "button";
  removeBtn.className = "knowledge-inline-btn knowledge-owner-remove";
  removeBtn.setAttribute("aria-label", person?.name ? `Remove ${person.name}` : "Remove owner");
  removeBtn.appendChild(knowledgeIcon("M4.5 4.5 11.5 11.5M11.5 4.5 4.5 11.5", "knowledge-inline-icon"));
  removeBtn.addEventListener("click", () => {
    row.remove();
    placeKnowledgeOwnerPopup();
  });
  nameRow.append(nameInput, removeBtn);
  const urlInput = document.createElement("input");
  urlInput.type = "text";
  urlInput.className = "knowledge-owner-input";
  urlInput.placeholder = "LinkedIn or X URL";
  urlInput.setAttribute("aria-label", "Owner profile URL");
  urlInput.dataset.ownerInput = "url";
  urlInput.value = person?.url || "";
  urlInput.autocomplete = "off";
  row.append(nameRow, urlInput);
  list.appendChild(row);
  return nameInput;
}

function mountKnowledgeOwnerPopup() {
  document.querySelector(".knowledge-owner-form")?.remove();
  const rowId = knowledgeOwnerEditor;
  if (!rowId) return;
  const entry = knowledgeEntries.find((row) => row.id === rowId);
  if (!entry) {
    knowledgeOwnerEditor = null;
    return;
  }
  const people = knowledgeOwnerList(entry.owners);
  const form = document.createElement("form");
  form.className = "knowledge-owner-form";
  form.dataset.knowledgeId = entry.id;
  const list = document.createElement("div");
  list.className = "knowledge-owner-form-list";
  const drafts = people.length ? people : [{}];
  drafts.forEach((person) => appendKnowledgeOwnerDraft(list, person));
  const error = document.createElement("p");
  error.className = "knowledge-owner-error";
  error.hidden = true;
  const actions = document.createElement("div");
  actions.className = "knowledge-owner-form-actions";
  const addBtn = document.createElement("button");
  addBtn.type = "button";
  addBtn.className = "btn btn-ghost btn-sm";
  addBtn.textContent = "Add owner";
  addBtn.addEventListener("click", () => {
    const nameInput = appendKnowledgeOwnerDraft(list, {});
    placeKnowledgeOwnerPopup();
    nameInput.focus();
  });
  const saveBtn = document.createElement("button");
  saveBtn.type = "submit";
  saveBtn.className = "btn btn-primary btn-sm";
  saveBtn.textContent = "Save";
  const cancelBtn = document.createElement("button");
  cancelBtn.type = "button";
  cancelBtn.className = "btn btn-ghost btn-sm";
  cancelBtn.textContent = "Cancel";
  cancelBtn.addEventListener("click", () => closeKnowledgeOwnerEditor());
  actions.append(addBtn, saveBtn, cancelBtn);
  form.append(list, error, actions);
  form.addEventListener("input", () => {
    error.hidden = true;
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    saveKnowledgeOwnerForm(form);
  });
  form.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    closeKnowledgeOwnerEditor();
  });
  document.body.appendChild(form);
  placeKnowledgeOwnerPopup();
}

function placeKnowledgeOwnerPopup() {
  const form = document.querySelector(".knowledge-owner-form");
  const editor = knowledgeOwnerEditor;
  if (!form || !editor || !knowledgeBody) return;
  const anchor = knowledgeBody.querySelector(
    `[data-knowledge-action="owner-edit"][data-knowledge-id="${CSS.escape(editor)}"]`
  );
  if (!anchor) return;
  const rect = anchor.getBoundingClientRect();
  const width = form.offsetWidth || 240;
  const height = form.offsetHeight || 148;
  let top = rect.bottom + 6;
  if (top + height > window.innerHeight - 8) top = Math.max(8, rect.top - height - 6);
  let left = rect.left;
  if (left + width > window.innerWidth - 8) left = window.innerWidth - width - 8;
  if (left < 8) left = 8;
  form.style.top = `${Math.round(top)}px`;
  form.style.left = `${Math.round(left)}px`;
}

function saveKnowledgeOwnerForm(form) {
  const id = form.dataset.knowledgeId;
  const entry = knowledgeEntries.find((row) => row.id === id);
  const error = form.querySelector(".knowledge-owner-error");
  if (!entry) return;
  const people = [];
  const rows = [...form.querySelectorAll(".knowledge-owner-form-person")];
  for (const row of rows) {
    const name = toTitleCase(row.querySelector("[data-owner-input='name']")?.value || "");
    const urlRaw = row.querySelector("[data-owner-input='url']")?.value.trim() || "";
    if (!name && !urlRaw) continue;
    if (!name) {
      error.hidden = false;
      error.textContent = "Enter a name.";
      row.querySelector("[data-owner-input='name']")?.focus();
      return;
    }
    const url = urlRaw ? knowledgeLinkUrl(urlRaw) : "";
    if (urlRaw && !url) {
      error.hidden = false;
      error.textContent = "Use an https link, such as a LinkedIn or X profile.";
      row.querySelector("[data-owner-input='url']")?.focus();
      return;
    }
    people.push({ name, url });
  }
  entry.owners = people;
  touchKnowledgeEntry(entry);
  knowledgeOwnerEditor = null;
  knowledgeRenderKey = "";
  renderKnowledge();
}

function renderKnowledge() {
  if (!knowledgeBody) return;
  const key = knowledgeViewKey();
  if (key === knowledgeRenderKey && knowledgeBody.childElementCount) return;

  const active = document.activeElement;
  const focusId = active?.dataset?.knowledgeId || "";
  const focusField = active?.dataset?.knowledgeField || "";
  const selStart = typeof active?.selectionStart === "number" ? active.selectionStart : null;
  const selEnd = typeof active?.selectionEnd === "number" ? active.selectionEnd : null;
  const previousWrap = knowledgeBody.querySelector(".knowledge-table-wrap");
  const scrollTop = previousWrap?.scrollTop || 0;
  const scrollLeft = previousWrap?.scrollLeft || 0;

  knowledgeBody.replaceChildren();

  const visible = knowledgeEntries.filter((row) => knowledgeRowMatches(row, knowledgeSearchQuery));
  if (!visible.length) {
    const empty = document.createElement("p");
    empty.className = "knowledge-empty";
    empty.textContent = knowledgeEntries.length
      ? "No entries match that search."
      : "No entries yet. Add one to start.";
    knowledgeBody.appendChild(empty);
    knowledgeRenderKey = key;
    document.querySelector(".knowledge-owner-form")?.remove();
    return;
  }

  const wrap = document.createElement("div");
  wrap.className = "knowledge-table-wrap";
  const table = document.createElement("table");
  table.className = "knowledge-table";
  table.setAttribute("aria-label", "Knowledge");

  const thead = document.createElement("thead");
  const headRow = document.createElement("tr");
  const expandHead = document.createElement("th");
  expandHead.scope = "col";
  expandHead.className = "knowledge-col-expand";
  const expandHeadLabel = document.createElement("span");
  expandHeadLabel.className = "visually-hidden";
  expandHeadLabel.textContent = "Notes";
  expandHead.appendChild(expandHeadLabel);
  headRow.appendChild(expandHead);
  for (const column of KNOWLEDGE_COLUMNS) {
    const th = document.createElement("th");
    th.scope = "col";
    th.className = `knowledge-col knowledge-col-${column.key}`;
    th.textContent = column.label;
    headRow.appendChild(th);
  }
  const deleteHead = document.createElement("th");
  deleteHead.scope = "col";
  deleteHead.className = "knowledge-col-delete";
  const deleteHeadLabel = document.createElement("span");
  deleteHeadLabel.className = "visually-hidden";
  deleteHeadLabel.textContent = "Delete";
  deleteHead.appendChild(deleteHeadLabel);
  headRow.appendChild(deleteHead);
  thead.appendChild(headRow);
  table.appendChild(thead);

  const tbody = document.createElement("tbody");
  for (const row of visible) {
    const open = knowledgeExpanded.has(row.id);
    const dataRow = document.createElement("tr");
    dataRow.className = open ? "is-open" : "";
    dataRow.dataset.knowledgeId = row.id;

    const expandCell = document.createElement("td");
    expandCell.className = "knowledge-col-expand";
    const expandBtn = document.createElement("button");
    expandBtn.type = "button";
    expandBtn.className = "knowledge-expand";
    expandBtn.dataset.knowledgeAction = "expand";
    expandBtn.dataset.knowledgeId = row.id;
    expandBtn.setAttribute("aria-expanded", open ? "true" : "false");
    expandBtn.setAttribute("aria-label", open ? "Hide notes" : "Show notes");
    const icon = createSvgEl("svg", {
      class: "knowledge-expand-icon",
      viewBox: "0 0 16 16",
      fill: "none",
      "aria-hidden": "true",
    });
    icon.appendChild(
      createSvgEl("path", {
        d: "M4 6.5 8 10.5 12 6.5",
        fill: "none",
        stroke: "currentColor",
        "stroke-width": "1.6",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
      })
    );
    expandBtn.appendChild(icon);
    expandCell.appendChild(expandBtn);
    dataRow.appendChild(expandCell);

    for (const column of KNOWLEDGE_COLUMNS) {
      const td = document.createElement("td");
      td.className = `knowledge-col knowledge-col-${column.key}`;
      if (column.key === "web") renderKnowledgeWebCell(td, row);
      else if (column.key === "owners") renderKnowledgeOwnersCell(td, row);
      else {
        const input = document.createElement("input");
        input.type = "text";
        input.className = "knowledge-cell-input";
        input.value = row[column.key] || "";
        input.placeholder = column.placeholder;
        input.autocomplete = "off";
        input.setAttribute("aria-label", column.label);
        input.dataset.knowledgeId = row.id;
        input.dataset.knowledgeField = column.key;
        td.appendChild(input);
      }
      dataRow.appendChild(td);
    }

    const deleteCell = document.createElement("td");
    deleteCell.className = "knowledge-col-delete";
    const deleteBtn = document.createElement("button");
    deleteBtn.type = "button";
    deleteBtn.className = "knowledge-delete";
    deleteBtn.dataset.knowledgeAction = "delete";
    deleteBtn.dataset.knowledgeId = row.id;
    deleteBtn.setAttribute("aria-label", "Delete entry");
    const trash = createSvgEl("svg", {
      class: "knowledge-delete-icon",
      viewBox: "0 0 16 16",
      fill: "none",
      "aria-hidden": "true",
    });
    const trashStroke = {
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.6",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
    };
    trash.append(
      createSvgEl("path", { ...trashStroke, d: "M3.2 4.4h9.6" }),
      createSvgEl("path", { ...trashStroke, d: "M6.4 4.4V3.3a.7.7 0 0 1 .7-.7h1.8a.7.7 0 0 1 .7.7v1.1" }),
      createSvgEl("path", { ...trashStroke, d: "M4.4 4.4l.55 8.1a.9.9 0 0 0 .9.8h4.3a.9.9 0 0 0 .9-.8l.55-8.1" }),
      createSvgEl("path", { ...trashStroke, d: "M6.7 7v3.4M9.3 7v3.4" })
    );
    deleteBtn.appendChild(trash);
    deleteCell.appendChild(deleteBtn);
    dataRow.appendChild(deleteCell);
    tbody.appendChild(dataRow);

    if (open) {
      const notesRow = document.createElement("tr");
      notesRow.className = "knowledge-notes-row";
      const notesCell = document.createElement("td");
      notesCell.colSpan = KNOWLEDGE_COLUMNS.length + 2;
      const notes = document.createElement("textarea");
      notes.className = "knowledge-notes";
      notes.rows = 1;
      notes.placeholder = "Notes";
      notes.value = row.notes || "";
      notes.setAttribute("aria-label", "Notes");
      notes.dataset.knowledgeId = row.id;
      notes.dataset.knowledgeField = "notes";
      notesCell.appendChild(notes);
      notesRow.appendChild(notesCell);
      tbody.appendChild(notesRow);
    }
  }

  table.appendChild(tbody);
  wrap.appendChild(table);
  knowledgeBody.appendChild(wrap);
  knowledgeRenderKey = key;
  wrap.scrollTop = scrollTop;
  wrap.scrollLeft = scrollLeft;
  wrap.querySelectorAll(".knowledge-notes").forEach(fitKnowledgeNotes);

  if (focusId && focusField) {
    const next = knowledgeBody.querySelector(
      `[data-knowledge-id="${focusId}"][data-knowledge-field="${focusField}"]`
    );
    if (next) {
      next.focus({ preventScroll: true });
      if (selStart != null && typeof next.setSelectionRange === "function") {
        try {
          next.setSelectionRange(selStart, selEnd);
        } catch {
          /* ignore inputs that reject a selection */
        }
      }
    }
  }
  if (knowledgeWebFocus) {
    knowledgeWebFocus = false;
    const webInput = knowledgeBody.querySelector(
      `[data-knowledge-id="${CSS.escape(knowledgeWebEditingId)}"][data-knowledge-field="web"]`
    );
    webInput?.focus();
    webInput?.select();
  }
  mountKnowledgeOwnerPopup();
  if (knowledgeOwnerFocus) {
    knowledgeOwnerFocus = false;
    document.querySelector(".knowledge-owner-form [data-owner-input='name']")?.focus();
  }
}

function wireKnowledgeSearch() {
  if (!knowledgeSearchInput) return;
  knowledgeSearchInput.addEventListener("input", () => setKnowledgeSearch(knowledgeSearchInput.value));
  knowledgeSearchInput.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && knowledgeSearchInput.value) {
      event.preventDefault();
      event.stopPropagation();
      knowledgeSearchInput.value = "";
      setKnowledgeSearch("");
    }
  });
  knowledgeSearchInput.addEventListener("focus", () => {
    expandSearch({
      bubble: knowledgeSearchBubble,
      input: knowledgeSearchInput,
      clearBtn: knowledgeSearchClearBtn,
    });
  });
  knowledgeSearchInput.addEventListener("blur", () => {
    if (!knowledgeSearchInput.value) {
      knowledgeSearchBubble?.classList.remove("is-expanded", "is-expanded-settled");
    }
  });
  knowledgeSearchClearBtn?.addEventListener("click", () => {
    knowledgeSearchInput.value = "";
    setKnowledgeSearch("");
    knowledgeSearchInput.focus({ preventScroll: true });
  });
  knowledgeSearchBubble?.addEventListener("pointerdown", (event) => {
    if (isMobileViewport() && !knowledgeSearchBubble.classList.contains("is-expanded")) {
      event.preventDefault();
      expandSearch({
        bubble: knowledgeSearchBubble,
        input: knowledgeSearchInput,
        clearBtn: knowledgeSearchClearBtn,
      });
    }
  });
  updateSearchClearUi(knowledgeSearchBubble, knowledgeSearchClearBtn, false);
}

if (knowledgeBody) {
  knowledgeBody.addEventListener("input", (event) => {
    const field = event.target?.dataset?.knowledgeField;
    const id = event.target?.dataset?.knowledgeId;
    if (!field || !id || field === "owners") return;
    const entry = knowledgeEntries.find((row) => row.id === id);
    if (!entry || !Object.prototype.hasOwnProperty.call(entry, field)) return;
    entry[field] = event.target.value;
    entry.updatedAt = new Date().toISOString();
    if (field === "notes") fitKnowledgeNotes(event.target);
    knowledgeRenderKey = knowledgeViewKey();
    window.MHN_DB?.saveKnowledgeLocal?.(knowledgeEntries);
    scheduleKnowledgeSave(id);
  });

  knowledgeBody.addEventListener("click", (event) => {
    const button = event.target.closest("[data-knowledge-action]");
    if (!button || !knowledgeBody.contains(button)) return;
    const id = button.dataset.knowledgeId;
    if (!id) return;
    if (button.dataset.knowledgeAction === "expand") {
      const opening = !knowledgeExpanded.has(id);
      knowledgeExpanded.clear();
      if (opening) knowledgeExpanded.add(id);
      knowledgeRenderKey = "";
      renderKnowledge();
      if (opening) {
        const notes = knowledgeBody.querySelector(
          `[data-knowledge-id="${id}"][data-knowledge-field="notes"]`
        );
        notes?.focus();
      }
    } else if (button.dataset.knowledgeAction === "delete") {
      openKnowledgeDeleteModal(id);
    } else if (button.dataset.knowledgeAction === "web-edit") {
      knowledgeWebEditingId = id;
      knowledgeWebFocus = true;
      knowledgeRenderKey = "";
      renderKnowledge();
    } else if (button.dataset.knowledgeAction === "owner-edit") {
      knowledgeOwnerEditor = id;
      knowledgeOwnerFocus = true;
      knowledgeRenderKey = "";
      renderKnowledge();
    }
  });

  knowledgeBody.addEventListener("focusout", (event) => {
    if (event.target?.dataset?.knowledgeField !== "web") return;
    const id = event.target.dataset.knowledgeId;
    if (knowledgeWebEditingId === id) knowledgeWebEditingId = "";
    const entry = knowledgeEntries.find((row) => row.id === id);
    if (!String(entry?.web || "").trim()) return;
    knowledgeRenderKey = "";
    setTimeout(() => {
      if (knowledgeWebEditingId === id) return;
      renderKnowledge();
    }, 0);
  });

  knowledgeBody.addEventListener("focusout", () => {
    if (!knowledgeRefreshQueued) return;
    requestAnimationFrame(() => {
      if (document.activeElement?.closest?.(".knowledge-table")) return;
      if (document.activeElement?.closest?.(".knowledge-owner-form")) return;
      if (!knowledgeRefreshQueued || knowledgeDirty.size || knowledgeSaveTimer || knowledgeSaveInFlight) return;
      knowledgeRefreshQueued = false;
      refreshKnowledgeFromRemote();
    });
  });

  knowledgeBody.addEventListener("scroll", () => {
    if (knowledgeOwnerEditor) placeKnowledgeOwnerPopup();
  }, { passive: true });
}

document.addEventListener("pointerdown", (event) => {
  if (!knowledgeOwnerEditor) return;
  if (event.target.closest?.(".knowledge-owner-form, .knowledge-owners-edit")) return;
  knowledgeOwnerEditor = null;
  knowledgeRenderKey = "";
  setTimeout(() => renderKnowledge(), 0);
});

knowledgeAddBtn?.addEventListener("click", addKnowledgeEntry);
document.getElementById("knowledgeDeleteConfirmBtn")?.addEventListener("click", confirmKnowledgeDelete);
document.getElementById("knowledgeDeleteCancelBtn")?.addEventListener("click", closeKnowledgeDeleteModal);
document.getElementById("knowledgeDeleteCloseBtn")?.addEventListener("click", closeKnowledgeDeleteModal);
knowledgeDeleteOverlay?.addEventListener("click", (event) => {
  if (event.target === knowledgeDeleteOverlay) closeKnowledgeDeleteModal();
});
wireKnowledgeSearch();
window.addEventListener("pagehide", persistKnowledgeNow);

/* ------------------------------ Tabs ---------------------------- */

const navShell = document.getElementById("navShell");
const navBurgerBtn = document.getElementById("navBurgerBtn");

function closeNavMenu() {
  if (!navShell) return;
  navShell.classList.remove("is-open");
  if (navBurgerBtn) {
    navBurgerBtn.setAttribute("aria-expanded", "false");
    navBurgerBtn.setAttribute("aria-label", "Open navigation menu");
  }
}

function toggleNavMenu() {
  if (!navShell || !navBurgerBtn) return;
  const willOpen = !navShell.classList.contains("is-open");
  navShell.classList.toggle("is-open", willOpen);
  navBurgerBtn.setAttribute("aria-expanded", willOpen ? "true" : "false");
  navBurgerBtn.setAttribute("aria-label", willOpen ? "Close navigation menu" : "Open navigation menu");
}

if (navBurgerBtn) {
  navBurgerBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    toggleNavMenu();
  });
}

document.addEventListener("click", (e) => {
  if (!navShell || !navShell.classList.contains("is-open")) return;
  if (!navShell.contains(e.target)) closeNavMenu();
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && navShell?.classList.contains("is-open")) closeNavMenu();
  if (e.key === "Escape") closeActionsMenu();
});

const topbarActions = document.getElementById("topbarActions");
const topbarActionsPanel = document.getElementById("topbarActionsPanel");
const actionsBurgerBtn = document.getElementById("actionsBurgerBtn");

function closeActionsMenu() {
  if (!topbarActions || !actionsBurgerBtn) return;
  topbarActions.classList.remove("is-open");
  actionsBurgerBtn.setAttribute("aria-expanded", "false");
  actionsBurgerBtn.setAttribute("aria-label", "Open menu");
}

function toggleActionsMenu() {
  if (!topbarActions || !actionsBurgerBtn) return;
  const willOpen = !topbarActions.classList.contains("is-open");
  topbarActions.classList.toggle("is-open", willOpen);
  actionsBurgerBtn.setAttribute("aria-expanded", willOpen ? "true" : "false");
  actionsBurgerBtn.setAttribute("aria-label", willOpen ? "Close menu" : "Open menu");
}

if (actionsBurgerBtn) {
  actionsBurgerBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    closeNavMenu();
    toggleActionsMenu();
  });
}

topbarActionsPanel?.addEventListener("click", (e) => {
  if (e.target.closest("button")) closeActionsMenu();
});

document.addEventListener("click", (e) => {
  if (!topbarActions?.classList.contains("is-open")) return;
  if (!topbarActions.contains(e.target)) closeActionsMenu();
});

document.querySelectorAll(".tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    hideTasksPipelineTooltip();
    hidePipelineTooltip();
    closeAllSearchSuggestions();
    activeTab = tab.dataset.tab;
    if (activeTab === "pipeline") {
      // Opening Production always recenters on today so the lookback + future span is clear.
      pipelineViewportStartMs = null;
    }
    if (activeTab === "tasks" && tasksViewMode === "pipeline") {
      tasksViewportStartMs = null;
    }
    document.querySelectorAll(".tab").forEach((t) => {
      t.classList.toggle("is-active", t === tab);
      t.setAttribute("aria-selected", t === tab ? "true" : "false");
    });
    document.querySelectorAll(".view").forEach((v) => {
      v.hidden = v.id !== `view-${activeTab}`;
    });
    closeNavMenu();
    closeActionsMenu();
    render();
  });
});

/* Prevent pinch-zoom, card-drag scroll theft, and iOS rubber-band bounce */
document.addEventListener("gesturestart", (e) => e.preventDefault());
document.addEventListener("gesturechange", (e) => e.preventDefault());
document.addEventListener("gestureend", (e) => e.preventDefault());
document.addEventListener(
  "touchmove",
  (e) => {
    if (e.touches && e.touches.length > 1) {
      e.preventDefault();
      return;
    }
    if (dragState && dragState.activated) {
      e.preventDefault();
      return;
    }
    if (!touchScrollGuard || e.touches.length !== 1) return;

    const target = touchScrollGuard.target;
    if (target?.closest?.("input, textarea, select, [contenteditable='true']")) return;

    const t = e.touches[0];
    const dx = t.clientX - touchScrollGuard.x;
    const dy = t.clientY - touchScrollGuard.y;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);

    // Let a real pan start. Blocking the first pixels cancels the gesture on iOS,
    // which made swipes that began on a deal or task feel stuck.
    if (absX < 8 && absY < 8) {
      if (!hasScrollableAxis(target, "x") && !hasScrollableAxis(target, "y")) e.preventDefault();
      return;
    }

    const axis = absX > absY ? "x" : "y";
    const delta = axis === "x" ? dx : dy;
    if (scrollableAncestor(target, axis, delta)) return;

    // Nothing under the finger can take this pan — block the page rubber-band.
    e.preventDefault();
  },
  { passive: false, capture: true }
);

// Desktop trackpad / wheel: never bounce empty columns or the board vertically.
// A sideways swipe that starts on a deal is swallowed by the column (overflow
// hidden), so the board has to take that delta itself.
if (boardEl) {
  boardEl.addEventListener(
    "wheel",
    (e) => {
      const absX = Math.abs(e.deltaX);
      const absY = Math.abs(e.deltaY);
      if (e.shiftKey || absX > absY) {
        const delta = absX > absY ? e.deltaX : e.deltaY;
        if (!delta || boardEl.scrollWidth <= boardEl.clientWidth + 1) return;
        e.preventDefault();
        boardEl.scrollLeft += delta;
        return;
      }
      const body = e.target.closest?.(".column-body");
      if (columnBodyCanScroll(body, -e.deltaY)) return;
      e.preventDefault();
    },
    { passive: false }
  );
}

if (pipelineChartEl) {
  pipelineChartEl.addEventListener(
    "scroll",
    () => {
      hidePipelineTooltip();
      rememberPipelineScroll();
    },
    { passive: true }
  );
  pipelineChartEl.addEventListener(
    "wheel",
    (e) => {
      hidePipelineTooltip();
      const canScrollX = pipelineChartEl.scrollWidth > pipelineChartEl.clientWidth + 1;
      const canScrollY = pipelineChartEl.scrollHeight > pipelineChartEl.clientHeight + 1;
      if (!canScrollX) return;
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        e.preventDefault();
        pipelineChartEl.scrollLeft += e.deltaX;
        return;
      }
      if (canScrollY && !e.shiftKey) return;
      e.preventDefault();
      pipelineChartEl.scrollLeft += e.deltaY;
    },
    { passive: false }
  );
}
if (pipelinePeriodLength) {
  pipelinePeriodLength.addEventListener("change", () => {
    pipelineState.periodMonths = Number(pipelinePeriodLength.value) || 1;
    pipelineViewportStartMs = null;
    render();
  });
}

async function bootstrap() {
  const auth = window.MHN_AUTH;

  if (!auth?.isConfigured?.()) {
    showLoginScreen();
    setAuthMessage({
      error: "Supabase is not configured. Add your project URL and anon key in config.js.",
    });
    return;
  }

  try {
    const user = await auth.getCurrentAuthUser();
    if (!user) {
      showLoginScreen();
      return;
    }
    applyAuthUser(user);
    await startApp();
    maybePromptProfileName();
  } catch (err) {
    console.error(err);
    showLoginScreen();
    setAuthMessage({ error: "Could not restore your session. Please log in again." });
  }

  auth.onAuthStateChange((user) => {
    if (!user) {
      applyAuthUser(null);
      return;
    }
    // Keep chip/name in sync if metadata changes; don't restart the app mid-session.
    if (currentUser?.id === user.id) {
      currentUser = {
        id: user.id,
        email: user.email || "",
        name: user.name || "",
        needsName: Boolean(user.needsName),
      };
      updateUserChip();
    }
  });
}

async function startApp() {
  if (appStarted) {
    render();
    return;
  }
  appStarted = true;

  const api = window.MHN_DB;

  // Banner based on origin, even before hydration
  if (api?.isRemote && api.cloudWriteAllowedByOrigin === false) {
    showCloudReadOnlyBanner();
  }

  if (api?.loadDealsAsync) {
    try {
      deals = await api.loadDealsAsync();
      showLoadSyncStatus(api);
    } catch (err) {
      console.error(err);
      deals = loadDeals();
      showSyncStatus(
        "Cloud sync unavailable — using local data. Edits won’t upload until reconnect.",
        true,
        true
      );
    }
  } else {
    deals = loadDeals();
  }

  if (api?.loadKnowledgeAsync) {
    try {
      const loaded = await api.loadKnowledgeAsync();
      // Keep rows created in the moment before cloud load finished.
      if (!knowledgeEntries.length) {
        knowledgeEntries = loaded;
      } else {
        const seen = new Set(knowledgeEntries.map((row) => row.id));
        knowledgeEntries = [...loaded.filter((row) => !seen.has(row.id)), ...knowledgeEntries];
      }
    } catch (err) {
      console.error(err);
      if (!knowledgeEntries.length) knowledgeEntries = api.loadKnowledgeLocal?.() || [];
    }
  }

  // Persist migrate fixes only when origin allows writes AND cloud is hydrated
  migrateDeals({ persist: Boolean(api?.cloudWriteEnabled) });
  initPipelinePeriod();
  render();

  if (api?.subscribeToDealChanges) {
    api.subscribeToDealChanges(() => {
      if (syncingFromRemote) return;
      refreshDealsFromRemote();
    });
  }

  if (api?.subscribeToKnowledgeChanges) {
    api.subscribeToKnowledgeChanges(() => {
      refreshKnowledgeFromRemote();
    });
  }
}

loginForm.addEventListener("submit", handleLoginSubmit);
signupForm.addEventListener("submit", handleSignupSubmit);
nameForm?.addEventListener("submit", handleNameSubmit);
nameCloseBtn?.addEventListener("click", closeNameModal);
nameCancelBtn?.addEventListener("click", closeNameModal);
nameOverlay?.addEventListener("click", (e) => {
  if (e.target === nameOverlay) closeNameModal();
});
editNameBtn?.addEventListener("click", () => openNameModal({ required: false }));
editNameMenuBtn?.addEventListener("click", () => {
  closeNavMenu();
  openNameModal({ required: false });
});
logoutBtn.addEventListener("click", () => {
  logout();
});
document.getElementById("logoutMenuBtn")?.addEventListener("click", () => {
  closeNavMenu();
  logout();
});

Object.assign(window.MHN_AUTH, {
  getCurrentUserName,
  getCurrentUser: () => (currentUser ? { ...currentUser } : null),
});

bootstrap();
