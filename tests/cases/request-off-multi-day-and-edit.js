/* Carlos's real asks, 2026-12-17, about Request Off:
   1) The tap-calendar's old Vacation-only "tap the first day, tap the
      last day, the whole range fills in" shortcut silently discarded
      the picked set the moment a THIRD day was tapped (it always
      started a brand-new 2-point range) — read as "it only lets me
      pick two." Asked directly, he chose making every type behave like
      R-OFF/Flex already did: each tap just toggles that one day, never
      resetting anything.
   2) Logging a second request (often a different type) for the SAME
      employee right after the first used to force re-searching her
      name from scratch, because saving cleared the employee selection
      along with the picked days. The employee now survives a save;
      only the picked days reset.
   3) HK Week's entries were read-only — spotting a wrong type logged
      (his real example: Olga A as R-OFF instead of Vacation) meant no
      way to fix it from that screen. Tapping an entry there now opens
      an edit dialog that can change its type, rewriting the Schedule
      cells the old type had written (without disturbing anything a
      manager already hand-edited past what this request itself wrote). */
const { loadApp, fakeSession } = require('../_harness');

function emptyDay(name) {
  return { laundry: [], mgr: [], sup: [], lobby: [], td: [], pmhm: [], night: [], gra: name ? [[name, '1']] : [], hp: [] };
}

module.exports = {
  name: "Request Off: every type toggles days individually (no 2-tap reset), the employee stays picked across saves, and HK Week entries are editable in place",
  async run(t) {
    const { win } = await loadApp({ seed: fakeSession() });

    // ── Item 1: tap-toggle, every type, no reset on a 3rd+ tap ──
    win.rnSelectedType = 'vac';
    win.rnPickedDates = [];
    const fiveDays = ['2026-12-26', '2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30'];
    fiveDays.forEach((ds) => win.rnCalTap(ds));
    t.eq(win.rnPickedDates.slice().sort().join(','), fiveDays.join(','), 'tapping 5 days under Vacation picks all 5, nothing reset partway through');
    win.rnCalTap('2026-12-31');
    t.eq(win.rnPickedDates.length, 6, "a 6th tap on a new day ADDS to the set, doesn't start a fresh 2-point range");
    win.rnCalTap('2026-12-31');
    t.eq(win.rnPickedDates.length, 5, 'tapping an already-picked day again toggles it back off (same as R-OFF/Flex always did)');

    // ── Item 2 + 3 setup: a real built week for Claudia ──
    const dates = fiveDays;
    const SCH = { days: {}, count: dates.length, hiddenPeople: {}, savedAt: new Date().toISOString() };
    dates.forEach((ds) => { SCH.days[ds] = emptyDay('Claudia Villanueva'); });
    win.dlSaveSchedule(SCH);

    win.rnSelName = 'Claudia Villanueva';
    win.rnSelCrewKey = 'gra';
    win.rnSelCrewLabel = 'AM Room Attendant';
    win.rnSelectedType = 'vac';
    win.rnPickedDates = dates.slice();
    win.rnAddRequest();

    // ── Item 2: employee selection survives the save ──
    t.eq(win.rnSelName, 'Claudia Villanueva', "the employee stays selected after Save — Carlos's real friction was re-typing her name for a second request");
    t.eq(win.rnSelCrewKey, 'gra', 'and her crew too');
    t.eq(win.rnPickedDates.length, 0, 'only the picked DAYS reset, so the next request starts from a blank calendar');

    const afterFirstSave = win.dlLoadSchedule();
    t.eq(dates.map((ds) => afterFirstSave.days[ds].gra[0][1]).join(','), 'VAC,VAC,VAC,VAC,VAC', 'all 5 Vacation days wrote through to the Schedule');

    const list1 = win.loadReqNotebook();
    t.eq(list1.length, 1, 'one notebook entry logged');
    t.eq(list1[0].type, 'vac');

    // ── Item 3: edit that entry's type from HK Week, Olga-A-style ──
    const entryId = list1[0].id;
    win.rnOpenEditEntry(entryId);
    t.assert(win.document.getElementById('rnEditModal'), 'tapping the entry opens the edit dialog');
    win.rnEditEntrySetType('roff');
    win.rnSaveEditEntry();

    const list2 = win.loadReqNotebook();
    t.eq(list2.length, 1, 'still the same one entry — editing in place, not creating a duplicate');
    t.eq(list2[0].type, 'roff', "the entry's type actually changed");
    t.eq(list2[0].id, entryId, 'same id — capturedBy/capturedAt history is preserved, not a fresh entry');

    const afterEdit = win.dlLoadSchedule();
    t.eq(dates.map((ds) => afterEdit.days[ds].gra[0][1]).join(','), 'R-OFF,R-OFF,R-OFF,R-OFF,R-OFF',
      'the Schedule cells themselves flip from VAC to R-OFF — this is a real type change, not just a label in the notebook');
    t.assert(!win.document.getElementById('rnEditModal'), 'the dialog closes after saving');

    // Picking the SAME type again (no-op) must not re-run the clear/write
    // cycle or disturb anything.
    win.rnOpenEditEntry(entryId);
    win.rnEditEntrySetType('roff');
    win.rnSaveEditEntry();
    const list3 = win.loadReqNotebook();
    t.eq(list3[0].type, 'roff', 'choosing the same type again is a harmless no-op');
  }
};
