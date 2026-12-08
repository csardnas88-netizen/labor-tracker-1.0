/* Carlos's real asks, 2026-12-08, about the Daily Lineup's exported
   Excel:
   1) The three "Floater 1/2/3" labels (F45:F47 in the template) should
      instead all say "Studio Tower" — the building these floaters
      actually cover — with a distinctive fill so they stand out.
   2) Only 3 physical cells exist for floater names (I45:I47) — a 4th
      floater (his real case: Marixa) was silently dropped from the
      exported file entirely. A genuine 4th row would mean shifting
      every row below it in the template (and every hardcoded cell
      reference below it in this file) — real risk to a file that has
      been corrupted once before by a less careful rewrite (7.17.0
      changelog). Until that's worth doing, the overflow folds into the
      LAST cell instead, comma-joined, so nobody is silently dropped.

   dlExportExcel's own zip/XML plumbing isn't covered by this harness
   (it needs a real JSZip + the real binary template, verified by hand
   against the actual lineup-template.xlsx — see the 7.145.0 changelog),
   but the pure logic it leans on — dlFloaterCellValues' overflow fold,
   and dlFindCell/dlSetCell/dlSetCellStyle/dlAddCellXf's DOM patching —
   is plain JS/DOM and is pinned here. */
const { loadApp } = require('../_harness');

