/* Carlos's real report, 2026-12-25: typing a comment on Rebeca's task
   vanished more than once, "sin yo hacer nada." Root cause: Tasks lives
   embedded directly on the Dashboard (renderDashHub, #tasksAppRoot), but
   renderDashHub() runs constantly for reasons that have nothing to do
   with Tasks at all — the birthday nav arrows, a Labor Model save
   elsewhere, and (the actual culprit here) a background sync pull
   firing the instant ANY remote data changes anywhere in the app. It
   used to rebuild #tasksAppRoot as a brand-new, empty div every time,
   calling tkMount() again and silently destroying whatever was
   mid-typing (or an open avatar/due-date popover) inside Tasks' own
   live subtree — the exact same bug class already fixed once for
   Section Rotation's Section Owners boxes (see
   section-rotation-background-sync-preserves-typing.js), just never
   applied here. Fixed by swapping the existing #tasksAppRoot node back
   in after a rebuild instead of mounting a fresh one, since Tasks
   already keeps itself current on its own (realtime + tkRender()). */
const { loadApp, fakeSession } = require('../_harness');

module.exports = {
  name: "Dashboard: rebuilding the Dashboard (renderDashHub) preserves Tasks' own live subtree — an unsaved comment survives an unrelated background re-render instead of being silently wiped",
  async run(t) {
    const { win } = await loadApp({ seed: fakeSession() });
    win.showPage('dashboard');
    const root = win.document.getElementById('tasksAppRoot');
    t.assert(root, 'tasksAppRoot must exist once the Dashboard is showing');

    // Seed Tasks state directly (no network involved) exactly as if a
    // real load had already finished, with her task visible in the
    // (now always-expanded, no detail panel) row — the same scenario as
    // commenting on Rebeca's task.
    win.TK_STATE.loaded = true; win.TK_STATE.loading = false; win.TK_STATE.error = null;
    win.TK_STATE.myId = 'uid-carlos';
    win.TK_STATE.members = [{ user_id: 'uid-carlos', display_name: 'Carlos', role: 'admin', active: true }];
    win.TK_STATE.membersById = { 'uid-carlos': win.TK_STATE.members[0] };
    win.TK_STATE.items = [{ id: 't1', title: "Rebeca's task", assignee_id: 'uid-carlos', due_date: null, priority: 'normal', created_by: 'uid-carlos', created_at: new win.Date().toISOString(), completed_by: null, completed_at: null, deleted_at: null }];
    win.TK_STATE.steps = []; win.TK_STATE.comments = [];
    // This task has no due date, so it wouldn't show under the real
    // default "Needs attention" chip / "This month" period (nothing to
    // judge urgency from) — widen both so it's visible, since what this
    // test actually cares about is node/typing preservation across an
    // unrelated Dashboard rebuild, not the filter defaults. The comment
    // composer also starts collapsed behind "+ Add a comment" now — mark
    // it revealed, same as if Carlos had actually clicked that first.
    win.TK_STATE.chip = 'all'; win.TK_STATE.period = 'all';
    win.TK_STATE.revealedComment = { t1: true };
    win.tkRender();

    const commentBox = root.querySelector('[id^="tkCommentInput_"]');
    t.assert(commentBox, 'the comment box for the open task must exist');
    commentBox.value = 'Finished the carpet section, still need';
    commentBox._testMarker = 'original-node'; // survives only if the SAME node is reused, not recreated

    // Something completely unrelated changes while Carlos is sitting on
    // the Dashboard, mid-comment — exactly the trigger that used to wipe
    // his typing.
    win.renderDashHub();

    const afterRoot = win.document.getElementById('tasksAppRoot');
    t.eq(afterRoot, root, '#tasksAppRoot itself is the same node Tasks originally mounted into — the live subtree is swapped back in, not discarded');
    const afterCommentBox = afterRoot.querySelector('[id^="tkCommentInput_"]');
    t.assert(afterCommentBox, 'the comment box must still exist after an unrelated Dashboard re-render');
    t.eq(afterCommentBox.value, 'Finished the carpet section, still need', 'typing a comment on a task must survive an unrelated background Dashboard re-render, not get silently wiped');
    t.eq(afterCommentBox._testMarker, 'original-node', 'the exact same DOM node is preserved (not recreated) — focus and cursor position are untouched too, not just the text value');

    // A SECOND unrelated rebuild (birthday nav, another Labor save, the
    // next sync tick...) must behave identically — this isn't a one-shot
    // fix that only survives a single re-render.
    win.renderDashHub();
    const stillRoot = win.document.getElementById('tasksAppRoot');
    const stillCommentBox = stillRoot.querySelector('[id^="tkCommentInput_"]');
    t.eq(stillCommentBox.value, 'Finished the carpet section, still need', 'a second unrelated rebuild still preserves the in-progress comment');

    // Tasks not yet mounted at all (no #tasksAppRoot anywhere, e.g. the
    // very first dashboard render) must still mount normally — the fix
    // only short-circuits remount when a live subtree genuinely already
    // exists to swap back in.
    stillRoot.remove();
    t.eq(win.document.getElementById('tasksAppRoot'), null, 'tasksAppRoot genuinely does not exist yet for this next check');
    let mountCalls = 0;
    const origMount = win.tkMount;
    win.tkMount = function () { mountCalls++; return origMount.apply(this, arguments); };
    win.renderDashHub();
    t.eq(mountCalls, 1, 'tkMount() still runs normally the first time Tasks has nothing already mounted');
  }
};
