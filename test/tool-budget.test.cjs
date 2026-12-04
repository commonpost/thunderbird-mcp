// SPDX-License-Identifier: MIT
// SPDX-FileCopyrightText: The thunderbird-mcp and Commonpost contributors (see LICENSE)
/**
 * Tool budget: tools/list size, descriptions, result limits, README coverage and a
 * reviewed snapshot of what clients receive. Update the snapshot with
 * UPDATE_SNAPSHOTS=1 npm test and review the diff.
 */

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const apiSource = fs.readFileSync(path.resolve(__dirname, '../extension/mcp_server/api.js'), 'utf8');
const readme = fs.readFileSync(path.resolve(__dirname, '../README.md'), 'utf8');
const snapshotPath = path.resolve(__dirname, 'fixtures/tools-list.snapshot.json');

function snippet(name) {
  const start = apiSource.indexOf(`// BEGIN ${name}`);
  const end = apiSource.indexOf(`// END ${name}`, start);
  assert.ok(start >= 0 && end > start, `marker missing: ${name}`);
  return apiSource.slice(start, end);
}

const sandbox = { btoa: globalThis.btoa, getConfiguredGetMessagesLimit: () => 20 };
vm.createContext(sandbox);
vm.runInContext(`${[
  'INLINE ATTACHMENT BASE64 HELPERS', 'OUTBOUND ATTACHMENT LIMITS', 'CONTACT FIELD CONSTANTS', 'FILTER SEARCH TERM HELPERS',
  'MESSAGE SEARCH HELPERS', 'INLINE IMAGE CONTENT HELPERS', 'MCP TOOL PROTOCOL HELPERS', 'TOOL SCHEMA BUILDER',
].map(snippet).join('\n')}
this.toolsList = JSON.stringify({ tools: buildTools().map(toolListEntry) });`, sandbox);

const toolsList = JSON.parse(sandbox.toolsList);
const tools = toolsList.tools;
const byName = Object.fromEntries(tools.map(t => [t.name, t]));

// These limits bound what every conversation pays: a client that loads all tool definitions up
// front puts the whole tools/list in its context before any work (about 13,000 tokens at
// 53,500 characters, four characters a token). Raise them only for a measured reason, as for
// deleteTask and fields (November 2026); fields itself makes results smaller at run time. A new
// tool needs a reason too: each one makes the choice of a tool harder for an assistant.
// listAddressBooks (42nd tool, 420 characters, November 2026): an empty address book could not be
// targeted by createContact, since its id appeared only in searchContacts rows. The same change spent
// about 200 characters telling sendMail, saveDraft, the reply and forward modes, updateMessage and
// deleteMessages apart, and saying what a category label not in listCategories does.
// About 500 more characters (November 2026), measured on Glama's per-tool scores (TDQS: a server's score weighs
// its weakest tool at 40%). The seven weakest tools, all at 3 of 5 on usage guidelines, now say which sibling to use
// instead: reorderFilters, the three folder tools, updateContact, getContact and replyToMessage.
// About 150 more characters (November 2026): listEvents eventId and listTasks taskId read one item by its id, which
// Glama's completeness review named as missing; no new tool.
// About 300 more characters (November 2026), from an assistant's report of its own errors: filterName on updateFilter
// and deleteFilter refuses a filter index that now points at another rule, and listFilters format "table" lists the
// rules without their conditions (about 6 KB of conditions for 12 rule names in that report); no new tool.
// About 700 more characters (November 2026), from the same assistant's second report: tasks could be given categories
// but not have them read or changed, had no reminders while events did, and had a start date that could be read but
// not written. createTask and updateTask take startDate and reminders, updateTask categories; no new tool.
// About 250 more characters (November 2026), from the same assistant's third report (issue #212): searchContacts
// stopped at one page with no way to the next, and could not search one address book; it takes offset and
// addressBookId; no new tool.
// About 150 more characters (November 2026), from checking the neighbours of #212: listEvents and listTasks cut
// their list at maxResults without saying so, and tasks with no due date had no way to the rest; both take offset.
// About 300 more characters (November 2026), from Glama's per-tool reviews of listCategories (3.8) and listEvents
// (3.9), the two weakest: listCategories says where its list comes from, that it is not mail tags, and which four
// tools take the names; listEvents says when eventId or reviewId replaces a range and names listTasks and updateEvent.
// About 280 more characters (November 2026): saveDraft, listFilters and getAccountAccess were the last three tools
// whose description named no other tool; the test below now requires one. Glama's rubric (TDQS, published at
// github.com/glama-ai/tool-definition-quality-score) gives usage guidelines 5 of 5 only with named alternatives, and
// two studies of MCP servers (arXiv 2602.14878, 2602.18914) found missing usage guidance the most common defect and
// functional clarity the largest effect on tool selection. The second also found conciseness the smallest effect,
// and the first that longer descriptions cost steps: the size limits here stay.
// reportProblem (43rd tool, about 1,150 characters, November 2026): the assistants are the ones that meet the
// defects of the tools, and two reports of one in a week (a stale draft in Gmail's All Mail, fixed in 0.26.3) only
// reached the maintainers because that assistant could message another session. The tool saves a report for the
// user to send; it publishes nothing.
// About 400 more characters (November 2026): the first reports made with reportProblem were clear but one could
// not be told from a memory of the version before, and each mixed the call, the result and the expectation in one
// text. A bug is now three answers (called, got, expected), which the schema names; the add-on's record of the
// last calls of the tool costs nothing here.
// About 230 more characters (November 2026): a report becomes a draft, because the link the tool returned could
// not be opened from a terminal and the options page was one more place to go; `send` lets the assistant send it
// once the user said yes, where they allowed that. No new tool.
// About 910 more characters (December 2026): saveDir, saveEml and ifExists on getMessage and getMessages. A user
// who files the mail of a client in a project folder had no way to get the files there from Claude Desktop, whose
// sessions do not reach the temp folder: the assistant paged the raw source through the conversation, 200,000
// characters at a time. saveDir is refused outside the folders the user lists in the options. No new tool.
const MAX_TOOLS = 43;
const MAX_TOOL_CHARS = 4100;
const MAX_TOTAL_CHARS = 59400;
const MIN_DESCRIPTION_CHARS = 30;
const BOUNDED_RESULT_TOOLS = {
  searchMessages: 'maxResults', getRecentMessages: 'maxResults', searchContacts: 'maxResults',
  listEvents: 'maxResults', listTasks: 'maxResults', getMessage: 'maxBodyChars', getMessages: 'maxBodyChars',
};

