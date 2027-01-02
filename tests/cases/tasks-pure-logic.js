/* Carlos's Tasks feature (Prompt_Tasks_Claude_Code.md, 2026-12-23), Phase 3:
   list/detail/complete/reopen/time-tracking. Network calls (REST + realtime
   against task_items/task_members) aren't covered by this jsdom harness —
   same established exception as dlExportExcel's zip/XML (see
   daily-lineup-excel-floater-cells.js) — but every pure function the UI
   leans on (time formatting, tab filtering, sort order, due-date labels in
   America/Chicago, member display helpers, and the auth.uid()-from-JWT
   decode used for "Mine"/avatar highlighting) is plain JS and is pinned
   here. */
const { loadApp, fakeSession } = require('../_harness');

function pinClock(win, isoLocal) {
  const fixed = new win.Date(isoLocal);
  const RealDate = win.Date;
  function FakeDate(...args) {
    if (args.length === 0) return new RealDate(fixed.getTime());
    return new RealDate(...args);
  }
  FakeDate.prototype = RealDate.prototype;
  FakeDate.now = () => fixed.getTime();
  win.Date = FakeDate;
}

module.exports = {
  name: "Tasks: time formatting, tab filters, high-priority sort, America/Chicago due-date labels, and member/identity helpers are all pure and correct",
  async run(t) {
    const { win } = await loadApp({ seed: fakeSession() });

    // ── tkTook: the same under-1-min/min/h-min/d-h ladder as the mockup's
    // own took() helper, Request Off/Labor Sprint's established pattern. ──
    t.eq(win.tkTook(30 * 1000), 'under 1 min', 'under a minute');
    t.eq(win.tkTook(45 * 60 * 1000), '45 min', 'under an hour');
    t.eq(win.tkTook((2 * 60 + 18) * 60 * 1000), '2 h 18 min', 'hours and minutes');
    t.eq(win.tkTook((26 * 60 + 5) * 60 * 1000), '1 d 2 h', 'a day and some hours');

    // ── tkAge: open task ages against "now"; a completed task's age is
    // frozen at completed_at regardless of what "now" is passed in — this
    // is exactly why a completed task's time never keeps ticking. ──
    const created = new win.Date('2026-12-23T10:00:00-06:00').toISOString();
    const openTask = { created_at: created, completed_at: null };
    const now1 = new win.Date('2026-12-23T12:18:00-06:00').getTime();
    t.eq(win.tkAge(openTask, now1), (2 * 60 + 18) * 60 * 1000, "open task's age is now - created");
    const completedAt = new win.Date('2026-12-23T11:00:00-06:00').toISOString();
    const doneTask = { created_at: created, completed_at: completedAt };
    const now2 = new win.Date('2026-12-24T09:00:00-06:00').getTime(); // a full day later
    t.eq(win.tkAge(doneTask, now2), 60 * 60 * 1000, "a completed task's age stays fixed at completed_at - created, ignoring how much later 'now' is");

    // ── America/Chicago due-date labels, pinned to a fixed instant so
    // "Today"/"Tomorrow" are deterministic regardless of when tests run. ──
    pinClock(win, '2026-12-23T18:00:00Z'); // noon in Chicago (CST, UTC-6)
    t.eq(win.tkChicagoToday(), '2026-12-23', 'Chicago-local today, not UTC-shifted');
    t.eq(win.tkDueLabel(null), 'No date', 'no due date set');
    t.eq(win.tkDueLabel('2026-12-23'), 'Today', "today's date reads as Today");
    t.eq(win.tkDueLabel('2026-12-24'), 'Tomorrow', "tomorrow's date reads as Tomorrow");
    t.eq(win.tkDueLabel('2026-12-28'), 'Dec 28', 'any other date is a short formatted label');
    // A UTC-naive check would read Dec 24 00:30 UTC as "tomorrow" in
    // Chicago too — but at 18:00Z Chicago is still the 23rd, so a date of
    // 2026-12-24 really is tomorrow, not today twice-over. Cross-checked
    // against a late-UTC instant where Chicago is already the next day:
    pinClock(win, '2026-12-24T05:30:00Z'); // 23:30 CST on the 23rd — still the 23rd in Chicago
    t.eq(win.tkChicagoToday(), '2026-12-23', "late-UTC instant still reads as the 23rd in Chicago, not the 24th");

    // ── tkFmtDateTime: a real instant formatted in Chicago time. ──
    const fmted = win.tkFmtDateTime('2026-12-23T20:14:00Z'); // 2:14 PM CST
    t.assert(/Dec 23/.test(fmted), 'formatted date carries the right month/day');
    t.assert(/2:14\s*PM/.test(fmted), 'formatted time is converted to Chicago, not left in UTC');
    t.eq(win.tkFmtDateTime(null), '', 'no timestamp formats to an empty string, not "Invalid Date"');

    // ── tkMatchTab: All = every open task; Mine = open AND assigned to me;
    // Completed = anyone's completed task, including someone else's. ──
    const myId = 'uid-carlos';
    const mine = { assignee_id: myId, completed_at: null };
    const othersOpen = { assignee_id: 'uid-other', completed_at: null };
    const anyoneOpen = { assignee_id: null, completed_at: null };
    const mineButDone = { assignee_id: myId, completed_at: '2026-12-20T10:00:00Z' };
    const othersDone = { assignee_id: 'uid-other', completed_at: '2026-12-20T10:00:00Z' };
    t.assert(win.tkMatchTab(mine, 'all', myId), "All includes my own open task");
    t.assert(win.tkMatchTab(othersOpen, 'all', myId), "All includes someone else's open task too");
    t.assert(!win.tkMatchTab(mineButDone, 'all', myId), "All excludes a completed task, even mine");
    t.assert(win.tkMatchTab(mine, 'mine', myId), "Mine includes my own open task");
    t.assert(!win.tkMatchTab(othersOpen, 'mine', myId), "Mine excludes someone else's open task");
    t.assert(!win.tkMatchTab(anyoneOpen, 'mine', myId), "Mine excludes an unassigned ('Anyone') open task");
    t.assert(!win.tkMatchTab(mineButDone, 'mine', myId), "Mine excludes my own task once it's completed");
    t.assert(win.tkMatchTab(othersDone, 'done', myId), "Completed includes someone else's completed task too — anyone can complete anyone's task");
    t.assert(!win.tkMatchTab(mine, 'done', myId), "Completed excludes a still-open task");

    // ── tkSortList: three levels now (Carlos's ask, 2026-12-25 — the
    // old normal/high pair wasn't enough) — High first, then Medium,
    // then Low; a completed task that happens to carry priority:'high'
    // from before it was done must NOT jump ahead of any open task
    // (it's leaving the list's "needs attention" ordering the moment
    // it's done, regardless of which of the three levels it once was). ──
    const a = { id: 'a', priority: 'medium', completed_at: null };
    const b = { id: 'b', priority: 'high', completed_at: null };
    const c = { id: 'c', priority: 'low', completed_at: null };
    const dOldHighButDone = { id: 'd', priority: 'high', completed_at: '2026-12-20T10:00:00Z' };
    const sorted = win.tkSortList([a, b, c, dOldHighButDone]);
    t.eq(sorted[0].id, 'b', 'the open High task sorts first');
    t.eq(sorted[1].id, 'a', 'the open Medium task sorts second');
    t.eq(sorted[2].id, 'c', 'the open Low task sorts third, behind Medium');
    t.eq(sorted.map(x => x.id).includes('d'), true, 'the completed task is still present');
    t.assert(sorted[0].id === 'b' && sorted.findIndex(x => x.id === 'd') > 0, "a completed task's old 'high' priority doesn't bump it to the front");
    t.eq(sorted[sorted.length - 1].id, 'd', "a completed task sorts behind even the open Low task, not just behind High/Medium");
    t.eq(win.tkPriorityRank({ priority: 'medium', completed_at: null }), 1, 'an unset/medium priority ranks in the middle');
    t.eq(win.tkPriorityRank({ priority: 'high', completed_at: '2026-12-20T10:00:00Z' }), -1, 'a completed task ranks below every open task regardless of its priority');

    // ── Member display helpers ──
    t.eq(win.tkMemberName(null), 'Anyone', 'an unassigned task reads as Anyone');
    win.TK_STATE.membersById = { 'uid-1': { user_id: 'uid-1', display_name: 'Rebeca' } };
    t.eq(win.tkMemberName('uid-1'), 'Rebeca', 'a known member resolves to her display name');
    t.eq(win.tkMemberName('uid-gone'), 'Former member', "a member no longer active (removed from task_members) doesn't crash or show 'undefined' — old history still reads sensibly");
    t.eq(win.tkInitials('Rebeca Alvarez'), 'RA', 'two-word name initials');
    t.eq(win.tkInitials('Carlos'), 'CA', 'single-word name falls back to its first two letters');
    t.eq(win.tkInitials(''), '?', 'no name at all is a safe placeholder, not a crash');
    const anyoneStyle = win.tkAvatarStyle(null);
    t.assert(anyoneStyle.dashed === true, "the 'Anyone' avatar is flagged for a dashed placeholder ring, not just another color in the palette");
    const style1 = win.tkAvatarStyle('uid-1');
    const style1Again = win.tkAvatarStyle('uid-1');
    t.eq(style1.outer, style1Again.outer, 'the same user id always gets the same avatar color (not random per render)');
    t.eq(style1.dashed, false, 'a real member is never flagged dashed');

    // ── tkAvatarHtml: no visible name text — the full name only surfaces
    // as a hover tooltip (title attribute), per Carlos's explicit ask. ──
    win.TK_STATE.membersById['uid-1'] = { user_id: 'uid-1', display_name: 'Ingrid Gomez' };
    const avatarHtml = win.tkAvatarHtml('uid-1', 32);
    t.assert(avatarHtml.indexOf('title="Ingrid Gomez"') !== -1, "the avatar carries the full name as a hover tooltip");
    t.assert(avatarHtml.indexOf('>Ingrid Gomez<') === -1, 'the full name is never shown as visible text inside/around the avatar');
    t.assert(avatarHtml.indexOf('>IG<') !== -1, 'the avatar itself shows only the initials');
    const anyoneAvatarHtml = win.tkAvatarHtml(null, 32);
    t.assert(anyoneAvatarHtml.indexOf('title="Anyone"') !== -1, "an unassigned task's avatar tooltips as Anyone");

    // ── Task Settings: a member's own chosen color/icon overrides the
    // hash-assigned default; a member who hasn't picked one yet still
    // gets a stable, deterministic color (tested above). ──
    win.TK_STATE.membersById['uid-1'] = { user_id: 'uid-1', display_name: 'Ingrid Gomez', avatar_color: 'coral' };
    const customStyle = win.tkAvatarStyle('uid-1');
    t.eq(customStyle.colorKey, 'coral', "a member's chosen color key wins over the hash-assigned default");
    t.eq(customStyle.outer, win.TK_COLOR_PALETTE.coral[0], 'the outer halo matches the coral ramp');
    win.TK_STATE.membersById['uid-1'].avatar_color = 'not-a-real-color';
    const badColorStyle = win.tkAvatarStyle('uid-1');
    t.assert(win.TK_COLOR_KEYS.indexOf(badColorStyle.colorKey) !== -1, 'an unrecognized stored color key falls back to a real palette color, never crashes');
    win.TK_STATE.membersById['uid-1'].avatar_color = null;
    win.TK_STATE.membersById['uid-1'].avatar_emoji = '🦊';
    const emojiAvatarHtml = win.tkAvatarHtml('uid-1', 32);
    t.assert(emojiAvatarHtml.indexOf('>🦊<') !== -1, "a member's chosen emoji replaces their initials in the avatar");
    t.assert(emojiAvatarHtml.indexOf('>IG<') === -1, 'the initials are gone once an emoji is set');
    t.assert(emojiAvatarHtml.indexOf('title="Ingrid Gomez"') !== -1, 'the hover tooltip still carries the full name either way');

    // ── tkMyUserId: decodes the JWT's own `sub` claim (the actual Supabase
    // auth.uid()), never anything the client could substitute — this is
    // what "Mine" and avatar-highlighting key off of. ──
    const claims = { email: 'carlos@example.com', sub: 'uid-carlos-real' };
    const payload = Buffer.from(JSON.stringify(claims)).toString('base64').replace(/=/g, '');
    win.localStorage.setItem('hk_sa_tok', 'eyJhbGciOiJIUzI1NiJ9.' + payload + '.sig');
    t.eq(win.tkMyUserId(), 'uid-carlos-real', "tkMyUserId reads the sub claim out of the signed-in session's own token");
    win.localStorage.removeItem('hk_sa_tok');
    t.eq(win.tkMyUserId(), '', 'with no session at all, there is no uid — not a crash, not a stale leftover value');

    // ── Subtasks (task_steps) and Comments (task_comments) — added per
    // Carlos's "más profesional, como Asana" ask: a checklist and a
    // comment thread inside a task, plus a free-text description. ──
    win.TK_STATE.steps = [
      { id: 's1', task_id: 'taskA', title: 'First', created_at: '2026-12-20T10:00:00Z', completed_at: null },
      { id: 's2', task_id: 'taskA', title: 'Second', created_at: '2026-12-20T09:00:00Z', completed_at: '2026-12-21T10:00:00Z' },
      { id: 's3', task_id: 'taskB', title: 'Other task entirely', created_at: '2026-12-20T09:30:00Z', completed_at: null },
    ];
    const taskASteps = win.tkStepsForTask('taskA');
    t.eq(taskASteps.length, 2, "tkStepsForTask only returns steps belonging to that task, not another task's");
    t.eq(taskASteps[0].id, 's2', 'steps for a task are sorted oldest-created first');
    t.eq(taskASteps[1].id, 's1', 'steps for a task are sorted oldest-created first (second position)');
    const prog = win.tkStepProgress(taskASteps);
    t.eq(prog.done, 1, 'tkStepProgress counts only the completed steps');
    t.eq(prog.total, 2, 'tkStepProgress counts every step for that task');
    t.eq(win.tkStepProgress([]).total, 0, 'a task with no subtasks reports 0 of 0, not a crash');

    win.TK_STATE.comments = [
      { id: 'c1', task_id: 'taskA', author_id: 'uid-1', body: 'Later note', created_at: '2026-12-22T10:00:00Z' },
      { id: 'c2', task_id: 'taskA', author_id: 'uid-1', body: 'Earlier note', created_at: '2026-12-21T10:00:00Z' },
      { id: 'c3', task_id: 'taskB', author_id: 'uid-1', body: 'Wrong task', created_at: '2026-12-21T10:00:00Z' },
    ];
    const taskAComments = win.tkCommentsForTask('taskA');
    t.eq(taskAComments.length, 2, "tkCommentsForTask only returns comments belonging to that task");
    t.eq(taskAComments[0].id, 'c2', 'comments for a task read oldest first, like a chronological thread');
    t.eq(taskAComments[1].id, 'c1', 'comments for a task read oldest first (second position)');

    // tkUpsertStep/tkUpsertComment: realtime pushes upsert by id.
    win.tkUpsertStep({ id: 's1', task_id: 'taskA', title: 'First', created_at: '2026-12-20T10:00:00Z', completed_at: '2026-12-23T10:00:00Z' });
    t.eq(win.TK_STATE.steps.find(s => s.id === 's1').completed_at, '2026-12-23T10:00:00Z', 'tkUpsertStep updates an existing step in place by id');
    win.tkUpsertStep({ id: 's4', task_id: 'taskA', title: 'Brand new', created_at: '2026-12-24T10:00:00Z', completed_at: null });
    t.eq(win.tkStepsForTask('taskA').length, 3, 'tkUpsertStep adds a step that was not already in state');
    const commentCountBefore = win.TK_STATE.comments.length;
    // Carlos's real ask, 2026-12-28: he couldn't fix a typo in his own
    // comment. Comments are no longer append-only (task_comments_update
    // RLS policy, author-only) — a realtime push for an existing id now
    // updates it in place, same as a step or a task.
    win.tkUpsertComment({ id: 'c1', task_id: 'taskA', author_id: 'uid-1', body: 'edited!', created_at: '2026-12-22T10:00:00Z', edited_at: '2026-12-28T10:00:00Z' });
    t.eq(win.TK_STATE.comments.length, commentCountBefore, 'tkUpsertComment does not add a duplicate for an id that already exists');
    t.eq(win.TK_STATE.comments.find(c => c.id === 'c1').body, 'edited!', 'tkUpsertComment now updates an existing comment in place by id, same as tkUpsertStep');
    win.tkUpsertComment({ id: 'c4', task_id: 'taskA', author_id: 'uid-1', body: 'Brand new comment', created_at: '2026-12-28T11:00:00Z' });
    t.eq(win.tkCommentsForTask('taskA').length, 3, 'tkUpsertComment still adds a comment that was not already in state');

    // ── Due-date calendar popover (tkCalGridDays/tkYmd) — replaced the
    // native <input type=date>, which on some browsers/OSes opens as a
    // plain typed mm/dd/yyyy field instead of a visual calendar. ──
    // January 2026: 31 days. Leading blanks must match the real weekday
    // Jan 1 falls on, computed independently rather than hardcoded.
    const janLeading = new win.Date(2026, 0, 1).getDay();
    const janCells = win.tkCalGridDays(2026, 0);
    t.eq(janCells.length, janLeading + 31, 'January has the right number of leading blanks plus 31 day cells');
    t.eq(janCells.slice(0, janLeading).every(c => c === null), true, 'the leading cells before the 1st are blank, not day 0 or negative');
    t.eq(janCells[janLeading], 1, 'the first real cell after the blanks is the 1st of the month');
    t.eq(janCells[janCells.length - 1], 31, 'the last cell is the last day of the month');

    // February: non-leap (2026) vs leap (2028) — the days-in-month math
    // must come from the calendar itself, not a hardcoded 28/29.
    const febLeading2026 = new win.Date(2026, 1, 1).getDay();
    t.eq(win.tkCalGridDays(2026, 1).length, febLeading2026 + 28, '2026 is not a leap year — February has 28 days');
    const febLeading2028 = new win.Date(2028, 1, 1).getDay();
    t.eq(win.tkCalGridDays(2028, 1).length, febLeading2028 + 29, '2028 is a leap year — February has 29 days');

    t.eq(win.tkYmd(2026, 0, 5), '2026-01-05', 'tkYmd zero-pads a single-digit month and day');
    t.eq(win.tkYmd(2026, 11, 31), '2026-12-31', 'tkYmd handles December (monthIndex 11) and a two-digit day');

    // ── Subtasks inline in the list row — Carlos's ask: see a task's
    // checklist and progress without opening it, and check one off
    // right there, without accidentally opening the task underneath it
    // (stopPropagation) or losing who completed it. ──
    win.TK_STATE.membersById['uid-completer'] = { user_id: 'uid-completer', display_name: 'Vanesa Ruiz' };
    win.TK_STATE.items = [{ id: 'row-task', title: 'Row with subtasks', assignee_id: null, due_date: null, priority: 'normal', created_by: 'uid-1', created_at: '2026-12-20T10:00:00Z', completed_by: null, completed_at: null }];
    win.TK_STATE.steps = [
      { id: 'rs1', task_id: 'row-task', title: 'Done one', created_at: '2026-12-20T09:00:00Z', completed_by: 'uid-completer', completed_at: '2026-12-21T10:00:00Z' },
      { id: 'rs2', task_id: 'row-task', title: 'Still open', created_at: '2026-12-20T10:00:00Z', completed_by: null, completed_at: null },
    ];
    const rowHtml = win.tkRowHtml(win.TK_STATE.items[0], null);
    t.assert(rowHtml.indexOf('tk-pill-steps') !== -1 && rowHtml.indexOf('>1/2<') !== -1, 'the row shows a 1/2 progress pill without opening the task');
    t.assert(rowHtml.indexOf('Done one') !== -1 && rowHtml.indexOf('Still open') !== -1, 'both subtasks are listed directly under the row');
    t.assert(/tk-row-step-title done">Done one/.test(rowHtml), 'a completed subtask reads with a done/strikethrough style inline in the list, not just inside the task');
    t.assert(rowHtml.indexOf('title="Vanesa Ruiz"') !== -1, "a completed subtask shows WHO completed it, right there in the list");
    t.assert(/tkToggleStep\('rs1'\)/.test(rowHtml) && /tkToggleStep\('rs2'\)/.test(rowHtml), 'each inline subtask checkbox targets its own step id');
    t.assert(/event\.stopPropagation\(\);tkToggleStep/.test(rowHtml), "checking a subtask inline stops the click from also bubbling up to select/open the parent task");
    const openIdx = rowHtml.indexOf('Still open');
    const avatarNearOpen = rowHtml.slice(openIdx, openIdx + 120).indexOf('tk-avatar') !== -1;
    t.assert(!avatarNearOpen, 'an OPEN subtask shows no completer avatar — there is no one to show yet');

    const noStepsHtml = win.tkRowHtml({ id: 'no-steps-task', title: 'Plain task', assignee_id: null, due_date: null, priority: 'normal', created_by: 'uid-1', created_at: '2026-12-20T10:00:00Z', completed_by: null, completed_at: null }, null);
    t.assert(noStepsHtml.indexOf('tk-pill-steps') === -1, 'a task with no subtasks at all shows no progress pill');
    t.assert(noStepsHtml.indexOf('tk-row-steps') === -1, 'a task with no subtasks renders no inline checklist block');

    // ── Comment-count signal on the list row — Carlos's real case: he
    // read Rebeca's task as untouched from the list alone, when she'd
    // actually left comments explaining the holdup. Nothing on the row
    // hinted there was anything to read without opening it. ──
    win.TK_STATE.comments = [
      { id: 'rc1', task_id: 'commented-task', author_id: 'uid-1', body: 'Waiting on a part', created_at: '2026-12-24T10:00:00Z' },
      { id: 'rc2', task_id: 'commented-task', author_id: 'uid-1', body: 'Still waiting', created_at: '2026-12-24T11:00:00Z' },
      { id: 'rc3', task_id: 'other-task', author_id: 'uid-1', body: 'Unrelated', created_at: '2026-12-24T11:00:00Z' },
    ];
    const commentedHtml = win.tkRowHtml({ id: 'commented-task', title: 'Has comments', assignee_id: null, due_date: null, priority: 'normal', created_by: 'uid-1', created_at: '2026-12-20T10:00:00Z', completed_by: null, completed_at: null }, null);
    t.assert(/tk-pill-comments[^>]*>\s*<svg class="icon-inline"><use href="#i-message"\/><\/svg>\s*2</.test(commentedHtml), 'a task with 2 comments (only ITS OWN, not another task\'s) shows a 2-comment signal right on the list row');
    const noCommentsHtml = win.tkRowHtml({ id: 'no-comments-task', title: 'No comments', assignee_id: null, due_date: null, priority: 'normal', created_by: 'uid-1', created_at: '2026-12-20T10:00:00Z', completed_by: null, completed_at: null }, null);
    t.assert(noCommentsHtml.indexOf('tk-pill-comments') === -1, 'a task with no comments shows no comment signal at all — not a "0" badge cluttering every row');

    // ── Status/Period/chip filtering + default sort — Carlos's "implementa
    // la F" ask, 2026-12-27: the view opens already filtered to what
    // matters (Needs attention, this month) and sorted by due date,
    // instead of a flat unsorted dump; Completed/All read like a history
    // feed grouped and sorted by when something actually finished. ──
    pinClock(win, '2026-12-27T18:00:00Z'); // noon in Chicago
    const today = win.tkChicagoToday();
    t.eq(today, '2026-12-27', 'pinned "today" for the period/chip checks below');

    t.eq(win.tkChicagoDateOf('2026-12-20T20:14:00Z'), '2026-12-20', 'tkChicagoDateOf converts a full timestamp to its Chicago-local calendar date, same convention as tkChicagoToday');
    t.eq(win.tkIsThisWeek('2026-12-30', today), true, '3 days out still counts as this week');
    t.eq(win.tkIsThisWeek('2027-01-10', today), false, '2 weeks out is not this week');
    t.eq(win.tkIsThisWeek('2026-12-20', today), true, '7 days ago still counts as this week (the window is symmetric)');

    const openDueDec24 = { due_date: '2026-12-24', completed_at: null };
    const openNoDue = { due_date: null, completed_at: null };
    const doneDec20 = { due_date: '2026-12-10', completed_at: '2026-12-20T15:00:00Z' };
    t.eq(win.tkPeriodDate(openDueDec24), '2026-12-24', "an open task's period date is its own due date");
    t.eq(win.tkPeriodDate(doneDec20), '2026-12-20', "a completed task's period date is when it was actually finished, not its old due date");
    t.eq(win.tkMatchPeriod(openNoDue, 'month', today), false, 'a task with no due date at all never matches a specific period — nothing to judge it by');
    t.eq(win.tkMatchPeriod(openNoDue, 'all', today), true, 'All time always matches, even with no date');
    t.eq(win.tkMatchPeriod(openDueDec24, 'month', today), true, 'Dec 24 falls inside December, same as "today" (Dec 27)');
    t.eq(win.tkMatchPeriod({ due_date: '2026-11-15', completed_at: null }, 'month', today), false, 'a November due date does not match This month in December');
    t.eq(win.tkMatchPeriod({ due_date: '2026-11-15', completed_at: null }, 'lastmonth', today), true, 'a November due date matches Last month from December');
    t.eq(win.tkMatchPeriod(doneDec20, 'month', today), true, "a completed task matches Period by its completion month, not its (earlier) due date");

    t.eq(win.tkIsOverdue({ due_date: '2026-12-24', completed_at: null }, today), true, 'a past due date on a still-open task is overdue');
    t.eq(win.tkIsOverdue({ due_date: '2026-12-27', completed_at: null }, today), false, "today's own due date is not yet overdue");
    t.eq(win.tkIsOverdue({ due_date: '2026-12-24', completed_at: '2026-12-25T10:00:00Z' }, today), false, 'a completed task is never overdue, whatever its old due date was');
    t.eq(win.tkIsDueToday({ due_date: '2026-12-27', completed_at: null }, today), true, 'due today reads as due today');
    t.eq(win.tkIsDueToday({ due_date: '2026-12-28', completed_at: null }, today), false, 'tomorrow is not due today');

    t.eq(win.tkMatchChip({ priority: 'high', completed_at: null }, 'all', myId, today), true, "the All chip matches everything");
    t.eq(win.tkMatchChip({ assignee_id: myId, completed_at: null }, 'mine', myId, today), true, 'Mine reuses tkMatchTab\'s own "mine" semantics');
    t.eq(win.tkMatchChip({ assignee_id: 'uid-other', completed_at: null }, 'mine', myId, today), false, "Mine excludes someone else's task");
    t.eq(win.tkMatchChip({ due_date: '2026-12-24', completed_at: null }, 'overdue', myId, today), true, 'Overdue chip matches an overdue task');
    t.eq(win.tkMatchChip({ due_date: '2026-12-27', completed_at: null }, 'today', myId, today), true, 'Due today chip matches a today-due task');
    t.eq(win.tkMatchChip({ priority: 'high', completed_at: null }, 'high', myId, today), true, 'High priority chip matches a high-priority task');
    t.eq(win.tkMatchChip({ priority: 'low', completed_at: null }, 'high', myId, today), false, 'High priority chip excludes a low-priority task');
    t.eq(win.tkMatchChip({ assignee_id: null, completed_at: null }, 'unassigned', myId, today), true, 'Unassigned chip matches a task with no assignee');
    t.eq(win.tkMatchChip({ due_date: '2026-12-24', completed_at: null }, 'attn', myId, today), true, 'Needs attention matches an overdue task');
    t.eq(win.tkMatchChip({ due_date: '2026-12-27', completed_at: null }, 'attn', myId, today), true, 'Needs attention matches a due-today task');
    t.eq(win.tkMatchChip({ due_date: '2026-12-30', completed_at: null }, 'attn', myId, today), false, 'Needs attention excludes a task due later this week — not urgent yet');

    const dueSoon = { id: 'soon', due_date: '2026-12-28' };
    const dueOverdue = { id: 'overdue', due_date: '2026-12-24' };
    const dueNone = { id: 'none', due_date: null };
    const sortedAsc = win.tkSortByDue([dueSoon, dueOverdue, dueNone], false);
    t.eq(sortedAsc.map(x => x.id).join(','), 'overdue,soon,none', 'ascending due-date sort puts the most overdue first and no-due-date tasks last');
    const sortedDesc = win.tkSortByDue([dueSoon, dueOverdue, dueNone], true);
    t.eq(sortedDesc.map(x => x.id).join(','), 'none,soon,overdue', 'descending sort (used for Completed/All, most-recent-first) reverses that same order');

    // ── tkIsFreshlyCreated / tkSortActiveList — Carlos's ask, 2026-12-28:
    // a task he just created (often with no due date yet) used to land at
    // the very bottom of the Active list (tkSortByDue sorts no-date tasks
    // last); it should instead sit on top for a few minutes, then settle
    // into the normal due-date order on its own. ──
    const justNow = new Date('2026-12-27T12:00:00Z').getTime();
    const createdNow = new Date('2026-12-27T12:00:00Z').toISOString();
    const created2MinAgo = new Date('2026-12-27T11:58:00Z').toISOString();
    const created10MinAgo = new Date('2026-12-27T11:50:00Z').toISOString();
    t.eq(win.tkIsFreshlyCreated({ created_at: createdNow, completed_at: null }, justNow), true, 'a task created this instant is freshly created');
    t.eq(win.tkIsFreshlyCreated({ created_at: created2MinAgo, completed_at: null }, justNow), true, 'a task created 2 minutes ago is still within the 5-minute freshness window');
    t.eq(win.tkIsFreshlyCreated({ created_at: created10MinAgo, completed_at: null }, justNow), false, 'a task created 10 minutes ago has aged out of the freshness window');
    t.eq(win.tkIsFreshlyCreated({ created_at: createdNow, completed_at: '2026-12-27T12:01:00Z' }, justNow), false, 'a completed task is never "freshly created" — it already settled into the history view');

    const freshNoDate = { id: 'fresh-no-date', created_at: createdNow, due_date: null, completed_at: null };
    const staleOverdue = { id: 'stale-overdue', created_at: created10MinAgo, due_date: '2026-12-24', completed_at: null };
    const staleNoDate = { id: 'stale-no-date', created_at: created10MinAgo, due_date: null, completed_at: null };
    const freshOlder = { id: 'fresh-older', created_at: created2MinAgo, due_date: null, completed_at: null };
    const orderedActive = win.tkSortActiveList([staleOverdue, staleNoDate, freshOlder, freshNoDate], justNow);
    t.eq(orderedActive.map(x => x.id).join(','), 'fresh-no-date,fresh-older,stale-overdue,stale-no-date',
      'freshly-created tasks lead (newest first), even with no due date — everyone past the freshness window keeps the usual due-date-ascending, no-date-last order');

    // ── Assignee filter ("see Rebeca's tasks") — Carlos's ask, 2026-12-28,
    // independent of Status/chip/Period so it works across Active AND
    // Completed at once. ──
    t.eq(win.tkMatchAssignee({ assignee_id: 'uid-rebeca' }, ''), true, 'Everyone (empty filter) matches any task');
    t.eq(win.tkMatchAssignee({ assignee_id: 'uid-rebeca' }, 'uid-rebeca'), true, "a task assigned to Rebeca matches Rebeca's filter");
    t.eq(win.tkMatchAssignee({ assignee_id: 'uid-alejandro' }, 'uid-rebeca'), false, "someone else's task doesn't match Rebeca's filter");
    t.eq(win.tkMatchAssignee({ assignee_id: null }, 'uid-rebeca'), false, "an unassigned task doesn't match Rebeca's filter either");

    // ── tkCanEditPriority — Carlos's confirmed rule, 2026-12-28: priority
    // is set at creation and only the creator (or an admin) can change it
    // afterward — same creator-or-admin authorization soft_delete_task
    // already uses server-side; this is only the client-side mirror that
    // decides whether the row shows an editable select or a plain badge. ──
    t.eq(win.tkCanEditPriority('uid-ingrid', 'uid-ingrid', 'member'), true, 'the task\'s own creator can always edit its priority');
    t.eq(win.tkCanEditPriority('uid-ingrid', 'uid-carlos', 'member'), false, "someone who didn't create the task (and isn't an admin) cannot");
    t.eq(win.tkCanEditPriority('uid-ingrid', 'uid-carlos', 'admin'), true, "an admin can edit any task's priority, even one they didn't create");

    // ── tkAckHtml — Carlos's ask, 2026-12-29: know when the person a task
    // is assigned to has actually seen it ("yo sé que Rebeca ya recibió o
    // miró el task"). Enforced for real server-side (acknowledge_task RPC
    // + task_items_guard_acknowledgement trigger); this only decides what
    // the row shows. ──
    win.TK_STATE.myId = 'uid-carlos';
    win.TK_STATE.membersById = { 'uid-rebeca': { display_name: 'Rebeca' }, 'uid-carlos': { display_name: 'Carlos' }, 'uid-ingrid': { display_name: 'Ingrid' } };
    t.eq(win.tkAckHtml({ assignee_id: null, acknowledged_at: null }, false), '', 'an unassigned task has no acknowledgement UI at all — there is no one to have seen it yet');
    t.assert(win.tkAckHtml({ assignee_id: 'uid-rebeca', acknowledged_at: '2026-12-29T10:00:00Z', acknowledged_by: 'uid-rebeca' }, false).includes('Seen by'), 'an acknowledged task shows a "Seen by" stamp');
    t.assert(win.tkAckHtml({ id: 't1', assignee_id: 'uid-carlos', acknowledged_at: null }, false).includes('Acknowledge'), "the task's own assignee sees an Acknowledge button when it hasn't been seen yet");
    t.assert(!win.tkAckHtml({ id: 't1', assignee_id: 'uid-rebeca', acknowledged_at: null }, false).includes('Acknowledge'), "someone who ISN'T the assignee never gets an Acknowledge button for her task");
    t.assert(win.tkAckHtml({ assignee_id: 'uid-rebeca', acknowledged_at: null }, false).includes('Not yet seen'), "viewing someone else's not-yet-acknowledged task shows a plain status instead — this is the whole point of the feature, seeing who hasn't looked yet");
    t.eq(win.tkAckHtml({ assignee_id: 'uid-rebeca', acknowledged_at: null }, true), '', "the completed/history view doesn't nag about a task that was never acknowledged — it's settled either way");

    // ── tkHasUnreadComment / tkUnseenCountForMe — Carlos's ask, 2026-12-29:
    // "pending to read" per viewer, via task_comment_reads (commentReads:
    // taskId -> THIS viewer's own last-read timestamp). ──
    const taskA = { id: 'task-a', completed_at: null, assignee_id: null, acknowledged_at: null };
    const commentsForA = [
      { task_id: 'task-a', author_id: 'uid-rebeca', created_at: '2026-12-29T10:00:00Z' },
    ];
    t.eq(win.tkHasUnreadComment(taskA, commentsForA, 'uid-carlos', {}), true, "a comment from someone else, with no read record at all yet, is unread — correct bootstrap state for a task that had comments before this feature shipped");
    t.eq(win.tkHasUnreadComment(taskA, commentsForA, 'uid-carlos', { 'task-a': '2026-12-29T11:00:00Z' }), false, 'a read record newer than the comment means it has already been seen');
    t.eq(win.tkHasUnreadComment(taskA, commentsForA, 'uid-carlos', { 'task-a': '2026-12-29T09:00:00Z' }), true, 'a read record OLDER than the comment means a new comment arrived since — still unread');
    t.eq(win.tkHasUnreadComment(taskA, commentsForA, 'uid-rebeca', {}), false, "you never have an unread comment on your OWN comment — nothing to read that you didn't just write");

    // tkUnseenCountForMe: one badge count for "needs your attention" —
    // a new unacknowledged assignment OR an unread comment, whichever
    // applies; a task never counts twice even if both are true.
    const myNewTask = { id: 't-new', completed_at: null, assignee_id: 'uid-carlos', acknowledged_at: null };
    const othersTaskWithUnread = { id: 't-unread', completed_at: null, assignee_id: 'uid-rebeca', acknowledged_at: '2026-12-20T00:00:00Z' };
    const finishedTask = { id: 't-done', completed_at: '2026-12-29T00:00:00Z', assignee_id: 'uid-carlos', acknowledged_at: null };
    const quietTask = { id: 't-quiet', completed_at: null, assignee_id: 'uid-rebeca', acknowledged_at: '2026-12-20T00:00:00Z' };
    const badgeComments = [{ task_id: 't-unread', author_id: 'uid-rebeca', created_at: '2026-12-29T12:00:00Z' }];
    t.eq(win.tkUnseenCountForMe([myNewTask, othersTaskWithUnread, finishedTask, quietTask], badgeComments, 'uid-carlos', {}), 2, 'counts the new unacknowledged assignment and the task with an unread comment, skips the completed task and the quiet one');
    const both = { id: 't-both', completed_at: null, assignee_id: 'uid-carlos', acknowledged_at: null };
    const commentsForBoth = [{ task_id: 't-both', author_id: 'uid-rebeca', created_at: '2026-12-29T12:00:00Z' }];
    t.eq(win.tkUnseenCountForMe([both], commentsForBoth, 'uid-carlos', {}), 1, 'a task that is BOTH a new assignment AND has an unread comment only counts once — this is a rough "go check Tasks" nudge, not a literal event tally');

    // ── tkLatestUnreadComment / tkUnreadBannerHtml — Carlos's real
    // feedback, 2026-12-29, after seeing a mockup of the first version: a
    // small dot on the comment pill "no le va a ser claro a la persona".
    // Replaced with a banner naming who left the newest unread comment. ──
    const taskB = { id: 'task-b', completed_at: null, assignee_id: null, acknowledged_at: null };
    const olderUnread = { task_id: 'task-b', author_id: 'uid-rebeca', created_at: '2026-12-29T09:00:00Z' };
    const newerUnread = { task_id: 'task-b', author_id: 'uid-ingrid', created_at: '2026-12-29T11:00:00Z' };
    t.eq(win.tkLatestUnreadComment(taskB, [olderUnread, newerUnread], 'uid-carlos', {}), newerUnread, 'names whoever left the NEWEST unread comment when there are several, not just the first one found');
    t.eq(win.tkLatestUnreadComment(taskB, [olderUnread], 'uid-carlos', { 'task-b': '2026-12-29T10:00:00Z' }), null, 'a comment older than the last-read mark is not unread, so there is nothing to name');
    win.TK_STATE.myId = 'uid-carlos';
    win.TK_STATE.comments = [newerUnread];
    win.TK_STATE.commentReads = {};
    t.assert(win.tkUnreadBannerHtml(taskB).includes('Ingrid'), 'the banner names the actual commenter, not a generic "something new"');
    win.TK_STATE.comments = [];
    t.eq(win.tkUnreadBannerHtml(taskB), '', 'no banner at all when there is nothing unread');
  }
};
