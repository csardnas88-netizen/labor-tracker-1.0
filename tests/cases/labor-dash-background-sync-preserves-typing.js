/* Carlos's real report, 2026-12-25: a Weekly Pace day-card's "Note"
   textarea (and anything else being typed on the Labor page) getting
   wiped mid-typing, or the page jumping/scrolling, "sin yo borrarlo, sin
   yo hacer nada." Root cause: the background sync-pull handler
   re-renders whichever page is open the instant ANY remote data changes
   anywhere in the app — even something completely unrelated (a
   call-off, a training mark) — and renderLaborDash() used to run
   unconditionally whenever currentPage==='labor', wiping any
   not-yet-saved text on the page. renderDashDayAnalysis (which builds
   the Weekly Pace section) already restores window.scrollY across this
   same re-render, which stops the page from visibly jumping, but does
   nothing for an open note that hasn't been saved yet — that text was
   still silently discarded. This is the exact same bug class already
   fixed once for Section Rotation's Section Owners boxes (see
   section-rotation-background-sync-preserves-typing.js); this applies
   the identical fix (skip the re-render while focus is inside the
   page) to the 'labor' branch, which had never gotten it. */
const { loadApp, fakeSession } = require('../_harness');

module.exports = {
  name: "Labor: a background sync pull does not rebuild the Labor page while focus is inside it (so an open, unsaved Weekly Pace note survives), but catches up once focus moves away",
  async run(t) {
    const { win } = await loadApp({ seed: fakeSession() });
    win.showPage('labor');

    let renderCalls = 0;
    const origRender = win.renderLaborDash;
    win.renderLaborDash = function () { renderCalls++; return origRender.apply(this, arguments); };

    // A real, always-present focusable element inside the Labor page —
    // stands in for an open Weekly Pace note textarea without needing to
    // wire up real month/room data just to get one to render.
    const uploadBtn = win.document.querySelector('#page-labor .btn-gold');
    t.assert(uploadBtn, 'the Upload PDF button inside the Labor page is found');
    uploadBtn.focus();
    t.eq(win.document.activeElement, uploadBtn, 'the button is actually focused, standing in for "Carlos is mid-typing here"');

    // Something totally unrelated changes remotely (a call-off) — enough
    // to flip `updated` true and trigger the page re-render path, with no
    // real network involved. Same mechanism as the Section Owners fix.
    win._supaGetAllWithRetry = (cb) => cb(null, { calloff_1: { id: 1, empId: 'X', empName: 'Someone', pos: 'Room Attendant', date: '2026-01-01', reason: 'x' } });
    win._syncFromSheetsPull();
    await new Promise((r) => setTimeout(r, 30));

    t.eq(renderCalls, 0, "renderLaborDash is skipped entirely while focus is still inside the Labor page — this is exactly what used to wipe an open Weekly Pace note mid-typing");

    // Move focus away (Carlos clicks elsewhere, or saves) — the NEXT
    // background pull is now free to catch the page up normally.
    uploadBtn.blur();
    win._syncFromSheetsPull();
    await new Promise((r) => setTimeout(r, 30));

    t.eq(renderCalls, 1, 'once focus moves away, the very next sync event re-renders the Labor page normally');
  }
};
