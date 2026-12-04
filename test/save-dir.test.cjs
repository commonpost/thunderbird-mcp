// SPDX-License-Identifier: MIT
// SPDX-FileCopyrightText: The thunderbird-mcp and Commonpost contributors (see LICENSE)
"use strict";

// Local mod: saveDir, saveEml and ifExists (getMessage / getMessages), run against the same fake Thunderbird as
// get-message-attachments-coverage: attachments saved in a folder the caller chose under their original names,
// the message saved as YYYY-MM-DD HHMM Sender - Subject.eml, never overwriting, and the argument checks.

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.resolve(__dirname, "../extension/mcp_server/api.js"), "utf8");
function region(name) {
  const start = source.indexOf(`// BEGIN ${name}`);
  const end = source.indexOf(`// END ${name}`, start);
  assert.ok(start >= 0 && end > start, `${name} missing`);
  return source.slice(start, end);
}
const getMessageStart = source.indexOf("function getMessage(messageId, folderPath, saveAttachments");
const getMessageEnd = source.indexOf("// BEGIN MESSAGE HEADERS", getMessageStart);
assert.ok(getMessageStart > 0 && getMessageEnd > getMessageStart, "getMessage missing");

// The USER SAVE FOLDER helpers sit inside RAW MIME ATTACHMENT HELPERS, with readMessageStreamFully.
assert.ok(source.includes("// BEGIN USER SAVE FOLDER"), "USER SAVE FOLDER missing");
const NS_BASE_STREAM_CLOSED = 0x80470002;
const b64 = text => Buffer.from(text, "latin1").toString("base64");

// What the sandbox reads through during one scenario; replaced before each call
const state = { env: null };

function makeStream(text) {
  let pos = 0;
  const stream = {
    closed: false,
    available() { return text.length - pos; },
    read(count) {
      const part = text.slice(pos, pos + count);
      pos += part.length;
      return part;
    },
    close() { stream.closed = true; },
  };
  return stream;
}

// The temporary directory and the files in it, as nsIFile sees them
function makeFileSystem(options) {
  const dirs = new Set(options.preexistingDirs ? ["/tmp", "/tmp/commonpost-mcp", SAVED_DIR] : ["/tmp"]);
  const files = new Map();
  const removed = [];
  class FakeFile {
    constructor(p) { this.p = p; }
    get path() {
      if (this.pathError) throw this.pathError;
      return this.p;
    }
    append(name) { this.p = `${this.p}/${name}`; }
    initWithPath(p) {
      if (!p.startsWith("/")) throw new Error("NS_ERROR_FILE_UNRECOGNIZED_PATH");
      this.p = p;
    }
    normalize() { this.p = path.posix.normalize(this.p).replace(/\/$/, ""); }
    clone() { return new FakeFile(this.p); }
    create() {
      if (options.dirCreateError) throw options.dirCreateError;
      if (options.failMessageDirCreate && this.p === SAVED_DIR) throw new Error("EACCES");
      if (dirs.has(this.p)) throw new Error("NS_ERROR_FILE_ALREADY_EXISTS");
      // As nsIFile.create: missing parent folders are created too
      const segments = this.p.split("/");
      for (let i = 2; i <= segments.length; i++) dirs.add(segments.slice(0, i).join("/"));
    }
    createUnique() {
      if (options.createUniqueError) throw options.createUniqueError;
      // As nsIFile.createUnique: a name taken is made unique with a number
      for (let n = 1; files.has(this.p); n++) this.p = this.p.replace(/(-\d+)?(\.[^./]*)?$/, `-${n}$2`);
      files.set(this.p, { size: 0, bytes: null, recovered: false });
    }
    exists() { return dirs.has(this.p) || files.has(this.p); }
    isDirectory() { return dirs.has(this.p); }
    remove() {
      removed.push(this.p);
      files.delete(this.p);
    }
    isFile() { return files.has(this.p); }
    get fileSize() {
      const file = files.get(this.p);
      const override = options.fileSize?.(this.p, file);
      if (override !== undefined) return override;
      return file ? file.size : 0;
    }
  }
  return { FakeFile, dirs, files, removed };
}

