// SPDX-License-Identifier: MIT
// SPDX-FileCopyrightText: The thunderbird-mcp and Commonpost contributors (see LICENSE)
// `browser` is declared as a global in eslint.config.mjs for the
// extension/ file group. Per-file /* global browser */ triggered
// no-redeclare.
"use strict";

const statusDot = document.getElementById("statusDot");
const statusText = document.getElementById("statusText");
const serverPort = document.getElementById("serverPort");
const connFile = document.getElementById("connFile");
const buildInfo = document.getElementById("buildInfo");
const originalExtensionRow = document.getElementById("originalExtensionRow");
const startErrorRow = document.getElementById("startErrorRow");
const startErrorText = document.getElementById("startErrorText");
const retryStartBtn = document.getElementById("retryStartBtn");
const retryStartStatus = document.getElementById("retryStartStatus");
const accountList = document.getElementById("accountList");
const saveStatus = document.getElementById("saveStatus");
const accountModeAll = document.getElementById("accountModeAll");
const accountModeOnly = document.getElementById("accountModeOnly");

const toolList = document.getElementById("toolList");
const toolDetails = document.getElementById("toolDetails");
const toolSummary = document.getElementById("toolSummary");
const saveToolsStatus = document.getElementById("saveToolsStatus");
const newToolsNote = document.getElementById("newToolsNote");

const currentAuthTokenInput = document.getElementById("currentAuthToken");
const copyAuthTokenBtn = document.getElementById("copyAuthTokenBtn");
const copyAuthTokenStatus = document.getElementById("copyAuthTokenStatus");
const useStableAuthTokenCheckbox = document.getElementById("useStableAuthToken");
const stableAuthTokenControls = document.getElementById("stableAuthTokenControls");
const stableAuthTokenInput = document.getElementById("stableAuthToken");
const generateStableAuthTokenBtn = document.getElementById("generateStableAuthTokenBtn");
const regenerateStableAuthTokenBtn = document.getElementById("regenerateStableAuthTokenBtn");
const stableAuthTokenStatus = document.getElementById("stableAuthTokenStatus");

// --- Language ---
// The page shows Thunderbird's language when _locales has it, English otherwise. The English text stays in
// options.html and in the fallbacks below, so the page reads the same without browser.i18n (tests).
const i18n = (typeof browser !== "undefined" && browser.i18n) ? browser.i18n : null;

// The message `key` of _locales/<lang>/messages.json, with its $1-$9 `substitutions`, or `fallback` (the English text).
function t(key, substitutions, fallback) {
  if (!i18n || !key) return fallback;
  try {
    const text = substitutions == null
      ? i18n.getMessage(key)
      : i18n.getMessage(key, substitutions.map((value) => String(value)));
    return text || fallback;
  } catch (e) {
    console.error("commonpost-mcp options:", "getMessage failed:", key, e);
    return fallback;
  }
}

// A message holding code or a link: `fallback` is the English as a list of parts (text, { code } or an element),
// and the message has one placeholder per part that is not text, in the same order. Returns the parts in the
// language of the page, for bridgeRich.
const PART_MARK = "\u0001";
function tParts(key, fallback) {
  const parts = fallback.filter((part) => typeof part !== "string");
  const text = t(key, parts.map((_, i) => `${PART_MARK}${i}${PART_MARK}`), "");
  if (!text) return fallback;
  return text.split(PART_MARK).map((piece, i) => (i % 2 ? parts[Number(piece)] : piece)).filter((piece) => piece !== "" && piece !== undefined);
}

// "en" when the page is in English (also without browser.i18n), else the language of _locales in use.
const pageLanguage = t("pageLanguage", null, "en");

// Labels sent by the add-on (group names, tool titles) are English: another language replaces them by id.
function addonLabel(key, english) {
  return pageLanguage === "en" ? english : t(key, null, english);
}

function errorText(e) {
  return t("errorWithMessage", [e.message], `Error: ${e.message}`);
}

// --- Saving as you go ---
// Every setting is written as soon as it changes; there is no Save button. A short mark beside the control says it
// was saved, or why it was not. Writes of one setting group run one after the other, each reading the controls when
// it runs, so the last state wins even after quick clicks.
const SAVED_MARK_MS = 2500;

function markControl(control, text, isError = false) {
  let host = control.parentElement;
  while (host && host.tagName !== "LI") host = host.parentElement;
  host = host || control.parentElement;
  if (!host) return;
  let mark = Array.from(host.children).find((child) => String(child.className || "").split(/\s+/).includes("saved-mark"));
  if (!mark) {
    mark = document.createElement("span");
    mark.className = "saved-mark";
    mark.setAttribute("role", "status");
    host.appendChild(mark);
  }
  mark.textContent = text;
  mark.className = isError ? "saved-mark error" : "saved-mark";
  clearTimeout(mark._timer);
  if (!isError) mark._timer = setTimeout(() => { mark.textContent = ""; }, SAVED_MARK_MS);
}

function markSaved(control) {
  markControl(control, "\u2713 " + t("saved", null, "Saved."));
}

function serialQueue() {
  let chain = Promise.resolve();
  return (task) => {
    chain = chain.then(task, task);
    return chain;
  };
}

// Elements of options.html with data-i18n (text), data-i18n-placeholder or data-i18n-aria-label get their message.
function localizePage() {
  if (!i18n) return;
  const attributes = [["data-i18n-placeholder", "placeholder"], ["data-i18n-aria-label", "aria-label"]];
  for (const el of document.querySelectorAll("[data-i18n]")) {
    const text = t(el.getAttribute("data-i18n"), null, "");
    if (text) el.textContent = text;
  }
  for (const [marker, attribute] of attributes) {
    for (const el of document.querySelectorAll(`[${marker}]`)) {
      const text = t(el.getAttribute(marker), null, "");
      if (text) el.setAttribute(attribute, text);
    }
  }
  if (document.documentElement) document.documentElement.lang = pageLanguage;
}

localizePage();

let currentAccounts = [];
// The "new" marks of the tool list on screen; saving makes every tool known, so they go.
const newToolBadges = [];
let currentTools = [];
let getMessagesLimitInput = null;
let getMessagesLimitStatus = null;

// CRUD labels for sub-group headers
// Thunderbird's account types as a user knows them; Local Folders has the type "none".
const ACCOUNT_TYPE_LABELS = { none: "local", pop3: "POP3", imap: "IMAP", nntp: "news", rss: "feeds", ews: "Exchange", owl: "Exchange" };

const ACCOUNT_TYPE_MESSAGES = { none: "accountTypeLocal", nntp: "accountTypeNews", rss: "accountTypeFeeds" };

const CRUD_LABELS = { read: "Read", create: "Create", update: "Change", delete: "Delete" };
const CRUD_MESSAGES = { read: "crudRead", create: "crudCreate", update: "crudUpdate", delete: "crudDelete" };

// "all 42 on" or "38 of 42 on", next to "Choose tools one by one", so a closed list still tells its state.
function updateToolSummary() {
  const boxes = [...toolList.querySelectorAll('input[type="checkbox"]')];
  if (boxes.length === 0) {
    toolSummary.textContent = "";
    return;
  }
  const on = boxes.filter((cb) => cb.checked).length;
  toolSummary.textContent = on === boxes.length
    ? t("toolSummaryAll", [on], `(all ${on} on)`)
    : t("toolSummarySome", [on, boxes.length], `(${on} of ${boxes.length} on)`);
}

