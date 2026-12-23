// Every currency the app knows. `per` is a rough "1 USD buys" figure, used only
// until the owner types the real rate in Settings. Shared by server and browser.
export const CURRENCIES = {
  BDT: { name: 'Bangladeshi taka', sym: '৳', per: 122, dec: 2 },
  USD: { name: 'US dollar', sym: '$', per: 1, dec: 2 },
  IDR: { name: 'Indonesian rupiah', sym: 'Rp ', per: 16700, dec: 0 },
  SGD: { name: 'Singapore dollar', sym: 'S$', per: 1.29, dec: 2 },
  EUR: { name: 'Euro', sym: '€', per: 0.86, dec: 2 },
  GBP: { name: 'British pound', sym: '£', per: 0.75, dec: 2 },
  INR: { name: 'Indian rupee', sym: '₹', per: 89, dec: 2 },
  THB: { name: 'Thai baht', sym: '฿', per: 32, dec: 2 },
  MYR: { name: 'Malaysian ringgit', sym: 'RM ', per: 4.1, dec: 2 },
  AED: { name: 'UAE dirham', sym: 'AED ', per: 3.6725, dec: 2 },
  SAR: { name: 'Saudi riyal', sym: 'SAR ', per: 3.75, dec: 2 },
  QAR: { name: 'Qatari riyal', sym: 'QAR ', per: 3.64, dec: 2 },
  JPY: { name: 'Japanese yen', sym: '¥', per: 155, dec: 0 },
  CNY: { name: 'Chinese yuan', sym: 'CN¥', per: 7.1, dec: 2 },
  HKD: { name: 'Hong Kong dollar', sym: 'HK$', per: 7.8, dec: 2 },
  KRW: { name: 'South Korean won', sym: '₩', per: 1450, dec: 0 },
  VND: { name: 'Vietnamese dong', sym: '₫', per: 26300, dec: 0 },
  LKR: { name: 'Sri Lankan rupee', sym: 'LKR ', per: 305, dec: 2 },
  NPR: { name: 'Nepalese rupee', sym: 'NPR ', per: 142, dec: 2 },
  MVR: { name: 'Maldivian rufiyaa', sym: 'MVR ', per: 15.4, dec: 2 },
  TRY: { name: 'Turkish lira', sym: '₺', per: 42, dec: 2 },
  AUD: { name: 'Australian dollar', sym: 'A$', per: 1.52, dec: 2 },
  CAD: { name: 'Canadian dollar', sym: 'C$', per: 1.4, dec: 2 },
};
export const CURS = Object.keys(CURRENCIES);
/** Books made before currencies could be picked. */
export const CORE_CURS = ['IDR', 'SGD', 'USD', 'BDT'];

/** How many of `c` one USD buys, from a book's saved rates. */
export function perUsd(rates, c) {
  if (c === 'USD') return 1;
  const v = c === 'BDT' ? rates?.usdBdt : c === 'IDR' ? rates?.usdIdr : c === 'SGD' ? rates?.usdSgd : rates?.more?.[c];
  return v > 0 ? v : CURRENCIES[c]?.per || 1;
}
