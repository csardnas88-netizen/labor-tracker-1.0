/* Carlos's real report, 2026-12-08: he marked Yanira's Schedule Draft
   cell a plain '1' (meaning: working, intending the MORNING shift this
   time), but she never showed up on the Daily Lineup as an AM Floor
   supervisor. Root cause: S.sup_pm (read off the Section Assignment
   file's standalone "PM" row — she isn't one of the five rotating
   floor-band owners in S.sup) treated '1' exactly the same as 'PM', so
   she stayed on the PM list regardless of which one her cell actually
   said — and even if that check had let her go, P.sup only ever walks
   S.sup's five band rows, which never include her name at all, so there
   was no path into the AM list either way. Fixed: 'PM' means her usual
   PM shift; a bare '1' now lands her in P.sup instead. */
const { loadApp, fakeSession } = require('../_harness');

const SERIAL = (y, m, d) => Date.UTC(y, m, d) / 86400000 + 25569;
function sheet(spec, width = 9) {
  const maxR = Math.max(...Object.keys(spec).map(Number));
  const rows = [];
  for (let r = 1; r <= maxR; r++) {
    const row = new Array(width).fill('');
    (spec[r] || []).forEach(([c, v]) => { row[c - 1] = v; });
    rows.push(row);
  }
  return { _rows: rows };
}

function scheduleWb(yaniraVal) {
  const dates = [];
  for (let i = 0; i < 7; i++) dates.push([i + 2, SERIAL(2026, 7, 8 + i)]);
  const F = 8;
  return {
    SheetNames: ['08.08-08.14'],
    Sheets: {
      '08.08-08.14': sheet({
        1: dates,
        2: [[2, 'Saturday'], [3, 'Sunday'], [4, 'Monday'], [5, 'Tuesday'], [6, 'Wednesday'], [7, 'Thursday'], [8, 'Friday']],
        7: [[1, 'OCC'], [F, '190']],
        8: [[1, 'Departures'], [F, '130']],
        10: [[1, 'Laundry']],
        12: [[1, 'Susan'], [F, 'OFF']],
        13: [[1, 'Jorge Gonzalez'], [F, '1']],
        26: [[1, 'Total  Linen Att']],
        28: [[1, 'Managers']],
        29: [[1, 'Carlos'], [F, '1']],
        30: [[1, 'Manny'], [F, '1']],
        31: [[1, 'Ingrid'], [F, 'PM']],
        34: [[1, 'Departures']],
        36: [[1, 'Rolando'], [F, '1']],
        37: [[1, 'Jose B'], [F, '1']],
        38: [[1, 'Rubidia G'], [F, 'R-OFF']],
        39: [[1, 'Maria T'], [F, 'R-OFF']],
        40: [[1, 'Susan A'], [F, '1']],
        41: [[1, 'Yanira'], [F, yaniraVal]],
        42: [[1, 'Missing Supervisor']],
        50: [[1, 'AM lobby']],
        51: [[1, 'Marroquin'], [F, 'OFF']],
        52: [[1, 'Sarahi'], [F, '1']],
        55: [[1, 'Vanesa'], [F, '1']],
        58: [[1, 'Total  Lobby Att']],
        60: [[1, 'PM Turndown /GRA']],
        61: [[1, 'OCC'], [F, '133']],
        64: [[1, 'Guadalupe'], [F, '1']],
        65: [[1, 'Andrea'], [F, '1']],
        66: [[1, 'Lorena'], [F, '1']],
        67: [[1, 'Aura'], [F, 'OFF']],
        68: [[1, 'Paty'], [F, 'OFF']],
        69: [[1, 'Veronica'], [F, 'OFF']],
        70: [[1, 'Jazmin'], [F, 'OFF']],
        71: [[1, 'Yesenia'], [F, 'HOUSEMAN']],
        73: [[1, 'Total  TD attd']],
        80: [[1, 'Overnight']],
        81: [[1, 'Katherine'], [F, '']],
        82: [[1, 'Melvin'], [F, '1']],
        83: [[1, 'Luis'], [F, '1']],
        84: [[1, 'Total  ON Attd']],
        86: [[1, 'AM ROOM ATTENDANT']],
        91: [[1, 'Departures'], [F, '130']],
        92: [[1, 'Claudia Villanueva'], [F, '1']],
        93: [[1, 'Evangelina Frias'], [F, '1']],
        94: [[1, 'Thelma Raymundo'], [F, '1']],
        95: [[1, 'Karla Varela'], [F, '1']],
        96: [[1, 'Aletis Tzunun'], [F, 'OFF']],
        97: [[1, 'Maria Noriega'], [F, 'OFF']],
        98: [[1, 'Sandra'], [F, 'OFF']],
        99: [[1, 'Jazmy'], [F, 'OFF']],
        100: [[1, 'Abigail Rosa'], [F, 'OFF']],
        101: [[1, 'Maria Aguilar'], [F, 'OFF']],
        102: [[1, 'Sandra S'], [F, 'LOBBY']],
        103: [[1, 'Ada'], [F, '1']],
        104: [[1, 'Mayra'], [F, '1']],
        105: [[1, 'Debora'], [F, '1']],
        117: [[1, 'Total Room Att']],
        122: [[1, 'Houseman']],
        123: [[1, 'Supervisor'], [F, '3']],
        124: [[1, 'Mauricia'], [F, '1']],
        125: [[1, 'David'], [F, '1']],
        126: [[1, 'Vanessa'], [F, 'OFF']],
        127: [[1, 'Elmer Galindo'], [F, 'OFF']],
        128: [[1, 'Diana'], [F, '1']],
        132: [[1, 'Total HP']]
      })
    }
  };
}

