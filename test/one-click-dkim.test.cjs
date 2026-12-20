// SPDX-License-Identifier: MIT
// SPDX-FileCopyrightText: The thunderbird-mcp and Commonpost contributors (see LICENSE)
"use strict";
// oneClickDkimVerdict (ONE CLICK DKIM region of api.js): whether a one-click unsubscribe is backed by the DKIM
// signature RFC 8058 section 4 asks for, from the topmost Authentication-Results header and the DKIM-Signature
// headers of the message. Synthetic headers, written as real providers write them, and hostile ones.
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const API = fs.readFileSync(path.resolve(__dirname, "../extension/mcp_server/api.js"), "utf8");
function region(name) {
  const start = API.indexOf(`// BEGIN ${name}`);
  const end = API.indexOf(`// END ${name}`, start);
  assert.ok(start >= 0 && end > start, `${name} markers missing`);
  return API.slice(start, end);
}
const sandbox = {};
vm.createContext(sandbox);
vm.runInContext(`${region("AUTHENTICATION RESULTS")}\n${region("ONE CLICK DKIM")}
this.verdict = oneClickDkimVerdict; this.tags = parseDkimSignatureTags;`, sandbox);
const verdict = (results, signatures) => JSON.parse(JSON.stringify(sandbox.verdict(results, signatures)));
const tags = value => JSON.parse(JSON.stringify(sandbox.tags(value)));

const NOT_COVERED = "signature does not cover List-Unsubscribe and List-Unsubscribe-Post";
const SIG = "v=1; a=rsa-sha256; c=relaxed/relaxed; d=news.example.com; s=s1; t=1767258000; " +
  "h=From:To:Subject:Date:List-Unsubscribe:List-Unsubscribe-Post:Message-ID; bh=AbCd/ef+gh=; b=Zm9v/YmFy+YQ==";
const RESULTS = "mx.example.net; dkim=pass header.d=news.example.com header.s=s1 header.b=Zm9v; spf=pass smtp.mailfrom=bounce@news.example.com";

describe("oneClickDkimVerdict: a signature that covers both headers and passed", () => {
  it("is verified, with the signing domain and the server that said so", () => {
    assert.deepEqual(verdict(RESULTS, [SIG]), { verified: true, domain: "news.example.com", authservId: "mx.example.net" });
  });

  it("reads h= whatever the case and the folding left in it", () => {
    const sig = "v=1; d=News.Example.com; s=s1; h=from : LIST-UNSUBSCRIBE :\t list-unsubscribe-post; bh=x; b=y";
    assert.equal(verdict(RESULTS, [sig]).verified, true);
  });

  it("Gmail: the result gives header.i only, the domain of the signature or one under it", () => {
    const gmail = "mx.google.com; dkim=pass header.i=@news.example.com header.s=s1 header.b=AbCd; dmarc=pass header.from=example.com";
    assert.deepEqual(verdict(gmail, [SIG]), { verified: true, domain: "news.example.com", authservId: "mx.google.com" });
    const sub = "mx.google.com; dkim=pass header.i=@mail.news.example.com header.s=s1";
    assert.deepEqual(verdict(sub, [SIG]), { verified: true, domain: "news.example.com", authservId: "mx.google.com" });
  });

  it("Microsoft 365: no server name in the header, so none is returned", () => {
    const m365 = "spf=pass smtp.mailfrom=news.example.com; dkim=pass (signature was verified) header.d=news.example.com;dmarc=pass header.from=example.com";
    assert.deepEqual(verdict(m365, [SIG]), { verified: true, domain: "news.example.com" });
  });

  it("finds the right signature among several, and the passing result after other results in the same header", () => {
    const esp = "v=1; d=esp.example.org; s=k2; h=From:Subject:Date; bh=x; b=y";
    const results = "mx.example.net; dkim=fail header.d=other.example.org header.s=z; dkim=pass header.d=esp.example.org header.s=k2; " +
      "dkim=pass header.d=news.example.com header.s=s1; arc=none";
    assert.deepEqual(verdict(results, [esp, SIG]), { verified: true, domain: "news.example.com", authservId: "mx.example.net" });
  });

  it("compares selectors whatever their case, and accepts a result that names none", () => {
    assert.equal(verdict("mx.example.net; dkim=pass header.d=news.example.com header.s=S1", [SIG]).verified, true);
    assert.equal(verdict("mx.example.net; dkim=pass header.d=news.example.com", [SIG]).verified, true);
  });
});

