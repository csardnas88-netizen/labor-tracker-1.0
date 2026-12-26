/* Carlos's real report, 2026-12-26: his iPhone's labor_data pull kept
   timing out ("statement timeout" in the Postgres logs) for hours,
   coinciding with a burst of ~45 audit_log writes from Rebeca's device
   landing inside about a second.

   Root cause: _supaPutAll already caps labor_data PUTs at
   SUPA_PUT_CONCURRENCY lanes (see sync-refresh-storm.js for the original
   fix), but supaPut's _settle fired its audit_log write — logAudit(key,
   'save') — detached, without returning its promise. The lane's next()
   only awaited the labor_data PUT, so as soon as that resolved it moved on
   to the next key immediately, leaving the audit POST to land whenever it
   landed. A big backlog (a device catching back up after being offline)
   drained through the 4-lane cap quickly, but every one of its ~45 audit
   writes still queued up against Supabase within about a second — enough
   concurrent connections to make an unrelated pull from another device
   queue behind them and time out.

   Fix: _settle now returns logAudit's promise, so the lane's next() waits
   for BOTH requests per key, not just the PUT. This test drives
   _supaPutAll directly with a realistic backlog and asserts the COMBINED
   in-flight request count (PUT + audit POST together) never exceeds the
   intended cap. */
const { loadApp, fakeSession } = require('../_harness');

module.exports = {
  name: "A full re-sync's audit-log writes are capped by the same concurrency lane as the labor_data PUTs they ride along with, not fired off unbounded",
  async run(t) {
    let maxInFlightTotal = 0;
    let inFlightTotal = 0;
    let putCalls = 0;
    let auditCalls = 0;
    const pending = [];

    const fetchImpl = (url, options) => {
      options = options || {};
      const u = String(url);
      const method = (options.method || 'GET').toUpperCase();
      const isPut = u.indexOf('/rest/v1/labor_data') !== -1 && method === 'POST';
      const isAudit = u.indexOf('/rest/v1/audit_log') !== -1 && method === 'POST';
      if (isPut || isAudit) {
        if (isPut) putCalls++; else auditCalls++;
        inFlightTotal++;
        if (inFlightTotal > maxInFlightTotal) maxInFlightTotal = inFlightTotal;
        return new Promise((resolve) => {
          pending.push(() => {
            inFlightTotal--;
            resolve({ ok: true, status: isAudit ? 201 : 200, json: () => Promise.resolve([]), text: () => Promise.resolve('[]') });
          });
        });
      }
      return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve([]), text: () => Promise.resolve('[]') });
    };

    const { win } = await loadApp({ seed: fakeSession(), fetchImpl });
    await new Promise((r) => setTimeout(r, 30)); // let load-time activity settle
    pending.splice(0).forEach((fn) => fn()); // drain any boot-time requests
    await new Promise((r) => setTimeout(r, 20));
    putCalls = 0; auditCalls = 0; maxInFlightTotal = 0; inFlightTotal = 0;

    // A realistic backlog: ~20 distinct keys, the shape of a device
    // catching back up after being offline for a while.
    const pairs = [];
    for (let i = 0; i < 20; i++) pairs.push(['dl_day_2026-0' + ((i % 9) + 1) + '-1' + (i % 9), { some: 'data', i }]);

    win._supaPutAll(pairs);
    // Resolve in small waves so the lane keeps refilling, the same way a
    // real burst of fast-but-not-instant responses behaves — matters here
    // because the defect was specifically about audit POSTS queuing up
    // alongside, not behind, the PUTs as each wave drains.
    for (let wave = 0; wave < 12 && pending.length < pairs.length * 2; wave++) {
      await new Promise((r) => setTimeout(r, 15));
      pending.splice(0).forEach((fn) => fn());
    }
    await new Promise((r) => setTimeout(r, 30));
    pending.splice(0).forEach((fn) => fn());
    await new Promise((r) => setTimeout(r, 30));

    t.assert(putCalls === 20, 'sanity: the fixture pushes all 20 keys (got ' + putCalls + ' PUTs)');
    t.assert(auditCalls === 20, 'sanity: every successful PUT fires its own audit-log write (got ' + auditCalls + ' audit calls)');

    // ── The actual defect: combined PUT + audit-log concurrency must stay
    // close to the lane cap, not spike to roughly double it (one PUT per
    // lane plus one UNCAPPED audit write per completed PUT piling up). ──
    t.assert(maxInFlightTotal <= win.SUPA_PUT_CONCURRENCY + 1,
      'combined labor_data + audit_log requests in flight at once stay within the intended concurrency cap, not roughly double it (peaked at ' + maxInFlightTotal + ', cap is ' + win.SUPA_PUT_CONCURRENCY + ')');
  }
};
