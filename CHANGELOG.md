# Changelog

All notable changes since 0.8.0, the first release of this project, are listed here, newest first. What came
before is the git history of [thunderbird-mcp](https://github.com/TKasperczyk/thunderbird-mcp) (MIT), kept in
this repository.

## [Unreleased]

## [0.30.0] - 2026-12-22

- An assistant can now see how full an IMAP mailbox is (the Quota tab of Folder Properties), before it archives or
  cleans up.
- For a newsletter with a one-click unsubscribe, an assistant can now tell whether the sender's signature (DKIM)
  backs it, as the standard asks.
- **Bridge 0.28.0, unchanged.** Updating is optional.

### Added

- `listFolders` returns `quota` for an IMAP folder when Thunderbird knows it, the values of the Quota tab of Folder
  Properties: `[{ root, resource, usage, limit, unit, percent }]`, `STORAGE` in KiB, other resources as counts. An
  assistant can now tell how full a mailbox is before it archives or cleans up. Read from what Thunderbird holds, no
  request to the server: there is no `quota` when the server has none or when the folder was not opened since
  Thunderbird started (`refresh: true` with `folderPath` opens it). Not a column of `format: "table"`. Proposed by
  @r3vs in #269.
- `getMessages` with `headersOnly` adds `oneClickDkim` to `unsubscribe` when `oneClick` is true: whether the DKIM
  signature RFC 8058 section 4 asks for is there. `{ verified: true, domain, authservId }` when the topmost
  `Authentication-Results` header reports `dkim=pass` for a domain and a `DKIM-Signature` of that domain lists both
  `list-unsubscribe` and `list-unsubscribe-post` in `h=`; else `{ verified: false, reason }` (`no
  Authentication-Results`, `no passing DKIM result`, `signature does not cover List-Unsubscribe and
  List-Unsubscribe-Post`). No signature is verified here: the verdict is the receiving server's, and `authservId`
  names it so that a client can compare it with the server it trusts. `oneClick` keeps its meaning. A client no
  longer needs `rawSource` to look at two headers. Proposed by @r3vs in #268.

## [0.29.0] - 2026-12-12

- New, off by default: Thunderbird can ask you before an assistant moves or deletes many messages at once. Set from
  how many messages in the options page, under **Send Safety**.
- A photo pasted in the text of a message (as phones do) is now listed with the attachments and can be saved.
- **Bridge 0.28.0, unchanged.** Updating is optional.

### Added

- Options page, Send Safety: **Bulk moves and deletions**, a number of messages (0, off, by default). From that
  number on, `deleteMessages`, and `updateMessage` with `trash` or `moveTo`, return `pending_user_confirmation` and
  Thunderbird asks the user in the dialog of the filter confirmation: count, account, folder, destination (a folder,
  Trash or deleted for good), dates and senders. Accepted, exactly the messages found at request time are changed;
  mail that arrived meanwhile is not, and messages that are gone are reported in `notFound`. Same limits and journal
  as the filter confirmation; followed with `listFilters` (`confirmation: true`). The number counts the messages of
  one call: it catches a mistake, not an assistant that works in smaller batches. By @r3vs in #270, proposed in #261.

### Fixed

- `getMessage` and `getMessages`: an image shown in the text of a message (a photo pasted by a phone, for example)
  is listed in `attachments` with `isInline: true`, and saved by `saveAttachments`. It was listed only with
  `includeInlineImages`, which also puts the image itself in front of the assistant; without it the list was empty
  and the message read as having nothing attached. The content of the image stays opt-in.

## [0.28.1] - 2026-12-06

- Options page: the folders where assistants may save files are now a list, with a button that opens the system's
  folder picker and a **Remove** button on each folder. The folders you already listed are kept.
- **Bridge 0.28.0, unchanged.** Updating is optional.

### Changed

- Options page, **Saved files**: the folders where assistants may save are now a list. **Add a folder…** opens the
  system's folder picker, each folder has a **Remove** button, and a path can still be typed. The text area with one
  folder per line is gone; the folders already listed are kept.

## [0.28.0] - 2026-12-05

- New: an assistant can save a message as a `.eml` file (`saveEml`), and save attachments and messages in a folder
  of yours instead of the temp folder (`saveDir`), under their original names. Nothing is saved outside the folders
  you list in the options page, under **Saved files**; the list is empty until you add one.
- **Bridge 0.28.0, changed.** Updating it is optional: only `saveEml` and `saveDir` need the new bridge, and
  everything else works as before with the one you have.

### Added

- `getMessage` and `getMessages`: `saveDir` saves into a folder the assistant names (absolute path, created if
  missing) instead of the temp folder, keeping the attachments' original names (characters Windows rejects and
  invisible or bidi characters removed). It is refused outside the folders you list in the options page, under
  **Saved files** (a listed folder and the folders inside it; none by default, never a whole drive, no `.` or `..`
  in the path): a file name and its content come from the sender of a message, so the assistant cannot be led to
  save one in a startup folder or on a share of another computer. `saveEml` also saves the message exactly as stored, as
  `YYYY-MM-DD HHMM Sender - Subject.eml` (`emlPath`, or `emlError` without failing the read). `ifExists` (`rename`,
  the default, or `skip`): a file already there is never overwritten. Without `saveDir` nothing changes.
- Bridge: read-only mode (`COMMONPOST_MCP_READ_ONLY`) also removes and refuses `saveEml`, and removes `saveDir` and
  `ifExists`. The bridge now tells the add-on whether the mode is on (`ro=0` or `ro=1` in its header), and the
  add-on refuses `saveEml` and `saveDir` from a bridge that does not say: a bridge 0.20.0 or older, which does not
  know these parameters, cannot let them through in read-only mode. Update the bridge to use them.
- `saveDir`, `saveEml` and `ifExists` are by @sherbie182 in #254.

## [0.27.2] - 2026-11-27

- Changed: `reportProblem` saves the report as a draft addressed to the maintainers, for the user to read and send.
- Added: a choice in the options page lets an assistant send a report once it has asked the user (`send: true`),
  to the maintainers only and three times a day at most; off by default.
- **Bridge 0.20.0, unchanged.** Updating is optional.

### Changed

- `reportProblem` saves the report as a draft addressed to the maintainers, in the Drafts folder of the default
  account: the user reads it and sends it, with no link to open and no visit to the options page. The result gives
  the draft (`messageId`, `folderPath`) and still gives `issueUrl`.
- The list of reports rolls: when it holds 20, the oldest one that became a message makes room for a new one.

### Added

- Options page, Reports from assistants: what becomes of a new report. A draft (the default), no message at all,
  or "Let the assistant send it once it has asked me". With that last choice, `reportProblem` called with
  `send: true` sends the report without review, to the maintainers only, three times in 24 hours at most, with a
  copy in the Sent folder; the message says the user may not have read it. Without that choice, `send: true` makes
  a draft and the result says why. The add-on cannot see the conversation: the choice in the options page is the
  consent.

## [0.27.1] - 2026-11-27

- Changed: `reportProblem` returns the link of the report as a prefilled GitHub issue, for the assistant to give to
  the user; a bug is three short answers (`called`, `got`, `expected`); a report carries the add-on's record of the
  last calls of its tool (argument names only).
- Added: Send by email, in the options page, opens a message to the project holding the report.
- **Bridge 0.20.0, unchanged.** Updating is optional.

### Changed

- `reportProblem` also returns `issueUrl`, the address of the report as a new GitHub issue, for the assistant to give
  to the user in the conversation: the user opens it and submits it, without going through the options page. In the
  options page, a report opened as a GitHub issue leaves the list; it stays when the browser could not be opened.
- `reportProblem`: a bug is now three short answers, `called`, `got` and `expected` (500 characters each), so that
  none is missing; `details` stays for a suggestion and is optional for a bug. A bug sent with `details` only, as
  0.27.0 took it, is refused with the names of the missing answers. Reports saved by 0.27.0 stay listed.
- A report that names a tool carries the add-on's own record of the last five calls of that tool since Thunderbird
  started: the time, the names of the arguments (never their values), the kind of account (`imap`, `imap (gmail)`,
  `pop3`, `none`), the duration and the outcome. The record is kept in memory only. An update of the add-on restarts
  Thunderbird, so a call listed in a report was made with the version the report gives; a report without any says
  that the tool was not called since Thunderbird started. The report also gives the date the add-on was installed or
  last updated.

### Added

- Options page, Reports from assistants: Send by email opens a compose window holding the report, addressed to the
  project's mailbox (`commonpost.mcp@gmail.com`), for a user without a GitHub account. The user reads it and sends
  it; it then comes from their own address and is read by the maintainers only. The report leaves the list once the
  window is open.

## [0.27.0] - 2026-11-27

- Added: `reportProblem`, a tool with which an assistant saves a report about a tool that misbehaved or a missing
  feature. Nothing is sent: the user reads it in the options page and opens it as a prefilled GitHub issue, copies
  it or deletes it.
- **Bridge 0.20.0, unchanged.** Updating is optional.

### Added

- `reportProblem`: an assistant saves a report when a tool misbehaves or something is missing (`kind` bug or
  suggestion, a one-line `summary`, `details`, and the `tool` concerned). The add-on adds its version, the bridge,
  Thunderbird, the system and the last error that tool returned, and replaces mail addresses. Nothing is sent: the
  options page has a new section, Reports from assistants, where the user reads each report and opens it as a
  prefilled GitHub issue, copies it or deletes it. 20 reports can wait. A user who turned some tools off gets this one
  off, like any new tool.

## [0.26.3] - 2026-11-27

- Fixed: on a Gmail account, the old version of a draft replaced by `saveDraft`, or a message just deleted or
  trashed, no longer stays listed in All Mail.
- **Bridge 0.20.0, unchanged.** Updating is optional.

### Fixed

- On an IMAP account whose server has an All Mail folder (Gmail: a view of the messages of the other folders, listed
  as `\All`), a search no longer lists a message that has just left that view. Thunderbird only learns it when it
  updates the folder, so the old version of a draft replaced by `saveDraft` with `draftId` stayed listed in All
  Mail, looking like a second draft, and so did a message that `deleteMessages` or `updateMessage` with `trash`
  had moved to Trash. These three calls now update the All Mail folder before they answer: on such an account they
  wait for the change, then for the folder (about 0.5 s in the lab on Thunderbird 140.17.0esr and 156.0.1, a few
  seconds on a large Gmail mailbox, 11 s at most). Other accounts answer as before.

## [0.26.2] - 2026-11-25

- Fixed: `listFolders` with `refresh: true` on a busy IMAP folder answers `done` in about a second instead of
  `pending` after 20 s.