function validateGetMessagesLimitInput() {
  if (!getMessagesLimitInput) return undefined;
  const min = Number(getMessagesLimitInput.dataset.min || "1");
  const max = Number(getMessagesLimitInput.dataset.max || "20");
  const rawValue = getMessagesLimitInput.value.trim();
  const value = Number(rawValue);
  const valid = /^\d+$/.test(rawValue) && Number.isInteger(value) && value >= min && value <= max;
  if (!valid) {
    getMessagesLimitInput.setAttribute("aria-invalid", "true");
    if (getMessagesLimitStatus) {
      getMessagesLimitStatus.textContent = t("limitRange", [min, max], `Enter an integer from ${min} to ${max}.`);
    }
    return null;
  }
  getMessagesLimitInput.removeAttribute("aria-invalid");
  if (getMessagesLimitStatus) {
    getMessagesLimitStatus.textContent = "";
  }
  return value;
}

async function loadServerInfo() {
  try {
    const info = await browser.commonpostMcp.getServerInfo();
    if (info.running) {
      statusDot.className = "status-dot running";
      statusText.textContent = t("statusRunning", null, "Running");
      serverPort.textContent = info.port || "--";
      connFile.textContent = info.connectionFile || "--";
    } else if (info.startError) {
      // A failed start used to be shown as "Running" (#179): show the error.
      statusDot.className = "status-dot stopped";
      statusText.textContent = t("statusStartFailed", null, "Start failed");
      serverPort.textContent = "--";
      connFile.textContent = "--";
    } else {
      statusDot.className = "status-dot stopped";
      statusText.textContent = t("statusNotRunning", null, "Not running");
      serverPort.textContent = "--";
      connFile.textContent = "--";
    }
    originalExtensionRow.hidden = !info.originalExtensionActive;
    // Listening on all interfaces is on but its list of addresses is not usable: the server fell back to this
    // computer only, and the Network section says why.
    if (info.listenProblem) {
      const listenStatus = document.getElementById("saveListenAllStatus");
      listenStatus.textContent = info.listenProblem;
      listenStatus.className = "save-status error";
    }
    if (!info.running) {
      // Offered whenever the server is not bound (failed or never started).
      startErrorText.textContent = info.startError
        ? info.startError + (info.startErrorAt ? " (" + info.startErrorAt.replace("T", " ").replace(/\.\d+Z$/, " UTC") + ")" : "")
        : t("serverNotRunning", null, "Server is not running.");
      startErrorRow.hidden = false;
    } else {
      startErrorRow.hidden = true;
      startErrorText.textContent = "";
    }
    if (info.buildVersion) {
      // Parse git describe: "v0.2.0-7-g1461f1a+dirty" → tag, commits, hash, dirty
      const m = info.buildVersion.match(/^(v[\d.]+)(?:-(\d+)-g([0-9a-f]+))?(\+dirty)?$/);
      let display;
      if (m) {
        const [, tag, commits, hash, dirty] = m;
        display = tag;
        if (commits && commits !== "0") display += ` +${commits}`;
        display += ` (${hash || tag})`;
        if (dirty) {
          display += " +dirty";
          if (info.buildDate) {
            display += " " + info.buildDate.replace("T", " ").replace(/\.\d+Z$/, " UTC");
          }
        }
      } else {
        display = info.buildVersion;
      }
      buildInfo.textContent = display;
    } else {
      buildInfo.textContent = "--";
    }
  } catch (e) {
    statusDot.className = "status-dot stopped";
    statusText.textContent = errorText(e);
  }
}

function updateStableAuthTokenControls() {
  stableAuthTokenControls.hidden = !useStableAuthTokenCheckbox.checked;
}

function setStableAuthTokenBusy(busy) {
  useStableAuthTokenCheckbox.disabled = busy;
  stableAuthTokenInput.disabled = busy;
  generateStableAuthTokenBtn.disabled = busy;
  regenerateStableAuthTokenBtn.disabled = busy;
}

function setStableAuthTokenStatus(message, error = false) {
  stableAuthTokenStatus.textContent = message;
  stableAuthTokenStatus.className = error ? "save-status error" : "save-status";
}

async function requestGeneratedAuthToken() {
  const result = await browser.commonpostMcp.generateAuthToken();
  if (result.error) {
    throw new Error(result.error);
  }
  if (!result.authToken) {
    throw new Error(t("generatedTokenEmpty", null, "Generated token was empty"));
  }
  return result.authToken;
}

async function saveStableAuthTokenValue(value, successMessage = t("saved", null, "Saved.")) {
  const stableAuthToken = value.trim();
  setStableAuthTokenStatus(t("saving", null, "Saving..."));
  const result = await browser.commonpostMcp.setStableAuthToken(stableAuthToken);
  if (result.error) {
    setStableAuthTokenStatus(result.error, true);
    return false;
  }
  stableAuthTokenInput.value = result.stableAuthToken || "";
  setStableAuthTokenStatus(successMessage);
  return true;
}

async function updateStoredStableAuthToken(value, successMessage) {
  setStableAuthTokenBusy(true);
  try {
    await saveStableAuthTokenValue(value, successMessage);
  } catch (e) {
    setStableAuthTokenStatus(errorText(e), true);
  }
  setStableAuthTokenBusy(false);
  updateStableAuthTokenControls();
}

async function generateAndStoreStableAuthToken(successMessage) {
  setStableAuthTokenBusy(true);
  try {
    const token = await requestGeneratedAuthToken();
    stableAuthTokenInput.value = token;
    await saveStableAuthTokenValue(token, successMessage);
  } catch (e) {
    setStableAuthTokenStatus(errorText(e), true);
  }
  setStableAuthTokenBusy(false);
  updateStableAuthTokenControls();
}

async function loadAuthenticationConfig() {
  try {
    const [current, stable] = await Promise.all([
      browser.commonpostMcp.getCurrentAuthToken(),
      browser.commonpostMcp.getStableAuthToken(),
    ]);
    currentAuthTokenInput.value = current.authToken || "";
    copyAuthTokenBtn.disabled = !currentAuthTokenInput.value;
    copyAuthTokenStatus.textContent = "";
    copyAuthTokenStatus.className = "save-status";

    stableAuthTokenInput.value = stable.stableAuthToken || "";
    useStableAuthTokenCheckbox.checked = !!stableAuthTokenInput.value;
    updateStableAuthTokenControls();
    setStableAuthTokenStatus("");
  } catch (e) {
    copyAuthTokenStatus.textContent = t("errorLoadingToken", [e.message], `Error loading token: ${e.message}`);
    copyAuthTokenStatus.className = "save-status error";
    setStableAuthTokenStatus(t("errorLoadingSetting", [e.message], `Error loading setting: ${e.message}`), true);
  }
}

copyAuthTokenBtn.addEventListener("click", async () => {
  copyAuthTokenStatus.textContent = "";
  copyAuthTokenStatus.className = "save-status";
  copyAuthTokenBtn.disabled = true;
  try {
    await navigator.clipboard.writeText(currentAuthTokenInput.value);
    copyAuthTokenStatus.textContent = t("copied", null, "Copied.");
  } catch (e) {
    copyAuthTokenStatus.textContent = errorText(e);
    copyAuthTokenStatus.className = "save-status error";
  }
  copyAuthTokenBtn.disabled = !currentAuthTokenInput.value;
});

useStableAuthTokenCheckbox.addEventListener("change", async () => {
  updateStableAuthTokenControls();
  if (useStableAuthTokenCheckbox.checked) {
    if (!stableAuthTokenInput.value.trim()) {
      await generateAndStoreStableAuthToken(t("generatedAndSaved", null, "Generated and saved."));
    } else {
      await updateStoredStableAuthToken(stableAuthTokenInput.value, t("saved", null, "Saved."));
    }
  } else {
    stableAuthTokenInput.value = "";
    await updateStoredStableAuthToken("", t("stableTokenCleared", null, "Stable token cleared."));
  }
});

stableAuthTokenInput.addEventListener("change", async () => {
  if (!useStableAuthTokenCheckbox.checked) {
    return;
  }
  if (!stableAuthTokenInput.value.trim()) {
    await generateAndStoreStableAuthToken(t("generatedAndSaved", null, "Generated and saved."));
  } else {
    await updateStoredStableAuthToken(stableAuthTokenInput.value, t("saved", null, "Saved."));
  }
});