function sectionsWb() {
  return {
    SheetNames: ['GRA', 'HM & Supervisor'],
    Sheets: {
      GRA: sheet({
        5: [[2, 'Floor'], [4, 'Name']],
        7: [[2, '3rd'], [4, 'Aletis']],
        8: [[2, '4th'], [4, 'Maria'], [8, 'Gabriela']],
        9: [[2, '5th'], [4, 'Karla Varela'], [8, 'Ada']],
        10: [[2, '6th'], [4, 'Sandra'], [8, 'Mayra']],
        11: [[2, '7th'], [4, 'Debora']],
        12: [[2, '8th'], [4, 'Evangelina']],
        14: [[2, '10th'], [4, 'Jazmy']],
        15: [[2, '11th'], [4, 'Claudia']],
        16: [[2, '12th'], [4, 'Thelma']],
        25: [[2, '21st'], [4, 'Abby']],
        26: [[2, '22nd'], [4, 'Maria Aguilar']]
      }, 10),
      'HM & Supervisor': sheet({
        7: [[1, '2nd - 5th'], [2, 'Mauricia'], [5, '2nd - 5th'], [6, 'Rubidia']],
        8: [[1, '6th - 9th'], [2, 'Vane'], [5, '6th - 9th'], [6, 'Jose']],
        9: [[1, '10th - 13th'], [2, 'Elmer'], [5, '10th - 13th'], [6, 'Susan']],
        10: [[1, '14th - 17th'], [2, 'David'], [5, '14h - 17th'], [6, 'Maria']],
        11: [[1, '18th - 22nd'], [2, 'Jorge'], [5, '18th - 22nd'], [6, 'Rolando']],
        13: [[1, 'Floater'], [2, 'Diana']],
        16: [[1, 'PM'], [2, 'Yesenia']],
        17: [[1, 'ON'], [6, 'Yanira']],
        22: [[1, 'Lobby AM'], [2, 'Maria M'], [5, 'Turn Down 2-5'], [6, 'Aura']],
        23: [[1, 'Lobby PM'], [2, 'Sarahy'], [5, 'Turn Down 6-10'], [6, 'Paty']],
        24: [[1, 'Lobby AM Floater'], [2, 'Gabriela'], [5, 'Turn Down 10-14'], [6, 'Guadalupe']],
        26: [[1, 'Lobby PM'], [2, 'Vanesa'], [5, 'Turn Down 18-22'], [6, 'Jazmin']],
        28: [[5, 'Floater'], [6, 'Andrea']],
        29: [[5, 'Floater 2'], [6, 'Lorena']]
      }, 8)
    }
  };
}

module.exports = {
  name: "Yanira (the Section file's standalone PM-supervisor row) moves to the Daily Lineup's AM Floor supervisor list when her Schedule Draft cell says plain '1', not just when it says 'PM'",
  async run(t) {
    const { win } = await loadApp({ seed: Object.assign(fakeSession(), { hk_rooms_migrated_v2: '1' }) });
    win.XLSX.utils.sheet_to_json = (ws) => ws._rows;

    const S = win.dlParseSections(sectionsWb());
    win.dlSaveSections(S);

    win.dlSaveSchedule(win.dlParseSchedule(scheduleWb('PM'), new Date(2026, 7, 13)));
    const Ppm = win.dlBuildPlan('2026-08-14');
    t.eq(Ppm.sup_pm.join(','), 'Yanira', "marked 'PM' (her usual case), she's on the PM list");
    t.assert(Ppm.sup.indexOf('Yanira') === -1, "and not also duplicated onto the AM list");

    win.dlSaveSchedule(win.dlParseSchedule(scheduleWb('1'), new Date(2026, 7, 13)));
    const P1 = win.dlBuildPlan('2026-08-14');
    t.eq(P1.sup_pm.length, 0, "marked a plain '1', she's no longer on the PM list");
    t.assert(P1.sup.indexOf('Yanira') !== -1, "and now shows up on the AM Floor supervisor list instead");
    t.eq(P1.sup[P1.sup.length - 1], 'Yanira', 'appended after the rotation-sorted band owners, same as a floater — she holds no band of her own');

    // Any other value (OFF, blank, R-OFF) still drops her from both lists.
    win.dlSaveSchedule(win.dlParseSchedule(scheduleWb('OFF'), new Date(2026, 7, 13)));
    const Poff = win.dlBuildPlan('2026-08-14');
    t.eq(Poff.sup_pm.length, 0, "marked OFF, she's not on the PM list");
    t.assert(Poff.sup.indexOf('Yanira') === -1, "nor the AM list");
  }
};