- Fixed: a draft save that times out is cancelled, and the error names the folder (#233).
- **Bridge 0.20.0, unchanged.** Updating is optional.

### Fixed

- `listFolders` with `refresh: true` on an IMAP folder no longer waits its whole 20 s limit and answers `pending`
  when the folder is busy, as it is right after a draft was saved into it: it asks Thunderbird again every second
  and answers `done` about a second later (measured in the lab on Thunderbird 140.17.0esr and 156.0.1).
- A draft save that Thunderbird does not finish within 120 s (`saveDraft`, and `replyToMessage` or `forwardMessage`
  with `mode: "draft"`) is now cancelled instead of being left running, and the error names the folder Thunderbird
  was writing to. On an IMAP folder it also says what to do when later saves time out too (#233: reproduced in the
  lab only with a server that never answers a body fetch and a single connection allowed; the add-on cannot free
  that connection).

## [0.26.1] - 2026-11-14

- Changed: clearer tool descriptions; `listCategories`, `listEvents`, `saveDraft`, `listFilters` and
  `getAccountAccess` say which other tool to use instead or next. No behaviour change.
- Documentation: LM Studio (Bionic) setup in the README.
- **Bridge 0.20.0, unchanged.** Updating is optional.

### Changed

- Tool descriptions: `listCategories` says where its list comes from (Thunderbird's calendar settings, not mail
  tags) and which tools take the names; `listEvents` says when `eventId` or `reviewId` replaces a date range and
  names `listTasks` and `updateEvent`.
- Tool descriptions: `saveDraft`, `listFilters` and `getAccountAccess` name the tools to use instead or next; a test
  now requires every description to name at least one other tool.

### Documentation

- README: how to add the server in LM Studio (Bionic), and why its Description field must be filled in.

## [0.26.0] - 2026-11-14

- Added: `listEvents` and `listTasks` say when the list is cut and take `offset` to read the next page.
- Changed: `searchMessages` ignores accents in `attachmentName`, and a tag is found by its label without accents.
- **Bridge 0.20.0, unchanged.** Updating is optional.

### Added

- `listEvents` and `listTasks` take `offset`, and a list cut at `maxResults` now says so: a second text block gives
  the offset of the next page (`hasMore` and `nextOffset` in the table format). A cut list looked complete before,
  and tasks with no due date had no way to the rest. The list itself keeps its shape.

### Changed

- `searchMessages` ignores accents in `attachmentName` too (`resume` finds `Résumé.pdf`), and a tag is found by
  its label without its accents (`prive` for `Privé`) when only one label matches.

## [0.25.1] - 2026-11-13

- Changed: the descriptions of `listAddressBooks` and `listCategories` start with what the tools do. No change in
  behaviour.
- **Bridge 0.20.0, unchanged.** Updating is optional.

### Changed

- `listAddressBooks` and `listCategories` start with what they do; `listAddressBooks` says it changes nothing.

## [0.25.0] - 2026-11-12

- New: `searchContacts` pages through long results (`offset`, `nextOffset`) and can search one address book
  (`addressBookId`).
- Changed: header search (`searchMessages`) and `searchContacts` ignore accents: `quebec` finds `Québec`.
- **Bridge 0.20.0, unchanged.** Updating is optional.

### Added

- `searchContacts` takes `offset` and `addressBookId`: a cut list gives `nextOffset` to reach the next page,
  including the address books the first page did not get to, and one address book can be searched alone (#212).

### Changed

- `searchMessages` (header search) and `searchContacts` ignore accents, as the full-text search (`searchBody`)
  already did: `quebec` and `québec` find the same mail and contacts (#214).
- `listAddressBooks` and `listFilters` describe what they return; the confirmation part of `listFilters` is shorter.

## [0.24.0] - 2026-11-11

- New: tasks take a start date, categories and reminders (minutes before the due date), and `listTasks` reads them
  back; `listEvents` says whether an event shows as busy or free.
- Changed: tags work by the name shown in Thunderbird (`Important`), and a tag that is not one of Thunderbird's is
  named in a warning instead of passing in silence. `updateEvent` replaces the description Thunderbird shows.
- **Bridge 0.20.0, unchanged.** Updating is optional.

### Added

- Tasks get what events have. `createTask` and `updateTask` take `startDate` and `reminders` (display reminders in
  minutes before the due date, stored as Thunderbird does, `TRIGGER;RELATED=END`); `updateTask` takes `categories`
  (`[]` clears them). `listTasks` returns `categories` and `reminders`. Categories could be set on a new task but
  not read or changed, tasks had no reminders, and the start date could be read but not written.
- `listEvents` returns `showAs` (`busy` or `free`), which `createEvent` and `updateEvent` could only write.

### Changed

- A task reminder needs a due date: one for a task with no due date is refused, and so is clearing the due date
  while reminders count from it (pass `reminders: []` with it). A due date before the start date is refused, as
  Thunderbird's task dialog does.
- `updateMessage` takes tags by the name shown in Thunderbird (`Important`, `À faire`) as well as by key
  (`$label1`). A name was written as a keyword of its own, which Thunderbird does not show.
- `updateMessage` says when a tag is not one of Thunderbird's, in `warning`, with the list of known tags: another
  keyword is still added, one Thunderbird does not show, and what cannot be a keyword (`À faire bientôt`) is still
  skipped. Both were silent: a skipped tag was reported as a success.
- `searchMessages` with an unknown `tag` says so in `warning`, with the list of known tags; it still matches the raw
  keyword. It returned 0 messages without a word.
- `updateEvent` replaces the description Thunderbird shows. A description written in Thunderbird's editor keeps an
  HTML copy, and Thunderbird went on showing that old copy after a change.
- `updateEvent`: `''` clears `status` and `showAs`; the schema refused the `null` its own description offered, and
  the description of `status` lists its values.
- The descriptions say that `listTasks` with `dueBefore` leaves out tasks with no due date, and that
  `searchContacts` with an empty query lists every contact.

## [0.23.1] - 2026-11-11

- New: `updateFilter` and `deleteFilter` refuse a filter index that now points at another rule (`filterName`);
  `listFilters` lists rules in a short table and names their types.
- Changed: `limit` and `index`, the names the results use, are read as `maxResults` and `filterIndex`.
- **Bridge 0.20.0, unchanged.** Updating is optional.

### Added

- `updateFilter` and `deleteFilter` take `filterName`, the rule's name from `listFilters`: the call is refused,
  changing nothing, if the rule at `filterIndex` has another name. Indexes shift when a rule is added, deleted or
  moved, and a stale one acted on another rule without a word.
- `listFilters` takes `format: "table"`: one row per rule (index, name, enabled, types, number of conditions,
  actions) without the conditions themselves. A list of 12 rules was about 6 KB, most of it conditions.
- Each rule from `listFilters` carries `typeNames` (`["inbox", "manual"]`) next to its numeric `type` (17).

### Changed

- `limit` is read as `maxResults`, the name `searchMessages` and `getRecentMessages` give it in their results, and
  `index` as `filterIndex`, the name `listFilters` gives it. An assistant that paged or acted on what it had just
  read got "Unknown parameter". Only where the tool has no parameter of that name, and never over the real one.

## [0.23.0] - 2026-11-10

- Changed: the MCP server is named `thunderbird` (was `commonpost-mail`). With the Claude Code plugin or the Gemini
  CLI extension, tool names change with it.
- New: when a newer bridge came with the add-on, your assistant tells you once per session.
- **Bridge 0.20.0, unchanged.** Updating is optional.

### Changed

- When the bridge works but a newer one came with the add-on, the first tool result of each session says so, with
  how to update a Claude Code plugin (refresh its marketplace first). Only the options page said it, and a user who
  works through the assistant never saw it: a plugin installed in October still ran the 0.17.1 bridge in November.

- The project's short description (README, package.json, GitHub, and the MCP registry from the next release):
  "MCP server for Thunderbird: mail, calendar, contacts in all your accounts. Windows, macOS, Linux."

- The MCP server is now named `thunderbird` instead of `commonpost-mail`, so client lists say what it is: Claude Code
  shows `plugin:commonpost-mcp:thunderbird`. With the Claude Code plugin or the Gemini CLI extension, tool names
  change with it (`mcp__plugin_commonpost-mcp_thunderbird__searchMessages`), so a permission rule written for the old
  name asks again once. A server you added yourself keeps the name you gave it; the README examples now use
  `thunderbird`.

## [0.22.4] - 2026-11-10

- New: `listEvents` and `listTasks` can read one event or task by its id.
- Changed: message dates are given on your clock, with the offset, as calendar times already are.
- **Bridge 0.20.0, unchanged.** Updating is optional.

### Changed

- The `date` of a message, in search results, `getMessage` and `getRecentMessages`, is the time on your clock
  with its offset (`2026-11-09T01:40:00-05:00`), like the calendar tools since 0.22.2. It was UTC only. In UTC nothing
  changes.

### Added

- `listEvents` takes `eventId` and `listTasks` takes `taskId`: one event or task by its id, in the same row format,
  without guessing a date range. No new tool.

## [0.22.3] - 2026-11-09

- Fixed: on a profile of more than 10,000 messages, asking for a whole conversation could return nothing, not even the
  message it started from.
- **Bridge 0.20.0, unchanged.** Updating is optional.

### Fixed

- `searchMessages` with `threadOf` on a profile of more than 10,000 messages: the conversation could come back empty,
  even the message it started from. The message's folder, then the Sent and Inbox of its account, are now read first,
  newest mail first, and the message is always listed.

## [0.22.2] - 2026-11-08

- Fixed: calendar tools give a time of day as your calendar shows it, with its offset. They gave UTC only, and an
  assistant could report a clash that does not exist.
- **Bridge 0.20.0, unchanged.** Updating is optional.

### Fixed

- `listEvents`, `listTasks` and the results of the calendar tools give a time of day as the calendar shows it, with its
  offset (`2026-11-12T09:30:00-05:00`). They gave UTC only (`14:30:00.000Z`), and an assistant could take that for
  2:30 pm and report a clash that does not exist. All-day values are unchanged.

## [0.22.1] - 2026-11-08

- New: the bridge can be installed as a Gemini CLI extension. The add-on is still installed in Thunderbird separately.
- The add-on behaves as in 0.22.0.
- **Bridge 0.20.0, unchanged.** Updating is optional.

### Added

- `gemini-extension.json`: the release archive can be installed as a Gemini CLI extension, which runs the bridge it
  contains. The add-on is still installed in Thunderbird separately.

## [0.22.0] - 2026-11-08

- Changed: the options page saves each change as soon as you make it; the Save buttons are gone. Account Access
  offers "All accounts" or "Only the accounts checked below".
- Changed: "Listen on all interfaces" lets in only the IPv4 addresses and networks you list, and asks for a
  confirmation to turn on. **If you already use it,** it now allows the private networks and Tailscale's range
  (`10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16, 100.64.0.0/10`) and refuses public addresses; edit the list in
  Options > Advanced.
- New: the README and the options explain why Thunderbird says the add-on gets "full, unrestricted access", and
  what it does with it. The options also explain the session token, and the review boxes say "Mail:" and
  "Calendar:".
- Removed: six WebExtension permissions the add-on never used.
- **Bridge 0.20.0, unchanged.** Updating is optional.

### Added

- Options and README: why Thunderbird says the add-on gets "full, unrestricted access to Thunderbird and your
  computer", and what the add-on does with it. Thunderbird shows that line for every add-on that uses an Experiment
  and an add-on cannot change it; a user who reads it at install had nothing to weigh it against. The README's
  Security section starts with it, the install step links it, and the options page has it folded under the server
  status.

### Changed

- "Listen on all interfaces" lets in only the IPv4 addresses and networks you list, plus this computer. Before, any
  device that could reach the computer could connect (the token still being required). Thunderbird gives add-ons no
  way to bind one interface (`nsIServerSocket.initWithAddress` is closed to them), so the server listens on every
  IPv4 interface and closes any other connection before reading it. Turning the option on now opens the list and a
  "Turn on" button instead of applying at once; a list that is empty, not valid, IPv6 or wider than /8 is refused.
  A profile that had the option on gets `10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16, 100.64.0.0/10` (private
  networks and Tailscale), so local setups keep working and public addresses are refused; a stored list that is not
  valid keeps the server on this computer, and the options page says why. Checked in Thunderbird 156 on an internal
  Docker network: an address outside the list is cut off unread, one inside it reaches the server.
- Options, section Network: before the option, SSH (nothing listens, everything encrypted) and WSL2's mirrored
  networking are offered as safer ways.
- Options, section Authentication: says what the session token is for, and that the bridge finds it by itself.
- Options, section Send Safety: the two review boxes start with what they cover, "Mail:" and "Calendar:", and their
  help says on two lines what happens when the box is checked and when it is unchecked. The calendar box also says
  that changing or deleting an existing event or task never opens a dialog. A user who wanted events added at once
  could not tell which box to clear, nor what "turned off" meant in a sentence that also named the default.
- Options: each change is saved as soon as it is made, and a mark beside the control says "Saved." or why it was not.
  The six Save buttons are gone. A cleared box did nothing until the Save button of its section was pressed, and
  nothing said so; Thunderbird's own settings, and Firefox's, apply at once, and several Save buttons on one page
  leave a user guessing which one saves what. A write that fails reloads the setting, so the page never shows a
  choice that is not in force.
- Options, section Account Access: two choices, "All accounts" (including the ones added later) and "Only the
  accounts checked below". The page said that with no box checked the assistant saw every account, while the
  page refused to save an empty choice. Saving at once from a list where "every box checked" meant "all accounts"
  would also have let a click open accounts added later; the choice is now explicit, and the last checked account
  cannot be cleared.
- The options page's tagline says that what the assistant reads goes to the AI app you connect; it said "Everything
  stays on this computer".

### Removed

- The add-on no longer declares the six WebExtension permissions it never used (`accountsRead`, `addressBooks`,
  `messagesRead`, `messagesMove`, `accountsFolders`, `compose`), kept from the original thunderbird-mcp. Everything
  goes through its Experiment, which is what Thunderbird's "full, unrestricted access" line in the Permissions tab
  stands for; that line stays, as for every Experiment add-on. A test keeps the list empty.

## [0.21.0] - 2026-11-08

- New: the options page opens in its own tab (the wrench button of the add-on). It speaks in plain words, folds the
  technical details away, follows Thunderbird's dark theme, and shows in French when Thunderbird is in French.
- New: `listAddressBooks` lists the address books the assistant may use, empty ones included, so `createContact`
  can target any of them. 42 tools.
- Changed: the Bridge section of the options gives numbered steps and a direct link to the file to download.
- Changed: tool descriptions say which tool to use where two could be confused (compose tools, folders, contacts,
  filter order, categories).
- **Bridge 0.20.0, unchanged.** Updating is optional. If you restricted the tools in the options, `listAddressBooks`
  starts off until you turn it on.

### Added

- The options page and the add-on's description in Add-ons and Themes are translated into French. They show in French
  when Thunderbird is in French, and in English otherwise (`_locales/en` and `_locales/fr`, 208 messages each).
  French section headings keep their English name in parentheses where the add-on's messages to the assistant
  quote it ("Passerelle (Bridge)", "Toujours bloquer (Always block)"). Tool names, commands, `skipReview` and
  file names stay as they are. Checked in Thunderbird 156 with Mozilla's French language pack.
- `listAddressBooks`: the address books the assistant may use, empty ones included, with the `addressBookId` that
  `createContact` takes, whether each is read-only, and which one `createContact` uses by default. Until now an id
  was only seen in `searchContacts` rows, so an empty address book could not be chosen. It follows the account
  restriction like the other contact tools. For anyone who has turned some tools off in the options, it starts off,
  like any tool added since then, until they turn it on. 42 tools.

### Changed

- The seven tools that scored lowest in Glama's review of the tool list (TDQS, which weighs a server's weakest tool at
  40%) now say when to use another tool instead. All seven were at 3 of 5 on usage guidelines.
  - `reorderFilters` points to `updateFilter`.
  - `renameFolder` and `moveFolder` point to each other, and say that special folders are refused.
  - `deleteFolder` points to `deleteMessages`.
  - `updateContact` and `getContact` name `createContact` / `searchContacts` and what an unknown id does.
  - `replyToMessage` points to `sendMail` and `forwardMessage`.

- Options, section Bridge: a bridge that should be updated now gets numbered steps instead of one sentence and a
  link to the release page. The first step links the file itself: `mcp-bridge.cjs`, or the `.mcpb` bundle for Claude
  Desktop, taken from the add-on's own release. A user sent to the release page had to pick one file out of seven,
  including a `.mcpb` named after the bridge version rather than the release. The next steps say where the file goes
  (`claude mcp get <name>` in Claude Code, the server's arguments elsewhere, nothing to download with the Claude Code
  plugin) and how to restart the client. The release page stays linked as the release notes. Each bridge is shown as a
  block of lines instead of a row of narrow columns.
- Tool descriptions say which tool to pick where a directory review found the boundary thin:
  - `sendMail` is for a new message: a reply or forward goes through `replyToMessage` / `forwardMessage`, an
    unsent message through `saveDraft`.
  - `saveDraft` points a reply or forward kept as a draft to their `mode: "draft"`.
  - `updateMessage` names `deleteMessages` for deleting for good.
  - The `categories` of events and tasks accept a label that is not in `listCategories`, and `listCategories` says
    so: that label is kept on the item but not added to Thunderbird's list, and no tool edits the list.

- Each metadata field says what it is for, and only that:
  - The add-on's description, in Add-ons and Themes and on addons.thunderbird.net, now says what the add-on does: it
    lets AI assistants search and write mail, calendar, contacts and filters, on this computer only.
  - Its home page link opens this repository rather than the organization.
  - The `package.json` author is "Commonpost contributors".
- The credit to the original thunderbird-mcp by Tomasz Kasperczyk moves from the head of the README to an Origin
  paragraph in its License and credits section, with the same links and the note on Mozilla's trademark. The
  copyright line and the credits to upstream contributors are unchanged.

- The options page opens in its own tab, from the wrench button of the add-on in Add-ons and Themes. It has a header,
  a menu of its sections on wide windows, and one readable column. Inside the Add-ons Manager it was a narrow card
  in the middle of the window. Messages that tell where to click, and the README, name the wrench button.
- The options page speaks to the person using it:
  - Each setting has a short label in plain words and one line of help.
  - The technical details (`skipReview`, modes, limits, the confirmation log) fold under "Technical details".
  - The port, connection file and build fold under "Connection details".
  - Listening on all interfaces and the authentication token move to a section named Advanced.
  - The tools fold under "Choose tools one by one", with the count of tools that are on. The list opens by itself
    when an update brought tools that wait for a choice.
  - Each tool shows its title, with its name beside it.
  - Groups and kinds read "Mail", "Calendar and tasks", "Change"; account types read "local", "IMAP", "POP3"
    instead of "none".
  - Red is kept for the warning about listening on all interfaces.

### Fixed

- The options page follows Thunderbird's dark theme. It had fixed light colors: a white page inside a dark Add-ons
  Manager. Its colors are now variables with a dark set, chosen through `prefers-color-scheme`, and the page opts in
  with `color-scheme` as Mozilla recommends. Checked in Thunderbird 156 with the dark and the light theme.

## [0.20.2] - 2026-11-07

- Fixed: two tool descriptions named a parameter the way they name a tool. `getMessage` now says it writes only
  with the `saveAttachments` parameter, and `updateMessage` points to the `addTags` parameter. An automated review
  had taken both for tools that do not exist and reported attachments and tags as dead ends. What the tools do is
  unchanged.
- Fixed: the project's short description is 99 characters, within the 100 the MCP registry accepts; the entry for
  0.20.1 had been refused for a line of 104. The README also states the latest release and its date in its first
  lines.
- **Bridge 0.20.0, unchanged.** Updating is optional: nothing changes in what the add-on or the bridge does.

### Added

- The head of the README states the released version and its date, on a line of its own: *Latest release:
  **v0.20.1** (2026-11-07)*. Directories and search engines read the head of the README, and at least one directory
  showed a version of this project that never existed, apparently counting the `Unreleased` section of this file as
  the next patch. `scripts/check-versions.cjs` now refuses a release line that does not carry the version of
  `package.json` and the date of its section here, or that sits beyond the first 2500 bytes of the README, so the
  line moves with the other version files instead of going stale.

### Changed

- The descriptions of `getMessage` and `updateMessage` name `saveAttachments` and `addTags` as parameters ("the
  saveAttachments parameter", "see the addTags parameter"). Written as bare names, an automated review of the tool
  list took them for tools that do not exist and reported attachments and tags as dead ends.

### Fixed

- The short description is 99 characters instead of 104. The MCP registry refuses a description longer than 100
  (`ServerDetail.description` of its schema), so the entry for 0.20.1 was refused after that release was already
  out and the registry still lists 0.20.0. The line now reads *MCP server for AI assistants: Thunderbird mail,
  calendar, contacts, filters. Windows, macOS, Linux.*, is identical in the README, in `package.json` and in the
  workflow that publishes the entry, and a test checks those three agree and stay within the limit -- before the
  tag rather than after it. Nothing in the add-on or the bridge changes.

## [0.20.1] - 2026-11-07

- Documentation only. The project now uses one short description of itself -- in the README, in the GitHub
  description and in the entry published to the MCP registry -- and that line says the add-on runs on Windows,
  macOS and Linux. The README gains a table of contents and a Platforms badge, and its requirements line states
  the three systems on its own, before the one Windows caveat about attachments.
- **The add-on and the bridge are unchanged** apart from the version number: nothing new is installed by this
  update, and the bridge stays 0.20.0.

### Changed

- The README's short description was 200 characters and the project carried four different one-line descriptions
  of itself (README, GitHub, MCP registry entry, `package.json`). They are now one line of 104 characters, within
  the 120 of the Standard Readme convention, naming the three systems; the longer pitch follows it. Directories
  and search engines read that line.
- The requirements line of Quick install states the platforms by itself. The Windows caveat about attachments by
  file path keeps its place, its wording and its anchor, in a sentence of its own.
- The README has a table of contents for its twelve sections (the convention asks for one above 100 lines; this
  README is 545) and a Platforms badge beside the others.

## [0.20.0] - 2026-11-07

- **Security fix:** a filter rule you made to forward or reply could send mail that was already in your mailbox.
  Thunderbird runs the rules for new mail on mail moved, copied or saved into a folder of an IMAP account, so an
  assistant filing or deleting old messages, moving or renaming a folder, or saving a draft could set such a rule
  off; a rule that forwards or replies could also be created or changed through MCP to run on archiving or
  periodically, which the confirmation did not say. Mail is no longer put where the rules for new mail would send
  it, and everywhere else the result now names the rule that may send by itself. Updating is recommended.
- New: Send Safety has a separate block of `skipReview` for events and tasks, apart from the one for mail, and
  `createEvent` and `createTask` tell what became of a dialog they opened -- saved, closed without saving, or failed.
- Changed: on a new install, `createEvent` and `createTask` add the event or task at once instead of opening
  Thunderbird's dialog, so asking for several appointments no longer means saving each one by hand. An installation
  updated from an earlier version keeps what it had.
- Fixed: the add-on's Options tab no longer disappears from an open Add-ons Manager after an update, saving an event
  twice in its dialog no longer creates it twice, and a refusal that comes from a default now says where to click.
- **Bridge 0.20.0:** only the text that describes the tools to the client changed. Updating the bridge is optional
  (a 0.17.1 bridge or later keeps working).

### Added

- Send Safety has a second setting, **Block `skipReview`** for events and tasks, apart from the one for mail. Off,
  `createEvent` and `createTask` add the event or task at once unless the client passes `skipReview: false`, while
  mail still needs its review window; on, they open their dialog and refuse `skipReview: true`. A new install starts
  with it off. An installation updated from an earlier version keeps what it had: the update gives it the value of
  the block for mail, so with the default settings the dialog still opens, and an install into a profile where the
  block for mail was saved follows it too. The refusal now says "for events and tasks".
- `createEvent` and `createTask` return a `reviewId` with the dialog they open, and `listEvents` or `listTasks` with
  that `reviewId` tell what became of it: still open, saved by the user (with its `eventId` or `taskId`), closed
  without saving (nothing was created), or a save that failed. An assistant no longer has to guess whether a dialog
  closed by mistake created anything. Kept in memory until Thunderbird or the add-on restarts: every open dialog and
  the last 20 others.

### Security

- With **Ask me each time** for filter rules that send mail, a rule that forwards or replies can no longer be created
  or changed through MCP to run on archiving or periodically, whatever the setting, as it already could not be made
  to run on outgoing mail: such a rule acts on mail already in the mailbox, the messages being archived or, at every
  periodic run, the matching messages of the Inbox, which the confirmation did not say. Through MCP, an existing such
  rule can be deleted or given another type. The confirmation now also says when a rule sends the matching messages
  already there once filters are run by hand (Run Filters on Folder or on Selected Messages), and no longer speaks of
  incoming mail for a rule that runs only by hand. With the default setting, **Always block**, no such rule could be
  created. A filter type above the known bits is refused.
- Thunderbird takes mail moved, copied or saved into a folder of an IMAP account for new mail, and runs the
  account's filter rules on it: in the Inbox (or a folder with `applyIncomingFilters`) the rules that act on new
  mail, read or not; in any folder, the rules that run after classification, if the mail is unread, drafts
  included. A rule that forwards or replies then sent mail already in the mailbox, also with the default setting,
  **Always block**, since the rule may be one the user made. Now, whatever the setting:
  - putting mail where the rules for new mail run, while such a rule is enabled there, is **refused** (that is the
    case the lab reproduces: an old message moved into an IMAP Inbox was forwarded again);
  - everywhere else the request is **done, and the result warns**, naming the rule and what it may send by itself.
    A refusal there would stop ordinary work -- saving a draft, filing or deleting unread mail -- over a rule whose
    conditions may well not match those messages.

  This covers `updateMessage`, `deleteMessages` and `deleteFolder` (into the Trash), `moveFolder`, `renameFolder`,
  `saveDraft` and the replies and forwards saved as drafts, and the move and copy actions of filter rules created,
  kept or run through MCP, including those that file mail into another account where such a rule waits. The refusal
  and the warning name the rule, unless it belongs to an account the add-on may not read; the user can turn it off
  in Thunderbird (Tools > Message Filters), and a refusal also offers another folder, or marking the messages read.

### Fixed

- The dialog of `createEvent` saved an event a second time when the user saved it twice (Save, then Save and
  Close). Its dialogs now save as Thunderbird's own new event and task dialogs do, through Thunderbird's
  transaction: a second save changes the event or task, the save can be undone, and invitations to attendees the
  user adds in the dialog go out as Thunderbird sends them.
- After an update, the add-on's Options tab and button no longer disappear from an open Add-ons Manager.
  Thunderbird drew the updated add-on before its new version had started (Mozilla bug 1667143); the add-on now
  redraws its own entry once it runs. This works from the update that installs this version on; until then, closing
  and reopening the Add-ons Manager tab brings the Options tab back, without restarting Thunderbird.

### Changed

- On a new install, `createEvent` and `createTask` add the event or task at once instead of opening Thunderbird's
  dialog: asking for several appointments no longer means saving each one by hand, as `updateEvent` and
  `deleteEvent` already change events directly. They send no invitation (these tools take no attendees); anyone a
  calendar is shared with sees what is added there. The result now gives `eventId` or `taskId`, `calendarId` and the
  dates as `listEvents` and `listTasks` return them, so the item can be shown, changed or deleted at once, and both
  tool descriptions say there is no duplicate check.
- Refusals that come from a default now say where the user acts. An encrypted message names the option
  (Tools > Add-ons and Themes > Commonpost MCP for Thunderbird > Options, Encrypted messages); a filter rule that
  forwards or replies points to Thunderbird's own filter editor (Tools > Message Filters), where the user types the
  address. A refusal that comes from a restriction the user set (a tool or an account turned off) still only states
  it.
- `createTask` opens its dialog in a window, as `createEvent` does, also when Thunderbird edits events and tasks in a
  tab; with no `calendarId`, on the calendar a direct save would use (the first enabled, writable calendar that
  supports tasks) instead of the calendar selected in Thunderbird.
- `getMessage` and `getMessages` judge the hidden text of an HTML body (`markdown` and `text` formats) on the
  message as Thunderbird's message pane shows it. Thunderbird renders the message, at the size of the message pane,
  in a hidden frame of the add-on's background page that runs no script and loads nothing from the network, and the
  text Thunderbird would not show is left out (its limits are in `docs/assurance-case.md`). Now taken into account: style rules of the message (classes, `!important`,
  `@media` as Thunderbird applies it), text coloured like what is under it (any colour syntax, with its stroke and
  shadows), text moved off the page, clipped away or covered by an opaque box, blend modes, masks, colour filters and
  strong blurs, and Thunderbird's own wrapper and style sheet. The inline-style reading of 0.19.2 stays the fallback, for an
  encrypted or signed message, an IMAP message without a local copy, a body over 2 MiB, or a message the frame cannot
  render safely; the hidden preference `extensions.commonpost-mcp.hiddenTextEngine` (true) turns the rendering off.
  URLs of Thunderbird's own message protocols in a message (`mailbox:`, `imap:`, `news:`, `cid:`...) are never
  loaded by the frame. As in Thunderbird with remote content blocked, a link whose only content is a remote image
  without alt text shows nothing, so its URL is no longer given.
- The Claude Code plugin now comes from the latest published release, not from `main`: the marketplace lists it
  from the release's tag, pinned to its commit and fetched over https, and moves to each new release once that
  release is published and checked. Someone who installed the plugin between two releases used to get the bridge of
  `main`, with work not yet released.
- README, first start: "Quick install" now offers the `.mcpb` bundle first for Claude Desktop, which needs no
  Node.js of your own. The `claude mcp add` commands use `-s user`, so the server is there in every folder and not
  only in the one the command ran in, and they quote the path. The Codex example sets `startup_timeout_sec = 30`.
  Troubleshooting gains the messages a first try shows: `Connection closed` (wrong path), `Executable not found`
  (Node.js), and `tools fetch failed` from `claude mcp list` while Thunderbird is closed.

## [0.19.2] - 2026-11-06

- Fixed: when your MCP client starts before Thunderbird, at login for example, the server no longer fails to start.
  The bridge lists the tools Thunderbird last listed, and they work as soon as Thunderbird runs (#132).
- Fixed: `getMessage` again returns the text of newsletters laid out with MJML or similar templates, which came back
  empty, and keeps small or slightly transparent text; text that a reader cannot see is still left out.
- **Bridge 0.19.2:** the first fix is in the bridge. Updating it is optional (a 0.17.1 bridge or later keeps
  working), but worth it if your client starts before Thunderbird. Nothing in this release is urgent.

### Fixed

- The bridge no longer fails when the MCP client starts before Thunderbird, at login for example (#132). Claude
  Desktop marked the server failed, and it stayed so until restarted by hand. `tools/list` now answers with the tools
  Thunderbird last listed, kept in the user's cache folder. With no list cached yet (before the bridge has first
  reached Thunderbird, or after the folder was deleted), the first `tools/list` waits up to 20 s for Thunderbird and
  then answers with an empty list; the reason goes to the bridge's stderr, which the clients keep in their logs.
  Tool calls still fail with "Is Thunderbird running?" until Thunderbird is there, and the bridge sends
  `notifications/tools/list_changed` once Thunderbird lists other tools, for the clients that act on it. Thanks to
  @sherbie182 for the report, its cause and the approach.
- `getMessage` no longer removes visible text of HTML messages as hidden text (since 0.10.0):
  - newsletters laid out with MJML, and other templates that put `font-size:0px` on the wrappers of their columns,
    came back with an empty body;
  - text styled `font-size:0.875rem`, `font-size:0.9em` or `opacity:0.8` was removed, `0.` being read as 0.

  Inline styles are now read as Gecko reads them. `font-size` (the `font` shorthand too) and `visibility` are
  inherited, so a descendant that sets its own size or `visibility:visible` is shown; opacities multiply down the
  tree. A declaration that would show text again counts only in a form Gecko surely accepts (no CSS escape or
  comment, an exact number, a known keyword), so one it drops cannot undo one it applies.
- Hidden text that a reader cannot see is removed in more cases: text smaller than 3px or under an opacity below
  0.1, `content-visibility:hidden`, an SVG `fill-opacity` below 0.1, hidden children of `<pre>` and `<code>`, and
  `<dialog>` (not open), `<datalist>`, `<noembed>`, `<noframes>`, `<iframe>` and `<title>` content in the body. A
  link whose text is hidden no longer leaves its URL behind.
- The `text` body format is read the same way, through the DOM, and its `bodyNote` counts the hidden elements too.
  Long `data:` URIs are left out before the 2 MiB limit of the DOM path is checked; bodies still over it keep the
  lexical fallback, which errs toward removing.

## [0.19.1] - 2026-11-05

- **Security fix:** `updateEvent` and `deleteEvent` no longer change or delete a task given its id. They did so even
  when `updateTask` or `deleteTask` was disabled in the options page. Updating is recommended.
- The bridge does not change (0.19.0).

### Security

- `updateEvent` and `deleteEvent` refuse the id of a task (`Event not found`). Thunderbird looks up events and tasks
  by the same ids, so they changed or deleted a task given its id, even when the tool settings kept `updateTask` or
  `deleteTask` disabled. They now find events only, as `updateTask` and `deleteTask` find tasks only since 0.19.0.

## [0.19.0] - 2026-11-05

- New tool `deleteTask` (41 tools). If you have disabled any tool in the options page, it starts disabled until you
  enable it there, and so does every tool a later update adds.
- `getMessage` reports the SPF, DKIM and DMARC results that your mail provider wrote in the message, and
  `searchMessages` and `getRecentMessages` can return only the columns you ask for (`fields`).
- Clearer tool descriptions, so that assistants pick and call the right tool more often. `deleteMessages` no longer
  suggests that it deletes mail for good: like Thunderbird's Delete key, it moves it to Trash.
- Fixed: `updateTask` given the id of an event no longer changes that event.
- Claude Code plugin: a `thunderbird-mail` skill on how to use the tools well.
- **Bridge 0.19.0:** adds a read-only mode (`COMMONPOST_MCP_READ_ONLY=1`). Updating it is optional: a 0.17.1 bridge
  or later keeps working. Nothing in this release is urgent.

### Added

- `searchMessages` and `getRecentMessages` take `fields`, the row columns to return (`date`, `author`,
  `recipients`, `ccList`, `subject`, `read`, `flagged`, `tags`, `preview`, `dupLocations`), in objects and in table
  format: fewer tokens for a long list. `id`, `folderPath` and the columns an option adds (`attachments`, `linkedBy`,
  ...) are always kept. Refused with `countOnly`, `groupBy` (group rows have their own columns) or `format: "legacy"`.
  Their descriptions now say which of the two to use: `getRecentMessages` for the latest mail with no query.
- `deleteTask`, the 41st tool: deletes a task by `taskId` + `calendarId` (from `listTasks`) with no review dialog,
  like `deleteEvent`, and the whole series of a recurring task. An event's id is refused. If you have disabled any
  tool in the options page, `deleteTask` starts disabled until you enable it there.
- `getMessage` (and `getMessages` without `headersOnly`) return `authentication`: the SPF, DKIM and DMARC results of
  the topmost `Authentication-Results` header (RFC 8601), the one the receiving mail server adds, with the domains
  they name and `authservId`, the server that wrote it. Absent when the message has no such header. Reported as the
  server wrote it: Thunderbird checks none of it, and a sender can forge such headers lower down. Only domain names,
  selectors and result keywords are returned; comments, quoted text and anything malformed are dropped.
- Claude Code plugin: a skill, `thunderbird-mail` (`plugins/claude-code/skills/thunderbird-mail/SKILL.md`), that
  Claude loads when it works with Thunderbird through the plugin: where IDs come from, cheap searches, reading
  several messages, drafts and review windows, untrusted email content, and what to do on common errors.
  Instructions only, no code; `/commonpost-mcp:thunderbird-mail` runs it by hand.
- Read-only mode in the bridge: `COMMONPOST_MCP_READ_ONLY=1` (or `true`) in an MCP client's configuration lists only
  the tools that change nothing (`readOnlyHint`), plus `getMessage` and `getMessages` without `saveAttachments`, and
  refuses any other `tools/call` before it reaches Thunderbird, with an error that names the variable. The add-on is
  asked for its tool list on each call, so a tool it adds or turns off counts at once; when it cannot be asked, the
  call is refused. Any value other than `1`, `true`, `0`, `false` or empty is ignored with a line on stderr. A
  defence in depth for one client: the add-on's account and tool settings stay the authority. This is
  the change in bridge 0.19.0.

### Changed

- `tools/list` is 350 characters shorter, with no change to what a tool takes or does. Most parameter descriptions
  no longer say "(optional)" (the schema's `required` list says it), "(from listTasks results)" becomes "(from
  listTasks)", and most schemas with no required parameter leave out `"required": []` (optional in MCP and JSON
  Schema).
- Tool access: once you have disabled any tool in the options page, a tool added by a later update starts disabled
  too, until you check it and save; the page marks it "new" and names it above the list. With no tool disabled, new
  tools are enabled as before. The tools the page listed at your last save are kept in the
  `extensions.commonpost-mcp.knownTools` preference (for a restriction saved before this version: the 40 tools of
  0.18.2). A disabled-tools preference that holds anything but tool names now disables every tool in the options page
  as it already did for the server.
- `scripts/inspection/`: an image for MCP directories that start a server to list its tools (Glama, for example).
  The bridge answers `tools/list` only once Thunderbird runs, so `setup.sh` installs a real Thunderbird (checked as
  in the lab: Mozilla's GPG signature, then SHA-512), Xvfb and the add-on of the checkout in a throw-away profile,
  and `start.sh` starts them, then the bridge on standard input and output. Not for real mail.
- Tool descriptions tell an assistant more of what it needs to pick and call a tool: which other tool to use instead,
  where each ID comes from, what is changed or deleted and what is kept, and what comes back. The weakest ones
  (`getMessage`, `listEvents`, `updateEvent`, `deleteContact`, `updateTask`, `listFolders`, `createFolder`,
  `emptyTrash`, `emptyJunk` and others) are rewritten; the longest (the filter tools) are shorter, so `tools/list`
  stays within its size budget. No tool, parameter or behavior changes. `deleteMessages` no longer
  suggests that it deletes mail outside Drafts for good: like Thunderbird's Delete key, it moves it to Trash.
- README: the requirements (Windows, macOS or Linux; Thunderbird 140 or later; Node.js 22 or later) are at the top of
  Quick install, and the 40-tool limit is explained as it is: older Cursor versions sent only the first 40 tools of
  all servers combined, Cursor now loads tool descriptions only when needed, and VS Code allows 128 tools per request.
- OpenSSF Best Practices answers: coverage figures of the Coverage run of 2026-11-05 (95.4% of the statements,
  90.9% of the branches).

### Fixed

- `updateTask` refuses the id of an event (`Task not found`) instead of changing the event: Thunderbird looks up
  events and tasks by the same ids.

## [0.18.2] - 2026-11-04

- **Calendar dates fixed.** An all-day event created from 12 to 14 December now ends on the 14th, not the 13th. In
  the Americas and elsewhere west of Greenwich, a date written without a time (`2026-12-12`) is no longer taken as
  the day before by the event and task tools, and message searches by date no longer start the evening before.
  Updating is recommended if you use the calendar or task tools.
- `getMessage` with `saveAttachments` now saves an attached message (an email forwarded as an attachment).
- The bridge does not change (0.18.1): nothing to update on that side.

### Fixed

- `createEvent`: the `endDate` of an all-day event is its last day, as `listEvents` returns it and `updateEvent`
  takes it. An event from 12 to 14 December was stored from 12 to 13.
- Events, tasks and message searches read a date-only value (`2026-12-12`) as that day in local time, as `listEvents`
  does. It was read as midnight UTC: west of Greenwich, an all-day event, a move of one or a task due date landed on
  the day before, and a search range began the evening before.
- `getMessage` with `saveAttachments` saves an attached message (`message/rfc822`). Thunderbird gives it the size of
  its body only, without its headers, so the saved file was taken as damaged and refused.

### Changed

- Statement and branch coverage are measured: `npm run coverage` for the unit tests, and the Coverage workflow, on
  main and every week, for the unit tests plus the end-to-end lab in a real Thunderbird. About 1,000 new unit tests
  (raw MIME and attachments, compose and identities, server and configuration, folders, filters, the bridge and the
  build scripts) raise it to 93.2% of the statements and 87.8% of the branches on 2026-11-04; the workflow fails below
  90% of the statements or 80% of the branches. See CONTRIBUTING.md.

## [0.18.1] - 2026-11-04

- **Security fix:** the folder tools no longer rename, move or delete Thunderbird's special folders (Inbox, Trash,
  Sent, Drafts, Templates, Outbox, Junk, Archives), and no folder made through MCP can take their place. Updating is
  recommended.
- Fixes in `reorderFilters`, `searchContacts`, `updateMessage`, `updateContact` and the options page.
- **Bridge 0.18.1:** its source now carries a license header and its `.mcpb` the plain MIT `LICENSE`; nothing
  changes in how it works. Updating it is optional: a 0.17.1 bridge keeps working.

### Security

- The folder tools keep Thunderbird's special folders (Inbox, Trash, Sent, Drafts, Templates, Outbox, Junk,
  Archives) as they are: such a folder, or a folder holding one, is no longer renamed, moved or deleted; no top-level
  folder gets a special folder's name and no folder takes the place an identity names for its Sent, Drafts, Templates
  or Archives folder; nothing is created or moved into Templates or the Outbox; and a filter rule that files into
  Templates is no longer kept or run through MCP. On IMAP accounts, a new folder name can no longer contain "/" or the
  server's folder separator, which the server would read as folder levels. Before, an MCP client could delete the
  Trash with its content, or prepare a folder that Thunderbird would treat as the Templates folder after a restart.

### Changed

- ESLint is now strict: the recommended sets of ESLint and its Node and promise plugins plus about thirty
  bug-catching rules (strict equality, no shadowing, explicit radix, no value returned from a promise executor, ...),
  every rule an error and `--max-warnings 0` in CI. The code was brought up to it without changing behaviour.
- Each release also carries `commonpost-mcp-v<version>.intoto.jsonl`: the signed SLSA provenance of the XPI, the
  `.mcpb` and the bridge, the same statements as in the `.sigstore.json` bundles, in the form SLSA tools read.
- Each source file now names its license and copyright holder (SPDX tags). `LICENSE` holds only the MIT license, so
  that tools recognize it; the MPL-2.0 terms of `extension/httpd.sys.mjs` stay in `THIRD-PARTY.md`, which ships next
  to `LICENSE` in the XPI and the `.mcpb`. CONTRIBUTING.md now documents the code review and small tasks for new
  contributors.
- Releases are listed on the official MCP Registry as `io.github.commonpost/thunderbird-mcp` (workflow
  `mcp-registry.yml`, run by the release workflow once the release is published; see RELEASING.md).

### Removed

- `scripts/build-xpi.cjs`, the upstream XPI builder that nothing used: releases are built by
  `scripts/build-xpi-reproducible.cjs`.

### Fixed

- `reorderFilters` moving a rule down put it one place too high: `toIndex` is now its final position in both
  directions (moving rule 0 to 1 did nothing, and no rule could reach the last place).
- `searchContacts` said `hasMore` when the matches were exactly `maxResults`; it now says so only when a match was
  left out.
- `updateMessage` with `moveTo` or `trash` changed read, flagged and tags before it checked the destination, so a
  refused move (Templates, Outbox, unknown folder, no Trash) still changed the message. The destination is now
  checked first.
- Options page: "Saved." now stays visible after saving the account or tool access (the reload that followed the save
  erased it at once), and unchecking `getMessages` no longer blocks the save on an invalid limit in its disabled field
  (the stored limit is kept).
- `updateContact` with `emails`: an address that `getContact` returns with `invalid: true` (a display name, a list or
  hidden characters stored by another client) can be passed back as it was returned, flag included, and is kept
  unchanged. Before, passing the list back was refused ("Unknown emails[n] property: invalid"). A new or changed
  address must still be one plain address; for a flagged one, the error now says to pass it back unchanged or leave
  it out.

## [0.18.0] - 2026-11-03

- New options on existing tools (still 40 tools): check a send without sending (`sendMail` `dryRun`), ask the server
  for a folder's new mail (`listFolders` `refresh`), the headers of up to 200 messages at once with their unsubscribe
  link (`getMessages` `headersOnly`), event reminders, contacts with several email addresses, and search by
  attachment name or type.
- A direct send without recipients, or larger than Thunderbird's large-message warning size, is refused.
- **The bridge does not change in this release:** nothing to update in your MCP clients if their bridge is 0.17.1.

### Added

- `sendMail` with `dryRun: true` reports what the call would do (open a review window or send directly, the sender,
  the recipients with the identity's automatic Cc and Bcc, the attachments and an estimated size) or the error it
  would return, without sending, saving or opening anything. Decoded attachments are checked but never written. A
  file path the bridge refuses comes back as the same error as for a real `sendMail`.
- `listFolders` with `refresh: true` and a `folderPath` first asks the mail server for that folder's new mail (IMAP,
  Exchange, Graph), as clicking the folder in Thunderbird does, waits up to 20 s and returns
  `{ refresh: { status, newMessages }, folders }`: `done`, `pending` (started, not confirmed), `failed`, `offline`,
  `local` (local folders) or `unsupported` (news and feeds, where many new articles open a dialog in Thunderbird).
- `getMessages` with `headersOnly: true` returns, for up to 200 messages, only the headers as they arrived
  (Message-ID, Date, From, To, Cc, Subject, In-Reply-To, References, List-*), decoded, and the read/flagged/tags
  flags. No body is parsed, and a large message is not read past its headers. Without a local copy of the message
  (IMAP not kept offline), the subject is withheld unless reading encrypted messages is allowed, since nothing then
  shows that the message is not encrypted.
- `getMessages` with `headersOnly: true` also returns, for a message with a List-Unsubscribe header, `unsubscribe`:
  `{ mailto: [{ address, subject?, body? }], https: [url], oneClick }` (RFC 2369 and RFC 8058). `oneClick` is true
  only when List-Unsubscribe-Post is exactly `List-Unsubscribe=One-Click` and an https URI is listed; the DKIM
  signature RFC 8058 also asks for is not checked. `http:` URIs come apart as `insecure`; any other scheme
  (`javascript:`, `data:`, `file:`...), a URI with user info or a non-ASCII host, a host that is an IP address in
  any form (`127.0.0.1`, `127.1`, `0x7f.1`...) or a local name (`localhost`, `.local`, `.internal`, `.lan`,
  `.home.arpa`, `.localdomain`), and malformed entries are only counted (`ignored`). At most 5 URIs of each kind, 2,048 characters each. The header is written by the sender:
  nothing is fetched, sent or opened, a mailto `body` comes between the untrusted-content markers like a message
  body, and the tool description says the user decides.
- Event reminders: `createEvent` and `updateEvent` take `reminders`, a list of minutes before the start (up to 5,
  0 to 40320), saved as display alarms; the review dialog shows them. In `updateEvent` they replace the event's
  display reminders relative to the start, `[]` removes them, and other alarms (email, audio, absolute date,
  relative to the end) are kept. A reminder whose minutes stay in the list is kept as it is (its repeat, duration,
  description and other properties, and two at the same time stay two); only the minutes added or removed change,
  and only then is a snooze or acknowledgement of the old reminders reset. On a recurring event the occurrences
  changed on their own (exceptions) keep their own reminders, which the warning says. `listEvents` returns `reminders` on each event. A calendar that does not take
  display alarms, or fewer alarms than asked (`capabilities.alarms.*`), gets an error instead of losing them; a
  calendar whose reminders are turned off gets a warning.
- Contacts with several email addresses: `getContact` and `searchContacts` return `emails`
  (`[{ address, type?, primary?, invalid? }]`, primary first, in Thunderbird's preference order; `email` stays the
  primary), and `searchContacts` matches any of them. The values are returned as stored; `invalid: true` marks one
  that is not a single plain address (a display name, a list, whitespace or an invisible character), which should
  not be written to as it is. `createContact` and `updateContact` take `emails` (at most 10 plain addresses, type
  `work`, `home` or `other`, at most one `primary`, otherwise the first), which replaces the list: an address already
  on the card keeps its vCard entry and parameters, the primary gets `PREF=1`, and no other vCard property is
  touched, except the label of a removed grouped address (`itemN.X-ABLABEL` next to `itemN.EMAIL`), which goes with
  it when nothing else is in its group. An address with a character that draws nothing (format and control
  characters, default-ignorable ones such as variation selectors and the Hangul filler, the Tag block, private-use
  or unassigned code points) is refused. `email` alone still changes only the primary address.
- `searchMessages` finds messages by attachment: `attachmentName` (part of a filename, any case) and `attachmentType`
  (a MIME type such as `application/pdf`, or a prefix such as `image/`), combined with the query, folder, date and
  other filters. Each row lists its matching attachments (`name`, `contentType`, `size`), attached messages and the
  attachments inside them included. Only the messages Thunderbird marks as having attachments are read, from their
  local copy and only for their MIME structure: nothing is downloaded from the server or decrypted, and while reading
  encrypted messages is not allowed an encrypted message is skipped. At most 500 messages of 16 MiB each, and 1,000
  MIME parts each, are read per call; `attachmentSearch` gives how many were checked and counts the others by reason
  (`encrypted`, `tooLarge`, `notOffline`, `unreadable`, `limitReached`), and `incomplete: true` is set when some
  could not be checked. While reading encrypted messages is not allowed, a query with words leaves out a message
  whose outer envelope is encrypted before anything is read, as the search without attachment options does (its
  subject and preview may be decrypted ones): it is in no count and takes none of the limits; `encrypted` then
  counts only messages with an encrypted part inside a plain envelope. Thunderbird sets its attachment flag from a
  message's top-level structure, so a signed message (`multipart/signed`), a `multipart/related` one or a
  single-part attachment is usually not found; `attachmentSearch.coverage` says so. The attachment options cannot be
  combined with `searchBody`, `threadOf` or `format: "legacy"`.

### Changed

- `createContact` creates a vCard contact, as Thunderbird's contact editor does, instead of a card with the old flat
  properties: a new contact can now hold several phones or addresses of one type. A contact note is stripped of the
  add-on's email-content markers on vCard contacts too (it already was on the others), so `updateContact` no longer
  stores a note copied with them.

- A direct send (`sendMail` with `skipReview`, `replyToMessage` and `forwardMessage` with `mode: "send"`) is refused
  when it has no recipient, or when it is larger than Thunderbird's large-message size
  (`mailnews.message_warning_size`, 20 MiB by default): Thunderbird would then ask for a confirmation in a dialog
  nobody watches, and the call would wait. Open the review window for these.
- A direct `sendMail` (`skipReview`) now adds the identity's automatic Cc, Bcc and Reply-To, as the compose window,
  and direct replies and forwards, already did.
- The add-on's HTTP server closes a connection that sends nothing of its request for 30 s, or has not sent all of
  it after 5 minutes. Handling a request (a direct send can take minutes) is not limited.
- The raw MIME fallbacks of `getMessage` (body and attachments of a message Thunderbird's own parser returns empty)
  stop at 10,000 MIME parts: a message of up to 50 MiB can hold over a million empty parts, and splitting them all
  held Thunderbird for seconds. A body or attachment past that point is not found.

## [0.17.5] - 2026-11-03

- **Security fix:** an encrypted message with a long header block is recognized as encrypted again in search results
  and listings. Updating is recommended.
- **The bridge does not change in this release:** nothing to update in your MCP clients if their bridge is 0.17.1.

### Security

- `searchMessages`, `getRecentMessages` and the other listings read only the header block of a message to tell
  whether it is encrypted. Before, a message whose source was larger than the amount read could be counted as not
  encrypted, so it was listed with the subject stored in Thunderbird's database while encrypted content was not
  allowed. A header block larger than 256 KiB now counts as encrypted, and the subject of a message known to be
  encrypted is never taken from the database.

## [0.17.4] - 2026-11-02

- **Security fix:** an attachment that is only a link to a file or web address (a detached attachment or a feed
  enclosure) is never opened any more. Updating is recommended.
- `createEvent` and `updateEvent`: `showAs` no longer changes the event's status (see below).
- **The bridge does not change in this release:** nothing to update in your MCP clients if their bridge is 0.17.1.

### Security

- `forwardMessage` (in every mode, the compose window included) and `saveDraft` with `draftId` refuse a message that
  has an attachment which is only a link (a detached attachment or a feed enclosure), and name it: nothing is sent,
  saved or opened. Before, the forward or the draft could carry what the link pointed to instead. `saveDraft` with
  `draftId` and `keepAttachments: false` still works. `getMessage` no longer opens such a link for
  `saveAttachments` or `includeInlineImages`, and lists the attachment with `external: true`.

### Changed

- `createEvent` and `updateEvent`: `showAs` now sets only whether the event blocks time (`TRANSP`), and no longer
  changes its status. Before, `showAs: "free"` also made the event tentative, so an event meant only to leave the time
  available showed as "Tentative" in Thunderbird, and `showAs: "busy"` in `updateEvent` reset the status to confirmed.
  A new event is confirmed unless `status` is given; `updateEvent` keeps the status unless `status` is given. To get
  the previous result, pass `status: "tentative"` with `showAs: "free"`. In Thunderbird, a free event is no longer
  drawn hatched, since Thunderbird hatches tentative events.

## [0.17.3] - 2026-10-16

- **Fixed:** a reply or forward made by an assistant without a compose window (a draft, or a direct send) could let
  the end of a quoted message run into the text and signature after it. With Thunderbird's default settings the quote
  was already cleaned up before this point; it mattered mostly with an advanced setting changed by hand. Messages
  written in a compose window were not affected.
- **The bridge does not change in this release:** nothing to update in your MCP clients if their bridge is 0.17.1.
- No call that worked stops working. Updating is recommended, not urgent.

### Fixed

- A reply or forward built without a compose window (a draft, or a direct send) could let the end of a quoted message
  run into what follows it: a tag, attribute value, comment or `<textarea>` left open at the very end of the quote
  took in the caller's text or the signature after it, so markup the quote checks never saw could come out as an
  element. The quote is now replaced by Thunderbird's parsed reading of it, which ends where the quote ends, whenever
  markup put after it would not be read as markup of its own. With Thunderbird's default settings the quote of a
  reply or forward is already parsed before it gets here; messages composed in a window were not affected.

### Changed

- The Claude Code plugin manifest lists a terms of service link (the MIT license), for the Claude plugin directory.

## [0.17.2] - 2026-10-13

- **Fixed:** with an identity that writes in HTML, an apostrophe reached the recipient as `&#39;` ("j&#39;ai" for
  "j'ai") in a draft, a direct send, or a reply or forward made by an assistant without a compose window. Non-breaking
  spaces and other special characters of an HTML body, an HTML signature or a quoted message showed the same way.
  Messages written in a compose window were not affected.
- **The bridge does not change in this release:** nothing to update in your MCP clients if their bridge is 0.17.1.
- No call that worked stops working. Updating is recommended, not urgent.

### Fixed

- An apostrophe reached the recipient as `&#39;` (`j&#39;ai` for "j'ai") in an HTML message built without a compose
  window: `saveDraft`, a direct `sendMail`, and the text of a reply or forward sent directly or saved as a draft, when
  the identity composes in HTML. The same happened to any character reference in an HTML body (`&#39;`, `&nbsp;`,
  `&eacute;`...), and in an HTML signature or quoted message that has one. Thunderbird's send path escapes the `&` of
  every reference but `&lt;`, `&gt;`, `&amp;` and `&quot;`, which are the only ones its editor writes; these bodies
  now reach it with the other references decoded, as the editor would have written them. A body in which this would
  change more than the text (an HTML body with a `>` inside a quoted attribute value) goes as before. Messages composed
  in a window were not affected.

## [0.17.1] - 2026-10-03

Security release: update both the add-on and the bridge. Files of a Thunderbird profile, or of an account's local
mail folder, kept outside the default locations could be attached to a message; they are now refused. A bridge
older than 0.17.1 does not apply this check: the add-on now recommends updating it (Claude Code plugin: update the
plugin; Claude Desktop: install the new `.mcpb`; elsewhere: replace `mcp-bridge.cjs`). No call that worked stops
working, except attaching files from those folders.

### Security

- Attachments: the add-on lists the folders of the running Thunderbird profile, of every other profile Thunderbird
  knows and of every account's local mail folder, wherever they are, in the connection file; the bridge refuses a
  path attachment under any of them (by the path given, its real path, and the folder's identity, so a link or a
  second mount of the same folder is refused too). The bridge now finds Thunderbird before it accepts a path
  attachment, and checks again if a request ends up going to another Thunderbird than the one it was checked
  against. The add-on applies a similar check, by path and real path, to path attachments it receives directly. Not covered: the account
  folders of profiles other than the running one, a mail store at the root of a drive, and a folder the bridge
  sees under another path (a bridge under WSL or in a container). See "Attachments refused" in the README.

### Changed

- Bridge 0.17.1. The add-on recommends it (`MIN_BRIDGE_VERSION` 0.17.1); older bridges keep working.
- The connection file is written in ASCII (non-ASCII characters escaped), so a path with accents reads back the same.

## [0.17.0] - 2026-10-02

- **New:** a Claude Code plugin. Add this repository as a plugin marketplace (`claude plugin marketplace add
  commonpost/thunderbird-mcp`, or "Add marketplace" in Customize > Plugins of your Claude account) and install
  `commonpost-mcp`: the plugin carries the bridge of the release, so there is no `mcp-bridge.cjs` to download or to
  replace by hand, and updating the plugin updates the bridge. It works in Claude Code and Cowork; the chat of
  Claude Desktop still needs the `.mcpb` bundle.
- **The bridge does not change in this release:** nothing to update in your MCP clients if their bridge is 0.14.0. A
  bridge 0.13 keeps working; updating it is optional.
- No call that worked stops working. Updating is not urgent.

### Added

- A Claude Code plugin: this repository is a plugin marketplace (`claude plugin marketplace add
  commonpost/thunderbird-mcp`, then `claude plugin install commonpost-mcp@commonpost`). The plugin
  (`plugins/claude-code/`) declares the `commonpost-mail` server and carries the bridge of the release, so Claude Code
  users have no `mcp-bridge.cjs` to download or to replace by hand: updating the plugin updates the bridge. Its version
  is the product's and its bridge a byte-for-byte copy of the repository's (the version check requires both), so every
  release reaches plugin users.
  The plugin folder carries its own README, LICENSE and listing icon, as Anthropic's plugin directory requires.

## [0.16.0] - 2026-10-02

- **Fixed:** `listEvents` lists a whole day when it is asked for one date (`2026-10-15` to `2026-10-15`): it returned
  nothing, with no error, so an assistant answered that the day was free. A date without a time is now a day in
  local time.
- **Fixed:** a folder address written with a trailing slash is accepted; `createFolder` answered "Folder not found".
- **Changed:** three answers now tell an assistant what it needs to go on: an empty search of several words says
  why it found nothing, a draft whose recipient has no e-mail address carries a warning, and `renameFolder` returns
  the new address of the folder.
- **The bridge does not change in this release:** nothing to update in your MCP clients if their bridge is 0.14.0. A
  bridge 0.13 keeps working; updating it is optional.
- No call that worked stops working. Updating is not urgent.

### Changed

- `searchMessages` adds a `hint` to an empty result of a search of several words: every word must match as written,
  and a single leading operator (`from:Carol training budget`) sends every word to that field. Results that found
  something are unchanged.
- `sendMail`, `saveDraft`, `replyToMessage` and `forwardMessage` add a `warning` when a recipient has no e-mail address
  (`to: "Frank Osei"`): the draft was saved and reported as a success, addressed to nobody. The call still succeeds,
  because the name of a Thunderbird mailing list is such a recipient too. A direct send that fails names it as the
  likely cause.
- `renameFolder` returns the new URI of the folder as `path`, next to `oldPath`, and says so in its message: a caller
  that went on with the old URI got "Folder not found".

### Fixed

- `listEvents` lists a whole day when `startDate` and `endDate` are the same date without a time (`2026-10-15`): it
  returned an empty list, with no error, and an assistant answered that the day was free. A date without a time is now
  a calendar day in local time: as `startDate` the start of that day, as `endDate` the end of it. A date with a time
  is read as before.
- A folder URI written with a trailing slash (`mailbox://nobody@Local%20Folders/`) is accepted wherever a tool takes
  a folder: `createFolder` answered "Folder not found" for it. `moveFolder` still says "already under this parent"
  when that parent is written this way.
- Release pages name the `.mcpb` file as it is published. The bundle carries the version of the bridge, so a release
  that does not change the bridge ships the bundle of an earlier version: the page of 0.15.0 said
  `commonpost-mcp-v0.15.0.mcpb` for the file `commonpost-mcp-v0.14.0.mcpb` (corrected by hand on that page).

## [0.15.0] - 2026-10-02

- **New:** saved searches (virtual folders): create one with `createFolder`, list them with `listFolders`, delete one
  with `deleteFolder`. A saved search is a live view: nothing is moved, copied or deleted.
- **New:** Thunderbird shows a notification when an MCP client connects with a bridge that should be updated, and
  the options page (section Bridge) now says "Newer version available" for a bridge that works but is not the latest.
- **Changed:** release pages say whether updating the bridge is needed or optional.
- **The bridge does not change in this release:** nothing to update in your MCP clients if their bridge is 0.14.0. A
  bridge 0.13 keeps working; updating it is optional.
- No call that worked stops working.

### Added

- A system notification when a bridge that the add-on recommends updating, or refuses, connects: once per bridge and
  per Thunderbird session. The hidden preference `extensions.commonpost-mcp.bridgeUpdateAlert` (false) turns it off.
  It uses the notifications of the system; on a Linux desktop without a notification service nothing is shown.
- The options page (section Bridge) shows "Newer version available" for a bridge that works but is not the one
  published with the add-on, and names that version.
- Saved searches (virtual folders), through `createFolder` (`savedSearch`), `listFolders` (`savedSearches`) and
  `deleteFolder` (a saved search is deleted as a view, never as mail). By Sven Scharmentke (@svnscha), from
  TKasperczyk/thunderbird-mcp#198. Conditions are the same as `createFilter`'s (same typed values and address-book
  restrictions), at most 50 folders and 50 conditions; a searched folder of an excluded account is counted in
  `hiddenSearchFolders`, never named.

### Changed

- The release page calls the bridge update optional when the oldest recommended bridge does not change.

## [0.14.0] - 2026-10-02

- **Security:** with 0.13.0, a reply or a forward saved as a draft (`mode: "draft"`) could carry an image or a link
  of the original message that Thunderbird fetches and attaches when the draft is opened and sent. Fixed here; update
  if you use drafts of replies or forwards. Direct sends and replies made in Thunderbird's window were not affected.
- **New:** `replyToMessage` can answer the newest message of a conversation (`latestInThread`), in a window or as a
  draft.
- **Fixed:** a signature with images read from files, and the bridge now waits long enough for a slow send or save.
- **Changes you may notice:** `moz-do-not-send="false"` in an HTML body passed to the compose tools is no longer
  kept. No call that worked stops working.
- **This release changes the bridge: update it in every MCP client** (steps below). A bridge 0.13 keeps working.

### Added

- `replyToMessage` `latestInThread: true` replies to the newest message of the conversation (Sent included; Drafts,
  Templates and the Outbox left out), found as `searchMessages` `threadOf` finds it. When that is another message
  than the one passed, the result names it in `repliedTo` (`messageId`, `folderPath`, `date`, and
  `linkedBy: "subject"` when it has no References to the conversation). The server instructions gain a line on
  replies and one on editing drafts with `saveDraft` `draftId`. Thanks to Konstantin (@mazixs), last piece of #18.
  - Only for a window or a draft, which you review: with `mode: "send"` (or `skipReview`) it is refused, because
    anyone can join a conversation with a message and the newest one would be quoted and answered unseen. It also
    needs the `searchMessages` tool enabled.
  - `threadIncomplete: true` in the result means the mailbox holds more messages than the conversation search reads
    (10,000 headers): a newer message may exist.

### Security

- A reply or a forward saved as a draft (`mode: "draft"`) could keep an image or a link of the original message
  without the `moz-do-not-send="true"` mark that Thunderbird's own reply sets, and with the sender's own
  `moz-do-not-send="false"`. The mark was set on the tags found in the text of the quote, and a tag that the text
  and Thunderbird's parser read differently (a quote character in an attribute name is enough) was missed. Opened in
  the compose window and sent, such a draft makes Thunderbird fetch the URL and attach what it gets, as it does for
  an object marked `"false"`. The elements Thunderbird's parser finds in the quote are now checked after the text,
  and no `moz-do-not-send` written by the message is kept. A direct send was not affected (it embeds nothing), nor
  a reply made in Thunderbird's window.
- The `<html>`, `<head>` and `<body>` tags of a quoted message are removed from its text; a `<body>` tag could be
  left when the removal itself put one together (`<bo<body x>dy background=...>`), and it then gave its attributes,
  a background image for one, to the body of the draft. What is left of such a tag is now text.
- `moz-do-not-send="false"` in the HTML body given by the caller (`sendMail`, `saveDraft`, `replyToMessage`,
  `forwardMessage`) is no longer kept either, for the same reason: text an assistant wrote after reading a message
  must not make Thunderbird fetch and attach a URL. `moz-do-not-send="true"` is kept.

### Fixed

- A signature with `file://` images: the URL that was replaced by its data was looked for in a lower-cased copy of the
  signature, made again for every URL, and a character whose lower case is longer (U+0130) before a URL moved the
  place that was replaced. The signature is now read once, as it is.
- `mcp-bridge.cjs` waits up to 180 s, instead of 150 s, for a direct send or a saved draft. Before the 120 s of the
  send or the save, the add-on can wait for a folder summary (20 s), the original message (20 s) and its quote
  (15 s): 175 s in all, so a bridge that gave up at 150 s could report a failure for a message that still went out. A
  test now keeps the wait of the bridge above the sum of the waits of the add-on. A bridge 0.13 keeps working.

## [0.13.0] - 2026-10-02

- **New:** `saveDraft` can edit an existing draft (`draftId`) instead of creating another one. A reply or a forward
  saved as a draft or sent directly, and a new draft, now have the body Thunderbird itself would write: the quote with
  its formatting, the forward header, your signature.
- **Fixed:** the bridge waits long enough for `saveDraft`: a slow save could be reported as failed and end in a second
  draft. The notice about a bridge to update no longer skips a session that starts shortly after another one, and
  says where the bridge is.
- **Changes you may notice:** drafts and direct sends now carry your signature when you have one, and the subject of
  a forward made without a window always gets the `Fwd:` prefix. No call that worked stops working.
- **This release changes the bridge: update it in every MCP client** (steps below). A bridge 0.12 keeps working, and
  the add-on reminds you until it is replaced.
- Release pages start with this summary and the steps to update, from now on.

### Added

- Every release page now starts with a summary in plain words ("In short": what is new, what is fixed, what breaks),
  then the steps to update the add-on and the bridge, with a line that says whether the release changes the bridge,
  then the list of changes as before. `scripts/release-notes.cjs` writes it from `CHANGELOG.md` and `BRIDGE_VERSION`;
  from 0.13.0 on, a release whose CHANGELOG section has no summary is refused by the Version sync check.
- `saveDraft` takes `draftId` (and optionally its `folderPath`) to edit an existing draft instead of deleting and
  recreating it, as Thunderbird does when a draft is reopened and saved. Passed fields replace, the others are kept:
  recipients, subject, body, attachments, Reply-To, priority, References, Content-Language, the return receipt / DSN /
  delivery format flags and the reply or forward state. The draft keeps the format of its body; `isHtml` changes it only
  when the whole body is replaced. The old version is removed once the new one is stored. The result has the new
  `messageId` (Thunderbird gives every saved draft a new one) and `replacedDraftId`. With a new `body`, `keepQuote`
  (default true) replaces only the typed text and keeps the cite line, quote, forwarded message and signature;
  `keepAttachments: false` drops the draft's attachments. By @mazixs in #30.
  A refused attachment fails the whole call, as for a new draft, and an encrypted draft is not rewritten while
  encrypted content is not allowed: in both cases the draft stays as it is.

### Changed

- The add-on recommends bridge 0.13.0 or newer (`MIN_BRIDGE_VERSION`), the first that waits 150 s for `saveDraft`:
  an older bridge still works, and gets the notice to update in a tool result and "Update recommended" in the
  options page. `mode: "send"` and `"draft"` keep their own minimum, 0.12.0.
- The notice for a bridge to update, in a tool result and in the options page (section Bridge), says where the copy
  to replace is (the MCP configuration of the client; `claude mcp get <server name>` in Claude Code) and how to
  install the `.mcpb` bundle when the file does not open in Claude Desktop (Settings > Extensions > Advanced settings
  > Install Extension). The options page and the README say that each MCP client has its own bridge.
- A reply without a window (`mode: "draft"` or `"send"`), `saveDraft` and `sendMail` with `skipReview` get the body
  Thunderbird's compose window would save with the same text typed at its caret: the localized cite line
  (`mailnews.reply_header_type`), the quote from Thunderbird's own quoting (`nsIMsgQuote`) with the original's HTML
  formatting, the identity's signature (text, HTML, file or image) placed by its reply position and signature
  settings, HTML in UTF-8, plain text as `format=flowed` wrapped at `mailnews.wraplength`. Before, a reply quoted the
  plain-text body by hand under an English "On ..., ... wrote:" line without a signature, a new message got no
  signature, a plain body went out labeled `format=flowed` without being flowed, and an HTML body (`isHtml: true`)
  had every non-ASCII character written as a `&#...;` reference, which made a Cyrillic body several times larger. By
  @mazixs in #28.
  While encrypted content is not allowed, Thunderbird's own quote, which decrypts, is taken only for a message that
  was read and holds no encrypted part: a reply to a message that could not be read in time quotes nothing, as before.
- A forward without a window (`mode: "draft"` or `"send"`) gets the body Thunderbird's forward window would save with
  the same text typed at its caret: the localized forward header (`mail.show_headers`), the forwarded body with the
  original's HTML formatting, and the identity's signature placed by its forward and position settings. Before, a
  forward quoted the plain-text body by hand under an English "Forwarded Message" header without a signature. By
  @mazixs in #29.
  - A plain-text forward keeps the signature below the forwarded message, as Thunderbird 140 and 158+ do.
    Thunderbird 150-157 drop it (bug 2063939, a regression from Gecko bug 2019689); the tool does not copy that bug.
- The subject of a forward without a window is `mail.forward_subject_prefix` (default `Fwd`) and the original's
  subject as the message database keeps it, as Thunderbird's forward makes it: a forward of "Re: x" is "Fwd: x", and
  of "Fwd: x" is "Fwd: Fwd: x". Before, the prefix was always `Fwd` and was not added to a subject that had it. By
  @mazixs in #29.

### Fixed

- `mcp-bridge.cjs`: a `saveDraft` call waits up to 150 s for Thunderbird, like `replyToMessage` and `forwardMessage`
  with `mode: "draft"`, instead of 30 s. Thunderbird can take up to 120 s to save a draft, so the bridge used to
  report a timeout for a draft that was still being saved, and a client that retried would create two. After that
  wait the error says the draft may still appear in the Drafts folder later.
- The notice for a bridge to update reached only one of several clients that share an entry, as every bridge 0.11
  or older does (it sends no version): a session that listed its tools within 10 minutes of that notice never got
  one. Its notice now waits and goes out with its first tool call after those 10 minutes.

## [0.12.0] - 2026-10-01

### Breaking

- `replyToMessage` with `skipReview` now needs explicit `to` and `from`, and `forwardMessage` with `skipReview` an
  explicit `from`. A direct send no longer takes any address from the original message, which anyone can write: it
  goes only to the caller's `to` / `cc` / `bcc` plus the sending identity's own automatic Cc / Bcc, with that
  identity's Reply-To (a direct reply-all no longer adds the original's To / Cc). The result of a direct send lists
  the `from`, `to`, `cc`, `bcc` and `replyTo` it went out with. By @mazixs in #26.
- The error that `replyToMessage` and `forwardMessage` return when direct sending is blocked has new text, and it now
  covers `mode: "send"` as well as `skipReview`: it was "User preference blocks skipReview. Retry with skipReview:
  false (or omitted) to open the review window instead.", it is now "User preference blocks direct sending (mode
  \"send\" or skipReview). Use mode \"draft\" to save a draft, or \"window\" (the default) to open a review
  window." A client that matches the old string exactly must be updated (`sendMail`, `createEvent` and `createTask`
  keep theirs). By @mazixs in #27.

### Added

- `replyToMessage` and `forwardMessage` take `mode`: `window` (the default, the review window as before), `draft` or
  `send`. `mode: "send"` is a direct send, the same as `skipReview: true`, with the same rules: explicit `to` and
  `from`, subject to **Block `skipReview`**, and the bridge waits up to 150 s for it. `mode: "draft"` saves the
  reply or forward to the identity's Drafts folder without opening a window and returns its `messageId` and
  `folderPath`. It sends nothing, so **Block `skipReview`** does not block it. By @mazixs in #27.
  `mode: "draft"` needs the `saveDraft` tool to be enabled: a tool the user disabled is not reachable through
  another tool, and the call returns an error saying so.
  - A reply draft gets the recipients Thunderbird's Reply / Reply All computes (`nsMsgCompose.cpp`, ported to a
    pure function): Reply-To and Mail-Reply-To, Mail-Followup-To for Reply All, the author instead of a mailing list
    that rewrites Reply-To, the recipients of your own message from the identity that sent it, your own addresses
    dropped, and the identity's automatic Cc / Bcc and Reply-To. A `to` or `cc` from the caller replaces the
    computed one.
  - The draft stores the state Thunderbird's own reply or forward draft stores (`origURIs`, `queuedDisposition`), so
    the original is marked as replied or forwarded when the draft is sent, not when it is saved.
  - The body is quoted by the tool, as for a direct send.