generateStableAuthTokenBtn.addEventListener("click", async () => {
  await generateAndStoreStableAuthToken(t("generatedAndSaved", null, "Generated and saved."));
});

regenerateStableAuthTokenBtn.addEventListener("click", async () => {
  await generateAndStoreStableAuthToken(t("regeneratedAndSaved", null, "Regenerated and saved."));
});

let accountRestrictionInvalid = false;
const queueAccountSave = serialQueue();

function accountCheckboxes() {
  return Array.from(accountList.querySelectorAll('input[type="checkbox"]'));
}

// "All accounts" shows every box checked and greyed: the choice is the radio button. "Only the accounts checked
// below" opens the boxes. An unreadable restriction blocks every account until the user picks again: neither
// button is selected and the boxes are open, all unchecked.
function showAccountMode(mode) {
  accountModeAll.checked = mode === "all";
  accountModeOnly.checked = mode === "restricted";
  for (const cb of accountCheckboxes()) {
    cb.disabled = mode === "all";
    if (mode === "all") cb.checked = true;
  }
}

async function loadAccountAccess() {
  try {
    const data = await browser.commonpostMcp.getAccountAccessConfig();
    currentAccounts = data.accounts || [];
    accountRestrictionInvalid = data.mode === "invalid";

    if (currentAccounts.length === 0) {
      const empty = document.createElement("li");
      empty.textContent = t("noAccounts", null, "No accounts found.");
      accountList.replaceChildren(empty);
      return;
    }

    accountList.replaceChildren();
    for (const acct of currentAccounts) {
      const li = document.createElement("li");
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.id = "acct-" + acct.id;
      checkbox.value = acct.id;
      checkbox.checked = acct.allowed;
      checkbox.addEventListener("change", () => onAccountChange(checkbox));

      const label = document.createElement("label");
      label.htmlFor = checkbox.id;
      label.textContent = acct.name;

      const typeSpan = document.createElement("span");
      typeSpan.className = "account-type";
      typeSpan.textContent = t(ACCOUNT_TYPE_MESSAGES[acct.type], null, ACCOUNT_TYPE_LABELS[acct.type] || acct.type);
      label.appendChild(typeSpan);

      li.appendChild(checkbox);
      li.appendChild(label);
      accountList.appendChild(li);
    }

    showAccountMode(data.mode);
    if (accountRestrictionInvalid) {
      saveStatus.textContent = t("accountRestrictionUnreadable", null, "The saved account restriction could not be read: every account is blocked until you choose All accounts or check the accounts to allow.");
      saveStatus.className = "save-status error";
    } else {
      saveStatus.textContent = "";
      saveStatus.className = "save-status";
    }
  } catch (e) {
    const li = document.createElement("li");
    li.textContent = t("errorLoadingAccounts", [e.message], `Error loading accounts: ${e.message}`);
    accountList.replaceChildren(li);
  }
}

// Writes `allowedIds` ([] = all accounts, now and later). On failure the page reloads what is stored, so it never
// shows a choice that is not in force.
function saveAccounts(allowedIds, control) {
  return queueAccountSave(async () => {
    try {
      const result = await browser.commonpostMcp.setAccountAccess(allowedIds);
      if (result.error) throw new Error(result.error);
      accountRestrictionInvalid = false;
      saveStatus.textContent = "";
      saveStatus.className = "save-status";
      markSaved(control);
    } catch (e) {
      // The reload rebuilds the list: the mark goes on the box now on screen.
      await loadAccountAccess();
      markControl((control.id && document.getElementById(control.id)) || control, errorText(e), true);
    }
  });
}

accountModeAll.addEventListener("change", () => {
  if (!accountModeAll.checked) return;
  showAccountMode("all");
  saveAccounts([], accountModeAll);
});

// From "All accounts", every box is checked: the list written is every account there is now, so one added later
// stays hidden. Coming from an unreadable restriction no box is checked yet, and nothing is written until one is.
accountModeOnly.addEventListener("change", () => {
  if (!accountModeOnly.checked) return;
  showAccountMode("restricted");
  const checked = accountCheckboxes().filter((cb) => cb.checked).map((cb) => cb.value);
  if (checked.length === 0) {
    saveStatus.textContent = t("checkAccountsToAllow", null, "Check the accounts the assistant may use.");
    saveStatus.className = "save-status";
    return;
  }
  saveAccounts(checked, accountModeOnly);
});

// The last checked box cannot be cleared: an empty list would mean every account. The box is checked again and
// the mark says what to do instead. After an unreadable restriction neither choice is selected: checking a box
// selects "Only the accounts checked below", so what the page shows is what is written.
function onAccountChange(checkbox) {
  if (accountModeAll.checked) return;
  accountModeOnly.checked = true;
  const checked = accountCheckboxes().filter((cb) => cb.checked).map((cb) => cb.value);
  if (checked.length === 0) {
    checkbox.checked = true;
    markControl(checkbox, t("keepOneAccount", null, "Keep at least one account checked, or choose All accounts."), true);
    return;
  }
  saveAccounts(checked, checkbox);
}

