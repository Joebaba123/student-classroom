/** Reads a database id from a URL or form. Anything else becomes 0, which matches no row. */
export function toId(value: unknown): number {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 && n <= 2_147_483_647 ? n : 0;
}
