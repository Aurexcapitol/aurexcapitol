import "server-only";

// USD spot price for VIP BTC/ETH deposits (spec 3.2): CoinGecko first,
// Binance ticker as fallback. Returns null when both are unavailable, so the
// caller can refuse the deposit instead of guessing a price.

export type VolatileCoin = "BTC" | "ETH";
export type UsdRate = { rate: number; source: "COINGECKO" | "BINANCE" };

const GECKO_ID: Record<VolatileCoin, string> = { BTC: "bitcoin", ETH: "ethereum" };

async function getJson(url: string, fresh: boolean): Promise<unknown> {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(4000),
    headers: { accept: "application/json" },
    ...(fresh ? { cache: "no-store" as const } : { next: { revalidate: 60 } }),
  });
  if (!res.ok) throw new Error(`${res.status}`);
  return res.json();
}

function positive(n: unknown): number | null {
  const v = typeof n === "string" ? Number(n) : n;
  return typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null;
}

/**
 * @param fresh true when locking a rate for a submission (never cached);
 *              false for the indicative price shown in the form (60 s cache).
 */
export async function getUsdRate(coin: VolatileCoin, fresh = false): Promise<UsdRate | null> {
  try {
    const data = (await getJson(
      `https://api.coingecko.com/api/v3/simple/price?ids=${GECKO_ID[coin]}&vs_currencies=usd`,
      fresh,
    )) as Record<string, { usd?: number }>;
    const rate = positive(data[GECKO_ID[coin]]?.usd);
    if (rate) return { rate, source: "COINGECKO" };
  } catch {
    // fall through to Binance
  }
  try {
    const data = (await getJson(
      `https://api.binance.com/api/v3/ticker/price?symbol=${coin}USDT`,
      fresh,
    )) as { price?: string };
    const rate = positive(data.price);
    if (rate) return { rate, source: "BINANCE" };
  } catch {
    // both sources down
  }
  return null;
}
