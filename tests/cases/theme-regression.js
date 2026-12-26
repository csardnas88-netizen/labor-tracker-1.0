/* Carlos's light/neutral redesign (2026-12-26, approved via an interactive
   mockup) is landing in phases. This test locks in two guarantees that
   must hold across every phase, so a later change can't silently regress
   an earlier one:

   1. No emoji/astral-plane glyphs survive in the page-title chrome that's
      already been converted to the new line-icon sprite — extended as
      each later phase converts more surfaces (toasts, badges, nav).
   2. (Added once Phase 8 actually flips the color tokens) the app is no
      longer on the old hardcoded dark background.

   Slice 1 (this commit, Phase 2): page titles only. */
const { loadApp, fakeSession } = require('../_harness');

// Matches emoji/pictograph ranges actually used in this file's markup
// (U+2600-27BF misc symbols/dingbats, U+2300-23FF misc technical incl. the
// hourglass, U+2B00-2BFF arrows/stars, U+1F000-1FFFF supplementary
// pictographs, plus the FE0F variation selector tacked onto some of them).
const EMOJI_RE = /[\u{2300}-\u{23FF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{1F000}-\u{1FFFF}\u{FE0F}]/u;

module.exports = {
  name: "Theme redesign: page titles carry no emoji once converted to the line-icon sprite (Phase 2 slice)",
  async run(t) {
    const { win } = await loadApp({ seed: fakeSession() });

    const pages = ['breaks', 'overtime', 'position', 'roster', 'recap', 'occupancy', 'schedule',
      'reqnotebook', 'dailylineup', 'sectionrotation', 'dnds', 'latedep', 'projects',
      'trainhours', 'training', 'calloffs', 'settings'];

    pages.forEach((p) => {
      win.showPage(p);
      const el = win.document.querySelector('#page-' + p + ' .page-title');
      t.assert(el, 'page-title element exists for page "' + p + '"');
      const text = el.textContent;
      t.assert(!EMOJI_RE.test(text), 'page "' + p + '" title still carries an emoji glyph after the icon-sprite conversion: ' + JSON.stringify(text));
      // The icon itself must actually be present (an <svg class="icon-pt"> with
      // a <use> ref) — this guards against the converted title silently
      // losing its icon altogether rather than just losing the emoji.
      const svg = el.querySelector('svg.icon-pt use');
      t.assert(svg, 'page "' + p + '" title lost its icon entirely instead of getting the new sprite icon');
    });
  }
};