async function loadToolAccess() {
  try {
    const data = await browser.commonpostMcp.getToolAccessConfig();
    currentTools = data.tools || [];
    const groupLabels = data.groups || {};
    const newTools = Array.isArray(data.newTools) ? data.newTools : [];
    newToolsNote.textContent = newTools.length
      ? t("newToolsNote", [newTools.join(", ")], `Added by an update and off because you restricted the tools: ${newTools.join(", ")}. Check one to turn it on.`)
      : "";
    newToolsNote.hidden = newTools.length === 0;
    // Tools that wait for the user's choice are shown, not folded away.
    if (newTools.length) toolDetails.open = true;

    if (currentTools.length === 0) {
      const empty = document.createElement("li");
      empty.textContent = t("noTools", null, "No tools found.");
      toolList.replaceChildren(empty);
      return;
    }

    toolList.replaceChildren();
    newToolBadges.length = 0;
    getMessagesLimitInput = null;
    getMessagesLimitStatus = null;

    // Tools arrive pre-sorted by group then CRUD order from the server.
    // Build grouped structure from tool metadata.
    let currentGroup = null;
    let currentCrud = null;

    for (const tool of currentTools) {
      const group = tool.group || "other";
      const crud = tool.crud || "other";

      // New group header
      if (group !== currentGroup) {
        currentGroup = group;
        currentCrud = null;
        const header = document.createElement("li");
        header.className = "tool-group-header";
        header.textContent = addonLabel("toolGroup_" + group, groupLabels[group] || group.charAt(0).toUpperCase() + group.slice(1));
        toolList.appendChild(header);
      }

      // New CRUD sub-header within group
      if (crud !== currentCrud) {
        currentCrud = crud;
        const subHeader = document.createElement("li");
        subHeader.className = "tool-crud-header";
        subHeader.textContent = t(CRUD_MESSAGES[crud], null, CRUD_LABELS[crud] || crud.charAt(0).toUpperCase() + crud.slice(1));
        toolList.appendChild(subHeader);
      }

      const li = document.createElement("li");
      if (tool.name === "getMessages") {
        li.className = "tool-with-option";
      }
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.id = "tool-" + tool.name;
      checkbox.value = tool.name;
      checkbox.checked = tool.enabled;
      if (tool.undisableable) {
        checkbox.disabled = true;
      }
      checkbox.addEventListener("change", () => {
        saveToolsStatus.textContent = "";
        updateToolSummary();
        saveTools(checkbox);
        if (tool.name === "getMessages" && getMessagesLimitInput) {
          getMessagesLimitInput.disabled = !checkbox.checked;
          if (checkbox.checked) {
            validateGetMessagesLimitInput();
          } else {
            getMessagesLimitInput.removeAttribute("aria-invalid");
            if (getMessagesLimitStatus) getMessagesLimitStatus.textContent = "";
          }
        }
      });

      const label = document.createElement("label");
      label.htmlFor = checkbox.id;
      // The tool's title in words, then its name as clients see it.
      label.textContent = tool.title ? addonLabel("toolTitle_" + tool.name, tool.title) : tool.name;
      if (tool.title) {
        const nameSpan = document.createElement("code");
        nameSpan.className = "tool-name";
        nameSpan.textContent = tool.name;
        label.append(" ", nameSpan);
      }
      if (tool.undisableable) {
        const lockSpan = document.createElement("span");
        lockSpan.className = "account-type";
        lockSpan.textContent = t("toolRequired", null, "required");
        label.appendChild(lockSpan);
      }
      if (tool.isNew) {
        const newSpan = document.createElement("span");
        newSpan.className = "account-type";
        newToolBadges.push(newSpan);
        newSpan.textContent = t("toolNew", null, "new");
        label.appendChild(newSpan);
      }

      li.appendChild(checkbox);
      li.appendChild(label);
      if (tool.name === "getMessages") {
        const option = document.createElement("div");
        option.className = "tool-option";

        const limitLabel = document.createElement("label");
        limitLabel.htmlFor = "getMessagesLimit";
        // headersOnly reads headers only, up to its own fixed limit
        limitLabel.textContent = t("getMessagesLimitLabel", null, "Max full messages per call");

        getMessagesLimitInput = document.createElement("input");
        getMessagesLimitInput.type = "text";
        getMessagesLimitInput.inputMode = "numeric";
        getMessagesLimitInput.id = "getMessagesLimit";
        getMessagesLimitInput.dataset.min = String(tool.getMessagesLimitMin || data.getMessagesLimitMin || 1);
        getMessagesLimitInput.dataset.max = String(tool.getMessagesLimitMax || data.getMessagesLimitMax || 20);
        getMessagesLimitInput.value = String(tool.getMessagesLimit || data.getMessagesLimit || 10);
        getMessagesLimitInput.disabled = !checkbox.checked;
        getMessagesLimitInput.addEventListener("input", () => {
          saveToolsStatus.textContent = "";
          validateGetMessagesLimitInput();
        });
        getMessagesLimitInput.addEventListener("change", () => saveTools(getMessagesLimitInput));

        const rangeNote = document.createElement("span");
        rangeNote.className = "range-note";
        rangeNote.textContent = `1-${getMessagesLimitInput.dataset.max}`;

        getMessagesLimitStatus = document.createElement("div");
        getMessagesLimitStatus.className = "tool-limit-error";

        option.appendChild(limitLabel);
        option.appendChild(getMessagesLimitInput);
        option.appendChild(rangeNote);
        li.appendChild(option);
        li.appendChild(getMessagesLimitStatus);
      }
      toolList.appendChild(li);
    }

    saveToolsStatus.textContent = "";
    updateToolSummary();
  } catch (e) {
    const li = document.createElement("li");
    li.textContent = t("errorLoadingTools", [e.message], `Error loading tools: ${e.message}`);
    toolList.replaceChildren(li);
  }
}

const queueToolSave = serialQueue();

// Writes the whole tool choice. A getMessages limit that is not valid is not sent: the stored one stays, and the
// field says what is wrong. Saving makes every tool known, so the tools marked "new" stop waiting for a choice.
function saveTools(control) {
  return queueToolSave(async () => {
    const disabled = Array.from(toolList.querySelectorAll('input[type="checkbox"]'))
      .filter((cb) => !cb.checked && !cb.disabled)
      .map((cb) => cb.value);
    let getMessagesLimit;
    if (getMessagesLimitInput && !getMessagesLimitInput.disabled) {
      getMessagesLimit = validateGetMessagesLimitInput();
      if (getMessagesLimit === null) {
        getMessagesLimit = undefined;
        if (control === getMessagesLimitInput) return;
      }
    }
    try {
      const result = await browser.commonpostMcp.setToolAccess(disabled, getMessagesLimit);
      if (result.error) throw new Error(result.error);
      saveToolsStatus.textContent = "";
      saveToolsStatus.className = "save-status";
      newToolsNote.hidden = true;
      for (const badge of newToolBadges.splice(0)) badge.remove();
      markSaved(control);
    } catch (e) {
      await loadToolAccess();
      saveToolsStatus.textContent = errorText(e);
      saveToolsStatus.className = "save-status error";
    }
  });
}

const blockSkipReviewCheckbox = document.getElementById("blockSkipReview");
const blockCalendarSkipReviewCheckbox = document.getElementById("blockCalendarSkipReview");
const saveSkipReviewStatus = document.getElementById("saveSkipReviewStatus");

// Two blocks, written together when either box changes. Until it is set, the block for events and tasks
// follows the one for mail and shows its value; writing both lets each box keep what it shows.
async function loadSkipReviewPref() {
  try {
    const [{ blockSkipReview }, { blockCalendarSkipReview }] = await Promise.all([
      browser.commonpostMcp.getBlockSkipReview(),
      browser.commonpostMcp.getBlockCalendarSkipReview(),
    ]);
    blockSkipReviewCheckbox.checked = !!blockSkipReview;
    blockCalendarSkipReviewCheckbox.checked = !!blockCalendarSkipReview;
    blockSkipReviewCheckbox.disabled = false;
    blockCalendarSkipReviewCheckbox.disabled = false;
    saveSkipReviewStatus.textContent = "";
  } catch (e) {
    saveSkipReviewStatus.textContent = t("errorLoadingSetting", [e.message], `Error loading setting: ${e.message}`);
    saveSkipReviewStatus.className = "save-status error";
  }
}

const queueSkipReviewSave = serialQueue();

function saveSkipReview(control) {
  return queueSkipReviewSave(async () => {
    try {
      // The block for events and tasks first: while it is not set it follows
      // the one for mail, so writing the mail block alone could lift it.
      let result = await browser.commonpostMcp.setBlockCalendarSkipReview(blockCalendarSkipReviewCheckbox.checked);
      if (!result.error) {
        result = await browser.commonpostMcp.setBlockSkipReview(blockSkipReviewCheckbox.checked);
      }
      if (result.error) throw new Error(result.error);
      markSaved(control);
    } catch (e) {
      await loadSkipReviewPref();
      markControl(control, errorText(e), true);
    }
  });
}
blockSkipReviewCheckbox.addEventListener("change", () => saveSkipReview(blockSkipReviewCheckbox));
blockCalendarSkipReviewCheckbox.addEventListener("change", () => saveSkipReview(blockCalendarSkipReviewCheckbox));

// --- Filter rules that send mail ---
// One boolean preference (blockFilterForwardReply): true = "block" (default),
// false = "confirm" (the user is asked in a Thunderbird dialog each time).
const filterSendRulePolicyRadios = document.querySelectorAll('input[name="filterSendRulePolicy"]');
const saveFilterSendRulePolicyStatus = document.getElementById("saveFilterSendRulePolicyStatus");

async function loadFilterSendRulePolicy() {
  try {
    const { blockFilterForwardReply } = await browser.commonpostMcp.getBlockFilterForwardReply();
    const policy = blockFilterForwardReply === false ? "confirm" : "block";
    for (const radio of filterSendRulePolicyRadios) {
      radio.checked = radio.value === policy;
      radio.disabled = false;
    }
    saveFilterSendRulePolicyStatus.textContent = "";
  } catch (e) {
    saveFilterSendRulePolicyStatus.textContent = t("errorLoadingSetting", [e.message], `Error loading setting: ${e.message}`);
    saveFilterSendRulePolicyStatus.className = "save-status error";
  }
}

const queueFilterPolicySave = serialQueue();

