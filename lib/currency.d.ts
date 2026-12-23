export type Cur = 'BDT' | 'USD' | 'IDR' | 'SGD' | 'EUR' | 'GBP' | 'INR' | 'THB' | 'MYR' | 'AED' | 'SAR' | 'QAR' | 'JPY' | 'CNY' | 'HKD' | 'KRW' | 'VND' | 'LKR' | 'NPR' | 'MVR' | 'TRY' | 'AUD' | 'CAD';
export interface Rates { usdBdt: number; usdIdr: number; usdSgd?: number; eblBdt?: number | null; more?: Partial<Record<Cur, number>> }
export const CURRENCIES: Record<Cur, { name: string; sym: string; per: number; dec: number }>;
export const CURS: Cur[];
export const CORE_CURS: Cur[];
export function perUsd(rates: Partial<Rates> | undefined, c: Cur): number;
