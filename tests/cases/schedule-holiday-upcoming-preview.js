/* Carlos's real ask, 2026-12-17: Christmas Day was already in the week
   he'd just built, with real people marked off on it, but Holiday
   Rotation's own grid only ever counts a holiday once it's actually
   happened (see schedule-holiday-rotation.js's own "excludes a
   not-yet-happened holiday" test) — so it showed nothing for Christmas
   yet. _schedHolidayUpcomingHtml reads the CURRENT Schedule Draft
   directly for the single upcoming date, independent of the historical
   occurrences list, so a preview can show before the day itself
   arrives. */
const { loadApp, fakeSession } = require('../_harness');

function emptyDay() {
  return { laundry: [], mgr: [], sup: [], lobby: [], td: [], pmhm: [], night: [], gra: [], hp: [] };
}

module.exports = {
  name: "Holiday Rotation previews who's already scheduled off for the NEXT holiday, straight from the Schedule Draft, even before that day happens",
  async run(t) {
    const { win } = await loadApp({ seed: fakeSession() });

    const ds = '2026-12-25';
    const SCH = { days: {}, count: 1, hiddenPeople: {}, savedAt: new Date().toISOString() };
    SCH.days[ds] = emptyDay();
    SCH.days[ds].gra = [['Ada', 'OFF'], ['Mayra', '1']];
    SCH.days[ds].sup = [['Rolando', 'VAC']];
    win.dlSaveSchedule(SCH);

    const nextHoliday = { key: 'christmas', label: 'Christmas Day', date: new Date(2026, 11, 25), ds: ds };
    const html = win._schedHolidayUpcomingHtml(win.dlLoadSchedule(), nextHoliday);
    t.assert(html.indexOf('Ada') !== -1, 'Ada (marked OFF that day) shows in the preview');
    t.assert(html.indexOf('Rolando') !== -1, 'Rolando (marked VAC that day) shows too — any off-type counts, not just OFF');
    t.assert(html.indexOf('Mayra') === -1, "Mayra (marked '1', actually working) is correctly left out");
    t.assert(html.indexOf('Christmas Day') !== -1 && html.indexOf('already scheduled off') !== -1, 'clearly labeled so it reads as a preview, not confirmed history');

    t.eq(win._schedHolidayUpcomingHtml({ days: {} }, nextHoliday), '', "no preview at all when that week isn't built yet — nothing to show");

    const SCH2 = { days: {}, count: 1 };
    SCH2.days[ds] = emptyDay();
    SCH2.days[ds].gra = [['Ada', '1']];
    t.eq(win._schedHolidayUpcomingHtml(SCH2, nextHoliday), '', 'and no empty box when the week IS built but nobody is off that day');

    t.eq(win._schedHolidayUpcomingHtml(win.dlLoadSchedule(), null), '', 'no next holiday at all (e.g. SCHED_HOLIDAYS somehow empty) is handled without throwing');
  }
};