// One scenario's world. `fetches[url]` is what the channel for a url gives: { data, status, noStream, copiedSize }.
function makeEnv(options) {
  const fsState = makeFileSystem(options);
  const env = {
    options,
    fsState,
    logs: [],
    enginesSeen: [],
    engineCalls: 0,
    rawOpens: 0,
    streams: [],
    rawStreams: [],
    mimeCallOptions: null,
  };
  const msgHdr = {
    messageId: options.messageId ?? "<msg-1@example.test>",
    folder: {
      getMsgInputStream() {
        env.rawOpens++;
        if (options.rawOpenError) throw options.rawOpenError;
        const stream = makeStream(options.raw ?? "");
        if (options.rawStreamRead) stream.read = options.rawStreamRead;
        if (options.rawCloseError) {
          stream.close = () => {
            stream.closed = true;
            throw options.rawCloseError;
          };
        }
        env.rawStreams.push(stream);
        return stream;
      },
      getUriForMsg() { return "mailbox-message://nobody@Local%20Folders/Inbox#4"; },
    },
    mime2DecodedSubject: "Subject line",
    mime2DecodedAuthor: "Alice <alice@example.test>",
    mime2DecodedRecipients: "Bob <bob@example.test>",
    ccList: "",
    date: Date.UTC(2026, 0, 2, 3, 4, 5) * 1000,
    ...options.hdr,
  };
  env.msgHdr = msgHdr;
  env.found = options.found || { msgHdr };
  env.fetches = options.fetches || {};
  return env;
}