for (const radio of filterSendRulePolicyRadios) {
  radio.addEventListener("change", () => {
    if (!radio.checked) return;
    queueFilterPolicySave(async () => {
      try {
        const result = await browser.commonpostMcp.setBlockFilterForwardReply(radio.value === "block");
        if (result.error) throw new Error(result.error);
        markSaved(radio);
      } catch (e) {
        await loadFilterSendRulePolicy();
        markControl(radio, errorText(e), true);
      }
    });
  });
}

// --- Encrypted messages ---
const allowEncryptedContentCheckbox = document.getElementById("allowEncryptedContent");
const saveEncryptedContentStatus = document.getElementById("saveEncryptedContentStatus");

async function loadEncryptedContentPref() {
  try {
    const { allowEncryptedContent } = await browser.commonpostMcp.getAllowEncryptedContent();
    allowEncryptedContentCheckbox.checked = allowEncryptedContent === true;
    allowEncryptedContentCheckbox.disabled = false;
    saveEncryptedContentStatus.textContent = "";
  } catch (e) {
    saveEncryptedContentStatus.textContent = t("errorLoadingSetting", [e.message], `Error loading setting: ${e.message}`);
    saveEncryptedContentStatus.className = "save-status error";
  }
}

const queueEncryptedSave = serialQueue();

allowEncryptedContentCheckbox.addEventListener("change", () => queueEncryptedSave(async () => {
  try {
    const result = await browser.commonpostMcp.setAllowEncryptedContent(allowEncryptedContentCheckbox.checked);
    if (result.error) throw new Error(result.error);
    markSaved(allowEncryptedContentCheckbox);
  } catch (e) {
    await loadEncryptedContentPref();
    markControl(allowEncryptedContentCheckbox, errorText(e), true);
  }
}));

// --- Bulk moves and deletions ---
// One number preference (confirmBulkMessageChanges): from that many messages, deleteMessages and the moves of
// updateMessage wait for the user's confirmation in Thunderbird; 0 = never (the default).
const confirmBulkInput = document.getElementById("confirmBulkMessageChanges");
const saveBulkConfirmStatus = document.getElementById("saveBulkConfirmStatus");

async function loadBulkConfirmPref() {
  try {
    const { confirmBulkMessageChanges } = await browser.commonpostMcp.getConfirmBulkMessageChanges();
    confirmBulkInput.value = String(Number.isInteger(confirmBulkMessageChanges) ? confirmBulkMessageChanges : 0);
    confirmBulkInput.disabled = false;
    saveBulkConfirmStatus.textContent = "";
  } catch (e) {
    saveBulkConfirmStatus.textContent = t("errorLoadingSetting", [e.message], `Error loading setting: ${e.message}`);
    saveBulkConfirmStatus.className = "save-status error";
  }
}

const queueBulkConfirmSave = serialQueue();

confirmBulkInput.addEventListener("change", () => queueBulkConfirmSave(async () => {
  try {
    const value = Number(String(confirmBulkInput.value).trim() || "0");
    const result = await browser.commonpostMcp.setConfirmBulkMessageChanges(value);
    if (result.error) throw new Error(result.error);
    markSaved(confirmBulkInput);
  } catch (e) {
    await loadBulkConfirmPref();
    markControl(confirmBulkInput, errorText(e), true);
  }
}));

loadServerInfo().catch(e => console.error("commonpost-mcp options:", "loadServerInfo failed:", e));
loadFilterSendRulePolicy().catch(e => console.error("commonpost-mcp options:", "loadFilterSendRulePolicy failed:", e));
loadBulkConfirmPref().catch(e => console.error("commonpost-mcp options:", "loadBulkConfirmPref failed:", e));
loadEncryptedContentPref().catch(e => console.error("commonpost-mcp options:", "loadEncryptedContentPref failed:", e));
loadAuthenticationConfig().catch(e => console.error("commonpost-mcp options:", "loadAuthenticationConfig failed:", e));
loadAccountAccess().catch(e => console.error("commonpost-mcp options:", "loadAccountAccess failed:", e));
loadToolAccess().catch(e => console.error("commonpost-mcp options:", "loadToolAccess failed:", e));
loadSkipReviewPref().catch(e => console.error("commonpost-mcp options:", "loadSkipReviewPref failed:", e));

const listenAllCheckbox = document.getElementById("listenAll");
const listenAllPanel = document.getElementById("listenAllPanel");
const listenAllowFromInput = document.getElementById("listenAllowFrom");
const listenAllConfirmRow = document.getElementById("listenAllConfirmRow");
const listenAllConfirmBtn = document.getElementById("listenAllConfirmBtn");
const listenAllCancelBtn = document.getElementById("listenAllCancelBtn");
const saveListenAllStatus = document.getElementById("saveListenAllStatus");
// Whether listening on all interfaces is saved as on. Checking the box only opens the panel: the list of
// addresses allowed to connect and a "Turn on" button. Clearing it saves at once.
let listenAllSaved = false;

function showListenAllPanel(open, pending) {
  listenAllPanel.hidden = !open;
  listenAllConfirmRow.hidden = !pending;
}

async function loadListenAllPref() {
  try {
    const [{ listenAll }, { allowFrom, errors }] = await Promise.all([
      browser.commonpostMcp.getListenAll(),
      browser.commonpostMcp.getListenAllowFrom(),
    ]);
    listenAllSaved = !!listenAll;
    listenAllCheckbox.checked = listenAllSaved;
    listenAllowFromInput.value = allowFrom || "";
    showListenAllPanel(listenAllSaved, false);
    listenAllCheckbox.disabled = false;
    // A stored list that is not valid: the server listens on this computer only (loadServerInfo says so too).
    const problem = listenAllSaved && errors && errors.length ? errors.join("; ") : "";
    if (problem || !saveListenAllStatus.textContent) {
      saveListenAllStatus.textContent = problem;
      saveListenAllStatus.className = problem ? "save-status error" : "save-status";
    }
  } catch (e) {
    saveListenAllStatus.textContent = t("errorLoadingSetting", [e.message], `Error loading setting: ${e.message}`);
    saveListenAllStatus.className = "save-status error";
  }
}

const queueListenAllSave = serialQueue();

listenAllCheckbox.addEventListener("change", () => {
  if (listenAllCheckbox.checked) {
    if (listenAllSaved) return;
    showListenAllPanel(true, true);
    listenAllowFromInput.focus();
    return;
  }
  showListenAllPanel(false, false);
  if (!listenAllSaved) return;
  return queueListenAllSave(async () => {
    try {
      const result = await browser.commonpostMcp.setListenAll(false);
      if (result.error) throw new Error(result.error);
      listenAllSaved = false;
      saveListenAllStatus.textContent = "";
      saveListenAllStatus.className = "save-status";
      markSaved(listenAllCheckbox);
      await loadServerInfo();
    } catch (e) {
      await loadListenAllPref();
      markControl(listenAllCheckbox, errorText(e), true);
    }
  });
});

// Saves the list, then turns listening on all interfaces on; the server restarts with the list.
listenAllConfirmBtn.addEventListener("click", () => queueListenAllSave(async () => {
  listenAllConfirmBtn.disabled = true;
  try {
    let result = await browser.commonpostMcp.setListenAllowFrom(listenAllowFromInput.value);
    if (result.error) {
      markControl(listenAllowFromInput, result.error, true);
      return;
    }
    listenAllowFromInput.value = result.allowFrom || listenAllowFromInput.value;
    result = await browser.commonpostMcp.setListenAll(true);
    if (result.error) throw new Error(result.error);
    listenAllSaved = true;
    showListenAllPanel(true, false);
    saveListenAllStatus.textContent = "";
    saveListenAllStatus.className = "save-status";
    markSaved(listenAllCheckbox);
    await loadServerInfo();
  } catch (e) {
    await loadListenAllPref();
    markControl(listenAllCheckbox, errorText(e), true);
  } finally {
    listenAllConfirmBtn.disabled = false;
  }
}));

