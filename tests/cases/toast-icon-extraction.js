/* Carlos's line-icon redesign (2026-12-26): showToast's leading "&#10003;
   Saved" style emoji now renders as a real SVG icon (from the shared
   sprite) in a separate #toastIcon slot, instead of showing up as
   literal "&#10003;" text or a plain emoji glyph. The critical thing to
   pin down: #toastMsg must still go out through textContent — the
   lookup that decides which icon to show is keyed ONLY off our own
   fixed codepoint map, never off arbitrary interpolated content (roster
   names, emails, report labels), so this change must not reopen the XSS
   door that textContent was deliberately protecting against. */
const { loadApp, fakeSession } = require('../_harness');

module.exports = {
  name: "showToast: a leading icon entity renders as a sprite SVG in its own slot, and the message text stays XSS-safe via textContent",
  async run(t) {
    const { win } = await loadApp({ seed: fakeSession() });

    win.showToast('&#10003; Saved successfully');
    t.eq(win.document.getElementById('toastMsg').textContent, 'Saved successfully', 'the leading check-entity is stripped off the text message');
    t.assert(win.document.getElementById('toastIcon').innerHTML.indexOf('#i-check"') !== -1, 'a check icon renders in the icon slot');

    win.showToast('&#9888; Something went wrong');
    t.assert(win.document.getElementById('toastIcon').innerHTML.indexOf('#i-warning"') !== -1, 'a warning entity maps to the warning icon');
    t.eq(win.document.getElementById('toastMsg').textContent, 'Something went wrong', 'warning text strips correctly too');

    // No recognized leading icon at all — message passes through untouched,
    // icon slot clears (so a PREVIOUS toast's icon doesn't linger).
    win.showToast('Plain message with no icon');
    t.eq(win.document.getElementById('toastIcon').innerHTML, '', 'no icon slot content when the message has no recognized leading glyph');
    t.eq(win.document.getElementById('toastMsg').textContent, 'Plain message with no icon', 'a plain message passes through unchanged');

    // The actual security guarantee: interpolated content that LOOKS like
    // markup must render as literal text, never get parsed as HTML — same
    // as before this change, just re-verified now that #toastIcon also
    // gets its innerHTML set (by code, not by user content).
    win.showToast('&#10003; Removed <b>' + 'Alejandro' + '</b> from the roster');
    t.eq(win.document.getElementById('toastMsg').textContent, 'Removed <b>Alejandro</b> from the roster', 'HTML-looking interpolated content stays literal text, not parsed markup');
    t.eq(win.document.getElementById('toastMsg').querySelector('b'), null, 'no real <b> element was created — confirms textContent, not innerHTML, is still used for the message');

    // A message containing a malicious-looking tag must never be
    // interpretable as markup either, even with a recognized leading icon.
    win.showToast('&#9888; <img src=x onerror="window.__xss=1">');
    t.eq(win.__xss, undefined, 'a message crafted to look like an XSS payload never executes — proves the message path never goes through innerHTML');
    t.assert(win.document.getElementById('toastMsg').textContent.indexOf('<img') !== -1, 'the payload shows up as inert literal text instead');
  }
};
