import test from "node:test";
import assert from "node:assert/strict";
import { formatHundredths, sumDecimals, toHundredths } from "./decimal.js";

test("text decimals become exact whole hundredths", () => {
  assert.equal(toHundredths("150.00"), 15000n);
  assert.equal(toHundredths("5"), 500n);
  assert.equal(toHundredths("0.5"), 50n);
  assert.equal(toHundredths("0.07"), 7n);
  assert.equal(toHundredths("9999999999.99"), 999999999999n);
  assert.equal(toHundredths(12.5), 1250n);
});

test("malformed decimals are refused", () => {
  for (const bad of [
    "abc",
    "-1",
    "1.234",
    "",
    ".5",
    "1e3",
    null,
    undefined,
    "1".repeat(13),
  ]) {
    assert.throws(() => toHundredths(bad), /INVALID_DECIMAL/, String(bad));
  }
});

test("formatting pads the cents", () => {
  assert.equal(formatHundredths(0n), "0.00");
  assert.equal(formatHundredths(5n), "0.05");
  assert.equal(formatHundredths(15050n), "150.50");
});

test("sums do not drift like floating point numbers", () => {
  assert.equal(sumDecimals(["0.10", "0.20"]), "0.30");
  assert.equal(sumDecimals(["150.00", "20.50", "0.00"]), "170.50");
  assert.equal(sumDecimals([]), "0.00");
  assert.equal(
    sumDecimals(["9999999999.99", "9999999999.99"]),
    "19999999999.98",
  );
  assert.equal(
    sumDecimals(Array.from({ length: 1000 }, () => "0.01")),
    "10.00",
  );
});
