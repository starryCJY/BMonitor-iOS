import test from "node:test";
import assert from "node:assert/strict";
import {
  periods,
  measure,
  initial,
  duration,
  testRule,
  ends,
  mapPath,
  mergeBars,
  Speed,
  capFor,
} from "../src/core";
import { Book } from "../src/depth";
import { fedItems, beaDates, missingEvidence } from "../src/official";
test("Fed CDATA and trusted source", () => {
  const link = "https://www.federalreserve.gov/statement";
  const policy = fedItems(
    "<item><title>FOMC statement</title><link><![CDATA[" +
      link +
      "]]></link></item><item><link>https://example.org/</link><title>ignore</title></item>",
  );
  assert.equal(policy.length, 1);
  assert.equal(policy[0].url, link);
});
test("PCE schedule follows publication year, separate from missing payroll data", () => {
  const events = beaDates(
    '<th>Year 2027</th><tr><td><div class="release-date">January 8</div><small>8:30 AM</small></td><td class="release-title">Personal Income and Outlays, December 2026</td></tr>',
    "test",
  );
  assert.equal(events[0].time, "2027-01-08 8:30 AM 美东");
  const m = { events, series: [], policy: [] };
  assert.deepEqual(missingEvidence("PCE 何时发布", m), []);
  assert.deepEqual(missingEvidence("非农影响", m), ["非农"]);
  assert.deepEqual(missingEvidence("PCE 数据", m), ["PCE"]);
});
for (const d of periods)
  test("UTC " + d + " closed vs forming and gap", () => {
    const step = duration[d],
      n = step >= 3600000 ? 1 : step / 60000,
      clock = step * 500;
    const bars = Array.from({ length: 21 * n + 1 }, (_, i) => ({
      t: clock + ((i - 21 * n) * step) / n,
      o: 100,
      h: 105,
      l: 99,
      c: 100,
      v: 2,
      q: i < 20 * n ? 2 : 6,
      buy: 1,
    }));
    assert.equal(measure(bars, d, clock)?.ratio, 3);
    assert.equal(measure(bars.slice(1), d, clock)?.ratio, undefined);
    assert.equal(measure(bars, d, clock + 1000, true)?.t, clock);
    assert.equal(mergeBars(bars, bars).length, bars.length);
  });
test("source independence", () => {
  assert.equal(ends(initial, "spot").rest, "https://data-api.binance.vision");
  assert.equal(
    ends({ ...initial, ws: "me" }, "futures").rest,
    "https://fapi.binance.com",
  );
  assert.equal(
    ends({ ...initial, rest: "pipai" }, "futures").depth,
    "wss://fstream.binance.com/public/stream",
  );
  assert.equal(
    mapPath("/futures/data/openInterestHist", true),
    "/openInterestHist",
  );
  assert.throws(() => mapPath("/futures/data/basis", true));
});
test("5 speed windows refuse stale quotes and disconnect", () => {
  const s = new Speed();
  for (let i = 0; i <= 300; i++) s.push(1000000 + i * 1000, 100 + i);
  for (const n of [15, 30, 60, 180, 300]) assert.ok(s.rate(n, 1300000)! > 0);
  assert.equal(s.rate(15, 1305500), undefined);
  s.push(1310000, 444);
  assert.equal(s.rate(15, 1310000), undefined);
});
test("per-minute rate uses actual elapsed seconds including anchor tolerance", () => {
  const s = new Speed();
  for (let i = 0; i <= 16; i++)
    s.push(2000000 + i * 1000, i === 16 ? 102 : 100);
  const x = s.sample(15, 2016500)!;
  assert.equal(x.elapsed, 15.5);
  assert.ok(Math.abs(x.change - 2) < 1e-8);
  assert.ok(Math.abs(x.perMinute - 120 / 15.5) < 1e-8);
  assert.equal(s.sample(30, 2016500), undefined);
});
test("depth update continuity", () => {
  for (const m of ["spot", "futures"] as const) {
    const b = new Book(m);
    b.reset({ lastUpdateId: 11, bids: [[2, 4]], asks: [[3, 2]] });
    b.apply({ U: 11, u: 12, b: [[2, 1]], a: [] });
    assert.equal(b.snapshot().bids[0][1], 1);
    assert.throws(() => b.apply({ U: 15, u: 17, pu: 14, b: [], a: [] }));
  }
});
test("crossing needs prior value", () => {
  const rule: any = {
    match: "all",
    conditions: [{ key: "p", op: "上穿", value: 5 }],
  };
  assert.equal(testRule(rule, { p: 7 }), false);
  assert.equal(testRule(rule, { p: 7 }, { p: 3 }), true);
  assert.equal(capFor("1000PEPE", new Map([["PEPE", 10]])), 10);
});
