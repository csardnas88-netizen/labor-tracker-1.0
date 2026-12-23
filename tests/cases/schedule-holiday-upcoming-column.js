/* Carlos's real reports, Holiday Rotation:
   2026-12-17: Christmas Day was already in the week he'd just built,
   with real people marked off on it, but the grid only ever counts a
   holiday once it's actually happened, so it showed nothing for it.
   First fix was a separate text summary box reading straight off the
   current Schedule Draft.
   2026-12-23, after that shipped: he didn't recognize it as "the
   answer" because it didn't look like the rest of the panel — he
   wanted the upcoming holiday to show as one more column in the SAME
   grid, same blue/outline/dashed cells as every other holiday, not a
   separate block. Replaced with exactly that: the upcoming date joins
   `displayOccurrences` (rendering only) but is excluded from
   `occurrences` (the "Had / N" denominator and the worst/suggested
   markers) since a day that hasn't happened yet isn't a real tenure
   data point. Marked with a gold ring + a clock icon on its header so
   it still reads as "preview, not confirmed". */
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

function emptyDay() {
  return { laundry: [], mgr: [], sup: [], lobby: [], td: [], pmhm: [], night: [], gra: [], hp: [] };
}

module.exports = {
  name: "Holiday Rotation: the NEXT holiday (not yet happened) shows as a real extra column in the same grid, gold-ringed as a preview, excluded from the Had/N history count",
  async run(t) {
    const { win } = await loadApp({ seed: fakeSession() });
    pinClock(win, '2026-12-23T12:00:00'); // "today" — Christmas (Dec 25) is 2 days out, still hasn't happened

    const ds = '2026-12-25';
    const SCH = { days: {}, count: 1, hiddenPeople: {}, savedAt: new Date().toISOString() };
    SCH.days[ds] = emptyDay();
    SCH.days[ds].gra = [['Ada', 'OFF'], ['Mayra', '1']];
    SCH.days[ds].sup = [['Rolando', 'VAC']];
    win.dlSaveSchedule(SCH);
    win.schedHolidayRotationYears = 1; // this year's own 6 already-happened holidays

    const html = win._buildHolidayRotationHTML(win.dlLoadSchedule());

    // (The intro sentence above always names the next holiday by itself,
    // e.g. "due for Christmas Day" — so check for the column's own
    // abbreviated header immediately followed by the clock icon, not a
    // bare "Christmas" match, which the intro alone would also satisfy.)
    t.assert(/Christmas[^<]*&#9203;/.test(html), "Christmas's own column header shows up, marked with the clock icon");
    // The legend itself always carries one gold-ring swatch of its own —
    // real cells pushing the count past 1 is the actual signal that at
    // least one upcoming-column cell rendered the ring too.
    const ringCount = (html.match(/box-shadow:0 0 0 1\.5px var\(--gold\)/g) || []).length;
    t.assert(ringCount > 1, 'at least one real cell (beyond the legend swatch) carries the gold preview ring');

    t.assert(html.indexOf('Ada') !== -1, "Ada (off on Christmas, no OTHER holiday history at all) still shows up in the AM Room Attendant roster");
    t.assert(html.indexOf('Rolando') !== -1, "Rolando (VAC on Christmas, no other holiday history) shows up in Supervisors too");

    // Ada's own row count must stay 0/6 — her ONLY "off" day on record is
    // the upcoming (unconfirmed) Christmas, which must not count toward
    // her real history any more than it counts toward the header total.
    const adaRow = html.slice(html.indexOf('>Ada<'));
    const adaCount = adaRow.match(/>(\d+) <span[^>]*>\/ 6<\/span>/);
    t.assert(!!adaCount, "Ada's own per-row count is findable");
    t.eq(adaCount[1], '0', "Ada's row shows 0/6 — the upcoming Christmas off-mark doesn't inflate her real count either");

    const hadMatch = html.match(/Had \/ (\d+)/);
    t.assert(!!hadMatch, 'the "Had / N" denominator is present');
    t.eq(hadMatch[1], '6', "the denominator counts only this year's 6 ALREADY-HAPPENED holidays — Christmas doesn't inflate it to 7");

    // ── Real history exists (so the crew's roster is non-empty either
    // way) but Dec 25 ITSELF was never loaded — the column must still
    // stay hidden. This is the case an "upcomingShown only checks
    // nextHoliday exists" mutant would get wrong, since the other crew
    // check above (an entirely empty schedule) can't tell that bug
    // apart from the roster simply being empty for an unrelated reason. ──
    const SCHHistOnly = { days: {}, count: 1 };
    SCHHistOnly.days['2026-01-01'] = emptyDay(); // New Year's Day 2026, already happened
    SCHHistOnly.days['2026-01-01'].gra = [['Ada', 'OFF']];
    t.assert(!/Christmas[^<]*&#9203;/.test(win._buildHolidayRotationHTML(SCHHistOnly)),
      "Ada has real holiday history (so her crew's roster isn't empty), but Dec 25 itself was never loaded — still no Christmas column");

    // ── No week loaded for that date at all: no crash, no phantom column.
    // (The static legend ALWAYS carries one clock icon of its own — "a
    // bare icon is present" isn't the right check; a holiday name
    // immediately followed by the icon, the actual column header shape,
    // is.) ──
    const htmlNoWeek = win._buildHolidayRotationHTML({ days: {} });
    t.assert(!/Christmas[^<]*&#9203;/.test(htmlNoWeek), "without that week loaded, there's nothing to preview — no upcoming column appears");

    // ── Week loaded, but everyone on it is WORKING that day, nobody off:
    // the column still shows (same as any confirmed holiday would, even
    // a year nobody got it off) — it's driven by the week being loaded,
    // not by anyone being off. ──
    const SCH2 = { days: {}, count: 1 };
    SCH2.days[ds] = emptyDay();
    SCH2.days[ds].gra = [['Ada', '1']]; // working, not off
    const htmlNobodyOff = win._buildHolidayRotationHTML(SCH2);
    t.assert(/Christmas[^<]*&#9203;/.test(htmlNobodyOff), 'the column appears regardless of who is off — same as every other holiday column');
    t.assert(htmlNobodyOff.indexOf('Ada') !== -1, 'and Ada (working that day, on no other holiday history) still joins the roster through it');
  }
};
