/** Euro amounts with the sign before the symbol: +€1,234.50 / −€3,460.80 / €10,000.00 */
export function eur(value: number, opts: { sign?: boolean; decimals?: number } = {}): string {
  const { sign = false, decimals = 2 } = opts;
  const abs = Math.abs(value).toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  if (value < 0 && Math.abs(value) >= 0.5 * 10 ** -decimals) return `−€${abs}`;
  return `${sign ? "+" : ""}€${abs}`;
}