module.exports = {
  name: "Daily Lineup Excel export: floater overflow folds into the last cell instead of being dropped, and the style-patching helpers clone/append without touching existing styles",
  async run(t) {
    const { win } = await loadApp({ seed: {} });

    // ── Overflow folding ──
    t.eq(win.dlFloaterCellValues(['A', 'B'], 3).join('|'), 'A|B', 'fewer floaters than cells: nothing to fold, passed through as-is');
    t.eq(win.dlFloaterCellValues(['A', 'B', 'C'], 3).join('|'), 'A|B|C', 'exactly as many floaters as cells: still one each');
    t.eq(win.dlFloaterCellValues(['A', 'B', 'C', 'D'], 3).join('|'), 'A|B|C, D',
      "Carlos's real case: a 4th floater (D) is folded into the last cell with the 3rd, comma-joined, instead of vanishing");
    t.eq(win.dlFloaterCellValues(['A', 'B', 'C', 'D', 'E'], 3).join('|'), 'A|B|C, D, E', 'a 5th folds in too, same cell');

    // ── dlFindCell / dlSetCell / dlSetCellStyle on a tiny synthetic sheet ──
    const XML = '<?xml version="1.0" encoding="UTF-8"?>'
      + '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
      + '<sheetData><row r="45"><c r="F45" s="189" t="s"><v>82</v></c></row></sheetData>'
      + '</worksheet>';
    const doc = new win.DOMParser().parseFromString(XML, 'application/xml');
    win.dlSetCell(doc, 'F45', 'Studio Tower', false);
    const f45 = win.dlFindCell(doc, 'F45');
    t.eq(f45.getAttribute('t'), 'inlineStr', 'dlSetCell switches the cell to an inline string');
    t.eq(f45.textContent, 'Studio Tower', 'and carries the new text');
    t.eq(f45.getAttribute('s'), '189', "dlSetCell alone doesn't touch the existing style");

    win.dlSetCellStyle(doc, 'F45', '379');
    t.eq(win.dlFindCell(doc, 'F45').getAttribute('s'), '379', 'dlSetCellStyle repoints the cell to a new style index');
    t.eq(win.dlFindCell(doc, 'F45').textContent, 'Studio Tower', 'without disturbing the text dlSetCell just wrote');

    // A cell that doesn't exist yet is created (and findable afterward),
    // same as dlSetCell already relies on for brand-new cells.
    const g46 = win.dlFindCell(doc, 'G46');
    t.assert(g46, 'dlFindCell creates a missing cell rather than returning nothing');
    t.eq(g46.getAttribute('r'), 'G46');

    // ── dlAddCellXf: additive clone, existing style left alone ──
    const STYLES_XML = '<?xml version="1.0" encoding="UTF-8"?>'
      + '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
      + '<cellXfs count="2">'
      + '<xf numFmtId="0" fontId="1" fillId="0" borderId="0"/>'
      + '<xf numFmtId="0" fontId="2" fillId="12" borderId="8" applyFill="1"><alignment horizontal="center"/></xf>'
      + '</cellXfs>'
      + '</styleSheet>';
    const stylesDoc = new win.DOMParser().parseFromString(STYLES_XML, 'application/xml');
    const newIdx = win.dlAddCellXf(stylesDoc, 1, 3);
    t.eq(newIdx, 2, 'the new style lands at the next free index (count was 2, so index 2)');
    const xfs = stylesDoc.getElementsByTagNameNS(win.DL_XNS, 'cellXfs')[0];
    t.eq(xfs.getAttribute('count'), '3', 'cellXfs count is bumped to match');
    const nodes = xfs.getElementsByTagNameNS(win.DL_XNS, 'xf');
    t.eq(nodes.length, 3, 'three xf entries now exist');
    t.eq(nodes[2].getAttribute('fillId'), '3', 'the new one carries the requested fill');
    t.eq(nodes[2].getAttribute('borderId'), '8', "cloned from index 1, so it keeps that style's border");
    t.eq(nodes[1].getAttribute('fillId'), '12', 'the ORIGINAL style at index 1 is completely untouched — this is a clone, not an edit');

    // ── dlAddCellXf with a fontIdOverride repoints the clone's font too ──
    const newIdxWithFont = win.dlAddCellXf(stylesDoc, 1, 3, 7);
    t.eq(nodes.length, 4, 'a second call appends a fourth xf');
    t.eq(stylesDoc.getElementsByTagNameNS(win.DL_XNS, 'xf')[newIdxWithFont].getAttribute('fontId'), '7',
      'passing a fontIdOverride repoints the clone at that font instead of the one it was cloned from');

    // ── dlAddFont: additive clone, smaller size, everything else kept ──
    // Carlos's real report, 2026-12-08, right after "Studio Tower" shipped:
    // the label's 18pt font (sized for the 9-character "Floater 1" it used
    // to hold) ran past the column's edge for the 12-character "Studio
    // Tower" text.
    const FONTS_XML = '<?xml version="1.0" encoding="UTF-8"?>'
      + '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
      + '<fonts count="1"><font><b/><i/><sz val="18"/><color theme="1"/><name val="Calibri"/></font></fonts>'
      + '</styleSheet>';
    const fontsDoc = new win.DOMParser().parseFromString(FONTS_XML, 'application/xml');
    const newFontIdx = win.dlAddFont(fontsDoc, 0, 12);
    t.eq(newFontIdx, 1, 'the new font lands at the next free index');
    const fontsEl = fontsDoc.getElementsByTagNameNS(win.DL_XNS, 'fonts')[0];
    t.eq(fontsEl.getAttribute('count'), '2', 'fonts count is bumped to match');
    const fontNodes = fontsEl.getElementsByTagNameNS(win.DL_XNS, 'font');
    t.eq(fontNodes[1].getElementsByTagNameNS(win.DL_XNS, 'sz')[0].getAttribute('val'), '12', 'the new font carries the smaller size');
    t.assert(fontNodes[1].getElementsByTagNameNS(win.DL_XNS, 'b').length === 1, 'bold is kept from the original font');
    t.assert(fontNodes[1].getElementsByTagNameNS(win.DL_XNS, 'i').length === 1, 'italic is kept too');
    t.eq(fontNodes[0].getElementsByTagNameNS(win.DL_XNS, 'sz')[0].getAttribute('val'), '18', 'the ORIGINAL font is untouched — this is a clone, not an edit');
  }
};
