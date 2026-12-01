// Isles first-visit how-to card: isles.js howto() closes it on a real-time 7 s timer (setTimeout(soft, 7000)). That auto-close is covered by its own
// tests; a layout test whose timeline (page load + waits + a 2.2 s toast + evaluates) outruns 7 s on a loaded box otherwise finds the card
// legitimately gone and can never see it. holdHowto(page) stretches ONLY that one 7000 ms timer (to 10 min) in this page; every other timer,
// the 2.5 s soft closes after a tap / key, the hostile-in-view close and every assertion are untouched. Call BEFORE page.goto.
async function holdHowto(page) {
  await page.addInitScript(() => { const st = window.setTimeout; window.setTimeout = function (fn, ms, ...r) { return st.call(this, fn, ms === 7000 ? 600000 : ms, ...r); }; });
}
module.exports = { holdHowto };
