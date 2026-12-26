/* Toast messages were showing their icon as raw text.

   Most callers write the leading icon as a numeric HTML entity —
   showToast("&#10003; Project created"), "&#9729; Pushing 4 keys to
   Supabase..." — but showToast assigned the string to textContent, which
   renders "&#10003;" as those literal eight characters rather than a
   checkmark. Over thirty call sites did this, so it was visible on
   nearly every save in the app.

   The original fix (2026, earlier) decoded ONLY numeric entities and
   still wrote the result straight through textContent. Carlos's
   line-icon redesign (2026-12-26) goes one step further: a RECOGNIZED
   leading glyph (one of the handful this app actually uses — see
   _TOAST_ICON_MAP) is now stripped off and rendered as a real SVG icon
   in its own #toastIcon slot instead of sitting inline in the text as a
   character. Everything else about the original fix's safety guarantee
   is unchanged and re-verified here: the message that reaches
   #toastMsg still goes out through textContent, and the icon lookup is
   keyed ONLY off our own fixed codepoint map — never off interpolated
   content — so switching to innerHTML for the icon slot never reopens
   the markup-injection door textContent was protecting against. */
const { loadApp, fakeSession } = require('../_harness');

module.exports = {
  name: "Toast icons written as numeric HTML entities render as a real sprite icon in their own slot, and toast text is never parsed as markup",
  async run(t) {
    const { win } = await loadApp({ seed: fakeSession() });
    await new Promise((r) => setTimeout(r, 60));

    const msgEl = () => win.document.getElementById('toastMsg');
    const iconEl = () => win.document.getElementById('toastIcon');

    win.showToast('&#10003; Project created');
    t.eq(msgEl().textContent, 'Project created', 'a recognized checkmark entity is stripped off the text — it renders as an icon instead, not as a character');
    t.assert(iconEl().innerHTML.indexOf('#i-check"') !== -1, 'the checkmark entity maps to the check icon in its own slot');
    t.assert(!/&#/.test(msgEl().textContent), 'and no raw entity survives in what the user reads');

    win.showToast('&#9729; Pushing 4 keys to Supabase...');
    t.eq(msgEl().textContent, 'Pushing 4 keys to Supabase...', 'the sync toast Carlos saw on screen reads correctly, icon stripped from the text');
    t.assert(iconEl().innerHTML.indexOf('#i-cloud"') !== -1, 'the cloud entity maps to the cloud icon');

    // Icons above the BMP need the surrogate pair String.fromCodePoint
    // gives; String.fromCharCode would silently mangle these. Calendar
    // (U+1F4C5) is one of the recognized icons, so it also gets stripped
    // to its own slot — astral-plane correctness is verified via the
    // icon mapping succeeding at all (a mangled surrogate pair would
    // produce the wrong codepoint and miss the lookup entirely).
    win.showToast('&#128197; Labor saved');
    t.eq(msgEl().textContent, 'Labor saved', 'an astral-plane icon (calendar) decodes to the right codepoint and strips cleanly');
    t.assert(iconEl().innerHTML.indexOf('#i-calendar"') !== -1, 'the astral-plane calendar entity maps to the calendar icon, proving the surrogate pair decoded correctly');

    // A real (not entity-encoded) emoji that happens to match a
    // recognized icon behaves identically — the map doesn't care how the
    // character arrived.
    win.showToast('✓ OCC loaded — 12 days auto-filled');
    t.eq(msgEl().textContent, 'OCC loaded — 12 days auto-filled', 'a literal checkmark character is recognized exactly like its entity form');
    t.assert(iconEl().innerHTML.indexOf('#i-check"') !== -1, 'and still maps to the check icon');

    // An emoji/character with no entry in _TOAST_ICON_MAP is left alone
    // in the text — only recognized icons get pulled out.
    win.showToast('🎉 Party time');
    t.eq(msgEl().textContent, '🎉 Party time', 'an unrecognized leading glyph stays in the message text untouched');
    t.eq(iconEl().innerHTML, '', 'and no icon renders for it');

    // The security guarantee: names and labels are interpolated into
    // these strings, so markup in them must stay inert text — the icon
    // lookup touches only the fixed leading glyph, never this content.
    win.showToast('&#10003; <img src=x onerror=alert(1)> added to Roster');
    t.eq(msgEl().textContent, '<img src=x onerror=alert(1)> added to Roster',
      'markup in an interpolated name stays literal text, not parsed HTML, after the recognized icon is stripped');
    t.eq(msgEl().getElementsByTagName('img').length, 0, 'and produces no element in the DOM');
    t.eq(iconEl().getElementsByTagName('img').length, 0, 'the icon slot itself never picks up any of the interpolated content either');

    // A malformed or nonsense entity must not throw or blank the toast.
    win.showToast('&#99999999999; still readable');
    t.assert(/still readable/.test(msgEl().textContent), 'an out-of-range entity leaves the rest of the message intact');
    win.showToast('&amp; &notanentity; plain');
    t.eq(msgEl().textContent, '&amp; &notanentity; plain', 'non-numeric entities are left exactly as written');

    win.showToast('');
    t.eq(msgEl().textContent, '', 'an empty message clears the toast rather than printing "null"');
    t.eq(iconEl().innerHTML, '', 'and clears any icon from a previous toast too');
  }
};