- The bridge tells the user, once per connection, when the add-on is older than the version it needs
  (`MIN_EXTENSION_VERSION`, 0.12.0). After the first `tools/list` or `tools/call` that Thunderbird answers, it sends
  the add-on an `initialize` on the same validated connection (1.5 s at most, answer capped at 64 KB) and, if the
  add-on is older, appends one text item to the result of the next `tools/call` (Check for Updates, then restart
  Thunderbird; the release page) and writes one line to stderr. Never for a direct send (`skipReview` or
  `mode: "send"`); silent when a version is missing, `0.0.0` or malformed, or when the server is not `commonpost-mcp`; only
  digits from the add-on reach the text. When the add-on is newer, the add-on judges the bridge (below).
- A `.mcpb` bundle for Claude Desktop (macOS and Windows), attached to each release from the next one on: `commonpost-mcp-v<version>.mcpb`, with a provenance attestation. It contains only the stdio bridge (`mcp-bridge.cjs`, `LICENSE`, `THIRD-PARTY.md`, an icon and a `manifest.json` in `mcpb/`, manifest_version 0.3), needs Node.js 22 or later and the add-on of the same release or newer, has no settings and is not signed. It is built by `scripts/build-mcpb-reproducible.cjs` like the XPI (committed files only, sorted stored entries, fixed date: the same bytes on any Node version), and the release job rebuilds it from the tag and refuses any difference. The zip writer moved to `scripts/zip-stored.cjs` (the XPI is byte for byte unchanged). The Version sync check and the tag check now cover `mcpb/manifest.json` too.
- The bridge ignores `COMMONPOST_MCP_CONNECTION_FILE` when its value is exactly an unexpanded `${user_config.…}` placeholder (a client passing an empty optional field through as text) and runs the automatic discovery, instead of pinning itself to a path that cannot exist.
- The bridge answers `server/discover` itself, at once, with the JSON-RPC error -32601 "Method not found", without
  contacting Thunderbird. Clients that speak both protocol eras (MCP 2026-07-28 and earlier, such as Claude Desktop)
  probe with it first and fall back to `initialize`; the probe used to reach Thunderbird and, with Thunderbird closed,
  came back after about 5 s with a discovery error that named local paths.
