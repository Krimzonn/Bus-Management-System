// Exact arithmetic on NUMERIC(…,2) values that arrive as text ("150.00"), done in
// whole hundredths with BigInt so no floating-point drift can creep in.
export function toHundredths(text) {
  const match = /^(\d{1,12})(?:\.(\d{1,2}))?$/.exec(String(text));
  if (!match) throw new Error("INVALID_DECIMAL");
  return BigInt(match[1]) * 100n + BigInt((match[2] ?? "").padEnd(2, "0"));
}

export function formatHundredths(value) {
  return `${value / 100n}.${String(value % 100n).padStart(2, "0")}`;
}

export function sumDecimals(values) {
  return formatHundredths(
    values.reduce((sum, value) => sum + toHundredths(value), 0n),
  );
}