describe('tools/list budget', () => {
  it(`exposes at most ${MAX_TOOLS} tools`, () => {
    assert.ok(tools.length <= MAX_TOOLS, `${tools.length} tools`);
  });

  it('keeps every tool and the whole list under the size limits', () => {
    for (const t of tools) {
      const size = JSON.stringify(t).length;
      assert.ok(size <= MAX_TOOL_CHARS, `${t.name}: ${size} chars`);
    }
    assert.ok(sandbox.toolsList.length <= MAX_TOTAL_CHARS, `tools/list: ${sandbox.toolsList.length} chars`);
  });

  it('gives every tool a title, annotations and a real description', () => {
    for (const t of tools) {
      assert.ok(t.title, `${t.name}: title`);
      assert.equal(Object.keys(t.annotations).length, 4, `${t.name}: annotations`);
      assert.ok(t.description.length >= MIN_DESCRIPTION_CHARS, `${t.name}: description too short`);
      assert.equal(t.group, undefined, `${t.name}: internal group leaked`);
      assert.equal(t.crud, undefined, `${t.name}: internal crud leaked`);
    }
  });

  it('names at least one other tool in every description', () => {
    // Which tool to use instead is what an assistant most often lacks when it picks the wrong one.
    for (const t of tools) {
      const others = tools.filter(o => o.name !== t.name && new RegExp(`\\b${o.name}\\b`).test(t.description));
      assert.ok(others.length > 0, `${t.name}: its description names no other tool`);
    }
  });

  it('describes every parameter', () => {
    for (const t of tools) {
      for (const [key, prop] of Object.entries(t.inputSchema.properties || {})) {
        assert.ok(prop.description, `${t.name}.${key}: description`);
      }
    }
  });

  it('bounds tools that can return large results', () => {
    for (const [name, key] of Object.entries(BOUNDED_RESULT_TOOLS)) {
      const prop = byName[name]?.inputSchema.properties?.[key];
      assert.ok(prop, `${name}.${key} missing`);
      assert.equal(prop.type, 'integer', `${name}.${key}: integer`);
      assert.ok(Number.isFinite(prop.maximum), `${name}.${key}: maximum`);
    }
  });
});

describe('annotations', () => {
  const hints = name => byName[name].annotations;

  it('treat sent mail and saved filter rules as irreversible', () => {
    for (const name of ['sendMail', 'replyToMessage', 'forwardMessage', 'createFilter', 'updateFilter', 'applyFilters']) {
      assert.equal(hints(name).destructiveHint, true, name);
      assert.equal(hints(name).openWorldHint, true, name);
    }
    for (const name of ['saveDraft', 'createContact', 'createEvent', 'createTask', 'createFolder']) {
      assert.equal(hints(name).destructiveHint, false, name);
      assert.equal(hints(name).openWorldHint, false, name);
    }
  });

  it('do not call tools with side effects read-only', () => {
    for (const name of ['getMessage', 'getMessages', 'displayMessage']) {
      assert.deepEqual({ ...hints(name) }, { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false }, name);
    }
    for (const name of ['searchMessages', 'getRecentMessages', 'listFilters', 'listEvents']) {
      assert.equal(hints(name).readOnlyHint, true, name);
    }
  });
});

describe('README coverage', () => {
  it('lists every tool in a tool table', () => {
    for (const t of tools) {
      assert.ok(readme.includes(`| \`${t.name}\` |`), `README table misses ${t.name}`);
    }
  });

  it('states the tool count', () => {
    assert.match(readme, new RegExp(`exposes ${tools.length} tools`));
  });
});

describe('tools/list snapshot', () => {
  it('matches the reviewed snapshot', () => {
    const current = `${JSON.stringify(toolsList, null, 2)}\n`;
    if (process.env.UPDATE_SNAPSHOTS === '1') {
      fs.mkdirSync(path.dirname(snapshotPath), { recursive: true });
      fs.writeFileSync(snapshotPath, current);
      return;
    }
    assert.ok(fs.existsSync(snapshotPath), 'snapshot missing: run UPDATE_SNAPSHOTS=1 npm test');
    assert.equal(current, fs.readFileSync(snapshotPath, 'utf8'),
      'tools/list changed: review and run UPDATE_SNAPSHOTS=1 npm test');
  });
});