- The bridge announces itself on every request to the add-on, in the `X-Commonpost-Bridge` header: its version, how it
  was installed (`packaging=mcpb` when the `.mcpb` bundle sets `COMMONPOST_MCP_PACKAGING=mcpb`, otherwise `file`) and,
  when `COMMONPOST_MCP_PROFILE` holds a valid name (a-z, 0-9 and -, 32 at most), `profile=<name>`, reserved for
  per-client tool sets (nothing uses it yet). The header is self-declared: it is not a security boundary, the token
  is.
- The add-on judges bridges older than itself: once per client session (at most every 10 minutes) it adds a notice to
  a tool result when the bridge is older than 0.12.0 or reports no version (0.11 or older), with the release page and
  what to do (`.mcpb` or file); never on a direct send. It refuses `replyToMessage` / `forwardMessage` with
  `mode: "send"` or `"draft"` (without `skipReview`) from such a bridge before doing anything, because an old bridge stops
  waiting after 30 s and can report a failure for a message that is still being sent; `mode: "window"` and every other
  call keep working. A program that calls the HTTP API directly can declare itself with the header (README,
  Development).
- A local security floor in the add-on (`BRIDGE_SECURITY_FLOOR`), shipped disarmed (`0.0.0`): if a future release arms
  it, every tool call from an older bridge, or from a client without the header, is refused before anything acts, with
  the reason and the release page; `tools/list` keeps answering. No remote switch, no setting to bypass it.
