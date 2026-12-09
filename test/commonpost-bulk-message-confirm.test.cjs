// SPDX-License-Identifier: MIT
// SPDX-FileCopyrightText: The thunderbird-mcp and Commonpost contributors (see LICENSE)
"use strict";

// Human confirmation of bulk moves and deletions (issue #261): the preference
// confirmBulkMessageChanges (a number of messages, 0 = off, the default) makes
// deleteMessages, and updateMessage with trash or moveTo, wait for the user in
// the dialog of the filter confirmation.
//
// Two layers, as in commonpost-filter-confirm.test.cjs:
//  - the pure helpers of BULK MESSAGE CONFIRMATION HELPERS (threshold, senders,
//    text shown to the user, public summary);
//  - the REAL deleteMessages / updateMessage and confirmation runtime of
//    api.js (extracted by name, run in a vm with XPCOM doubles): request ->
//    pending response -> dialog -> the user's answer (as commonDialog.js
//    reports it) -> the messages shown changed, or nothing changed.

const { describe, it, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const apiPath = path.resolve(__dirname, "../extension/mcp_server/api.js");
const apiSource = fs.readFileSync(apiPath, "utf8");

function block(begin, end) {
  const start = apiSource.indexOf(begin);
  const stop = apiSource.indexOf(end, start);
  assert.ok(start >= 0 && stop > start, `marker missing: ${begin}`);
  return apiSource.slice(start, stop);
}

// A handler of getAPI(), from its declaration to its closing brace.
function handler(name) {
  const start = apiSource.indexOf(`\n            function ${name}(`);
  assert.ok(start >= 0, `handler missing: ${name}`);
  const close = "\n            }\n";
  return apiSource.slice(start, apiSource.indexOf(close, start) + close.length);
}

const HELPER_BLOCKS = [
  block("// BEGIN UNTRUSTED CONTENT HELPERS", "// END UNTRUSTED CONTENT HELPERS"),
  block("// BEGIN FOLDER NAME HELPERS", "// END FOLDER NAME HELPERS"),
  block("// BEGIN FILTER SEARCH TERM HELPERS", "// END FILTER SEARCH TERM HELPERS"),
  block("// BEGIN FILTER RULE HELPERS", "// END FILTER RULE HELPERS"),
  block("// BEGIN FILTER CONFIRMATION HELPERS", "// END FILTER CONFIRMATION HELPERS"),
  block("// BEGIN BULK MESSAGE CONFIRMATION HELPERS", "// END BULK MESSAGE CONFIRMATION HELPERS"),
].join("\n");

const HANDLERS = [
  "isTrashOrDescendant", "deleteMessages", "updateMessage",
  "describeAccountForDialog", "formatConfirmationTime", "openFilterConfirmationDialog", "onFilterConfirmationClosed",
  "showFilterConfirmationFailure", "getFilterConfirmation",
  "bulkMessageGate", "bulkDestinationView", "composeBulkMessageDialog", "requestBulkMessageConfirmation",
  "commitConfirmedBulkMessageChange",
].map(handler).join("\n");

const FLAGS = { Trash: 0x100, Drafts: 0x400, Templates: 0x400000, Queue: 0x800 };
function xpcom() {
  return {
    nsMsgFolderFlags: FLAGS,
    nsIImapIncomingServer: "nsIImapIncomingServer",
    nsMsgImapDeleteModels: { IMAPDelete: 0, MoveToTrash: 1, DeleteNoTrash: 2 },
    nsITimer: { TYPE_ONE_SHOT: 0 },
    nsMsgSearchAttrib: {}, nsMsgSearchOp: {}, nsMsgFilterAction: {}, nsMsgFilterType: {},
  };
}

function fakePrefs(values) {
  return {
    type(name) {
      if (values.__throw) throw new Error("E_PREFS");
      if (!(name in values)) return "none";
      const v = values[name];
      return typeof v === "string" ? "string" : typeof v === "boolean" ? "bool" : "int";
    },
    string(name) { return values[name]; },
    bool(name) { return values[name]; },
    int(name) { return values[name]; },
  };
}
const P_BULK = "extensions.commonpost-mcp.confirmBulkMessageChanges";

// ── Pure helpers ──
function loadHelpers() {
  const sandbox = { Ci: xpcom(), Services: { prefs: { getCharPref: (_n, d) => d } } };
  vm.createContext(sandbox);
  vm.runInContext(`${HELPER_BLOCKS}
this.api = { resolveBulkMessageThreshold, needsBulkConfirmation, bulkSenderAddress, countBulkSenders,
  buildBulkMessageConfirmationDialog, summarizeBulkMessageConfirmation, PREF_CONFIRM_BULK_MESSAGE_CHANGES };`, sandbox);
  return sandbox.api;
}
const api = loadHelpers();
const plain = (v) => JSON.parse(JSON.stringify(v));

describe("threshold: off by default, every move asked on doubt", () => {
  it("is read from extensions.commonpost-mcp.confirmBulkMessageChanges", () => {
    assert.equal(api.PREF_CONFIRM_BULK_MESSAGE_CHANGES, P_BULK);
  });
  it("missing -> 0 (off); a whole number -> that number", () => {
    assert.deepEqual(plain(api.resolveBulkMessageThreshold(fakePrefs({}))), { threshold: 0, source: "default" });
    assert.equal(api.resolveBulkMessageThreshold(fakePrefs({ [P_BULK]: 0 })).threshold, 0);
    assert.equal(api.resolveBulkMessageThreshold(fakePrefs({ [P_BULK]: 25 })).threshold, 25);
  });
  it("a negative number, another type or an unreadable value asks for every move (threshold 1)", () => {
    for (const prefs of [{ [P_BULK]: -3 }, { [P_BULK]: "25" }, { [P_BULK]: true }, { __throw: true }]) {
      const r = api.resolveBulkMessageThreshold(fakePrefs(prefs));
      assert.equal(r.threshold, 1, JSON.stringify(prefs));
      assert.ok(r.note, "the reason is kept");
    }
    const unreadableInt = { type: () => "int", int: () => { throw new Error("E_INT"); } };
    assert.equal(api.resolveBulkMessageThreshold(unreadableInt).threshold, 1);
  });
  it("asks from the threshold on, never when it is 0", () => {
    assert.equal(api.needsBulkConfirmation(0, 5000), false);
    assert.equal(api.needsBulkConfirmation(10, 9), false);
    assert.equal(api.needsBulkConfirmation(10, 10), true);
    assert.equal(api.needsBulkConfirmation(1, 1), true);
  });
});

describe("senders", () => {
  it("the address of the author header, lower case", () => {
    assert.equal(api.bulkSenderAddress("Shop News <News@Shop.Example>"), "news@shop.example");
    assert.equal(api.bulkSenderAddress("plain@example.test"), "plain@example.test");
    assert.equal(api.bulkSenderAddress("\"a <b>\" <real@example.test>"), "real@example.test");
    assert.equal(api.bulkSenderAddress(""), "(no sender)");
    assert.equal(api.bulkSenderAddress(null), "(no sender)");
  });
  it("counted, most messages first, then by address", () => {
    assert.deepEqual(plain(api.countBulkSenders([
      "B <b@example.test>", "a@example.test", "Other B <B@example.test>", "c@example.test", "A <a@example.test>", "b@example.test",
    ])), [
      { sender: "b@example.test", count: 3 }, { sender: "a@example.test", count: 2 }, { sender: "c@example.test", count: 1 },
    ]);
  });
});

describe("the bulk confirmation dialog", () => {
  const base = () => ({
    operation: "deleteMessages",
    account: { key: "account1", name: "Local Folders", email: "me@example.test" },
    folder: { name: "Inbox", uri: "mailbox://nobody@Local%20Folders/Inbox" },
    destination: { kind: "trash", name: "Trash", uri: "mailbox://nobody@Local%20Folders/Trash" },
    count: 12,
    senders: [{ sender: "news@shop.example", count: 9 }, { sender: "friend@example.test", count: 3 }],
    oldest: Date.UTC(2025, 0, 3), newest: Date.UTC(2026, 10, 30),
    notFoundCount: 0,
    expiresAt: Date.UTC(2026, 8, 25, 12, 10),
    formatTime: () => "12:10",
  });

  it("to Trash: count, account, folders, dates, senders, the deadline, Refuse", () => {
    const d = api.buildBulkMessageConfirmationDialog(base());
    assert.equal(d.title, "Commonpost MCP: move 12 messages to Trash?");
    assert.equal(d.acceptLabel, "Move 12 messages to Trash");
    assert.equal(d.refuseLabel, "Refuse");
    for (const line of [
      "An MCP client (an AI assistant) asks Thunderbird to move 12 messages to Trash:",
      "Account: “Local Folders” <me@example.test> (account1)",
      "From folder: “Inbox” (mailbox://nobody@Local%20Folders/Inbox)",
      "To: “Trash” (mailbox://nobody@Local%20Folders/Trash)",
      "Dated: 2025-01-03 to 2026-11-30",
      "Senders (2):",
      "  9 from news@shop.example",
      "  3 from friend@example.test",
      "This request expires at 12:10; closing this window refuses it.",
    ]) assert.ok(d.text.split("\n").includes(line), line);
    assert.match(d.text, /Only these 12 messages, as found now, are concerned: mail arriving later is not\./);
  });

  it("deleted for good says so in the title, the button and the text", () => {
    const d = api.buildBulkMessageConfirmationDialog({ ...base(), destination: { kind: "permanent" } });
    assert.equal(d.title, "Commonpost MCP: DELETE 12 messages for good?");
    assert.equal(d.acceptLabel, "Delete 12 messages");
    assert.match(d.text, /DELETE 12 messages FOR GOOD:/);
    assert.match(d.text, /To: nowhere -- they do not go to Trash and cannot be recovered/);
    assert.match(d.text, /Nothing has been deleted yet\./);
  });

  it("to another folder, with what else updateMessage changes", () => {
    const d = api.buildBulkMessageConfirmationDialog({
      ...base(), operation: "updateMessage", count: 1,
      destination: { kind: "folder", name: "Archive", uri: "mailbox://nobody@Local%20Folders/Archive" },
      changes: { read: true, flagged: false, tagsToAdd: ["$label1"], tagsToRemove: ["old"] },
      oldest: Date.UTC(2026, 1, 2, 8), newest: Date.UTC(2026, 1, 2, 20),
    });
    assert.equal(d.title, "Commonpost MCP: move 1 message to another folder?");
    assert.equal(d.acceptLabel, "Move 1 message");
    assert.ok(d.text.includes("To: “Archive” (mailbox://nobody@Local%20Folders/Archive)"));
    assert.ok(d.text.includes("Also: mark as read; unflag; add tags “$label1”; remove tags “old”"));
    assert.ok(d.text.includes("Dated: 2026-02-02\n"), "one day: one date");
    assert.match(d.text, /Nothing has been moved yet\./);
  });

  it("more than 10 senders: the first 10, then the rest counted", () => {
    const senders = Array.from({ length: 13 }, (_v, i) => ({ sender: `s${String(i).padStart(2, "0")}@example.test`, count: 13 - i }));
    const d = api.buildBulkMessageConfirmationDialog({ ...base(), count: 91, senders });
    const lines = d.text.split("\n");
    assert.ok(lines.includes("Senders (13):"));
    assert.ok(lines.includes("  4 from s09@example.test"));
    assert.ok(!lines.some((l) => l.includes("s10@example.test")));
    assert.ok(lines.includes("  … and 6 from 3 other senders"));
  });

  it("messages not found are counted; nothing about them is shown", () => {
    const d = api.buildBulkMessageConfirmationDialog({ ...base(), notFoundCount: 2 });
    assert.ok(d.text.includes("2 of the requested messages are not in this folder and are left out."));
  });

  it("invisible and direction characters in what the dialog shows are made visible", () => {
    const d = api.buildBulkMessageConfirmationDialog({
      ...base(),
      folder: { name: "In‮box", uri: "mailbox://nobody@Local%20Folders/Inbox" },
      senders: [{ sender: "evil​@example.test", count: 12 }],
    });
    assert.ok(d.text.includes("“In[U+202E]box”"));
    assert.ok(d.text.includes("12 from evil[U+200B]@example.test"));
  });

  it("what cannot be shown in full is refused", () => {
    // About 13 characters each: more than the 9000 a dialog shows in full.
    const tags = Array.from({ length: 1000 }, (_v, i) => `tag${i}`);
    assert.throws(() => api.buildBulkMessageConfirmationDialog({ ...base(), changes: { tagsToAdd: tags } }),
      /too long to review in a dialog/);
    assert.throws(() => api.buildBulkMessageConfirmationDialog({ ...base(), destination: { kind: "elsewhere" } }),
      /unknown destination/);
  });

  it("the public summary: counts, folder and destination, no sender", () => {
    const s = plain(api.summarizeBulkMessageConfirmation({
      operation: "deleteMessages", folder: base().folder, destination: base().destination, count: 12, notFoundCount: 1,
    }));
    assert.deepEqual(s, { operation: "deleteMessages", messageCount: 12, folder: "mailbox://nobody@Local%20Folders/Inbox",
      destination: "Trash mailbox://nobody@Local%20Folders/Trash", notFoundCount: 1 });
    assert.equal(api.summarizeBulkMessageConfirmation({ operation: "deleteMessages", count: 3,
      destination: { kind: "permanent" } }).destination, "deleted for good");
  });
});

// ── Real handlers in a vm ──
function clock(t0 = Date.UTC(2026, 8, 25, 12, 0, 0)) {
  const c = { t: t0, now: () => c.t, advance(ms) { c.t += ms; } };
  return c;
}
function idGen() {
  let n = 0;
  return () => `fc-${String(++n).padStart(4, "0")}`;
}

const INBOX = "mailbox://nobody@Local%20Folders/Inbox";
const TRASH = "mailbox://nobody@Local%20Folders/Trash";
const ARCHIVE = "mailbox://nobody@Local%20Folders/Archive";
const TEMPLATES = "mailbox://nobody@Local%20Folders/Templates";

function makeWorld({ prefs = { [P_BULK]: 10 }, messages = 12 } = {}) {
  const c = clock();
  const w = {
    clock: c, prefs: { ...prefs }, disabledTools: new Set(), mainWindowOpen: true, trashExists: true,
    log: [], console: [], timers: [], observers: [], dialogs: [], deletes: [], copies: [], marks: [],
  };
  const makeFolder = (uri, name, flags = 0) => {
    const f = {
      URI: uri, prettyName: name, flags, server: { type: "none" },
      getFlag: (flag) => (f.flags & flag) !== 0,
      isSpecialFolder: (flag) => (f.flags & flag) !== 0,
      deleteMessages(hdrs) {
        w.deletes.push({ folder: uri, keys: hdrs.map((h) => h.messageKey) });
        w.messages = w.messages.filter((m) => !hdrs.includes(m));
      },
      markMessagesRead(hdrs, read) { w.marks.push({ read, keys: hdrs.map((h) => h.messageKey) }); },
      markMessagesFlagged(hdrs, flagged) { w.marks.push({ flagged, keys: hdrs.map((h) => h.messageKey) }); },
      addKeywordsToMessages(hdrs, k) { w.marks.push({ addTags: k, keys: hdrs.map((h) => h.messageKey) }); },
      removeKeywordsFromMessages(hdrs, k) { w.marks.push({ removeTags: k, keys: hdrs.map((h) => h.messageKey) }); },
    };
    return f;
  };
  w.folders = {
    [INBOX]: makeFolder(INBOX, "Inbox"),
    [TRASH]: makeFolder(TRASH, "Trash", FLAGS.Trash),
    [ARCHIVE]: makeFolder(ARCHIVE, "Archive"),
    [TEMPLATES]: makeFolder(TEMPLATES, "Templates", FLAGS.Templates),
  };
  const senders = ["Shop <news@shop.example>", "friend@example.test", "Shop News <NEWS@shop.example>"];
  w.messages = Array.from({ length: messages }, (_v, i) => ({
    messageKey: 100 + i, messageId: `m${i}@example.test`, author: senders[i % 3],
    date: (Date.UTC(2026, 0, 1) + i * 86400000) * 1000,
  }));
  const db = {
    getMsgHdrForMessageID: (id) => w.messages.find((m) => m.messageId === id) || null,
    enumerateMessages: () => w.messages.slice(),
  };
  const account = { key: "account1", incomingServer: { prettyName: "Local Folders" }, defaultIdentity: { email: "me@example.test" } };
  const bagOf = (obj) => {
    const props = { ...obj };
    return { props, getProperty(k) { if (!(k in props)) throw new Error("NS_ERROR_NOT_AVAILABLE"); return props[k]; },
      setProperty(k, v) { props[k] = v; } };
  };
  const mainWin = { closed: false };
  const sandbox = {
    Ci: xpcom(),
    Cc: {
      "@mozilla.org/timer;1": { createInstance: () => {
        const t = { cancelled: false, cb: null,
          initWithCallback(cb, ms) { t.cb = cb; t.at = c.t + ms; },
          cancel() { t.cancelled = true; } };
        w.timers.push(t);
        return t;
      } },
    },
    Services: {
      prefs: { getCharPref: (_n, d) => d },
      wm: { getMostRecentWindow: (type) => (type === "mail:3pane" && w.mainWindowOpen ? mainWin : null) },
      ww: { openWindow(parent, url, name, features, bag) {
        const listeners = {};
        const dlg = { url, features, bag, parent, closed: false,
          addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
          close() {
            if (dlg.closed) return;
            dlg.closed = true;
            for (const fn of listeners.unload || []) fn();
          } };
        w.dialogs.push(dlg);
        return dlg;
      } },
      obs: {
        addObserver(o, topic) { w.observers.push({ o, topic }); },
        removeObserver(o, topic) {
          const i = w.observers.findIndex((x) => x.o === o && x.topic === topic);
          if (i < 0) throw new Error("NS_ERROR_FAILURE");
          w.observers.splice(i, 1);
        },
      },
      tm: { dispatchToMainThread: (fn) => fn() },
    },
    ChromeUtils: { importESModule: () => ({ PromptUtils: { objectToPropBag: bagOf } }) },
    MailServices: {
      accounts: { findAccountForServer: () => account },
      copy: { copyMessages(src, hdrs, dest, isMove) {
        w.copies.push({ from: src.URI, to: dest.URI, isMove, keys: hdrs.map((h) => h.messageKey) });
        if (isMove) w.messages = w.messages.filter((m) => !hdrs.includes(m));
      } },
    },
    openFolder: (uri) => (w.folders[uri] ? { folder: w.folders[uri], db } : { error: `Folder not found: ${uri}` }),
    getAccessibleFolder: (uri) => (w.folders[uri] ? { folder: w.folders[uri] } : { error: `Folder not accessible: ${uri}` }),
    findTrashFolder: () => (w.trashExists ? w.folders[TRASH] : null),
    isIdentityTemplatesAddress: () => false,
    arrivalResendCheck: () => null,
    someUnread: () => false,
    allMailFolderOf: () => null,
    resolveMessageTags: (add, remove) => ({ tagsToAdd: add || [], tagsToRemove: remove || [] }),
    isToolEnabled: (name) => !w.disabledTools.has(name),
    appendFilterConfirmationLog: (event) => w.log.push(event),
    console: { log: (...a) => w.console.push(a.join(" ")), warn: (...a) => w.console.push(a.join(" ")),
      error: (...a) => w.console.push(a.join(" ")) },
    __now: () => c.t,
    __newId: idGen(),
    __prefs: fakePrefs(w.prefs),
  };
  vm.createContext(sandbox);
  vm.runInContext(`${HELPER_BLOCKS}
const FILTER_PREFS = __prefs;
function filterSendRulePolicy() { return "block"; }
let __store = null;
function getFilterConfirmationStore() {
  if (!__store) __store = createFilterConfirmationStore({ now: __now, newId: __newId,
    onSettle: (e) => appendFilterConfirmationLog({ event: e.status, id: e.id, reason: e.reason, result: e.result }) });
  return __store;
}
${HANDLERS}
// The dispatch of callTool, as api.js writes it.
this.h = {
  deleteMessages: (args) => deleteMessages(args.messageIds, args.folderPath, bulkMessageGate("deleteMessages", args)),
  updateMessage: (args) => updateMessage(args.messageId, args.messageIds, args.folderPath, args.read, args.flagged,
    args.addTags, args.removeTags, args.moveTo, args.trash, bulkMessageGate("updateMessage", args)),
  confirmation: (id) => getFilterConfirmation(id),
  store: () => getFilterConfirmationStore(),
};`, sandbox);
  w.h = sandbox.h;
  w.ids = (n = messages) => w.messages.slice(0, n).map((m) => m.messageId);
  w.lastDialog = () => w.dialogs[w.dialogs.length - 1];
  w.answer = (button, dlg = w.lastDialog()) => {
    for (const { o, topic } of [...w.observers]) if (topic === "common-dialog-loaded") o.observe(dlg, topic);
    dlg.bag.setProperty("buttonNumClicked", button);
    dlg.bag.setProperty("ok", button === 0);
    dlg.close();
  };
  w.fireTimers = () => {
    for (const t of w.timers) if (!t.cancelled && t.cb && c.t >= t.at) { t.cancelled = true; t.cb(); }
  };
  return w;
}

describe("handlers: off by default and below the threshold, nothing changes", () => {
  it("without the preference, 500 messages go to Trash at once, no dialog", () => {
    const w = makeWorld({ prefs: {}, messages: 500 });
    const r = w.h.deleteMessages({ messageIds: w.ids(), folderPath: INBOX });
    assert.equal(r.success, true);
    assert.equal(r.deleted, 500);
    assert.equal(w.dialogs.length, 0);
    assert.equal(w.deletes.length, 1);
  });
  it("below the threshold the call acts at once", () => {
    const w = makeWorld({ messages: 9 });
    assert.equal(w.h.updateMessage({ messageIds: w.ids(), folderPath: INBOX, moveTo: ARCHIVE }).updated, 9);
    assert.equal(w.copies.length, 1);
    const d = makeWorld({ messages: 9 });
    assert.equal(d.h.deleteMessages({ messageIds: d.ids(), folderPath: INBOX }).deleted, 9);
    assert.equal(w.dialogs.length + d.dialogs.length, 0);
  });
  it("updateMessage without a move (read, flag, tags) never asks", () => {
    const w = makeWorld({ messages: 50 });
    const r = w.h.updateMessage({ messageIds: w.ids(), folderPath: INBOX, read: true, addTags: ["$label1"] });
    assert.equal(r.updated, 50);
    assert.equal(w.dialogs.length, 0);
  });
  it("the messages found count, not the ids asked for", () => {
    const w = makeWorld({ messages: 9 });
    const r = w.h.deleteMessages({ messageIds: [...w.ids(), "gone-1@example.test", "gone-2@example.test"], folderPath: INBOX });
    assert.equal(r.deleted, 9);
    assert.deepEqual(plain(r.notFound), ["gone-1@example.test", "gone-2@example.test"]);
    assert.equal(w.dialogs.length, 0);
  });
});

describe("handlers: at the threshold the call returns at once, nothing changed", () => {
  let w;
  beforeEach(() => { w = makeWorld(); });

  it("deleteMessages -> pending_user_confirmation + a dialog, nothing deleted", () => {
    const r = w.h.deleteMessages({ messageIds: [...w.ids(), "gone@example.test"], folderPath: INBOX });
    assert.equal(r.status, "pending_user_confirmation");
    assert.equal(r.confirmationId, "fc-0001");
    assert.equal(r.operation, "deleteMessages");
    assert.equal(r.accountId, "account1");
    assert.deepEqual(plain(r.summary), { operation: "deleteMessages", messageCount: 12, folder: INBOX,
      destination: `Trash ${TRASH}`, notFoundCount: 1 });
    assert.equal(w.deletes.length, 0);
    assert.equal(w.copies.length, 0);
    const dlg = w.lastDialog();
    assert.equal(dlg.url, "chrome://global/content/commonDialog.xhtml");
    assert.equal(dlg.bag.props.title, "Commonpost MCP: move 12 messages to Trash?");
    assert.equal(dlg.bag.props.defaultButtonNum, 1, "Refuse is the default");
    assert.equal(dlg.bag.props.enableDelay, true);
    assert.equal(dlg.bag.props.button0Label, "Move 12 messages to Trash");
    assert.match(dlg.bag.props.text, /Senders \(2\):\n {2}8 from news@shop\.example\n {2}4 from friend@example\.test/);
    assert.match(dlg.bag.props.text, /1 of the requested messages is not in this folder/);
    assert.equal(r.shownToUser.text, dlg.bag.props.text);
    assert.equal(w.log[0].event, "requested");
    assert.doesNotMatch(JSON.stringify(w.log), /shop\.example|friend@/, "no sender in the journal");
    assert.equal(w.h.confirmation(r.confirmationId).status, "pending");
  });

  it("accepted -> exactly the headers shown go to Trash; status accepted", () => {
    const r = w.h.deleteMessages({ messageIds: w.ids(), folderPath: INBOX });
    const shownKeys = w.messages.map((m) => m.messageKey);
    w.answer(0);
    assert.deepEqual(plain(w.deletes), [{ folder: INBOX, keys: shownKeys }]);
    const view = w.h.confirmation(r.confirmationId);
    assert.equal(view.status, "accepted");
    assert.equal(view.result.deleted, 12);
    assert.equal(w.log.at(-1).event, "accepted");
  });

  it("a message replaced meanwhile (same Message-ID, another header) or gone is left out and reported", () => {
    const r = w.h.deleteMessages({ messageIds: w.ids(), folderPath: INBOX });
    // m0 deleted elsewhere; m1 removed and a new message arrives with the same Message-ID.
    w.messages = w.messages.filter((m) => m.messageId !== "m0@example.test");
    const old = w.messages.find((m) => m.messageId === "m1@example.test");
    w.messages = w.messages.filter((m) => m !== old);
    w.messages.push({ messageKey: 999, messageId: "m1@example.test", author: "new@example.test", date: 0 });
    w.messages.push({ messageKey: 1000, messageId: "arrived@example.test", author: "new@example.test", date: 0 });
    w.answer(0);
    assert.equal(w.deletes.length, 1);
    assert.deepEqual(plain(w.deletes[0].keys), Array.from({ length: 10 }, (_v, i) => 102 + i));
    const view = w.h.confirmation(r.confirmationId);
    assert.equal(view.status, "accepted");
    assert.deepEqual(plain(view.result.notFound), ["m0@example.test", "m1@example.test"]);
    assert.ok(w.messages.some((m) => m.messageKey === 999), "the new message stays");
    assert.ok(w.messages.some((m) => m.messageKey === 1000), "mail arriving later stays");
  });

  it("none of the messages left -> failed, nothing done, the user is told", () => {
    const r = w.h.deleteMessages({ messageIds: w.ids(), folderPath: INBOX });
    w.messages = [];
    w.answer(0);
    assert.equal(w.deletes.length, 0);
    const view = w.h.confirmation(r.confirmationId);
    assert.equal(view.status, "failed");
    assert.match(view.reason, /accepted by the user but NOT done: (No matching messages found|none of the messages shown)/);
    const alert = w.lastDialog();
    assert.equal(alert.bag.props.promptType, "alert");
    assert.equal(alert.bag.props.title, "Commonpost MCP: nothing was moved or deleted");
  });

  it("where they go changed (no Trash any more: deleted for good) -> failed, nothing done", () => {
    const r = w.h.deleteMessages({ messageIds: w.ids(), folderPath: INBOX });
    w.trashExists = false;
    w.answer(0);
    assert.equal(w.deletes.length, 0);
    assert.equal(w.h.confirmation(r.confirmationId).status, "failed");
  });

  it("the tool disabled meanwhile -> failed, nothing done", () => {
    const r = w.h.deleteMessages({ messageIds: w.ids(), folderPath: INBOX });
    w.disabledTools.add("deleteMessages");
    w.answer(0);
    assert.equal(w.deletes.length, 0);
    assert.match(w.h.confirmation(r.confirmationId).reason, /the deleteMessages tool is now disabled/);
  });

  it("Refuse, Escape or the window closed -> refused, nothing done", () => {
    const r = w.h.deleteMessages({ messageIds: w.ids(), folderPath: INBOX });
    w.answer(1);
    assert.equal(w.deletes.length, 0);
    assert.equal(w.h.confirmation(r.confirmationId).status, "refused");
  });

  it("no answer in 10 minutes -> expired, the dialog closed; a late click does nothing", () => {
    const r = w.h.deleteMessages({ messageIds: w.ids(), folderPath: INBOX });
    const dlg = w.lastDialog();
    w.clock.advance(600 * 1000 + 60);
    w.fireTimers();
    assert.equal(w.h.confirmation(r.confirmationId).status, "expired");
    assert.equal(dlg.closed, true);
    w.answer(0, dlg);
    assert.equal(w.deletes.length, 0);
  });

  it("one confirmation at a time, shared with the filter confirmations; no second dialog", () => {
    w.h.deleteMessages({ messageIds: w.ids(), folderPath: INBOX });
    const second = w.h.updateMessage({ messageIds: w.ids(), folderPath: INBOX, moveTo: ARCHIVE });
    assert.match(second.error, /only one at a time/);
    assert.equal(w.dialogs.length, 1);
    assert.equal(w.copies.length, 0);
  });

  it("at most five dialogs per hour", () => {
    for (let i = 0; i < 5; i++) {
      w.h.deleteMessages({ messageIds: w.ids(), folderPath: INBOX });
      w.answer(1);
    }
    assert.match(w.h.deleteMessages({ messageIds: w.ids(), folderPath: INBOX }).error, /5 dialogs in the last hour/);
    assert.equal(w.dialogs.length, 5);
  });

  it("Thunderbird's main window closed -> refused, nothing done", () => {
    w.mainWindowOpen = false;
    const r = w.h.deleteMessages({ messageIds: w.ids(), folderPath: INBOX });
    assert.match(r.error, /main window is not open/);
    assert.equal(w.deletes.length, 0);
  });

  it("a move the tool refuses anyway is refused before any dialog", () => {
    const r = w.h.updateMessage({ messageIds: w.ids(), folderPath: INBOX, moveTo: TEMPLATES });
    assert.match(r.error, /Templates folder/);
    assert.equal(w.dialogs.length, 0);
  });

  it("in Trash, deleting is for good: the dialog says so", () => {
    w.folders[INBOX].flags |= FLAGS.Trash;
    const r = w.h.deleteMessages({ messageIds: w.ids(), folderPath: INBOX });
    assert.equal(r.summary.destination, "deleted for good");
    assert.equal(w.lastDialog().bag.props.title, "Commonpost MCP: DELETE 12 messages for good?");
    w.answer(0);
    assert.equal(w.deletes.length, 1);
  });
});

describe("handlers: updateMessage moves", () => {
  it("moveTo -> pending; read and tags wait too; accepted -> applied, then moved, exactly those", () => {
    const w = makeWorld();
    const r = w.h.updateMessage({ messageIds: w.ids(), folderPath: INBOX, moveTo: ARCHIVE, read: true, addTags: ["$label1"] });
    assert.equal(r.status, "pending_user_confirmation");
    assert.deepEqual(plain(w.marks), []);
    assert.match(w.lastDialog().bag.props.text, /To: “Archive” \(mailbox:\/\/nobody@Local%20Folders\/Archive\)/);
    assert.match(w.lastDialog().bag.props.text, /Also: mark as read; add tags “\$label1”/);
    const keys = w.messages.map((m) => m.messageKey);
    w.answer(0);
    assert.deepEqual(plain(w.marks), [{ read: true, keys }, { addTags: "$label1", keys }]);
    assert.deepEqual(plain(w.copies), [{ from: INBOX, to: ARCHIVE, isMove: true, keys }]);
    const view = w.h.confirmation(r.confirmationId);
    assert.equal(view.status, "accepted");
    assert.equal(view.result.updated, 12);
  });

  it("trash -> pending, the dialog says Trash", () => {
    const w = makeWorld();
    const r = w.h.updateMessage({ messageIds: w.ids(), folderPath: INBOX, trash: true });
    assert.equal(r.status, "pending_user_confirmation");
    assert.equal(w.lastDialog().bag.props.title, "Commonpost MCP: move 12 messages to Trash?");
    w.answer(0);
    assert.equal(w.copies[0].to, TRASH);
  });

  it("the destination no longer accessible when accepted -> failed, nothing done", () => {
    const w = makeWorld();
    const r = w.h.updateMessage({ messageIds: w.ids(), folderPath: INBOX, moveTo: ARCHIVE, read: true });
    delete w.folders[ARCHIVE];
    w.answer(0);
    assert.deepEqual(plain(w.marks), []);
    assert.equal(w.copies.length, 0);
    assert.equal(w.h.confirmation(r.confirmationId).status, "failed");
  });
});

describe("a value that is not a number of messages asks for every move", () => {
  it("one message, an invalid preference -> asked", () => {
    const w = makeWorld({ prefs: { [P_BULK]: "ten" }, messages: 1 });
    assert.equal(w.h.deleteMessages({ messageIds: w.ids(), folderPath: INBOX }).status, "pending_user_confirmation");
  });
});

describe("wiring in api.js", () => {
  it("callTool passes the gate to both tools", () => {
    assert.match(apiSource, /return deleteMessages\(args\.messageIds, args\.folderPath, bulkMessageGate\("deleteMessages", args\)\);/);
    assert.match(apiSource, /args\.moveTo, args\.trash,\s*\n\s*bulkMessageGate\("updateMessage", args\)\);/);
  });
  it("the gate comes after every check and before anything is changed", () => {
    const del = handler("deleteMessages");
    const gateAt = del.indexOf("gateHolds(toTrash");
    assert.ok(gateAt > del.lastIndexOf("arrivalResendCheck("));
    assert.ok(gateAt > del.lastIndexOf('return { error: "Trash folder not found" }'));
    for (const act of ["folder.deleteMessages(found", "MailServices.copy.copyMessages("]) assert.ok(gateAt < del.indexOf(act), act);
    const upd = handler("updateMessage");
    const gate = upd.indexOf("const gated = gate({");
    assert.ok(gate > upd.lastIndexOf("arrivalResendCheck("));
    for (const act of ["folder.markMessagesRead(", "folder.markMessagesFlagged(", "folder.addKeywordsToMessages(",
      "MailServices.copy.copyMessages("]) assert.ok(gate < upd.indexOf(act), act);
  });
  it("the request path changes nothing; only a click on button 0 leads to the change", () => {
    const req = handler("requestBulkMessageConfirmation");
    assert.doesNotMatch(req, /deleteMessages\(|updateMessage\(|copyMessages\(/);
    assert.match(req, /status: "pending_user_confirmation"/);
    const closed = handler("onFilterConfirmationClosed");
    assert.ok(closed.indexOf("clicked === 0 && ok") < closed.indexOf("commitConfirmedBulkMessageChange(entry)"));
  });
  it("preference, schema and options page", () => {
    assert.match(apiSource, /const PREF_CONFIRM_BULK_MESSAGE_CHANGES = "extensions\.commonpost-mcp\.confirmBulkMessageChanges";/);
    const schema = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../extension/mcp_server/schema.json"), "utf8"));
    const set = schema[0].functions.find((f) => f.name === "setConfirmBulkMessageChanges");
    assert.equal(set.parameters[0].type, "integer");
    assert.ok(schema[0].functions.some((f) => f.name === "getConfirmBulkMessageChanges"));
    const html = fs.readFileSync(path.resolve(__dirname, "../extension/options.html"), "utf8");
    assert.match(html, /<input type="number" id="confirmBulkMessageChanges" min="0" max="100000" step="1" disabled>/);
  });
});