listenAllCancelBtn.addEventListener("click", () => {
  listenAllCheckbox.checked = false;
  showListenAllPanel(false, false);
});

// While on, a changed list is saved at once and the server restarts with it; a list that is refused is not
// written, and the field says why.
listenAllowFromInput.addEventListener("change", () => {
  if (!listenAllSaved) return;
  return queueListenAllSave(async () => {
    try {
      const result = await browser.commonpostMcp.setListenAllowFrom(listenAllowFromInput.value);
      if (result.error) {
        markControl(listenAllowFromInput, result.error, true);
        return;
      }
      listenAllowFromInput.value = result.allowFrom || listenAllowFromInput.value;
      markSaved(listenAllowFromInput);
      await loadServerInfo();
    } catch (e) {
      markControl(listenAllowFromInput, errorText(e), true);
    }
  });
});

loadListenAllPref();

// --- Retry a failed start (#179) ---
retryStartBtn.addEventListener("click", async () => {
  retryStartBtn.disabled = true;
  retryStartStatus.textContent = t("starting", null, "Starting...");
  retryStartStatus.className = "save-status";
  try {
    const result = await browser.commonpostMcp.retryStart();
    if (result && result.success) {
      retryStartStatus.textContent = result.alreadyRunning
        ? t("alreadyRunning", null, "Already running.")
        : t("started", null, "Started.");
    } else {
      const reason = (result && result.error) || t("unknownError", null, "unknown error");
      retryStartStatus.textContent = t("retryFailed", [reason], `Failed: ${reason}`);
      retryStartStatus.className = "save-status error";
    }
  } catch (e) {
    retryStartStatus.textContent = errorText(e);
    retryStartStatus.className = "save-status error";
  }
  retryStartBtn.disabled = false;
  await loadServerInfo();
  // The session token and connection file change on a successful start.
  loadAuthenticationConfig().catch(e => console.error("commonpost-mcp options:", "loadAuthenticationConfig failed:", e));
});

// --- Bridge (the MCP bridges that connected since Thunderbird started) ---
const bridgeThresholds = document.getElementById("bridgeThresholds");
const bridgeEmpty = document.getElementById("bridgeEmpty");
const bridgeList = document.getElementById("bridgeList");
const bridgeRefreshBtn = document.getElementById("bridgeRefreshBtn");
const bridgeRefreshStatus = document.getElementById("bridgeRefreshStatus");

// Checked again here: only a release page of this repository is ever linked.
const BRIDGE_RELEASE_URL_PATTERN = /^https:\/\/github\.com\/commonpost\/thunderbird-mcp\/releases\/(tag\/v\d{1,6}\.\d{1,6}\.\d{1,6}|latest)$/;
const BRIDGE_PACKAGING_LABELS = {
  mcpb: ".mcpb bundle (Claude Desktop)",
  file: "mcp-bridge.cjs file",
};
const BRIDGE_PACKAGING_MESSAGES = {
  mcpb: "bridgePackagingMcpb",
  file: "bridgePackagingFile",
};
const BRIDGE_STATE_LABELS = {
  "up-to-date": "Up to date.",
  "newer-available": "Newer version available: this bridge works, the update is optional.",
  "update-recommended": "Update recommended.",
  "unversioned": "Update recommended: this bridge does not report a readable version.",
  "development": "Development build: not checked.",
  "refused": "Refused: older than the security floor of this add-on (no tool works with it).",
  "newer-than-add-on": "Newer than this add-on: in Add-ons and Themes, choose Check for Updates in the gear menu, then restart Thunderbird.",
};
const BRIDGE_STATE_MESSAGES = {
  "up-to-date": "bridgeStateUpToDate",
  "newer-available": "bridgeStateNewerAvailable",
  "update-recommended": "bridgeStateUpdateRecommended",
  "unversioned": "bridgeStateUnversioned",
  "development": "bridgeStateDevelopment",
  "refused": "bridgeStateRefused",
  "newer-than-add-on": "bridgeStateNewerThanAddOn",
};
// How to update, step by step, with a direct link to the file: a user sent to the release page has to pick one file
// out of seven and still find where it goes. A step is a message key and its English as a list of parts: text,
// or { code } for a command or a name (see tParts).
const BRIDGE_UPDATE_STEPS = {
  mcpb: [
    { key: "bridgeStepMcpbOpen", text: ["Open the downloaded file with Claude Desktop: it replaces the installed bundle. If it does not open there (Windows), use Settings > Extensions > Advanced settings > Install Extension."] },
  ],
  file: [
    {
      key: "bridgeStepFileReplace",
      text: ["Put the downloaded file in place of the ", { code: "mcp-bridge.cjs" }, " that your MCP client starts: same name, same folder."],
      where: [
        { key: "bridgeWhereClaudeCode", text: ["Claude Code: ", { code: "claude mcp list" }, " names the server, ", { code: "claude mcp get <name>" }, " shows the path."] },
        { key: "bridgeWhereOtherClients", text: ["Other clients: the path is in the arguments of the server, in the MCP configuration of the client."] },
      ],
    },
    { key: "bridgeStepRestart", text: ["Restart the MCP client, or reconnect the server (in Claude Code: ", { code: "/mcp" }, ")."] },
  ],
};
const BRIDGE_PLUGIN_NOTE = ["Claude Code with the Commonpost plugin: nothing to download. Run ", { code: "/plugin marketplace update commonpost" }, ", then ", { code: "/reload-plugins" }, "."];

// Parts: text, { code } or an element (a link).
function bridgeRich(el, parts) {
  for (const part of parts) {
    if (typeof part === "string") {
      el.append(part);
    } else if (part.nodeType) {
      el.append(part);
    } else {
      const code = document.createElement("code");
      code.textContent = part.code;
      el.append(code);
    }
  }
  return el;
}

// A direct link to the file of the release the add-on points at: the .mcpb is named after the bridge version it
// carries, mcp-bridge.cjs after nothing. Built only from a release URL that passed BRIDGE_RELEASE_URL_PATTERN.
function bridgeDownload(bridge, currentBridgeVersion) {
  const m = /\/releases\/(?:tag\/(v\d{1,6}\.\d{1,6}\.\d{1,6})|latest)$/.exec(bridge.releaseUrl);
  if (!m) return null;
  const base = "https://github.com/commonpost/thunderbird-mcp/releases/" + (m[1] ? `download/${m[1]}/` : "latest/download/");
  if (bridge.packaging !== "mcpb") return { name: "mcp-bridge.cjs", url: base + "mcp-bridge.cjs" };
  const current = validBridgeVersion(currentBridgeVersion);
  if (!current) return null;
  const name = `commonpost-mcp-v${current}.mcpb`;
  return { name, url: base + name };
}

function bridgeLink(url, text) {
  const link = document.createElement("a");
  link.href = url;
  link.textContent = text;
  link.addEventListener("click", (event) => {
    event.preventDefault();
    browser.windows.openDefaultBrowser(url).catch((e) => console.error("commonpost-mcp options:", "openDefaultBrowser failed:", e));
  });
  return link;
}

function bridgeVersionLabel(bridge) {
  if (bridge.version === null) {
    return bridge.packaging === "none"
      ? t("bridgeVersionNotReported", null, "not reported (bridge 0.11 or older, or another HTTP client)")
      : t("bridgeVersionUnreadable", null, "unreadable");
  }
  return bridge.version === "0.0.0" ? t("bridgeVersionDevelopment", null, "development build (0.0.0)") : bridge.version;
}

function bridgeLine(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div;
}

const BRIDGE_VERSION_PATTERN = /^\d{1,6}\.\d{1,6}\.\d{1,6}$/;

function validBridgeVersion(version) {
  return typeof version === "string" && BRIDGE_VERSION_PATTERN.test(version) ? version : null;
}

