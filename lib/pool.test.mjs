import assert from "node:assert/strict";
import {describe, it} from "node:test";
import {mapPooled} from "./pool.mjs";

describe("mapPooled", () => {
  it("keeps the list's order however the steps finish", async () => {
    const delays = [30, 0, 10, 20];
    const out = await mapPooled(delays, 2, (ms) =>
      new Promise((resolve) => setTimeout(() => resolve(ms), ms)));
    assert.deepEqual(out, delays);
  });

  it("never runs more than the limit at once", async () => {
    let live = 0;
    let peak = 0;
    await mapPooled(Array.from({length: 10}, (_, i) => i), 3, async () => {
      peak = Math.max(peak, ++live);
      await new Promise((resolve) => setTimeout(resolve, 5));
      live--;
    });
    assert.equal(peak, 3);
  });

  it("refuses a limit that would start no worker", async () => {
    await assert.rejects(mapPooled([1], 0, async (n) => n), /limit of 1 or more/);
  });
});