function installStubs(sandbox) {
  const env = () => state.env;
  Object.assign(sandbox, {
    Uint8Array,
    TextDecoder,
    atob: globalThis.atob,
    btoa: globalThis.btoa,
    Cr: { NS_BASE_STREAM_CLOSED },
    Ci: {
      nsIFile: { DIRECTORY_TYPE: 1, NORMAL_FILE_TYPE: 0 },
      nsIFileOutputStream: {},
      nsIBinaryOutputStream: {},
    },
    console: { error: (...args) => env().logs.push(args), warn: () => {} },
    Services: {
      io: {
        extractScheme(url) {
          const m = /^([a-z][a-z0-9+.-]*):/i.exec(url);
          if (!m) throw new Error("NS_ERROR_MALFORMED_URI");
          return m[1];
        },
      },
      dirsvc: { get: () => new (env().fsState.FakeFile)("/tmp") },
      appinfo: { OS: "Linux" },
      // The folders the user allows in the options page: /jobs unless a scenario says otherwise
      prefs: {
        getStringPref: (name, fallback) => {
          if (name !== "extensions.commonpost-mcp.saveFolders") return fallback;
          const folders = env().options.saveFolders;
          if (folders === undefined) return JSON.stringify(["/jobs"]);
          return typeof folders === "string" ? folders : JSON.stringify(folders);
        },
      },
    },
    Cc: {
      "@mozilla.org/file/local;1": {
        createInstance: () => new (env().fsState.FakeFile)(""),
      },
      "@mozilla.org/network/file-output-stream;1": {
        createInstance: () => ({
          file: null,
          init(file) {
            if (env().options.ostreamInitError) throw env().options.ostreamInitError;
            this.file = file;
          },
          write(data, count) {
            if (env().options.writeError) throw env().options.writeError;
            const file = env().fsState.files.get(this.file.path);
            const before = file.bytes ? Buffer.from(file.bytes).toString("latin1") : "";
            const text = before + data.slice(0, count);
            file.bytes = Uint8Array.from(Buffer.from(text, "latin1"));
            file.size = text.length;
            return count;
          },
          close() {},
        }),
      },
      "@mozilla.org/binaryoutputstream;1": {
        createInstance: () => ({
          target: null,
          setOutputStream(ostream) { this.target = ostream; },
          writeByteArray(bytes, length) {
            const { options, fsState } = env();
            if (options.writeError) throw options.writeError;
            const file = fsState.files.get(this.target.file.path);
            file.bytes = Uint8Array.from(bytes);
            file.size = length;
            file.recovered = true;
          },
          close() {},
        }),
      },
    },
    NetUtil: {
      newChannel({ uri }) {
        if (env().options.newChannelError) throw env().options.newChannelError;
        return { uri };
      },
      asyncFetch(channel, callback) {
        const entry = env().fetches[channel.uri];
        if (!entry) {
          callback(null, 0x80004005);
          return;
        }
        const stream = entry.noStream ? null : makeStream(entry.data ?? "");
        if (stream) {
          stream.entry = entry;
          env().streams.push(stream);
        }
        callback(stream, entry.status || 0);
      },
      asyncCopy(inputStream, ostream, callback) {
        let text = "";
        while (inputStream.available() > 0) text += inputStream.read(inputStream.available());
        const file = env().fsState.files.get(ostream.file.path);
        file.bytes = Uint8Array.from(Buffer.from(text, "latin1"));
        file.size = inputStream.entry.copiedSize ?? text.length;
        if (env().options.pathErrorAfterCopy) ostream.file.pathError = env().options.pathErrorAfterCopy;
        callback(inputStream.entry.copyStatus || 0);
      },
      readInputStreamToString(stream, count) { return stream.read(count); },
    },
    MailServices: {
      headerParser: {
        parseDecodedHeader(value) {
          const m = /^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/.exec(value);
          return m ? [{ name: m[1], email: m[2] }] : [{ name: "", email: String(value).trim() }];
        },
      },
      messageServiceFromURI() {
        if (env().options.noMessageService) throw new Error("no service");
        return { getUrlForUri: () => ({ spec: env().options.specNoQuery ? "mailbox:///Inbox" : "mailbox:///Inbox?number=4" }) };
      },
    },
    ChromeUtils: {
      importESModule(url) {
        if (env().options.importError) throw env().options.importError;
        if (url.includes("MimeMessage")) {
          return {
            MsgHdrToMimeMessage(msgHdr, verbosity, callback, allowDownload, callOptions) {
              env().mimeCallOptions = callOptions;
              callback(msgHdr, env().options.mime === undefined ? null : env().options.mime);
            },
          };
        }
        return { MailStringUtils: { detectCharset: bytes => env().options.detectCharset?.(bytes) } };
      },
    },
    findMessage: () => env().found,
    isEncryptedContentAllowed: () => env().options.encryptedAllowed !== false,
    extractFormattedBody: (mimeMsg, format, counter, engine) => {
      const body = env().options.body === undefined ? "Body text" : env().options.body;
      if (env().options.hidden) counter.n += env().options.hidden;
      env().enginesSeen.push(engine);
      if (engine && env().options.engineJudge) counter.judge = env().options.engineJudge;
      return { body, bodyIsHtml: !!env().options.bodyIsHtml };
    },
    htmlToMarkdown: (html, counter, engine) => `MD(${html}${engine ? ",engine" : ""})`,
    emailHtmlToText: (html, counter, engine) => `TEXT(${html}${engine ? ",engine" : ""})`,
    hiddenTextEngineJudgement: async () => {
      env().engineCalls++;
      return env().options.engine || { error: "no engine in this test" };
    },
    hiddenTextDiagnosticsEnabled: () => env().options.diagnostics === true,
    getUserTags: () => ["$label1"],
    displaySubject: hdr => hdr.mime2DecodedSubject,
    decodeHeaderValue: value => String(value || ""),
    escapeHiddenCharacters: text => text,
  });
}

const sandbox = {};
installStubs(sandbox);
vm.createContext(sandbox);
vm.runInContext(`"use strict";
${["SAVE FOLDERS", "STRIP HELPERS", "INLINE IMAGE CONTENT HELPERS", "ENCRYPTED MESSAGE HELPERS", "RAW MIME PARSING HELPERS",
  "RAW MIME ATTACHMENT HELPERS", "OUTBOUND ATTACHMENT LIMITS", "OUTBOUND ATTACHMENT CONVERSION",
  "AUTHENTICATION RESULTS", "CAL LOCAL ISO"].map(region).join("\n")}
${source.slice(getMessageStart, getMessageEnd)}
Object.assign(this, { getMessage, buildToolResultContent, parseSaveArgs, saveEml, sanitizeSaveFileName, savedMessageDefaultName,
  parseSaveFolders, saveFoldersFromPref, saveFolderAllows });`, sandbox);