- Options page, section "Bridge": the bridges that connected since Thunderbird started (version, installation,
  profile, last seen, status) and the release page to update one. Kept in memory only.

### Changed

- Without `from`, `replyToMessage` and `forwardMessage` use the identity Thunderbird's own Reply / Forward picks
  (`MailUtils.getIdentityForHeader`, as `ComposeMessage` in `mailCommands.js` calls it) instead of the account's
  default identity: the identity the message was addressed to (To / Cc, then Delivered-To), the identity that sent
  it for a reply to your own message, and for a catch-all identity the address the message was sent to. Identities
  of accounts the MCP may not access are never picked. By @mazixs in #26.
  An identity shared by an accessible and a restricted account counts as accessible, whatever the order of the
  accounts, as `findIdentity` already did. Fetching the original message for that choice gives up after 20 s: a
  compose window or a draft then opens without it, and a direct send returns an error instead of hanging. Encrypted
  messages stay withheld from a direct reply or forward while the "read encrypted messages" option is off.
- `saveDraft` saves through `nsIMsgCompose`, as Thunderbird's compose window does, and returns the new draft's
  `messageId` and `folderPath`. If `nsIMsgCompose` cannot be used, it falls back to the previous `nsIMsgSend` path.
  By @mazixs in #27.
- `forwardMessage` no longer requires `to`, except with `mode: "send"` (or `skipReview`). By @mazixs in #27.
- A reply's References header is the original's References plus its Message-ID, as Thunderbird's reply builds it
  (it used to be the original's Message-ID only); Thunderbird trims a chain longer than the header limit when it
  writes the message, as for its own reply. A reply to a message without Message-ID gets no References. In-Reply-To
  is no longer set by the tool: Thunderbird derives it from the last References entry. By @mazixs in #27.
- `mcp-bridge.cjs`: a `replyToMessage` or `forwardMessage` call with `mode: "send"` is a direct send like
  `skipReview: true`, so it waits up to 150 s and gets the same "outcome unknown" error on a timeout. By @mazixs in
  #27. On top, from the maintainers: the mode is compared trimmed and lower-cased to decide that (so `"SEND"`, which
  the extension refuses, still counts as a send: no version notice, the long wait), without changing what is sent to
  the extension; and `mode: "draft"` waits 150 s too, since Thunderbird can take up to 120 s to save a draft and a
  client that retries after 30 s would create two. After that wait the error says the draft may still appear in the
  Drafts folder later.
