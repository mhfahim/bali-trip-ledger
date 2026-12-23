import type { jsPDF as JsPDF } from 'jspdf';
import type { Statement, StLine } from './statement';
import { bdt } from './statement';

type RGB = [number, number, number];
const C: Record<string, RGB> = {
  text: [10, 10, 10], sec: [82, 82, 82], ter: [115, 115, 115], quat: [163, 163, 163],
  line: [229, 229, 229], soft: [250, 250, 250], brand: [127, 86, 217], green: [7, 148, 85], white: [255, 255, 255],
};
const W = 595.28; const H = 841.89; const M = 44; const BOTTOM = H - 64;
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const ymd = (d: string) => { const [y, m, dd] = d.slice(0, 10).split('-').map(Number); return { y, m, d: dd, dow: DOW[new Date(y, m - 1, dd).getDay()] }; };
const dayText = (d: string) => { const x = ymd(d); return `${x.d} ${MON[x.m - 1]} ${x.y}`; };
const timeText = (d: string) => { const h = Number(d.slice(11, 13)); const mi = d.slice(14, 16); return d.length < 16 || d.slice(11) === '00:00' ? '' : `${h % 12 || 12}:${mi} ${h < 12 ? 'AM' : 'PM'}`; };

let fontCache: Promise<string[]> | null = null;
const b64 = (buf: ArrayBuffer) => { let s = ''; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
let markCache: Promise<string> | null = null;
/** The Kori logo for the header. A statement without it is still a good statement. */
const loadMark = () => (markCache ||= fetch('/icons/icon-192.png').then(async (r) => (r.ok ? b64(await r.arrayBuffer()) : '')).catch(() => ''));
const loadFonts = () => (fontCache ||= Promise.all(['Regular', 'Medium', 'SemiBold'].map(async (w) => {
  const r = await fetch(`/fonts/Inter-${w}.ttf`);
  if (!r.ok) throw new Error('Could not load the PDF font');
  return b64(await r.arrayBuffer());
})));

export async function statementPdf(st: Statement, o: { trip: string; payTo?: string; issued?: Date }): Promise<Blob> {
  const [{ jsPDF }, fonts, mark] = await Promise.all([import('jspdf'), loadFonts(), loadMark()]);
  const doc = new jsPDF({ unit: 'pt', format: 'a4', compress: true });
  ['Inter', 'InterMd', 'InterSb'].forEach((n, i) => { doc.addFileToVFS(`${n}.ttf`, fonts[i]); doc.addFont(`${n}.ttf`, n, 'normal'); });
  doc.setProperties({ title: `${o.trip}: statement for ${st.otherName}`, author: st.meName, creator: 'Kori' });
  doc.setLineHeightFactor(1.3);
  draw(doc, st, o, mark);
  return doc.output('blob');
}

function draw(doc: JsPDF, st: Statement, o: { trip: string; payTo?: string; issued?: Date }, mark: string) {
  const font = (f: 'r' | 'm' | 's', size: number, col: RGB = C.text) => { doc.setFont(f === 'r' ? 'Inter' : f === 'm' ? 'InterMd' : 'InterSb', 'normal'); doc.setFontSize(size); doc.setTextColor(...col); };
  // Largest font size (down to min) at which s fits in maxW.
  const fit = (f: 'r' | 'm' | 's', size: number, min: number, s: string, maxW: number, col: RGB = C.text) => {
    let z = size; font(f, z, col);
    while (z > min && doc.getTextWidth(s) > maxW) { z -= 0.5; font(f, z, col); }
    return z;
  };
  const text = (s: string, x: number, y: number, align: 'left' | 'right' | 'center' = 'left') => doc.text(s, x, y, { align, baseline: 'alphabetic' });
  const hline = (x1: number, x2: number, y: number) => { doc.setDrawColor(...C.line); doc.setLineWidth(0.75); doc.line(x1, y, x2, y); };
  const box = (x: number, y: number, w: number, h: number, fill?: RGB) => {
    doc.setDrawColor(...C.line); doc.setLineWidth(0.75);
    if (fill) { doc.setFillColor(...fill); doc.roundedRect(x, y, w, h, 8, 8, 'FD'); } else doc.roundedRect(x, y, w, h, 8, 8, 'S');
  };
  const issued = o.issued || new Date();
  const issuedText = `${issued.getDate()} ${MON[issued.getMonth()]} ${issued.getFullYear()}`;
  const owing = st.due > 0.004; const owed = st.due < -0.004;
  const first = st.meName.split(' ')[0];

  // ── Header bar, as in the sample: logo and name left, details right, thin rule under.
  if (mark) doc.addImage(mark, 'PNG', M, 40, 24, 24, 'kori', 'FAST');
  else { doc.setFillColor(...C.brand); doc.roundedRect(M, 40, 24, 24, 6, 6, 'F'); font('s', 12, C.white); text('K', M + 12, 56.5, 'center'); }
  font('r', 9, C.ter); const iw = doc.getTextWidth(`Issued ${issuedText}`); text(`Issued ${issuedText}`, W - M, 57, 'right');
  fit('s', 13, 9, o.trip, W - 2 * M - 34 - iw - 16); text(o.trip, M + 34, 57);
  hline(0, W, 84);

  // ── Title
  font('s', 22); text(`Statement for ${st.otherName}`, M, 124);
  font('r', 10, C.ter);
  const span = st.from && st.to ? (st.from.slice(0, 10) === st.to.slice(0, 10) ? dayText(st.from) : `${dayText(st.from)} to ${dayText(st.to)}`) : 'No shared expenses yet';
  text(`Between ${st.otherName} and ${st.meName}  ·  ${span}`, M, 142);

  // ── Right column on page 1: summary card, then where to pay.
  const top = 166; const gap = 16; const RW = 182; const RX = W - M - RW; const LW = W - 2 * M - RW - gap;
  let ry = top;
  {
    const P = 16; const IW = RW - 2 * P;
    const rows: [string, string, RGB?][] = [];
    rows.push([`${first} paid for you (${st.owe.length})`, bdt(st.tOwe)]);
    if (st.back.length) rows.push([`You paid for ${first} (${st.back.length})`, '− ' + bdt(st.tBack)]);
    if (st.paid.length) rows.push([`You already sent (${st.paid.length})`, '− ' + bdt(st.tPaid), C.green]);
    if (st.sent.length) rows.push([`${first} sent you (${st.sent.length})`, '+ ' + bdt(st.tSent)]);
    // Label and amount share a line only when both fit with room between; else the amount goes under.
    const laid = rows.map(([l, v, col]) => {
      font('r', 8.5); const ls = doc.splitTextToSize(l, IW) as string[]; const lw = doc.getTextWidth(ls[ls.length - 1]);
      font('m', 8.5); const vw = doc.getTextWidth(v);
      const same = ls.length === 1 && lw + vw + 10 <= IW;
      return { ls, v, col, same, h: ls.length * 11 + (same ? 0 : 12) + 9 };
    });
    const bodyH = 40 + laid.reduce((a, r) => a + r.h, 0) + 4;
    const totH = 78; const btnH = 50;
    const h = bodyH + totH + btnH;
    box(RX, ry, RW, h);
    font('s', 12); text('Summary', RX + P, ry + 26);
    let y = ry + 48;
    for (const r of laid) {
      font('r', 8.5, C.sec); r.ls.forEach((t, k) => text(t, RX + P, y + k * 11));
      const vy = r.same ? y : y + r.ls.length * 11 + 1;
      font('m', 8.5, r.col || C.text); text(r.v, RX + RW - P, vy, 'right');
      y += r.h;
    }
    hline(RX, RX + RW, ry + bodyH);
    // Total: label on its own line, then the amount as large as fits the card.
    const ty = ry + bodyH;
    font('m', 10); text(owed ? `${first} owes you` : 'Total due', RX + P, ty + 22);
    fit('s', 20, 11, bdt(st.due), IW); text(bdt(st.due), RX + P, ty + 48);
    font('r', 8, C.ter); text(owing ? `to ${st.meName}` : owed ? `from ${st.meName}` : 'All settled', RX + P, ty + 63);
    hline(RX, RX + RW, ty + totH);
    // The dark bar, like the sample's checkout button.
    doc.setFillColor(...C.text); doc.roundedRect(RX + P, ty + totH + 10, IW, 30, 6, 6, 'F');
    const label = owing ? `Pay ${bdt(st.due)}` : owed ? `${first} pays you ${bdt(st.due)}` : 'Nothing to pay';
    fit('m', 9, 6.5, label, IW - 16, C.white); text(label, RX + RW / 2, ty + totH + 28.5, 'center');
    ry += h + 14;
  }
  const lines = (o.payTo || '').split('\n').map((l) => l.trim()).filter(Boolean);
  if (owing && lines.length) {
    const P = 16;
    const fields = lines.map((l) => { const i = l.indexOf(':'); return i > 0 ? { k: l.slice(0, i).trim(), v: l.slice(i + 1).trim() } : { k: '', v: l }; });
    font('m', 9.5);
    const wrapped = fields.map((f) => ({ ...f, vs: doc.splitTextToSize(f.v, RW - 2 * P) as string[] }));
    const h = 42 + wrapped.reduce((s, f) => s + (f.k ? 11 : 0) + f.vs.length * 12.5 + 9, 0) + 30;
    box(RX, ry, RW, h);
    font('s', 12); text('Pay to', RX + P, ry + 26);
    let y = ry + 46;
    for (const f of wrapped) {
      if (f.k) { font('r', 7.5, C.ter); text(f.k.toUpperCase(), RX + P, y); y += 11; }
      font('m', 9.5); f.vs.forEach((v) => { text(v, RX + P, y); y += 12.5; });
      y += 9;
    }
    hline(RX, RX + RW, ry + h - 30);
    font('r', 7.5, C.ter); text(`Reference: ${o.trip}, ${st.otherName}`, RX + P, ry + h - 12);
    ry += h + 14;
  }

  // ── Left column: the details, then full width on later pages.
  let page = 1; let x = M; let w = LW; let y = top;
  const newPage = () => {
    doc.addPage(); page++;
    font('s', 10); text(o.trip, M, 50);
    font('r', 9, C.ter); text(`Statement for ${st.otherName}, continued`, W - M, 50, 'right');
    hline(0, W, 66);
    x = M; w = W - 2 * M; y = 90;
  };

  const section = (title: string, sub: string, ls: StLine[], signOf: (l: StLine) => '' | '−' | '+', noteOf: (l: StLine) => string) => {
    if (!ls.length) return;
    if (y + 80 > BOTTOM) newPage();
    font('r', 8.5, C.ter); const sw = doc.getTextWidth(sub); text(sub, x + w, y + 12, 'right');
    fit('s', 12, 9, title, w - sw - 16); text(title, x, y + 12);
    y += 24;
    let segTop = y;
    const P = 14; const DATE = 38; const AMT = 108;
    // Wrap the row's text for the column it lands in.
    const measure = (l: StLine) => {
      const tw = w - P - DATE - 10 - AMT - P - 6;
      font('m', 10); const tl = (doc.splitTextToSize(l.what, tw) as string[]).slice(0, 2);
      font('r', 8);
      const dl = (doc.splitTextToSize([timeText(l.date), l.detail].filter(Boolean).join(' · '), tw) as string[]).slice(0, 3);
      const nl = l.note ? (doc.splitTextToSize(l.note, tw) as string[]).slice(0, 2) : [];
      return { tl, dl, nl, h: Math.max(54, 16 + tl.length * 13 + dl.length * 10.5 + (nl.length ? 4 + nl.length * 10.5 : 0) + 12) };
    };
    ls.forEach((l, i) => {
      let m = measure(l);
      if (y + m.h > BOTTOM) {
        box(x, segTop, w, y - segTop);
        newPage(); segTop = y; m = measure(l);
      } else if (i > 0 && y !== segTop) hline(x, x + w, y);
      const { tl, dl, nl, h } = m; const tx = x + P + DATE + 10;
      // Calendar-style date tile.
      const d = ymd(l.date);
      doc.setFillColor(...C.soft); doc.setDrawColor(...C.line); doc.setLineWidth(0.75);
      doc.roundedRect(x + P, y + 12, DATE, DATE, 6, 6, 'FD');
      font('s', 13); text(String(d.d), x + P + DATE / 2, y + 12 + 20, 'center');
      font('m', 6.5, C.ter); text(`${MON[d.m - 1].toUpperCase()} · ${d.dow.toUpperCase()}`, x + P + DATE / 2, y + 12 + 31, 'center');
      let ty = y + 12 + 10;
      font('m', 10); tl.forEach((t) => { text(t, tx, ty); ty += 13; });
      font('r', 8, C.ter); dl.forEach((t) => { text(t, tx, ty); ty += 10.5; });
      if (nl.length) { ty += 4; font('r', 8, C.sec); nl.forEach((t) => { text(t, tx, ty); ty += 10.5; }); }
      const sign = signOf(l); const amt = `${sign ? sign + ' ' : ''}${bdt(l.amount)}`;
      fit('s', 10.5, 7.5, amt, AMT, sign === '−' ? C.green : C.text); text(amt, x + w - P, y + 12 + 10, 'right');
      font('r', 7.5, C.ter); text(noteOf(l), x + w - P, y + 12 + 22, 'right');
      y += h;
    });
    box(x, segTop, w, y - segTop);
    y += 22;
  };

  const n = (k: number, one: string) => `${k} ${k === 1 ? one : one + 's'}`;
  section(`${first} paid for you`, n(st.owe.length, 'expense'), st.owe, () => '', () => 'your share');
  section(`You paid for ${first}`, n(st.back.length, 'expense'), st.back, () => '−', () => `${first}'s share`);
  section('Payments already made', n(st.paid.length + st.sent.length, 'payment'), [...st.paid, ...st.sent].sort((a, b) => (a.date < b.date ? -1 : 1)),
    (l) => (l.kind === 'paid' ? '−' : '+'), (l) => (l.kind === 'paid' ? 'you sent' : `${first} sent`));
  if (!st.owe.length && !st.back.length && !st.paid.length && !st.sent.length) {
    font('r', 10, C.ter); text(`Nothing shared between ${st.otherName} and ${st.meName} yet.`, x, y + 12); y += 30;
  }

  // Closing total, so the last page always ends with the answer.
  if (y + 64 > BOTTOM) newPage();
  box(x, y, w, 52, C.soft);
  font('s', 15); const tw2 = doc.getTextWidth(bdt(st.due)); text(bdt(st.due), x + w - 16, y + 32, 'right');
  const tl2 = owed ? `${first} owes ${st.otherName}` : `Total ${st.otherName} pays ${st.meName}`;
  fit('m', 10.5, 7.5, tl2, w - 32 - tw2 - 16); text(tl2, x + 16, y + 31);

  // Footer on every page.
  const total = doc.getNumberOfPages();
  for (let p = 1; p <= total; p++) {
    doc.setPage(p);
    hline(M, W - M, H - 44);
    font('r', 7.5, C.ter);
    const pg = `Page ${p} of ${total}`; const pw = doc.getTextWidth(pg); text(pg, W - M, H - 28, 'right');
    const ft = `${o.trip}  ·  Statement for ${st.otherName}  ·  All amounts in Bangladeshi taka (BDT)`;
    fit('r', 7.5, 5.5, ft, W - 2 * M - pw - 16, C.ter); text(ft, M, H - 28);
  }
  void page; void ry;
}
