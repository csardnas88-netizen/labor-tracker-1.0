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

    // ── tkSortList: High-priority OPEN tasks sort first; a completed
    // task that happens to carry priority:'high' from before it was done
    // must NOT jump ahead of other open tasks (it's leaving the list's
    // "needs attention" ordering the moment it's done). ──
    const a = { id: 'a', priority: 'normal', completed_at: null };
    const b = { id: 'b', priority: 'high', completed_at: null };
    const c = { id: 'c', priority: 'normal', completed_at: null };
    const dOldHighButDone = { id: 'd', priority: 'high', completed_at: '2026-12-20T10:00:00Z' };
    const sorted = win.tkSortList([a, b, c, dOldHighButDone]);
    t.eq(sorted[0].id, 'b', 'the open High task sorts first');
    t.eq(sorted.map(x => x.id).includes('d'), true, 'the completed task is still present');
    t.assert(sorted[0].id === 'b' && sorted.findIndex(x => x.id === 'd') > 0, "a completed task's old 'high' priority doesn't bump it to the front");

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

    // tkUpsertStep/tkUpsertComment: realtime pushes upsert by id, and a
    // comment (append-only — task_comments carries no UPDATE/DELETE RLS
    // policy) is never overwritten once it exists locally.
    win.tkUpsertStep({ id: 's1', task_id: 'taskA', title: 'First', created_at: '2026-12-20T10:00:00Z', completed_at: '2026-12-23T10:00:00Z' });
    t.eq(win.TK_STATE.steps.find(s => s.id === 's1').completed_at, '2026-12-23T10:00:00Z', 'tkUpsertStep updates an existing step in place by id');
    win.tkUpsertStep({ id: 's4', task_id: 'taskA', title: 'Brand new', created_at: '2026-12-24T10:00:00Z', completed_at: null });
    t.eq(win.tkStepsForTask('taskA').length, 3, 'tkUpsertStep adds a step that was not already in state');
    const commentCountBefore = win.TK_STATE.comments.length;
    win.tkUpsertComment({ id: 'c1', task_id: 'taskA', author_id: 'uid-1', body: 'edited?', created_at: '2026-12-22T10:00:00Z' });
    t.eq(win.TK_STATE.comments.length, commentCountBefore, "tkUpsertComment is a no-op for a comment id that already exists — comments can't be edited");
    t.eq(win.TK_STATE.comments.find(c => c.id === 'c1').body, 'Later note', 'an existing comment keeps its original body — tkUpsertComment never overwrites it');
  }
};
