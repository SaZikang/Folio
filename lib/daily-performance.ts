import Decimal from "decimal.js";
import { convert, type Holding } from "./finance";

/** Current units times each provider's daily unit-price change, in base currency.
 * Missing or stale comparisons never become a partial or fabricated zero total. */
export function dailyPerformance(
  holdings: Holding[],
  rates: Record<string, number>,
  currency: string,
  now = Date.now(),
): { gain: number; percent: number } | null {
  let gain = new Decimal(0),
    previous = new Decimal(0);
  for (const holding of holdings) {
    if (holding.quantity <= 0) continue;
    const q = holding.quote;
    if (
      !q ||
      q.change == null ||
      !Number.isFinite(q.change) ||
      !Number.isFinite(q.price) ||
      q.price <= 0 ||
      q.price - q.change <= 0 ||
      !Number.isFinite(Date.parse(q.updated_at)) ||
      now - Date.parse(q.updated_at) > 86400000
    )
      return null;
    gain = gain.plus(
      convert(
        new Decimal(holding.quantity).mul(q.change).toNumber(),
        q.currency,
        currency,
        rates,
      ),
    );
    previous = previous.plus(
      convert(
        new Decimal(holding.quantity)
          .mul(new Decimal(q.price).minus(q.change))
          .toNumber(),
        q.currency,
        currency,
        rates,
      ),
    );
  }
  return {
    gain: gain.toNumber(),
    percent: previous.gt(0) ? gain.div(previous).mul(100).toNumber() : 0,
  };
}