// Calls getMessage in a fresh world. Returns { result, env }.
async function run(options = {}) {
  const env = makeEnv(options);
  state.env = env;
  const args = { saveDir: options.saveDir, saveAttachments: options.saveAttachments, saveEml: options.saveEml, ifExists: options.ifExists };
  const target = sandbox.parseSaveArgs(args);
  if (target.error) return { result: { error: target.error }, env };
  const messageId = options.messageId ?? "<msg-1@example.test>";
  const folderPath = options.folderPath || "mailbox://nobody@Local%20Folders/Inbox";
  const result = await sandbox.getMessage(
    messageId, folderPath,
    options.saveAttachments === true,
    options.bodyFormat,
    options.rawSource === true,
    options.includeInlineImages === true,
    options.rawEncoding,
    target.dir,
    options.ifExists
  );
  if (options.saveEml === true && result && !result.error) Object.assign(result, sandbox.saveEml(messageId, folderPath, target.dir, options.ifExists));
  return { result, env };
}

// ---- builders ----------------------------------------------------------------------------------------------

const SAVED_DIR = "/tmp/commonpost-mcp/_msg_1_example_test_";
const part = (headers, body) => `${headers}\r\n\r\n${body}`;
function rawMessage(parts, { top = "multipart/mixed", boundary = "b", extra = "" } = {}) {
  return `Subject: s\r\nContent-Type: ${top}; boundary="${boundary}"${extra}\r\n\r\n` +
    `${parts.map(p => `--${boundary}\r\n${p}\r\n`).join("")}--${boundary}--\r\n`;
}
const textPart = part("Content-Type: text/plain; charset=utf-8", "Body text");
function filePart(name, content, { type = "application/pdf", disposition = "attachment", extra = "" } = {}) {
  return part(
    `Content-Type: ${type}; name="${name}"\r\nContent-Disposition: ${disposition}; filename="${name}"\r\n` +
      `Content-Transfer-Encoding: base64${extra ? `\r\n${extra}` : ""}`,
    b64(content)
  );
}
function attachmentEntry(name, size, extra = {}) {
  return {
    name,
    contentType: "application/pdf",
    size,
    url: `mailbox:///Inbox?number=4&part=1.${encodeURIComponent(name)}`,
    partName: "1.2",
    ...extra,
  };
}
const urlOf = entry => entry.url;
// Arrays made in the sandbox do not compare equal to the test's own, so these copy them
const errorsOf = result => Array.from(result.attachments, a => a.error);
const pathsOf = result => Array.from(result.attachments, a => a.filePath);
function mimeTree(allUserAttachments, parts = []) {
  return { contentType: "message/rfc822", partName: "", parts, allUserAttachments };
}
const JOB = "/jobs/001234 Client/From client";
const fileText = (env, p) => {
  const file = env.fsState.files.get(p);
  return file && file.bytes ? Buffer.from(file.bytes).toString("latin1") : null;
};
const RAW = rawMessage([textPart, filePart("Offer 589H (rev A).pdf", "PDFDATA")]);
const OFFER = attachmentEntry("Offer 589H (rev A).pdf", 7);
// The default .eml name uses the local time of the message's date, as Thunderbird shows it
const d = new Date(Date.UTC(2026, 0, 2, 3, 4, 5));
const pad = n => String(n).padStart(2, "0");
const STAMP = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}${pad(d.getMinutes())}`;

describe("saveDir: attachments in a folder the caller chose", () => {
  it("creates the folder and keeps the original file name", async () => {
    const { result, env } = await run({
      saveAttachments: true, saveDir: JOB, raw: RAW, mime: mimeTree([OFFER]),
      fetches: { [urlOf(OFFER)]: { data: "PDFDATA" } },
    });
    assert.deepEqual(errorsOf(result), [undefined]);
    assert.deepEqual(pathsOf(result), [`${JOB}/Offer 589H (rev A).pdf`]);
    assert.ok(env.fsState.dirs.has(JOB));
    assert.equal(fileText(env, `${JOB}/Offer 589H (rev A).pdf`), "PDFDATA");
    assert.ok(!env.fsState.dirs.has("/tmp/commonpost-mcp"), "nothing written to temp");
  });

  it("never overwrites: rename adds -1, skip keeps the file and says so", async () => {
    const opts = { saveAttachments: true, saveDir: JOB, raw: RAW, mime: mimeTree([OFFER]), fetches: { [urlOf(OFFER)]: { data: "NEW" } } };
    // A second save in the same world: pre-create the file
    const first = await run(opts);
    const existing = `${JOB}/Offer 589H (rev A).pdf`;
    assert.equal(fileText(first.env, existing), "NEW");

    state.env = null;
    const env = makeEnv({ ...opts });
    env.fsState.dirs.add("/jobs"); env.fsState.dirs.add("/jobs/001234 Client"); env.fsState.dirs.add(JOB);
    env.fsState.files.set(existing, { size: 3, bytes: Uint8Array.from(Buffer.from("OLD")), recovered: false });
    state.env = env;
    const target = sandbox.parseSaveArgs({ saveDir: JOB, saveAttachments: true });
    const renamed = await sandbox.getMessage("<msg-1@example.test>", "f", true, undefined, false, false, undefined, target.dir, "rename");
    assert.deepEqual(pathsOf(renamed), [`${JOB}/Offer 589H (rev A)-1.pdf`]);
    assert.equal(fileText(env, existing), "OLD");

    const skipped = await sandbox.getMessage("<msg-1@example.test>", "f", true, undefined, false, false, undefined, sandbox.parseSaveArgs({ saveDir: JOB, saveAttachments: true }).dir, "skip");
    assert.equal(skipped.attachments[0].filePath, existing);
    assert.equal(skipped.attachments[0].skipped, true);
    assert.equal(fileText(env, existing), "OLD");
  });

  it("without saveDir still uses the temp folder and its ASCII-only names", async () => {
    const { result } = await run({
      saveAttachments: true, raw: RAW, mime: mimeTree([OFFER]),
      fetches: { [urlOf(OFFER)]: { data: "PDFDATA" } },
    });
    assert.deepEqual(pathsOf(result), [`${SAVED_DIR}/Offer_589H__rev_A_.pdf`]);
  });
});

describe("saveEml: the message as an .eml file", () => {
  it("saves the exact message as 'YYYY-MM-DD HHMM Sender - Subject.eml' in saveDir", async () => {
    const { result, env } = await run({ saveEml: true, saveDir: JOB, raw: RAW, mime: mimeTree([OFFER]) });
    const expected = `${JOB}/${STAMP} Alice - Subject line.eml`;
    assert.equal(result.emlPath, expected);
    assert.equal(result.emlBytes, RAW.length);
    assert.equal(fileText(env, expected), RAW);
    assert.equal(result.attachments[0].filePath, undefined, "saveEml alone saves no attachments");
  });

  it("drops a local folder's mbox From line and removes characters Windows rejects", async () => {
    const { result, env } = await run({
      saveEml: true, saveDir: JOB, raw: `From - Fri Jan 02 03:04:05 2026\r\n${RAW}`, mime: mimeTree([]),
      hdr: { mime2DecodedSubject: "RE: Quote? <urgent> 2t/3t", mime2DecodedAuthor: "\"Ben M.\" <ben@example.test>" },
    });
    assert.equal(result.emlPath, `${JOB}/${STAMP} Ben M. - RE Quote urgent 2t3t.eml`);
    assert.equal(fileText(env, result.emlPath), RAW);
  });

  it("goes to the temp export folder without saveDir", async () => {
    const { result } = await run({ saveEml: true, raw: RAW, mime: mimeTree([]) });
    assert.equal(result.emlPath, `${SAVED_DIR}/${STAMP} Alice - Subject line.eml`);
  });

  it("reports a message it cannot read instead of failing the call", async () => {
    const { result } = await run({ saveEml: true, saveDir: JOB, raw: "", mime: mimeTree([]) });
    assert.match(result.emlError, /zero size/);
    assert.equal(result.body !== undefined, true, "the message is still returned");
  });
});

describe("argument checks", () => {
  it("refuses a relative saveDir", async () => {
    const { result } = await run({ saveAttachments: true, saveDir: "jobs/001234" });
    assert.match(result.error, /absolute folder path/);
  });

  it("refuses saveDir with nothing to save", async () => {
    const { result } = await run({ saveDir: JOB });
    assert.match(result.error, /saveAttachments and\/or saveEml/);
  });

  it("refuses an unknown ifExists", async () => {
    const { result } = await run({ saveEml: true, saveDir: JOB, ifExists: "overwrite" });
    assert.match(result.error, /ifExists must be one of: rename, skip/);
  });
});

describe("saveDir: only in the folders the user listed in the options", () => {
  const save = (saveDir, saveFolders) => run({
    saveAttachments: true, saveDir, saveFolders, raw: RAW, mime: mimeTree([OFFER]),
    fetches: { [urlOf(OFFER)]: { data: "PDFDATA" } },
  });
  const nothingWritten = (env) => {
    assert.equal(env.fsState.files.size, 0);
    assert.deepEqual([...env.fsState.dirs], ["/tmp"]);
  };

  it("is refused while no folder is listed, and says only the user can list one", async () => {
    for (const saveFolders of [[], "", "not json", "{}", JSON.stringify(["relative"]), JSON.stringify([3])]) {
      const { result, env } = await save(JOB, saveFolders);
      assert.match(result.error, /^saveDir is not available: the user has not listed a folder/, JSON.stringify(saveFolders));
      assert.match(result.error, /Options > Saved files/);
      assert.match(result.error, /Only the user can add one/);
      nothingWritten(env);
    }
  });

  it("accepts a listed folder and any folder inside it", async () => {
    for (const saveDir of ["/jobs", "/jobs/", "/jobs/a", "/jobs/a/b c"]) {
      const { result } = await save(saveDir);
      assert.deepEqual(errorsOf(result), [undefined], saveDir);
      assert.deepEqual(pathsOf(result), [`${saveDir.replace(/\/$/, "")}/Offer 589H (rev A).pdf`]);
    }
  });

  it("refuses a folder outside the list and names the folders allowed", async () => {
    for (const saveDir of ["/home/user/.config/autostart", "/jobs2", "/job", "/", "/tmp/commonpost-mcp"]) {
      const { result, env } = await save(saveDir, ["/jobs", "/srv/projects"]);
      assert.match(result.error, /^saveDir is outside the folders the user lets assistants save in: \/jobs ; \/srv\/projects\./, saveDir);
      nothingWritten(env);
    }
  });

  it("refuses . and .. segments before looking at the list", async () => {
    for (const saveDir of ["/jobs/../etc", "/jobs/a/..", "/jobs/./a", ".."]) {
      const { result, env } = await save(saveDir);
      assert.equal(result.error, 'saveDir must not contain "." or ".." segments', saveDir);
      nothingWritten(env);
    }
  });

  it("applies to saveEml as well", async () => {
    const { result, env } = await run({ saveEml: true, saveDir: "/elsewhere", raw: RAW, mime: mimeTree([]) });
    assert.match(result.error, /^saveDir is outside the folders/);
    nothingWritten(env);
  });
});

describe("parseSaveFolders", () => {
  const parse = (text, windows = false) => {
    const { folders, errors } = sandbox.parseSaveFolders(text, windows);
    return { folders: Array.from(folders), errors: Array.from(errors) };
  };

  it("reads one folder per line, trimmed, without a trailing separator or a duplicate", () => {
    assert.deepEqual(parse(" /jobs/ \r\n\n/srv/My projects\n/jobs\n"), { folders: ["/jobs", "/srv/My projects"], errors: [] });
    assert.deepEqual(parse(""), { folders: [], errors: [] });
    assert.deepEqual(parse(undefined), { folders: [], errors: [] });
  });

  it("on Windows takes both separators, drive and share paths, and compares without case", () => {
    assert.deepEqual(parse("C:/Users/me/Documents/Clients/\nc:\\users\\ME\\documents\\clients\n\\\\nas\\projects\\mail", true),
      { folders: ["C:\\Users\\me\\Documents\\Clients", "\\\\nas\\projects\\mail"], errors: [] });
  });

  it("leaves out a line that is not an absolute folder, and says why", () => {
    assert.deepEqual(parse("jobs\n/\n/jobs/../etc\n/ok"), {
      folders: ["/ok"],
      errors: ["jobs: not an absolute folder path", "/: a whole drive is too wide, name a folder", '/jobs/../etc: "." and ".." are not allowed in the path'],
    });
    assert.deepEqual(parse("C:\\\nC:\nDocuments\\x\n\\\\nas\n\\\\?\\C:\\x\n\\\\.\\C:\\x\n/unix/path", true), {
      folders: [],
      errors: [
        "C:\\: a whole drive is too wide, name a folder", "C:: a whole drive is too wide, name a folder",
        "Documents\\x: not an absolute folder path", "\\\\nas: not an absolute folder path",
        "\\\\?\\C:\\x: not an absolute folder path", "\\\\.\\C:\\x: \".\" and \"..\" are not allowed in the path",
        "/unix/path: not an absolute folder path",
      ],
    });
    assert.deepEqual(parse(`/${"a".repeat(1024)}`).folders, []);
    assert.deepEqual(parse("/a\u0007b").errors, ["/a\u0007b: control characters are not allowed"]);
  });

  it("keeps at most 16 folders", () => {
    const many = Array.from({ length: 17 }, (_, i) => `/f${i}`).join("\n");
    const { folders, errors } = parse(many);
    assert.equal(folders.length, 16);
    assert.deepEqual(errors, ["/f16: at most 16 folders"]);
  });
});

describe("saveFolderAllows", () => {
  const allows = (folders, target, windows = false) => sandbox.saveFolderAllows(folders, target, windows);

  it("is true for the folder and what is inside it, never for a name that only starts the same", () => {
    assert.equal(allows(["/jobs"], "/jobs"), true);
    assert.equal(allows(["/jobs"], "/jobs/"), true);
    assert.equal(allows(["/jobs"], "/jobs/a/b"), true);
    assert.equal(allows(["/jobs"], "/jobs2"), false);
    assert.equal(allows(["/jobs"], "/Jobs"), false);
    assert.equal(allows(["/jobs"], "/"), false);
    assert.equal(allows([], "/jobs"), false);
  });

  it("compares Windows paths without case", () => {
    const folders = ["C:\\Users\\me\\Clients"];
    assert.equal(allows(folders, "c:\\users\\ME\\clients\\Tremblay", true), true);
    assert.equal(allows(folders, "C:\\Users\\me\\Clients2", true), false);
    assert.equal(allows(folders, "C:\\Users\\me\\AppData\\Roaming\\Microsoft\\Windows\\Start Menu\\Programs\\Startup", true), false);
    assert.equal(allows(folders, "\\\\attacker\\share", true), false);
  });
});

describe("sanitizeSaveFileName", () => {
  it("keeps readable names and removes what could disguise or break a file", () => {
    const s = (name, fallback = "x") => sandbox.sanitizeSaveFileName(name, fallback);
    assert.equal(s("Drawing  (rev B).pdf"), "Drawing (rev B).pdf");
    assert.equal(s("a:b*c?.pdf"), "abc.pdf");
    assert.equal(s("RE: <draft> 2t/3t?"), "RE draft 2t3t");
    assert.equal(s("???", "fallback"), "fallback");
    assert.equal(s("report‮fdp.exe"), "reportfdp.exe");
    assert.equal(s("notes. . "), "notes");
    assert.equal(s("CON.txt"), "_CON.txt");
    assert.equal(s("..", "fallback"), "fallback");
    const long = s(`${"x".repeat(300)}.pdf`);
    assert.equal(long.length, 180);
    assert.ok(long.endsWith(".pdf"));
  });
});
