import type { Entry, State } from './money';

/** One pasted line: "2026-12-08 11:23, TRIP.COM, 28742.97" (date optional, "08 Dec 11:23 AM" works too). */
export interface PastedCharge { line: string; date: string | null; hint: string; bdt: number }

const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const p2 = (n: number | string) => String(n).padStart(2, '0');
const norm = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '');

export function parseCharges(text: string, year: number): { ok: PastedCharge[]; bad: string[] } {
  const ok: PastedCharge[] = []; const bad: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    let rest = line; let date: string | null = null;
    const iso = rest.match(/(\d{4})-(\d{2})-(\d{2})[ T](\d{1,2}):(\d{2})/);
    const dm = iso ? null : rest.match(/\b(\d{1,2})[\s-]([A-Za-z]{3})[a-z]*[\s,-]*(\d{4})?[\s,•·]+(\d{1,2}):(\d{2})\s*([AaPp][Mm])?/);
    if (iso) {
      date = `${iso[1]}-${iso[2]}-${iso[3]}T${p2(iso[4])}:${iso[5]}`;
      rest = rest.replace(iso[0], ' ');
    } else if (dm && MON.includes(dm[2].toLowerCase())) {
      let h = Number(dm[4]);
      const ap = dm[6]?.toLowerCase();
      if (ap === 'pm' && h < 12) h += 12;
      if (ap === 'am' && h === 12) h = 0;
      date = `${dm[3] || year}-${p2(MON.indexOf(dm[2].toLowerCase()) + 1)}-${p2(dm[1])}T${p2(h)}:${dm[5]}`;
      rest = rest.replace(dm[0], ' ');
    }
    // The BDT figure is the last stand-alone number on the line.
    const nums = [...rest.matchAll(/(?:BDT|৳|Tk\.?)?\s*(?<![\w.])(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)(?![\w])/gi)];
    const last = nums[nums.length - 1];
    const bdt = last ? Number(last[1].replace(/,/g, '')) : NaN;
    if (!last || !(bdt > 0)) { bad.push(line); continue; }
    rest = rest.slice(0, last.index) + rest.slice((last.index ?? 0) + last[0].length);
    const hint = rest.replace(/\b(BDT|Tk)\b/gi, ' ').replace(/[,|;:]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (!date && !norm(hint)) { bad.push(line); continue; }
    ok.push({ line, date, hint, bdt: Math.round(bdt * 100) / 100 });
  }
  return { ok, bad };
}

export type Match =
  | { c: PastedCharge; k: 'update' | 'same'; e: Entry }
  | { c: PastedCharge; k: 'none' }
  | { c: PastedCharge; k: 'many'; n: number };

const mins = (d: string) => Date.parse(d + ':00Z') / 6e4;

/** Find the City Amex expense each pasted charge belongs to: same minute first, then the merchant name. */
export function matchCity(S: State, charges: PastedCharge[]): Match[] {
  const bank = new Map(S.inbox.map((i) => [i.id, i]));
  const city = S.entries.filter((e) => e.card === 'city' || (e.src && bank.get(e.src)?.bank === 'city'));
  const used = new Set<string>();
  const named = (e: Entry, h: string) => {
    const k = norm(h);
    return !!k && (norm(e.what).includes(k) || norm((e.src && bank.get(e.src)?.merchant) || '').includes(k));
  };
  return charges.map((c): Match => {
    const free = city.filter((e) => !used.has(e.id));
    let hits: Entry[] = [];
    if (c.date) {
      const at = mins(c.date);
      hits = free.filter((e) => e.date === c.date);
      if (hits.length > 1) hits = hits.filter((e) => named(e, c.hint));
      if (!hits.length) hits = free.filter((e) => Math.abs(mins(e.date) - at) <= 3 && named(e, c.hint));
      if (!hits.length) hits = free.filter((e) => e.date.slice(0, 10) === c.date!.slice(0, 10) && named(e, c.hint));
    } else {
      hits = free.filter((e) => named(e, c.hint));
      if (hits.length > 1) {
        const open = hits.filter((e) => !e.chBDT);
        if (open.length) hits = open;
      }
    }
    if (!hits.length) return { c, k: 'none' };
    if (hits.length > 1) return { c, k: 'many', n: hits.length };
    const e = hits[0];
    used.add(e.id);
    return { c, k: e.chBDT === c.bdt && e.card === 'city' ? 'same' : 'update', e };
  });
}