- README: a "Quick install" section at the top, in five steps, with the Claude Code command (Windows example included) and a bold reminder that the bridge is not updated with the extension. It also corrects the old advice to replace the bridge's `package.json` too: the release ships only `mcp-bridge.cjs`, which needs nothing else.
- README: a new "Other MCP clients" section with the configuration file, location and format of Claude Desktop, VS Code, Cursor, OpenAI Codex CLI and Gemini CLI, checked against each client's documentation, and when and how to set `COMMONPOST_MCP_CONNECTION_FILE` (only if the bridge cannot find the connection file). The bridge is not tied to any client, and `mcpServers` is not the key every client uses.
- RELEASING: the verification step now says that a rebase merge rewrites the commit date, so the reproducible hash built from the pull request branch cannot match the release; compare with a rebuild from a checkout of the tag.
- `BRIDGE_VERSION` is now the release in which the bridge (or anything in its `.mcpb` bundle) last changed, not the
  product version: a release that changes only the add-on ships the same `mcp-bridge.cjs` and the same
  `commonpost-mcp-v<bridge version>.mcpb`, byte for byte. `scripts/check-versions.cjs` replaces the shell check of the
  Version sync job and the version part of the release tag check: product version in `package.json`,
  `package-lock.json` and the add-on manifest; `BRIDGE_VERSION` = `.mcpb` manifest, never newer than the product;
  bridge bundle compared with the previous release tag; thresholds at or below `BRIDGE_VERSION`; an armed floor must
  be announced here.
- `.mcpb` manifest: `homepage` points to the latest release, `documentation` to the README section of the bundle, and
  it sets `COMMONPOST_MCP_PACKAGING=mcpb`.
- Known effect: after a downgrade of the add-on below what the bridge needs, the bridge's notice comes back after each
  restart of Thunderbird.

### Fixed

- The bridge did not start under Claude Desktop's built-in Node.js, which loads the entry point of a .mcpb bundle through a host script with import(): it now also starts when process.argv[1] is this file. Found while testing the bundle of #44 in Claude Desktop 2.16120 (Windows).
- The bridge of a release announced version `0.0.0` in `serverInfo`: it read `package.json`, which the release does not ship (only `mcp-bridge.cjs`), and next to another project's `package.json` it announced that project's version. Its version is now written in `mcp-bridge.cjs` (`BRIDGE_VERSION`), checked by `scripts/check-versions.cjs` (see Changed).

## [0.11.0] - 2026-09-30

The MCP protocol changes below come from #16 by Konstantin (mazixs), rebased on 0.10.1. Its own removal of
invisible characters was replaced by 0.10.0's handling of untrusted content, which covers the same ground; the
escaping of what is left, the table and `dupLocations` handling and the disabled-tool wording were added on top.

The search and reading changes come from #17 by Konstantin (mazixs), rebased on top of #16. On top of it, the
maintainers keep encrypted messages withheld in its new outputs, apply the account restriction to its new paths,
treat its new identifiers and the decoded `rawSource` like the rest of 0.10.0's untrusted-content handling, find
addresses in headers in linear time (two of its regular expressions backtracked quadratically on a long header a
sender can write), and applied the review of #17.

