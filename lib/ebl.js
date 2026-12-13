// EBL alerts carry the card's USD balance after each charge, so the drop from the
// alert before is the exact USD billed. Shared by the server and the browser.

const r2 = (n) => Math.round(n * 100) / 100;

/**
 * @param {Array<{id:string,bank:string,cur:string,amt:number,date:string|null,avail:number|null,dupOf?:string|null}>} inbox
 * @param {{usdIdr?:number,usdSgd?:number}} rates trip rates, only used to sanity-check while a currency has too few charges to compare
 * @returns {Map<string,{usd:number,before:number,after:number}>}
 */
export function eblBalanceUsd(inbox, rates = {}) {
  const per = { IDR: rates.usdIdr, SGD: rates.usdSgd || 1.29 };
  const alerts = inbox
    .filter((i) => i.bank === 'ebl' && typeof i.avail === 'number' && i.avail > 0 && i.date)
    // Same minute: the charge that left more balance came first.
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : b.avail - a.avail));
  const cands = [];
  for (let k = 1; k < alerts.length; k++) {
    const prev = alerts[k - 1]; const it = alerts[k];
    const usd = r2(prev.avail - it.avail);
    if (usd > 0 && it.amt > 0) cands.push({ it, usd, before: prev.avail, after: it.avail });
  }
  // Every charge in one currency is converted at (nearly) the same card rate. A drop that
  // does not fit that rate also holds something else (a missed or deleted alert, a fee,
  // a payment), so it is not used: the expense stays an estimate instead of a wrong figure.
  const med = {};
  for (const cur of new Set(cands.map((c) => c.it.cur))) {
    const rs = cands.filter((c) => c.it.cur === cur).map((c) => c.it.amt / c.usd).sort((a, b) => a - b);
    if (rs.length >= 3) med[cur] = rs.length % 2 ? rs[(rs.length - 1) / 2] : (rs[rs.length / 2 - 1] + rs[rs.length / 2]) / 2;
  }
  const out = new Map();
  for (const c of cands) {
    const { it, usd } = c;
    let ok = false;
    if (it.cur === 'USD') ok = Math.abs(usd - it.amt) <= 0.01;
    else if (med[it.cur]) ok = Math.abs(usd - it.amt / med[it.cur]) <= 0.01 + 0.015 * usd;
    else if (per[it.cur] > 0) { const q = usd / (it.amt / per[it.cur]); ok = q > 0.8 && q < 1.3; }
    if (ok) out.set(it.id, { usd, before: c.before, after: c.after });
  }
  // An OTP mail and its alert are one charge: share the figure both ways.
  for (const i of inbox) {
    if (!i.dupOf) continue;
    if (out.has(i.id) && !out.has(i.dupOf)) out.set(i.dupOf, out.get(i.id));
    else if (out.has(i.dupOf) && !out.has(i.id)) out.set(i.id, out.get(i.dupOf));
  }
  return out;
}
