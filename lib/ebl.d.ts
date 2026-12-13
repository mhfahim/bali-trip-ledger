export function eblBalanceUsd(
  inbox: Array<{ id: string; bank: string; cur: string; amt: number; date: string | null; avail: number | null; dupOf?: string | null }>,
  rates?: { usdIdr?: number; usdSgd?: number },
): Map<string, { usd: number; before: number; after: number }>;