function bridgeStatusLabel(bridge, currentBridgeVersion) {
  const current = validBridgeVersion(currentBridgeVersion);
  if (bridge.state === "newer-available" && current) {
    return t("bridgeStateNewerAvailableVersion", [current], `Newer version available (${current}): this bridge works, the update is optional.`);
  }
  return t(BRIDGE_STATE_MESSAGES[bridge.state], null, BRIDGE_STATE_LABELS[bridge.state] || bridge.state);
}

function renderBridge(bridge, currentBridgeVersion) {
  const li = document.createElement("li");
  li.className = "bridge-entry";
  const version = bridgeVersionLabel(bridge);
  li.appendChild(bridgeLine(t("bridgeLineVersion", [version], `Version: ${version}`)));
  const packaging = t(BRIDGE_PACKAGING_MESSAGES[bridge.packaging], null, BRIDGE_PACKAGING_LABELS[bridge.packaging])
    || t("bridgePackagingUnknown", null, "unknown");
  li.appendChild(bridgeLine(t("bridgeLineInstalledAs", [packaging], `Installed as: ${packaging}`)));
  if (bridge.profile) {
    li.appendChild(bridgeLine(t("bridgeLineProfile", [bridge.profile], `Profile: ${bridge.profile}`)));
  } else if (bridge.profileInvalid) {
    li.appendChild(bridgeLine(t("bridgeLineProfileInvalid", null, "Profile: invalid (ignored)")));
  }
  const lastSeen = new Date(bridge.lastSeen).toLocaleString();
  li.appendChild(bridgeLine(t("bridgeLineLastSeen", [lastSeen], `Last seen: ${lastSeen}`)));
  const status = bridgeStatusLabel(bridge, currentBridgeVersion);
  li.appendChild(bridgeLine(t("bridgeLineStatus", [status], `Status: ${status}`)));
  const needsUpdate = ["newer-available", "update-recommended", "unversioned", "refused"].includes(bridge.state);
  const releaseOk = BRIDGE_RELEASE_URL_PATTERN.test(bridge.releaseUrl);
  if (needsUpdate) {
    li.appendChild(bridgeLine(t("bridgeToUpdate", null, "To update this bridge:")));
    const steps = document.createElement("ol");
    steps.className = "bridge-steps";
    const download = releaseOk ? bridgeDownload(bridge, currentBridgeVersion) : null;
    const first = document.createElement("li");
    if (download) {
      bridgeRich(first, tParts("bridgeStepDownload", ["Download ", bridgeLink(download.url, download.name), "."]));
    } else {
      first.textContent = bridge.packaging === "mcpb"
        ? t("bridgeStepDownloadMcpbFromRelease", null, "Download the .mcpb bundle from the release of this add-on, on the Releases page of github.com/commonpost/thunderbird-mcp.")
        : t("bridgeStepDownloadFileFromRelease", null, "Download mcp-bridge.cjs from the release of this add-on, on the Releases page of github.com/commonpost/thunderbird-mcp.");
    }
    steps.appendChild(first);
    for (const step of BRIDGE_UPDATE_STEPS[bridge.packaging === "mcpb" ? "mcpb" : "file"]) {
      const item = bridgeRich(document.createElement("li"), tParts(step.key, step.text));
      if (step.where) {
        const where = document.createElement("ul");
        for (const place of step.where) where.appendChild(bridgeRich(document.createElement("li"), tParts(place.key, place.text)));
        item.appendChild(where);
      }
      steps.appendChild(item);
    }
    li.appendChild(steps);
    if (bridge.packaging !== "mcpb") li.appendChild(bridgeRich(bridgeLine(""), tParts("bridgePluginNote", BRIDGE_PLUGIN_NOTE)));
  }
  if ((needsUpdate || bridge.state === "newer-than-add-on") && releaseOk) {
    const line = bridgeLine((needsUpdate ? t("bridgeReleaseNotes", null, "Release notes:") : t("bridgeReleasePage", null, "Release page:")) + " ");
    line.appendChild(bridgeLink(bridge.releaseUrl, bridge.releaseUrl));
    li.appendChild(line);
  }
  return li;
}

async function loadBridgeStatus() {
  try {
    const status = await browser.commonpostMcp.getBridgeStatus();
    const sentences = [status.extensionVersion
      ? t("bridgeThresholdWithVersion", [status.extensionVersion, status.minBridgeVersion], `This add-on (version ${status.extensionVersion}) recommends bridge ${status.minBridgeVersion} or newer.`)
      : t("bridgeThreshold", [status.minBridgeVersion], `This add-on recommends bridge ${status.minBridgeVersion} or newer.`)];
    if (status.securityFloor !== "0.0.0") {
      sentences.push(t("bridgeThresholdFloor", [status.securityFloor], `It refuses bridges older than ${status.securityFloor}.`));
    }
    const current = validBridgeVersion(status.currentBridgeVersion);
    if (current) sentences.push(t("bridgeThresholdPublished", [current], `The bridge published with it is ${current}.`));
    bridgeThresholds.textContent = sentences.join(" ");
    bridgeList.replaceChildren(...status.bridges.map((bridge) => renderBridge(bridge, status.currentBridgeVersion)));
    bridgeEmpty.hidden = status.bridges.length > 0;
    bridgeRefreshStatus.textContent = "";
    bridgeRefreshStatus.className = "save-status";
  } catch (e) {
    bridgeRefreshStatus.textContent = errorText(e);
    bridgeRefreshStatus.className = "save-status error";
  }
}

bridgeRefreshBtn.addEventListener("click", () => {
  loadBridgeStatus().catch(e => console.error("commonpost-mcp options:", "loadBridgeStatus failed:", e));
});
loadBridgeStatus().catch(e => console.error("commonpost-mcp options:", "loadBridgeStatus failed:", e));

// --- Reports from assistants (saved by the reportProblem tool; nothing leaves before the user sends it) ---
const reportEmpty = document.getElementById("reportEmpty");
const reportList = document.getElementById("reportList");
const reportRefreshBtn = document.getElementById("reportRefreshBtn");
const reportStatus = document.getElementById("reportStatus");

