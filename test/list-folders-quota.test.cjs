// SPDX-License-Identifier: MIT
// SPDX-FileCopyrightText: The thunderbird-mcp and Commonpost contributors (see LICENSE)
"use strict";

// listFolders adds the IMAP quota Thunderbird holds for a folder (Folder Properties > Quota). The real folderQuota
// of api.js runs against stand-in folders: what nsIMsgImapMailFolder.getQuota() gives, or fails to give.

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const apiSource = fs.readFileSync(path.resolve(__dirname, "../extension/mcp_server/api.js"), "utf8");

function functionSource(name, indent = "            ") {
  const start = apiSource.indexOf(`\n${indent}function ${name}(`);
  assert.ok(start >= 0, `${name} not found in api.js`);
  const close = `\n${indent}}\n`;
  return apiSource.slice(start, apiSource.indexOf(close, start) + close.length);
}

const IMAP = Symbol("nsIMsgImapMailFolder");
const sandbox = { Ci: { nsIMsgImapMailFolder: IMAP } };
vm.createContext(sandbox);
vm.runInContext(`${functionSource("folderQuota")}\nthis.folderQuota = folderQuota;`, sandbox);
const plain = value => JSON.parse(JSON.stringify(value));
const quotaOf = folder => plain(sandbox.folderQuota(folder));

function imapFolder(entries, calls = []) {
  return {
    server: { type: "imap" },
    QueryInterface(iid) {
      calls.push(iid);
      return { getQuota: typeof entries === "function" ? entries : () => entries };
    },
  };
}

describe("listFolders quota of an IMAP folder", () => {
  it("returns the storage quota as the Quota tab shows it, in KiB with a rounded percentage", () => {
    const calls = [];
    const folder = imapFolder([{ name: "User quota / STORAGE", usage: 273408, limit: 1048576 }], calls);
    assert.deepEqual(quotaOf(folder), [
      { root: "User quota", resource: "STORAGE", usage: 273408, limit: 1048576, unit: "KiB", percent: 26 },
    ]);
    assert.deepEqual(calls, [IMAP]);
  });

  it("gives a message quota as a plain count, without unit, next to the storage quota", () => {
    assert.deepEqual(quotaOf(imapFolder([
      { name: "User quota / STORAGE", usage: 1, limit: 1024 },
      { name: "User quota / MESSAGE", usage: 150, limit: 1000 },
    ])), [
      { root: "User quota", resource: "STORAGE", usage: 1, limit: 1024, unit: "KiB", percent: 0 },
      { root: "User quota", resource: "MESSAGE", usage: 150, limit: 1000, percent: 15 },
    ]);
  });

  it("keeps a quota root that itself contains the separator, and one that is empty", () => {
    assert.deepEqual(quotaOf(imapFolder([
      { name: "Shared / Team / storage", usage: 5, limit: 10 },
      { name: " / STORAGE", usage: 5, limit: 10 },
      { name: "STORAGE", usage: 12, limit: 10 },
    ])), [
      { root: "Shared / Team", resource: "STORAGE", usage: 5, limit: 10, unit: "KiB", percent: 50 },
      { resource: "STORAGE", usage: 5, limit: 10, unit: "KiB", percent: 50 },
      { resource: "STORAGE", usage: 12, limit: 10, unit: "KiB", percent: 120 },
    ]);
  });

  it("leaves the percentage out when the limit is zero", () => {
    assert.deepEqual(quotaOf(imapFolder([{ name: "Root / STORAGE", usage: 7, limit: 0 }])),
      [{ root: "Root", resource: "STORAGE", usage: 7, limit: 0, unit: "KiB" }]);
  });

  it("skips an entry without a name, without a resource or with numbers that are not counts", () => {
    assert.deepEqual(quotaOf(imapFolder([
      null,
      { name: "", usage: 1, limit: 2 },
      { name: "Root / ", usage: 1, limit: 2 },
      { name: "Root / STORAGE", usage: "many", limit: 2 },
      { name: "Root / STORAGE", usage: -1, limit: 2 },
      { name: "Root / STORAGE", usage: 1 },
      { name: "Root / MESSAGE", usage: 3, limit: 4 },
    ])), [{ root: "Root", resource: "MESSAGE", usage: 3, limit: 4, percent: 75 }]);
  });
});

describe("listFolders without quota", () => {
  it("returns null when Thunderbird holds no quota: no QUOTA on the server, or folder not opened yet", () => {
    assert.equal(sandbox.folderQuota(imapFolder([])), null);
    assert.equal(sandbox.folderQuota(imapFolder(undefined)), null);
    assert.equal(sandbox.folderQuota(imapFolder([{ name: "", usage: 0, limit: 0 }])), null);
  });

  it("does not ask a folder that is not IMAP", () => {
    let asked = false;
    const local = { server: { type: "none" }, QueryInterface() { asked = true; return { getQuota: () => [] }; } };
    assert.equal(sandbox.folderQuota(local), null);
    assert.equal(sandbox.folderQuota({ server: { type: "pop3" } }), null);
    assert.equal(sandbox.folderQuota({}), null);
    assert.equal(sandbox.folderQuota(null), null);
    assert.equal(asked, false);
  });

  it("returns null when Thunderbird throws: older getQuota signature, or a folder that cannot be read", () => {
    assert.equal(sandbox.folderQuota(imapFolder(() => { throw new Error("NS_ERROR_XPC_NOT_ENOUGH_ARGS"); })), null);
    assert.equal(sandbox.folderQuota({ server: { type: "imap" }, QueryInterface() { throw new Error("NS_NOINTERFACE"); } }), null);
    assert.equal(sandbox.folderQuota({ get server() { throw new Error("gone"); } }), null);
  });
});

describe("listFolders wiring of the quota", () => {
  it("adds quota to a listed folder only when there is one", () => {
    assert.match(apiSource, /const quota = folderQuota\(folder\);\s+if \(quota\) results\[results\.length - 1\]\.quota = quota;/);
  });

  it("keeps the table columns as they were: quota is not a column", () => {
    assert.match(apiSource, /const folderKeys = \["name", "path", "type", "accountId", "totalMessages", "unreadMessages", "depth"\];/);
  });
});
