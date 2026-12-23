// Reads one bank email (already reduced to text) into a card transaction.
// Only these three senders are ever accepted. `tx` says what the bank says happened:
// purchase, cash, payment (card bill), reversal, failed, or other. An OTP has none: it proves nothing.
export const SENDERS = ['3dsecure@ebl-bd.com', 'simple@ebl-bd.com', 'noreply@thecitybank.com'];

const MON = { JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6, JUL: 7, AUG: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12 };
const num = (s) => Number(String(s).replace(/,/g, ''));
const pad = (n) => String(n).padStart(2, '0');

function wall(y, mo, d, h, mi, ap) {
  let H = Number(h) % 12;
  if (/p/i.test(ap)) H += 12;
  return `${y}-${pad(mo)}-${pad(d)}T${pad(H)}:${pad(mi)}`;
}

export function htmlToText(s) {
  return String(s || '')
    .replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'");
}

function eblType(s) {
  if (/revers|refund|void|return|chargeback/i.test(s)) return 'reversal';
  if (/declin|fail|unsuccess|reject|cancel/i.test(s)) return 'failed';
  if (/cash|withdraw|\batm\b/i.test(s)) return 'cash';
  if (/payment|credit|deposit/i.test(s)) return 'payment';
  return /purchase|\bsale\b|\bpos\b|e-?com/i.test(s) ? 'purchase' : 'other';
}

const clean = (s) => (s ? s.replace(/\s+/g, ' ').trim().slice(0, 80) : '');

// Bali wall-clock time for a fallback ISO date (Asia/Makassar, UTC+8).
function baliTime(iso) {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return null;
  return new Date(t + 8 * 3600e3).toISOString().slice(0, 16);
}

export function parseBankEmail({ from = '', subject = '', text = '', date = '' }) {
  const sender = (String(from).match(/[\w.+-]+@[\w.-]+/) || [''])[0].toLowerCase();
  if (!SENDERS.includes(sender)) return null;
  const T = `${subject} ${htmlToText(text)}`.replace(/\*/g, ' ').replace(/\s+/g, ' ');

  if (sender === 'noreply@thecitybank.com') {
    const undone = /Transaction Reversed|Reversal Alert|has been (?:reversed|refunded|returned)/i.test(T);
    if (!undone && (/declin|unsuccess|fail/i.test(subject) || /has been (?:declined|rejected|cancelled)|(?:was|is) (?:declined|unsuccessful|not successful)/i.test(T))) return null;
    const m = undone ? T.match(/\b([A-Z]{3}) ?([\d,]+(?:\.\d+)?) Transaction Reversed/i) || T.match(/Transaction of ([A-Z]{3}) ?([\d,]+(?:\.\d+)?)/i) : T.match(/You made an? ([A-Z]{3}) ?([\d,]+(?:\.\d+)?) Transaction/i)
      || T.match(/\b([A-Z]{3}) ([\d,]+(?:\.\d+)?) Transaction at/i);
    if (!m) return null;
    const mer = T.match(/Merchant:? (.+?) Amount\b/i) || T.match(/Transaction at (.+?)(?: Transaction Alert| You made|$)/i);
    const d = T.match(/Date:? (\d{1,2})-([A-Za-z]{3})-(\d{4}) (\d{1,2}):(\d{2}) ?([AP]M)/i);
    return {
      bank: 'city', kind: 'alert', tx: undone ? 'reversal' : 'purchase', cur: m[1].toUpperCase(), amt: num(m[2]),
      merchant: clean(mer && mer[1]) || 'City Amex charge',
      date: d ? wall(d[3], MON[d[2].toUpperCase()], d[1], d[4], d[5], d[6]) : baliTime(date),
      avail: null,
    };
  }

  // Eastern Bank: OTP mails (3dsecure@) and transaction alerts (simple@).
  const otp = sender === '3dsecure@ebl-bd.com';
  if (otp && !/One Time Password/i.test(T)) return null;
  const a = T.match(/Transaction Amount:? ([\d,]+(?:\.\d+)?)/i);
  if (!a) return null;
  const c = T.match(/Transaction Currency:? ([A-Z]{3})\b/i);
  const mer = T.match(/Merchant Name:? (.+?)(?= Available Amount| Transaction Type| If this| Please| Dear|$)/i);
  const ty = T.match(/Transaction Type:? (.+?)(?= Merchant Name| Available Amount| Transaction | If this| Please| For any| Dear|$)/i);
  const d = T.match(/Transaction Date:? (\d{1,2})\/(\d{1,2})\/(\d{4}) (\d{1,2}):(\d{2})(?::\d{2})? ?([AP]M)/i);
  const av = T.match(/Available Amount:? USD ([\d,]+(?:\.\d+)?)/i);
  return {
    bank: 'ebl', kind: otp ? 'otp' : 'alert', ...(otp ? {} : { tx: eblType(ty ? ty[1] : '') }), cur: (c ? c[1] : 'USD').toUpperCase(), amt: num(a[1]),
    merchant: clean(mer && mer[1]) || 'EBL card charge',
    date: d ? wall(d[3], d[1], d[2], d[4], d[5], d[6]) : baliTime(date),
    avail: av ? num(av[1]) : null,
  };
}