// Checked again here: only a new issue of this repository is ever opened.
const REPORT_ISSUE_URL_PATTERN = /^https:\/\/github\.com\/commonpost\/thunderbird-mcp\/issues\/new\?title=[^&#\s]*&body=[^&#\s]*$/;

function setReportStatus(text, error = false) {
  reportStatus.textContent = text;
  reportStatus.className = error ? "save-status error" : "save-status";
}

function reportButton(text, secondary, onClick) {
  const button = document.createElement("button");
  button.textContent = text;
  if (secondary) button.className = "secondary";
  button.addEventListener("click", () => {
    setReportStatus("");
    onClick().catch((e) => setReportStatus(errorText(e), true));
  });
  return button;
}

function renderReport(report) {
  const li = document.createElement("li");
  li.className = "bridge-entry";
  const kind = report.kind === "bug" ? t("reportKindBug", null, "Bug") : t("reportKindSuggestion", null, "Suggestion");
  const head = bridgeLine(`${kind} \u2014 ${new Date(report.at).toLocaleString()}`);
  li.appendChild(head);
  const text = document.createElement("pre");
  text.className = "report-text";
  text.textContent = report.text;
  li.appendChild(text);
  if (report.mail) {
    const when = new Date(report.mail.at).toLocaleString();
    li.appendChild(bridgeLine(report.mail.mode === "sent"
      ? t("reportMailSent", [when], `Sent to the maintainers on ${when}.`)
      : t("reportMailDraft", [when], `A draft was saved on ${when}.`)));
  }
  const row = document.createElement("div");
  row.className = "save-row";
  if (REPORT_ISSUE_URL_PATTERN.test(report.issueUrl)) {
    row.appendChild(reportButton(t("reportOpen", null, "Open as a GitHub issue"), false, async () => {
      await browser.windows.openDefaultBrowser(report.issueUrl);
      showReports(await browser.commonpostMcp.deleteProblemReport(report.id));
      setReportStatus(t("reportOpened", null, "Opened in your browser and removed from this list: nothing is sent until you submit it there."));
    }));
  }
  row.appendChild(reportButton(t("reportMail", null, "Send by email"), row.children.length > 0, async () => {
    showReports(await browser.commonpostMcp.mailProblemReport(report.id));
    setReportStatus(t("reportMailed", null, "Opened in a message window and removed from this list: nothing is sent until you send that message. It will come from your own address."));
  }));
  row.appendChild(reportButton(t("copy", null, "Copy"), true, async () => {
    await navigator.clipboard.writeText(report.text);
    setReportStatus(t("copied", null, "Copied."));
  }));
  row.appendChild(reportButton(t("reportDelete", null, "Delete"), true, async () => {
    showReports(await browser.commonpostMcp.deleteProblemReport(report.id));
  }));
  li.appendChild(row);
  return li;
}

function showReports(data) {
  if (data.error) throw new Error(data.error);
  reportList.replaceChildren(...data.reports.map(renderReport));
  reportEmpty.hidden = data.reports.length > 0;
}

async function loadReports() {
  try {
    showReports(await browser.commonpostMcp.getProblemReports());
    setReportStatus("");
  } catch (e) {
    setReportStatus(errorText(e), true);
  }
}

// The folders where saveDir may save: saved when the field is left; a list that is refused is not written,
// and the field says why.
const saveFoldersList = document.getElementById("saveFoldersList");
const saveFoldersEmpty = document.getElementById("saveFoldersEmpty");
const saveFoldersAddBtn = document.getElementById("saveFoldersAddBtn");
const saveFolderPathInput = document.getElementById("saveFolderPath");
const saveFolderPathBtn = document.getElementById("saveFolderPathBtn");
const saveFoldersStatus = document.getElementById("saveFoldersStatus");
let saveFolders = [];
let saveFolderRemoveButtons = [];

saveFolderPathInput.placeholder = /^Win/.test(navigator.platform) ? "C:\\Users\\…\\Documents\\Clients" : "/home/…/Documents/clients";

function setSaveFoldersStatus(text, error = false) {
  saveFoldersStatus.textContent = text;
  saveFoldersStatus.className = error ? "save-status error" : "save-status";
}

function setSaveFoldersDisabled(disabled) {
  saveFoldersAddBtn.disabled = disabled;
  saveFolderPathInput.disabled = disabled;
  saveFolderPathBtn.disabled = disabled;
  for (const button of saveFolderRemoveButtons) button.disabled = disabled;
}

function renderSaveFolders(text) {
  saveFolders = (text || "").split("\n").filter(Boolean);
  saveFoldersList.textContent = "";
  saveFolderRemoveButtons = [];
  for (const folder of saveFolders) {
    const li = document.createElement("li");
    li.className = "save-folder";
    const path = document.createElement("code");
    path.textContent = folder;
    li.appendChild(path);
    const remove = document.createElement("button");
    remove.className = "secondary";
    remove.textContent = t("saveFoldersRemove", null, "Remove");
    remove.setAttribute("aria-label", `${remove.textContent}: ${folder}`);
    remove.addEventListener("click", () => {
      storeSaveFolders(saveFolders.filter((f) => f !== folder), t("saveFoldersRemoved", [folder], `Removed: ${folder}`));
    });
    li.appendChild(remove);
    saveFolderRemoveButtons.push(remove);
    saveFoldersList.appendChild(li);
  }
  saveFoldersEmpty.hidden = saveFolders.length > 0;
}

async function loadSaveFolders() {
  try {
    const { saveFolders: text } = await browser.commonpostMcp.getSaveFolders();
    renderSaveFolders(text);
    setSaveFoldersDisabled(false);
    setSaveFoldersStatus("");
  } catch (e) {
    setSaveFoldersStatus(t("errorLoadingSetting", [e.message], `Error loading setting: ${e.message}`), true);
  }
}

const queueSaveFoldersSave = serialQueue();

// Stores the whole list; the add-on checks every line again and answers the list as it kept it.
function storeSaveFolders(folders, done) {
  return queueSaveFoldersSave(async () => {
    setSaveFoldersDisabled(true);
    try {
      const result = await browser.commonpostMcp.setSaveFolders(folders.join("\n"));
      if (result.error) {
        setSaveFoldersStatus(result.error, true);
        return false;
      }
      renderSaveFolders(result.saveFolders);
      setSaveFoldersStatus(`\u2713 ${done}`);
      return true;
    } catch (e) {
      setSaveFoldersStatus(errorText(e), true);
      return false;
    } finally {
      setSaveFoldersDisabled(false);
    }
  });
}

function addSaveFolder(folder) {
  return storeSaveFolders([...saveFolders, folder], t("saveFoldersAdded", [folder], `Added: ${folder}`));
}

saveFoldersAddBtn.addEventListener("click", async () => {
  setSaveFoldersStatus("");
  try {
    const picked = await browser.commonpostMcp.pickSaveFolder(t("saveFoldersPickTitle", null, "Folder where assistants may save"));
    if (picked.error) setSaveFoldersStatus(picked.error, true);
    else if (picked.path) await addSaveFolder(picked.path);
  } catch (e) {
    setSaveFoldersStatus(errorText(e), true);
  }
});

async function addTypedSaveFolder() {
  const folder = saveFolderPathInput.value.trim();
  if (!folder) return;
  if (await addSaveFolder(folder)) saveFolderPathInput.value = "";
}
saveFolderPathBtn.addEventListener("click", addTypedSaveFolder);
saveFolderPathInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") addTypedSaveFolder();
});
loadSaveFolders().catch(e => console.error("commonpost-mcp options:", "loadSaveFolders failed:", e));

const reportDeliveryRadios = document.querySelectorAll('input[name="reportDelivery"]');
const saveReportDeliveryStatus = document.getElementById("saveReportDeliveryStatus");

async function loadReportDelivery() {
  try {
    const { reportDelivery } = await browser.commonpostMcp.getReportDelivery();
    for (const radio of reportDeliveryRadios) {
      radio.checked = radio.value === reportDelivery;
      radio.disabled = false;
    }
    saveReportDeliveryStatus.textContent = "";
  } catch (e) {
    saveReportDeliveryStatus.textContent = t("errorLoadingSetting", [e.message], `Error loading setting: ${e.message}`);
    saveReportDeliveryStatus.className = "save-status error";
  }
}

const queueReportDeliverySave = serialQueue();

for (const radio of reportDeliveryRadios) {
  radio.addEventListener("change", () => {
    if (!radio.checked) return;
    queueReportDeliverySave(async () => {
      try {
        const result = await browser.commonpostMcp.setReportDelivery(radio.value);
        if (result.error) throw new Error(result.error);
        markSaved(radio);
      } catch (e) {
        await loadReportDelivery();
        markControl(radio, errorText(e), true);
      }
    });
  });
}
loadReportDelivery().catch(e => console.error("commonpost-mcp options:", "loadReportDelivery failed:", e));

reportRefreshBtn.addEventListener("click", () => {
  loadReports().catch(e => console.error("commonpost-mcp options:", "loadReports failed:", e));
});
loadReports().catch(e => console.error("commonpost-mcp options:", "loadReports failed:", e));

// Links to the README (the note on Thunderbird's "full, unrestricted access" line, the SSH section) open in the
// default browser.
for (const link of document.querySelectorAll("[data-external]")) {
  link.addEventListener("click", (event) => {
    event.preventDefault();
    browser.windows.openDefaultBrowser(link.href).catch((e) => console.error("commonpost-mcp options:", "openDefaultBrowser failed:", e));
  });
}