### Breaking
- `getFilterConfirmation` is removed, which brings the server back to 40 tools, the limit Cursor accepts per MCP
  server. Call `listFilters` with `confirmation: true` instead: it returns the same read-only view (the pending
  request and the recent ones, with the limits) and ignores `accountId`; adding `confirmationId` reads one
  request, as before (an unknown id is the same error). `confirmationId` is ignored without `confirmation: true`.
  Without `confirmation`, `listFilters` is unchanged. A disabled-tools preference that still names `getFilterConfirmation` is harmless. Disabling
  `listFilters` now also disables the confirmation view.
- Tool failures are tool results with `isError: true` and `{ "error": "..." }` instead of JSON-RPC errors, as the
  MCP spec asks for errors the model can act on: invalid arguments, a disabled tool, a handler that throws or
  returns `{ error }` (including a message-tool result too large to check for untrusted content, which is still
  refused as a whole), an attachment path the bridge refuses, Thunderbird not reachable, a timeout (with a note
  that the operation may still complete, except for a direct send, whose error already says that the outcome is
  unknown). JSON-RPC errors remain for protocol problems only, with new codes: unknown tool or missing name
  `-32602`, internal errors `-32603` (the extension used `-32000`), unparsable input `-32700` (the bridge used
  `-32700` for every failure).
- Values outside their bounds are rejected with an error that names the bound: `priority` 0-9 (`createTask`,
  `updateTask`), `percentComplete` 0-100 (`updateTask` clamped 150 to 100 before). Only limits are clamped:
  `maxResults` of `listEvents` / `listTasks` is an integer from 1 to 500, a larger value becomes 500 and a fraction
  is floored, while 0 is an error (it meant the default of 100 before).
- `createEvent.status` is an enum (`tentative`, `confirmed`, `cancelled`, in any case); an empty string, which
  meant the default, is rejected, so omit the parameter instead. `updateEvent.status` stays a free string on
  purpose: an empty string there removes the event's status, and any other value is still checked against the
  same three values, in any case.
