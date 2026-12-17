export type Market = "spot" | "futures";
export const markets: Market[] = ["spot", "futures"];
export const periods = ["1m", "5m", "15m", "1h", "4h", "1d"] as const;
export type Period = (typeof periods)[number];
export const duration: Record<Period, number> = {
  "1m": 60000,
  "5m": 300000,
  "15m": 900000,
  "1h": 3600000,
  "4h": 14400000,
  "1d": 86400000,
};
export const speeds = [15, 30, 60, 180, 300];
export const label = (m: Market) => (m === "spot" ? "现货" : "U 本位");
export const now = () => Date.now();
export type Bar = {
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
  q: number;
  v: number;
  buy: number;
};
export function candle(k: any): Bar {
  const [t, o, h, l, c, v, , q, , , buy] = Array.isArray(k)
    ? k
    : [k.t, k.o, k.h, k.l, k.c, k.v, k.T, k.q, k.n, k.V, k.Q];
  const b = { t: +t, o: +o, h: +h, l: +l, c: +c, v: +v, q: +q, buy: +buy || 0 };
  if (
    !Object.values(b).every(Number.isFinite) ||
    b.c <= 0 ||
    b.t <= 0 ||
    b.q < 0 ||
    b.h < b.l
  )
    throw Error("K 线数据异常");
  return b;
}
export type Metric = {
  t: number;
  amount: number;
  change: number;
  ratio?: number;
  progress: number;
};
export function measure(
  bars: Bar[],
  period: Period,
  clock: number,
  forming = false,
): Metric | undefined {
  const size = duration[period],
    unit = Math.min(size, 60000);
  const step = size >= 3600000 ? size : unit;
  const start = Math.floor(clock / size) * size - (forming ? 0 : size);
  const n = size / step;
  const last = forming ? Math.floor(clock / step) * step : start + size - step;
  let i = bars.length - 1;
  while (i >= 0 && bars[i].t > last) i--;
  if (i < 0 || bars[i].t !== last) return;
  const close = bars[i].c;
  let amount = 0,
    baseline = 0;
  for (let t = last; t >= start; t -= step) {
    if (i < 0 || bars[i].t !== t) return;
    amount += bars[i--].q;
  }
  if (i < 0 || bars[i].t !== start - step || !bars[i].c) return;
  const change = 100 * (close / bars[i].c - 1);
  const progress = forming ? Math.max(0.001, (clock - start) / size) : 1;
  for (let j = 1; j <= 20 * n; j++) {
    if (i < 0 || bars[i].t !== start - j * step)
      return { t: start, amount, change, progress };
    baseline += bars[i--].q;
  }
  return {
    t: start,
    amount,
    change,
    progress,
    ratio: baseline > 0 ? (20 * amount) / baseline / progress : undefined,
  };
}
export function mergeBars(old: Bar[], add: Bar[], max = 332) {
  const map = new Map(old.map((x) => [x.t, x]));
  for (const b of add) {
    const prev = map.get(b.t);
    if (!prev || prev.q <= b.q) map.set(b.t, b);
  }
  return Array.from(map.values())
    .sort((a, b) => a.t - b.t)
    .slice(-max);
}
export class Speed {
  private prices = new Float64Array(308);
  private times = new Float64Array(308);
  last = 0;
  push(event: number, price: number) {
    if (!Number.isFinite(price) || price <= 0 || event <= this.last) return;
    if (event - this.last > 5000) this.times.fill(0);
    const i = Math.floor(event / 1000) % 308;
    this.times[i] = event;
    this.prices[i] = price;
    this.last = event;
  }
  sample(seconds: number, clock: number) {
    if (!this.last || Math.abs(clock - this.last) > 5000) return;
    const target = clock - seconds * 1000;
    for (
      let t = Math.floor(target / 1000);
      t >= Math.floor(target / 1000) - 4;
      t--
    ) {
      const j = t % 308,
        delta = target - this.times[j];
      if (delta >= 0 && delta <= 3500 && this.prices[j]) {
        const elapsed = (clock - this.times[j]) / 1000;
        const change =
          (this.prices[Math.floor(this.last / 1000) % 308] / this.prices[j] -
            1) *
          100;
        return {
          change,
          elapsed,
          perMinute: (change * 60) / elapsed,
          startPrice: this.prices[j],
          startTime: this.times[j],
          sampledAt: clock,
        };
      }
    }
  }
  rate(seconds: number, clock: number) {
    return this.sample(seconds, clock)?.perMinute;
  }
}
export type Row = {
  id: string;
  market: Market;
  symbol: string;
  base: string;
  quote: string;
  contract: string;
  price: number;
  change: number;
  vol: number;
  baseVol: number;
  at: number;
  high: number;
  low: number;
  speed: Speed;
  cap?: number;
  metrics: Partial<Record<Period, Metric>>;
  live: Partial<Record<Period, Metric>>;
  funding?: number;
  fundAt?: number;
  nextFund?: number;
  fundHours?: number;
  oi?: number;
  value?: number;
  oiAt?: number;
  oiMetrics?: Record<string, number>;
  spark?: number[];
};
export type Condition = { key: string; op: string; value: number };
export type Rule = {
  id: string;
  name: string;
  enabled: boolean;
  scope: string;
  market: Market | "all";
  period: Period;
  mode: "live" | "closed";
  match: "all" | "any";
  cooldown: number;
  conditions: Condition[];
};
export const initial = {
  rest: "official",
  ws: "official",
  favorites: [] as string[],
  groups: {} as Record<string, string[]>,
  rules: [] as Rule[],
  scope: "stable",
  enabled: true,
  haptic: true,
  quiet: false,
  start: "23:00",
  end: "07:00",
  cooldown: 600,
  min24: 1000000,
  change: 2,
  price: ["5m"] as Period[],
  windows: [...periods] as Period[],
  quotes: ["USDT", "USDC"],
  preview: false,
  progress: 20,
  ratio: { "1m": 3, "5m": 3, "15m": 3, "1h": 3, "4h": 3, "1d": 3 },
  amount: {
    "1m": 10000,
    "5m": 50000,
    "15m": 150000,
    "1h": 500000,
    "4h": 500000,
    "1d": 1000000,
  },
  samples: 20,
  model: "deepseek-flash",
  thinking: true,
  web: false,
  tokens: 8192,
  daily: 20,
  inPrice: 0,
  outPrice: 0,
  remember: false,
  mcp: "",
  pluginFirst: false,
};
export type Pref = typeof initial;
export function ends(p: Pick<Pref, "rest" | "ws">, m: Market) {
  if (m === "spot")
    return {
      rest: "https://data-api.binance.vision",
      prefix: "/api/v3",
      ws: "wss://data-stream.binance.vision/stream",
      depth: "wss://data-stream.binance.vision/stream",
    };
  const host =
    p.ws === "me" ? "wss://fstream.binance.me" : "wss://fstream.binance.com";
  return {
    rest:
      p.rest === "pipai"
        ? "https://api-dev.pipai.org"
        : "https://fapi.binance.com",
    prefix: "/fapi/v1",
    ws: host + "/market/stream",
    depth: host + "/public/stream",
  };
}
export function mapPath(path: string, mirror: boolean) {
  if (mirror && path.startsWith("/futures/data/")) {
    const suffix = path.slice(14);
    if (
      ![
        "openInterestHist",
        "globalLongShortAccountRatio",
        "topLongShortAccountRatio",
        "topLongShortPositionRatio",
        "takerlongshortRatio",
      ].includes(suffix)
    )
      throw Error("第三方镜像不支持该统计项，请选择官方 REST");
    return "/" + suffix;
  }
  return path;
}
export function isQuiet(p: Pref, d: Date) {
  const cur =
    String(d.getHours()).padStart(2, "0") +
    ":" +
    String(d.getMinutes()).padStart(2, "0");
  return (
    p.quiet &&
    (p.start <= p.end
      ? cur >= p.start && cur < p.end
      : cur >= p.start || cur < p.end)
  );
}
export function testRule(
  rule: Rule,
  data: Record<string, number | undefined>,
  prev: Record<string, number | undefined> = {},
) {
  const checks = rule.conditions.map(({ key, op, value }) => {
    const v = data[key],
      before = prev[key];
    if (v == null || !Number.isFinite(v)) return false;
    switch (op) {
      case ">=":
        return v >= value;
      case "<=":
        return v <= value;
      case ">":
        return v > value;
      case "<":
        return v < value;
      case "绝对值≥":
        return Math.abs(v) >= value;
      case "上穿":
        return before != null && before < value && v >= value;
      case "下穿":
        return before != null && before > value && v <= value;
      default:
        return false;
    }
  });
  return (
    !!checks.length &&
    (rule.match === "all" ? checks.every(Boolean) : checks.some(Boolean))
  );
}
export function metricData(r: Row, p: Period, stamp: number) {
  const m = r.metrics[p],
    ready =
      m?.t === Math.floor(stamp / duration[p]) * duration[p] - duration[p];
  return {
    最新价: r.price,
    "24h涨幅": r.change,
    "24h成交额": r.vol,
    周期涨幅: ready ? m?.change : undefined,
    周期成交额: ready ? m?.amount : undefined,
    收盘量比: ready ? m?.ratio : undefined,
    现货市值: r.cap,
    资金费率: stamp - (r.fundAt || 0) < 120000 ? r.funding : undefined,
    ...(stamp - (r.oiAt || 0) < 600000 ? r.oiMetrics : {}),
  };
}
export function capFor(asset: string, table: Map<string, number>) {
  return (
    table.get(asset) ??
    table.get(asset.replace(/^(1000000|100000|10000|1000|1M)/, ""))
  );
}
export function price(v?: number) {
  return v == null || !Number.isFinite(v)
    ? "—"
    : v.toLocaleString("en-US", {
        maximumFractionDigits: v >= 100 ? 2 : v >= 1 ? 4 : v > 0.001 ? 6 : 10,
        minimumFractionDigits: v >= 100 ? 2 : 0,
      });
}
export function compact(v?: number) {
  if (v == null || !Number.isFinite(v)) return "—";
  return v >= 1e8
    ? (v / 1e8).toFixed(2) + "亿"
    : v >= 1e4
      ? (v / 10000).toFixed(1) + "万"
      : price(v);
}
export const pct = (v?: number, d = 2) =>
  v == null || !Number.isFinite(v)
    ? "—"
    : (v > 0 ? "+" : "") + v.toFixed(d) + "%";
export const stamp = (t: number) =>
  new Date(t).toLocaleString("zh-CN", { hour12: false });
export const fail = (e: unknown) =>
  e instanceof Error ? e.message : String(e);
export const groupHas = (p: Pref, group: string, key: string) =>
  !group ||
  group === "all" ||
  (group === "favorites" ? p.favorites : p.groups[group] || []).includes(key);