describe("oneClickDkimVerdict: not verified", () => {
  it("says so when there is no Authentication-Results header, or an empty one", () => {
    for (const header of [undefined, null, "", "   ", 42]) {
      assert.deepEqual(verdict(header, [SIG]), { verified: false, reason: "no Authentication-Results" });
    }
  });

  it("says so when no DKIM result passes", () => {
    const expected = { verified: false, reason: "no passing DKIM result", authservId: "mx.example.net" };
    assert.deepEqual(verdict("mx.example.net; dkim=fail header.d=news.example.com header.s=s1", [SIG]), expected);
    assert.deepEqual(verdict("mx.example.net; dkim=none; spf=pass smtp.mailfrom=news.example.com", [SIG]), expected);
    assert.deepEqual(verdict("mx.example.net; spf=pass smtp.mailfrom=news.example.com", [SIG]), expected);
    assert.deepEqual(verdict("mx.example.net; dkim=temperror header.d=news.example.com", [SIG]), expected);
    // A pass that names no domain cannot be tied to a signature
    assert.deepEqual(verdict("mx.example.net; dkim=pass", [SIG]), expected);
  });

  it("says so when the passing signature covers only one of the two headers, or neither", () => {
    const expected = { verified: false, reason: NOT_COVERED, authservId: "mx.example.net" };
    for (const h of ["From:Subject:List-Unsubscribe", "From:Subject:List-Unsubscribe-Post", "From:Subject:Date", ""]) {
      assert.deepEqual(verdict(RESULTS, [`v=1; d=news.example.com; s=s1; h=${h}; bh=x; b=y`]), expected, h);
    }
    // Names that only contain the right ones
    assert.deepEqual(verdict(RESULTS, ["v=1; d=news.example.com; s=s1; h=X-List-Unsubscribe:List-Unsubscribe-Post-Old:List-Unsubscribe-Post; bh=x; b=y"]), expected);
  });

  it("says so when there is no DKIM-Signature header at all", () => {
    const expected = { verified: false, reason: NOT_COVERED, authservId: "mx.example.net" };
    assert.deepEqual(verdict(RESULTS, []), expected);
    assert.deepEqual(verdict(RESULTS, undefined), expected);
    assert.deepEqual(verdict(RESULTS, "not a list"), expected);
  });

  it("does not lend the pass of one domain to the covering signature of another", () => {
    const forged = "v=1; d=evil.example.org; s=s1; h=From:List-Unsubscribe:List-Unsubscribe-Post; bh=x; b=y";
    const honest = "v=1; d=news.example.com; s=s1; h=From:Subject; bh=x; b=y";
    assert.deepEqual(verdict(RESULTS, [forged, honest]), { verified: false, reason: NOT_COVERED, authservId: "mx.example.net" });
  });

  it("does not match a domain that only ends like the signing one, nor a signature for a bare top-level name", () => {
    const expected = { verified: false, reason: NOT_COVERED, authservId: "mx.example.net" };
    const results = "mx.example.net; dkim=pass header.d=badnews.example.com";
    assert.deepEqual(verdict(results, [SIG]), expected);
    assert.deepEqual(verdict(RESULTS, ["v=1; d=com; s=s1; h=List-Unsubscribe:List-Unsubscribe-Post; bh=x; b=y"]), expected);
    // The signature of a subdomain is not backed by the pass of its parent
    assert.deepEqual(verdict("mx.example.net; dkim=pass header.d=example.com", [SIG]), expected);
  });

  it("does not lend the pass of one selector to the covering signature of another selector of the same domain", () => {
    const covering = "v=1; d=news.example.com; s=old; h=From:List-Unsubscribe:List-Unsubscribe-Post; bh=x; b=y";
    const passing = "v=1; d=news.example.com; s=s1; h=From:Subject; bh=x; b=y";
    const results = "mx.example.net; dkim=fail header.d=news.example.com header.s=old; dkim=pass header.d=news.example.com header.s=s1";
    assert.deepEqual(verdict(results, [covering, passing]), { verified: false, reason: NOT_COVERED, authservId: "mx.example.net" });
  });

  it("is not fooled by a look-alike result inside a comment or a quoted string", () => {
    const results = "mx.example.net; dkim=fail (dkim=pass header.d=news.example.com) header.d=news.example.com; spf=pass smtp.mailfrom=\"a; dkim=pass header.d=news.example.com\"";
    assert.equal(verdict(results, [SIG]).reason, "no passing DKIM result");
  });

  it("reads only the first ten signatures", () => {
    const filler = Array.from({ length: 10 }, (_, n) => `v=1; d=f${n}.example.org; s=s; h=From; bh=x; b=y`);
    assert.equal(verdict(RESULTS, [...filler, SIG]).verified, false);
    assert.equal(verdict(RESULTS, [...filler.slice(1), SIG]).verified, true);
  });
});

describe("parseDkimSignatureTags", () => {
  it("takes d=, s= and h=, not bh= or b=, and keeps the first of a tag given twice", () => {
    assert.deepEqual(tags("v=1; a=rsa-sha256; bh=h=list-unsubscribe; d=A.Example.com ; s= sel ; h= From : To ; d=evil.example.org; b=d=x"),
      { domain: "a.example.com", selector: "sel", headers: ["from", "to"] });
  });

  it("gives empty fields for a value without tags, and ignores what follows the size limit", () => {
    assert.deepEqual(tags(""), { domain: "", selector: "", headers: [] });
    assert.deepEqual(tags(undefined), { domain: "", selector: "", headers: [] });
    assert.deepEqual(tags("no tags here"), { domain: "", selector: "", headers: [] });
    assert.deepEqual(tags(`b=${"A".repeat(9000)}; d=late.example.com; h=From`), { domain: "", selector: "", headers: [] });
  });
});

describe("getMessages headersOnly wiring", () => {
  it("adds oneClickDkim only next to oneClick, from the topmost Authentication-Results and every DKIM-Signature", () => {
    assert.match(API, /if \(unsubscribe\.oneClick\) \{\s+unsubscribe\.oneClickDkim = oneClickDkimVerdict\(root\.headers\["authentication-results"\]\?\.\[0\], root\.headers\["dkim-signature"\]\);/);
  });
});