- `searchMessages` and `getRecentMessages` return a new envelope and compact rows, for every client (#17).
  `format: "legacy"` returns the old envelope and rows: it is deprecated and will be removed in a later release,
  keeps the new folder default (pass `includeTrash: true` for the old one) and the decoded `ccList`, and cannot be
  combined with `groupBy`.

  | | 0.10.x | now |
  |---|---|---|
  | Result | a plain array; `{ messages, totalMatches, offset, limit, hasMore }` only when `offset` is passed | always `{ messages, totalMatches, offset, limit, hasMore }`, plus `incomplete: true` when the scan stopped at 10,000 matches |
  | Default rows | 50 (max 200) | 20 (max 200); `format: "legacy"` keeps 50 |
  | Folders | every folder, Trash and Junk included | Trash and Junk skipped unless `includeTrash: true` or an explicit `folderPath` |
  | `threadId`, `folder` | present | omitted (`threadId` is folder-local; `folderPath` identifies the folder) |
  | Empty fields, `flagged: false` | present (`""`, `[]`, `false`) | omitted |
  | `preview` | the whole stored preview | the first 120 characters, then `...` |
  | `subject` of a reply | without `Re:`, as stored in the database | with `Re:`, as Thunderbird displays it |
  | `ccList` | as stored (may hold MIME encoded-words) | decoded |

- `getMessage` / `getMessages` cut long bodies by default: 20,000 characters for `getMessage` and 4,000 per message
  for `getMessages` (`maxBodyChars`, up to 200,000). A longer body sets `bodyTruncated`, `nextBodyOffset` and
  `bodyTotalChars`; `getMessage` reads the rest with `bodyOffset`. The same cap applies to `rawSource` (#17).
- `rawSource` is decoded text instead of a Latin-1 byte string (see Added), and hidden characters are removed from
  it and counted, as in a body. `rawEncoding: "base64"` returns the exact bytes (#17).
- `getMessage`: the `subject` of a reply keeps `Re:` as Thunderbird displays it (the database stores it without),
  and `ccList` is decoded, also in the result of an encrypted message. The subject of an encrypted message and of
  `rawSource` stays the wire-level one, as in 0.10.0; `displayMessage` is unchanged (#17).
- Search parameters are checked like the others (#17): `offset` must be a whole number from 0, `daysBack` a whole
  number from 1 (0 meant the default of 7, and fractions were floored), `bodyOffset` a whole number from 0, and
  `sortOrder` `asc` or `desc`; other values are errors. `maxResults` of `searchMessages`, `getRecentMessages` and
  `searchContacts` is an integer from 1 to 200 and `maxBodyChars` one from 1 to 200,000: a larger value becomes the
  maximum and a fraction is floored, while 0 is an error (for `maxResults` it meant the default before).
- `searchContacts` leaves empty fields out of each contact and also matches the organization (#17).

### Added
- `initialize` returns short server `instructions` (IDs, untrusted mail content, search, review windows, stale
  IMAP folders), identical in the bridge and the extension. The three lines on search (counts, tables, body
  paging, company mail, conversations) come with #17.
- `tools/list` entries carry `title` and all four annotations (`readOnlyHint`, `destructiveHint`, `idempotentHint`,
  `openWorldHint`) set explicitly, since the spec defaults assume a destructive open-world tool. They err on the
  cautious side: `sendMail`, `replyToMessage`, `forwardMessage`, `createFilter`, `updateFilter` and `applyFilters`
  are destructive and open-world (a sent message can't be taken back, and filter rules can forward or reply), and
  `getMessage` / `getMessages` (`saveAttachments` writes files) and `displayMessage` (a displayed message is marked
  read) are not read-only.
- `searchMessages`: `participant:` matches From, To, Cc or Bcc; `participant:@example.com` matches the domain of each
  address exactly, as Gloda's `LIKE '%@domain'` does (`@example.com` no longer matches `example.community`), and
  commas list alternatives for companies with several domains. Operators and quoted phrases combine:
  `participant:@example.com subject:"invoice 42"` (#17).
- `searchMessages` `threadOf: { messageId, folderPath }`: the whole conversation across folders (Sent included),
  oldest first. Headers are read first and then joined by References (union-find), so the result does not depend
  on folder order. A `Re:` message without threading headers joins by subject only the earlier message whose
  author (or, for own mail, a recipient) it involves (`linkedBy: "subject"`), so the same mail sent separately to
  several companies and repeated notifications stay apart. It reads at most 10,000 headers (the search limit) and
  sets `incomplete: true` when it stops there. See `docs/thunderbird-internals.md` (#17).
- `searchMessages` `groupBy: "sender" | "thread"`: one row per sender or conversation, with `count`, `unread`, the
  first and last date, and `latestId` / `latestFolderPath`, the newest message that is not a draft (#17).
- `format: "table"` (`{ columns, rows }`) for `searchMessages`, `getRecentMessages`, `searchContacts`, `listEvents`
  and `listTasks`: fewer tokens on long lists (#17).
- `searchMessages` `tag` accepts a tag's label (`Important`) as well as its key (`$label1`) (#17).
- `searchBody` reports the terms Gloda leaves out (under 3 characters) in `warning`, and errors instead of running
  an empty full-text query; its description says that only English words are stemmed (#17).
- `getMessage` / `getMessages`: `maxBodyChars` and `bodyOffset` page long bodies and raw sources (#17).
- `rawSource` names its charset in `rawCharset`: strict UTF-8, else the charset of the top-level `Content-Type`,
  then those of the parts, else Thunderbird's charset detector. Encodings that cannot decode a whole message are
  refused, declared or detected: the "replacement" labels (`iso-2022-kr`, `hz-gb-2312`, ...), UTF-16 and
  `x-user-defined`. `warning` says when parts declare different charsets (listed in `rawMixedCharsets`) or when
  invalid UTF-8 was replaced with U+FFFD. `rawEncoding: "base64"` returns the exact bytes instead, for 8bit/binary
  parts; its pages are multiples of 4 characters, so each one decodes on its own. Before, 8-bit sources came back
  as Latin-1 mojibake (#17).

### Changed
- Tool results are compact JSON (no indentation). Hidden characters left in them are written as `\uXXXX` escapes: in
  what the untrusted-content handling only counts (`id`, `folderPath`, `filePath`, `dupLocations`, and `latestId` /
  `latestFolderPath`, see below) and in the results of the tools it does not clean (folder, account or filter names,
  ...). The value is the same once parsed, so an id passed back unchanged still finds the same message or folder,
  but the character is visible in the text. The bridge passes compact results through unchanged. **An older bridge
  (0.10.1 or earlier) paired with this extension undoes the escaping**: it parses and re-serializes every result
  (`JSON.parse` / `JSON.stringify`), which writes those characters back raw, as in 0.10.x. Update `mcp-bridge.cjs`
  along with the add-on.
- The untrusted-content handling judges a cell of a `{ columns, rows }` table (`format: "table"`) by its column,
  exactly like the same property of the object form: the tables of #17 get the same treatment as their rows.
- `getRecentMessages` runs the search code with a date filter (#17): every folder of the accessible accounts except
  Trash and Junk (its description said Inboxes; the code already read every folder), newest first, and it asks each
  IMAP folder to update (`updateFolder`) before reading it, as `searchMessages` does. An encrypted message is still
  listed with its content withheld (wire-level subject, no preview, `encrypted: true`), now also in tables and in
  `format: "legacy"`.
- Encrypted messages in the other new outputs of #17, while the option is off: `searchMessages` still leaves out a
  message its query matched (also with `groupBy`), `threadOf` leaves them out of its rows and never links a
  conversation through their stored subject (it can be the decrypted one), and `rawEncoding: "base64"` returns the
  wire-level subject.
- The account restriction covers the new paths of #17: participant search, `groupBy` and `threadOf` (its scope and
  its message) read the accessible accounts only, and the own addresses that tell conversations apart come from
  their identities only.
- The untrusted-content handling counts `latestId` and `latestFolderPath` (the newest message of a `groupBy` row)
  without rewriting them, like `id` and `folderPath`: the assistant passes them back to `getMessage`.
- Argument coercion: enum values match case-insensitively, object parameters passed as JSON strings are parsed.
  Calendar and contact tool descriptions say which ids they take and what they return.
- README lists `saveDraft` and `listCategories`, which were missing from the tool tables, and gives the tool count (40, after `getFilterConfirmation` was folded into `listFilters`).
- A test fails on any regular expression literal that strips a trailing run (`/x+$/`, `/^<+|>+$/g`), which backtracks
  quadratically (CodeQL `js/polynomial-redos`); the remaining ones use a linear `stripTrailing` / `stripLeading`.

### Fixed
- `searchMessages`: the folder URIs in `dupLocations` had their hidden characters removed by the untrusted-content
  handling of 0.10.0, which could desync them from the folder they name. They are now counted only, like
  `folderPath`.
- Filters under an account restriction: an "is in address book" condition naming a mailing list of an accessible
  address book (the book's URI followed by `/<id>`), or a URI with a query string, is no longer refused. The match
  needs a `/` separator, so a look-alike such as `abook.sqlite2` is still refused.
- A local folder whose summary (`.msf`) Thunderbird finds out of date or missing (mbox changed outside Thunderbird, `.msf` deleted) is rebuilt and read again, within 20 s per call, instead of failing with `0x80550005`/`0x80550006` or being skipped silently by `searchMessages` / `getRecentMessages`: the folder a message tool names, each folder a search walks, each message of `getMessages`, the Templates folders of reply rules.
- README: troubleshooting entry for a bridge in a container or under WSL that is refused after it used to find the
  connection file through a mounted temp folder.
- README: the automatic-updates section now says that the bridge does not update itself and must be replaced with the one from the same release.

## [0.10.1] - 2026-09-30

### Changed
- Attachments: the bridge refuses a file that has other hard links ("attach a copy instead"). The extension alone
  cannot see the link count, so that check is made by the bridge only.
- The bridge checks that the process named in the connection file is still running and, on Linux when it can be
  read, is Thunderbird or Betterbird; a stale file is skipped. A file named with `COMMONPOST_MCP_CONNECTION_FILE` is
  not checked (under WSL or in a container, its process id belongs to another system). The bridge also checks that
  the folder holding a discovered connection file is closed to other users.
- Filter conditions "is / isn't in address book" follow the account restriction for address books, when a rule is
  created or updated (and for a condition an update keeps).
- On Windows, attachment paths naming a reserved device (such as `CON`, `NUL`, `COM1`) are refused.
- `updateFilter` can switch a rule off even if it keeps a move/copy target that is no longer accessible; any other
  change is still refused.

### Fixed
- `createEvent` and `createTask` no longer write to a disabled calendar. Thunderbird creates its default "Home"
  calendar disabled until the user turns it on, and a disabled calendar accepts new items but shows and lists none:
  the call reported success for an event or task that neither Thunderbird nor `listEvents` / `listTasks` showed.
  Without a `calendarId` the first writable calendar that is turned on is used; when every writable calendar is
  disabled, or the `calendarId` names a disabled one, the call fails and says to turn the calendar on.
  `listCalendars` now reports `disabled` for each calendar.

### Thanks
- The `SNAP_NAME` check in the Snap Thunderbird detection (0.10.0) was first proposed by @mazixs in #14.

## [0.10.0] - 2026-09-30

Security hardening in filters, attachments, the bridge's connection file, encrypted messages, account restrictions
and message content handed to the assistant. Details will be published on November 10, 2026. Updating is
recommended.

### Added
- Test bench on a real Thunderbird: `npm run test:tb` (`scripts/tb-bench.sh`) runs a downloaded Thunderbird headless
  with a throwaway profile and synthetic mail (`test/fixtures/mail`), and runs `test/bench/*.test.cjs` against it
  through `mcp-bridge.cjs`, with Marionette for privileged checks. Works with 140 ESR, 153 ESR and 156. See
  CONTRIBUTING.md.
- `docs/thunderbird-internals.md`: notes on how Thunderbird itself composes drafts and replies, quotes, threads,
  searches and filters mail, with the Thunderbird source of each rule and what was verified on a real Thunderbird.
- Options: "Let the assistant read encrypted messages", off by default. While it is off, `getMessage` returns the
  headers of an OpenPGP or S/MIME message and a short notice instead of its content ("message chiffré : contenu non
  transmis (option à activer)", with an English rendering), and `replyToMessage` / `forwardMessage` with
  `skipReview` do not quote it and send nothing. Turning the option on lets Thunderbird decrypt such messages for
  the tools; their decrypted content is then handed to the assistant.
- Filter rules that send mail: when "Block filter forward/reply" is switched off (it is on by default and keeps
  refusing such rules), a request to create or change a rule that forwards or replies, or to change or run a filter
  list holding one, needs the user's confirmation in Thunderbird before anything is written. The call returns
  `pending_user_confirmation` and Thunderbird shows its own dialog with the account, the rule, its conditions and
  the full destination; nothing is written unless the user confirms, and refusing, closing the dialog or waiting
  ten minutes writes nothing. The options page presents the two choices as "Always block" (default) and "Ask me
  each time". New read-only tool
  `getFilterConfirmation` reports the state of a request.
- The message tools (`getMessage`, `getMessages`, `searchMessages`, `getRecentMessages`) wrap `body`, `rawSource`
  and `preview` in `<email-content id="...">` markers with a random identifier for each call, and add a text block
  saying that the message text comes from third parties and is to be read as data. Hidden characters (zero-width,
  bidirectional controls, tag characters and similar) are removed from the returned text and counted in that
  notice.

### Changed
- Attachments: a `sendMail`, `saveDraft`, `replyToMessage` or `forwardMessage` call whose attachment is refused
  (missing, too large, on the deny-list, an unsupported path form, more attachments than the per-message limit,
  ...) fails as a whole and names the attachment. `saveDraft` attachments go through the same checks as the other
  tools. The bridge also checks the resolved real path of an attachment. The deny-list covers credential and
  secret filenames (wallet files, private keys, keystores, saved browser/OS credentials, ...), the whole
  Thunderbird/mail-client profile, the signed-in user's macOS `Library` folder (in both its usual and its APFS
  Data-volume real-path form), and, on Windows, AppData together with its compatibility-junction aliases -- except
  the extension's own `<TEMP>\commonpost-mcp\` backup folder, with `connection.json` itself refused even there. On
  Windows, a file path attachment can only be verified through the bridge (which resolves the real path); the
  extension refuses one outright.
- The bridge's connection-file discovery computes `/run/user/<uid>` itself and checks it belongs to the current
  user (rather than trusting `$XDG_RUNTIME_DIR` from the environment), only follows a Snap Thunderbird process
  confirmed by its own binary path and environment marker (with the official snap's Downloads fallback tried only
  after such a process was seen), and checks a Flatpak app id against a closed list.
- Account restrictions apply to calendars and address books (including CardDAV) as well: one that names a
  restricted account is no longer reachable, and a remote one that names no account is refused while a restriction
  is active. An unreadable restriction, or one with an empty selection, refuses everything, on the options page
  as on the server.
- Filter names, condition values and action values are validated: control characters, backslashes and overlong
  values are rejected before they reach Thunderbird's filter file.
- The bridge only accepts a connection file that belongs to the current user (no group or other access on POSIX,
  the user's temporary directory on Windows), checked again immediately before it is read.
- Options: the "Listen on all interfaces" warning now says that the token travels in clear text and that the check
  of the Host header is off in that mode. Removing the add-on while it is still enabled clears the stable token and
  that setting from the profile; removing an add-on that was disabled first does not, so clear the token yourself
  (uncheck "Use stable token") before removing a disabled add-on.
- `mcp-bridge.cjs`: a `sendMail`, `replyToMessage` or `forwardMessage` call made with `skipReview` (direct send, no
  compose window) now waits up to 150 s for Thunderbird's answer instead of 30 s, so the bridge no longer gives up
  before Thunderbird's own 120 s send timeout. Every other call keeps the 30 s limit. If the wait still runs out,
  the error says the outcome is unknown and asks to check the Sent folder and the Outbox before retrying, so the
  message is not sent twice. The same goes for a direct send whose connection to Thunderbird is lost after it was
  opened (reset, closed socket, interrupted response); a connection that could never be opened is still an
  ordinary, retryable error. Note that an MCP client may have its own time limit for a tool call: if it is shorter
  than 150 s, the client can give up while Thunderbird goes on sending, so check the Sent folder before retrying.
- Message bodies converted to Markdown (`bodyFormat: "markdown"`, the default) keep only `http:`, `https:` and
  `mailto:` links. A link with any other scheme (`javascript:`, `file:`, `data:`, `vbscript:`, `cid:`, ...) or
  without an absolute URL becomes its plain text, without the URL. Schemes are compared case-insensitively,
  ignoring leading control characters and spaces and any tab or newline inside the URL. Images become their
  alternative text (or nothing when it is empty), and their addresses are no longer returned, so that a client
  which displays the Markdown does not load tracking images or other remote content; this supersedes the 0.8.2
  behavior that returned remote image URLs. `bodyFormat: "html"` still returns the sender's HTML unchanged.
- HTML bodies larger than 2 MiB are no longer given to the DOM parser: they go through the existing tag-stripping
  path instead, which prints no link or image URL.

### Fixed
- Folder names on Thunderbird 141 and later: `nsIMsgFolder.prettyName` was renamed `localizedName` there, so
  search and recent-message rows had no `folder`, `listFolders` and the folder tools' messages fell back to the
  unlocalized `folder.name`, and the Trash lookup by name found nothing. Folder names now come from
  `localizedName`, or `prettyName` on 140 ESR.
- The Experiment now imports `atob`, `btoa`, `DOMParser` and `TextDecoder`
  (`Cu.importGlobalProperties`). Experiment scripts do not get these web globals, so inside Thunderbird:
  - `getMessage`/`getMessages` returned HTML bodies as flat text instead of Markdown (no links, bold or lists:
    `htmlToMarkdown` fell back to `stripHtml`);
  - `includeInlineImages` never returned an image (`btoa` threw, every image was skipped with
    "Inline image fetch failed");
  - the raw-MIME body fallback returned no body (`TextDecoder` threw) and RFC 2231 attachment names stayed
    percent-encoded;
  - HTML compose bodies with a full document or a `moz-signature` were not cleaned up.
  The unit tests did not catch this because their sandboxes provide Node's globals. A new test fails when
  `api.js` uses one of these globals without importing it, or imports one it does not use.
- Direct sends (`sendMail`, `replyToMessage`, `forwardMessage` with `skipReview`) reported "sent" as soon as the
  SMTP connection started: on Thunderbird 128+ the promise of `createAndSendMessage` resolves when delivery begins
  (`MessageSend._deliverAsMail` awaits only the request), not when it ends. A rejected recipient, failed
  authentication or unreachable server came back as success, and on 140 ESR an identity without an outgoing server
  did too. A send is now settled only by the SMTP outcome (`onStopSending`, `onSendNotPerformed`,
  `onTransportSecurityError`); the copy to Sent (`onStopCopy`) no longer counts. Drafts still complete on the
  promise or on `onStopCopy`. When a send hits the 120 s timeout, the error says that the outcome is unknown and
  to check Sent and the Outbox before retrying.
- `applyFilters` runs only the rules that are enabled and marked "Manually Run", as Thunderbird's own "Run Filters on
  Folder" does, and skips a rule that moves or copies to a folder of an account the restriction does not allow; the
  result lists what ran and what was skipped. It used to run every rule of the list, disabled or not. `updateFilter`
  no longer keeps such a move/copy target on a rule it modifies.
- The Outbox ("Unsent Messages") is refused as a destination: `updateMessage` `moveTo` and filter rules created or
  changed through MCP cannot file messages there. `applyFilters` skips an existing rule that moves or copies to it,
  and `updateFilter` refuses to keep such a target.

## [0.8.3] - 2026-09-27

### Added
- README: a section on what to do if Thunderbird disables Experiment-API add-ons on the Release channel, as its
  Add-ons team has announced (switch to Thunderbird ESR, supported since 0.8.2).
- `mcp-bridge.cjs`: when Thunderbird cannot be reached (no connection file, or the connection is refused), the
  error now also suggests checking that the add-on is enabled, since Thunderbird Release may disable Experiment
  add-ons, with a link to the new README section. The bridge is not updated with the add-on: download
  `mcp-bridge.cjs` from this release to get the new message.

### Changed
- `docs/experiment-inventory.md`: the Calendar row now notes Thunderbird's announced (but, as far as we found,
  not yet shipped or documented) WebExtension calendar API.

## [0.8.2] - 2026-09-27

### Added
- `listFolders` accepts `favoritesOnly` and reports `isFavorite` on every folder, so a client can find the folders
  the user has marked as favorites in Thunderbird without listing hundreds of others (upstream
  TKasperczyk/thunderbird-mcp#201 by Peter D Bethke). In `format: "table"`, `isFavorite` is appended as the last
  column; the pre-existing columns keep their order.

### Changed
- Supports Thunderbird ESR 140 and 153 again (minimum 140.0); tested on 140.16.0esr, 153.3.1esr and 156.0.1.
- With `bodyFormat: "markdown"` (the default) or `"html"`, a `multipart/alternative` body now comes from its HTML
  part when it has one, including its links and image URLs, converted to Markdown -- not the plain-text
  alternative, as before. This does not apply outside an alternative: a container that mixes a plain-text part
  with a separate HTML part (not offered as an alternative of each other) still returns whichever comes first, as
  it already did. Remote image URLs now show up in the Markdown output; a client that renders it may load them --
  only inline tracking pixels (3px or smaller) are filtered.

### Fixed
- `getMessage`/`getMessages` honor `bodyFormat` when a message's body is a structured `multipart/alternative`
  container instead of always preferring the plain-text part, and concatenate every inline part of the requested
  type found in a container that is not itself an alternative -- instead of returning only the first one -- so a
  message such as Apple Mail's `alternative[plain, mixed[html, inline PDF, html]]` no longer loses everything past
  the inline attachment (upstream TKasperczyk/thunderbird-mcp#186 by Przemysław Pietrzak). With `bodyFormat:
  "markdown"` or `"html"`, a text/plain or text/html leaf that is a real attachment (e.g. an attached `.txt`
  file) is excluded from the body, matched against `allUserAttachments` the same way an inline image already
  was elsewhere in this file. This does not extend to `bodyFormat: "text"` (or the plain-text quoting used by
  `replyToMessage`/`forwardMessage`), which goes through Thunderbird's own `coerceBodyToPlaintext()` instead and
  is not attachment-aware there either -- not a regression from main, which never excluded attachments on any path.
- `getRecentMessages` result rows now carry `ccList`, like `searchMessages` already does (upstream
  TKasperczyk/thunderbird-mcp#174 by Gunther Schulz).
- `scripts/install.sh` discovers a Thunderbird profile installed through Snap on Linux (upstream
  TKasperczyk/thunderbird-mcp#201 by Peter D Bethke), and shows the full path instead of the ambiguous bare
  directory name in its profile-picker menu when two profiles share one -- for example after Ubuntu's Thunderbird
  deb-to-snap migration, which commonly leaves a Snap profile alongside a leftover one with the same name.

### Also fixed upstream
These upstream pull requests fix problems already fixed here:
- TKasperczyk/thunderbird-mcp#223 by Daniel Glaser (the78mole): unhandled rejection in the reply/forward promise
  chains -- the same fix is in 0.8.1 (PR #5).
- Windows: TKasperczyk/thunderbird-mcp#170, TKasperczyk/thunderbird-mcp#183, TKasperczyk/thunderbird-mcp#189,
  TKasperczyk/thunderbird-mcp#191, TKasperczyk/thunderbird-mcp#199, TKasperczyk/thunderbird-mcp#204,
  TKasperczyk/thunderbird-mcp#206.
- Attachments: TKasperczyk/thunderbird-mcp#188 (large Base64 attachments).
- Filters: TKasperczyk/thunderbird-mcp#200.

## [0.8.1] - 2026-09-27

Filter validation is adapted from the third commit of TKasperczyk/thunderbird-mcp#222 (Daniel Glaser, the78mole),
which addressed our own review of #195 (#222's predecessor). Not everything below comes from #222: `stripHtml` and
the code-scanning cleanups are separate fixes, listed under Fixed.

### Breaking
- `listFilters` now reports a `date` condition's value as `YYYY-MM-DD` (a local calendar day) instead of an
  ISO-8601 instant in UTC.
- Only `YYYY-MM-DD` is accepted for a `date` condition's value: every other form `Date.parse` would read (a
  date-time, with or without a time zone) and a bare number are now refused. A date-time was never reliable here --
  see the note for 0.8.0 users below -- so rather than keep guessing which local day it meant, it is refused
  outright, with a hint pointing at `YYYY-MM-DD`.
- `hasAttachment` now refuses any supplied value; only an empty one is accepted (the operator, `is`/`isnt`, carries
  has/hasn't).
- **Note for 0.8.0 users:** a `date` condition saved with a `YYYY-MM-DD` value under 0.8.0 may have been stored one
  day earlier than intended, anywhere west of UTC (see Fixed below); and a `hasAttachment` condition given the
  value `"false"` meant "has an attachment", not "has none" (0.8.0 silently ignored the value it was given, and
  Thunderbird's own filter engine reads only the operator). Neither is fixed by installing 0.8.1: check existing
  filters with `listFilters` and recreate any that are wrong.

### Changed
- Integer condition and action values are validated strictly (`/^-?\d+$/`, no `parseInt` rounding) and bounded
  where Thunderbird itself bounds them: `size`/`status` up to 4294967295 (`unsigned long`), `ageInDays` up to
  2147483647 (`long`), `junkPercent`/`junkScore` 0-100, `priority`/`changePriority` within
  `nsMsgPriority.lowest..highest`. Schema hints spell the values out (units, bounds, `2=lowest`..`6=highest`,
  `1=read`, `2=replied`, ...).
- Error messages say "Action value" or "Condition value" depending on where they come from, not always the latter.
- Internal assertion: `buildRuleActions`/`planFilterUpdate` now check up front that they were given the
  folder-access helper (`resolveFolder`); no change in behaviour.

### Fixed
- A `date` condition's value used to be stored one day earlier than intended anywhere west of UTC: Thunderbird
  stores and displays filter dates as a local calendar day (fix from TKasperczyk/thunderbird-mcp#175 by
  @ncrosty58).
- `listFilters` reads back the `hdrProperty` of a term on a header-property attribute, which used to be dropped on
  read-back.
- An error raised while replying to or forwarding a message now ends the tool call with an error instead of
  leaving it pending.
- Plain-text conversion of HTML mail (`stripHtml`) now ends a `<script>` or `<style>` block on an end tag with
  whitespace or other characters before `>` (e.g. `</script >`), as HTML parsers do, so the block's contents no
  longer show up in the text.
- Code scanning cleanups: tags are removed until none are left in link text of task descriptions (the text was
  already HTML-escaped, so no markup could get through), and two tests escape every regular-expression character.

Our "first readable member" fallback (`copySearchValue`) for attributes outside the typed table is unchanged, as is
`updateFilter` giving up (no rule saved) when copying an existing condition or action fails -- both already worked
this way before this release.

## [0.8.0] - 2026-09-26

First release of **Commonpost MCP for Thunderbird**, a continuation of thunderbird-mcp 0.7.5.

### Changed
- New identity so that it can be installed **beside** the original add-on in the same profile: add-on id
  `commonpost-mcp@commonpost.github.io`, preferences `extensions.commonpost-mcp.*`, temporary directory
  `commonpost-mcp/`, environment variables `COMMONPOST_MCP_*` (no fallback on the old names), Experiment namespace
  `commonpostMcp`, default port range 8780-8789 (the original uses 8765-8774), MCP server name `commonpost-mcp`.
  See "Migrating from thunderbird-mcp" in the README.
- Automatic updates come from `https://commonpost.github.io/thunderbird-mcp/updates.json`.
- Requires Thunderbird 156 or later and Node.js 22 or later for the bridge and the tests: the tested versions.

### Added
- The options page warns when the original thunderbird-mcp add-on is also active.
- Reproducible XPI build (`scripts/build-xpi-reproducible.cjs`); the release carries a build provenance
  attestation (`*.sigstore.json`); LICENSE and THIRD-PARTY.md are inside the XPI.
- Filter rules that forward or reply can no longer be created or changed through MCP while the new
  **Block filter forward/reply** setting is on (default: on). Idea and preference name from
  TKasperczyk/thunderbird-mcp#127 by JordanRO2.
- Property-based tests (fast-check); CI with pinned actions, CodeQL, zizmor and OpenSSF Scorecard; lockfile.

### Fixed
- Windows: the server no longer fails to start because of a POSIX permission check on the temporary directory
  (TKasperczyk/thunderbird-mcp#209 by Tony).
- A failed server start is now visible in the options page and can be retried without restarting Thunderbird (TKasperczyk/thunderbird-mcp#179).
- Large inline attachments (Base64) no longer overflow the regular-expression stack; the size limit is checked
  first (TKasperczyk/thunderbird-mcp#214 by safrano9999).
- Filters: search attributes, operators and actions are resolved by name instead of hand-numbered tables,
  values are typed, and updating a filter copies what it does not change faithfully (TKasperczyk/thunderbird-mcp#195 by Daniel
  Glaser (the78mole), since superseded by TKasperczyk/thunderbird-mcp#222, and ideas from
  TKasperczyk/thunderbird-mcp#175 by Neel Radhakrishnan).
- Removed a source of ESLint errors in the filter code (rethrown errors keep their `cause`).

### Removed
- The pre-built `dist/thunderbird-mcp.xpi` is no longer tracked in git; releases carry the XPI.
