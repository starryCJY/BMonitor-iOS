import {
  markets,
  Market,
  Pref,
  Row,
  Period,
  periods,
  Bar,
  candle,
  Speed,
  measure,
  mergeBars,
  metricData,
  testRule,
  initial,
  groupHas,
  ends,
  capFor,
  fail,
  isQuiet,
  now,
  duration,
  price,
  pct,
  label,
} from "./core";
import { API, request, socket, wait } from "./net";
import { load, save } from "./storage";
import * as Haptics from "expo-haptics";
export type Review = {
  key: string;
  name: string;
  price: number;
  time: number;
  returns: Record<number, number>;
};
const intervals: Period[] = ["1m", "1h", "4h", "1d"];
type Channel = {
  stage: string;
  offset: number;
  last: number;
  error: string;
  sockets: Record<string, string>;
  left: number;
  run: number;
  lastMeta: number;
};
const channel = (): Channel => ({
  stage: "正在连接",
  offset: 0,
  last: 0,
  error: "",
  sockets: {},
  left: 0,
  run: 0,
  lastMeta: 0,
});
const prefix = (id: string) => id.split(":")[0] as Market;
export class Engine {
  prefs = initial;
  rows = new Map<string, Row>();
  status = { spot: channel(), futures: channel() };
  history = new Map<string, Bar[]>();
  caps = new Map<string, number>();
  capError = "";
  capsAt = 0;
  reviews: Review[] = [];
  private previous = new Map<string, any>();
  private locks = new Map<string, number>();
  private stops: Record<Market, Array<() => void>> = { spot: [], futures: [] };
  private timers: any[] = [];
  private active = false;
  private focus = "";
  private priority: Period = "1m";
  private pending = new Set<string>();
  private dirty = new Set<string>();
  private derivAt = 0;
  private derivBusy = false;
  private derivError = "";
  private capBusy = false;
  private warnAt = 0;
  private reload = 0;
  views: Record<string, Record<string, any>> = {};
  showForming = false;
  ready = false;
  toast = (message: string) => {};
  update = () => {};
  api = new API(
    () => this.prefs,
    () => {
      save("paused", JSON.stringify(this.api.paused)).catch(() => {});
    },
  );
  async init() {
    try {
      const [prefs, review, pause, views] = await Promise.all(
        ["preferences", "review", "paused", "views"].map(load),
      );
      if (prefs) this.prefs = validate(JSON.parse(prefs));
      if (review) this.reviews = JSON.parse(review);
      if (pause) this.api.paused = JSON.parse(pause);
      if (views) this.views = JSON.parse(views);
    } catch {
      this.toast("本地配置读取失败，已使用默认值");
    }
    this.ready = true;
    this.update();
  }
  rememberView(page: string, settings: Record<string, any>) {
    this.views[page] = settings;
    save("views", JSON.stringify(this.views)).catch(() => {});
  }
  async configure(changes: Partial<Pref>) {
    const old = this.prefs,
      p = validate({ ...old, ...changes });
    await save("preferences", JSON.stringify(p));
    this.prefs = p;
    if (this.active) {
      const both =
        old.scope !== p.scope ||
        JSON.stringify([old.quotes, old.rules, old.groups]) !==
          JSON.stringify([p.quotes, p.rules, p.groups]);
      const watchChanged = p.favorites.some(
        (k) =>
          !old.favorites.includes(k) &&
          !p.quotes.includes(this.rows.get(k)?.quote || ""),
      );
      if (both || watchChanged) this.connect("spot");
      if (both || watchChanged || old.rest !== p.rest || old.ws !== p.ws) {
        this.derivAt = 0;
        this.connect("futures");
      }
    }
    this.update();
  }
  star(id: string) {
    const f = this.prefs.favorites;
    this.configure({
      favorites: f.includes(id) ? f.filter((k) => k !== id) : [id, ...f],
    }).catch((e) => this.toast(fail(e)));
  }
  clock(m: Market) {
    return now() + this.status[m].offset;
  }
  setPriority(key: string, period: Period) {
    this.focus = key;
    this.priority = duration[period] < 3600000 ? "1m" : period;
  }
  get online() {
    return this.active;
  }
  start() {
    if (this.active || !this.ready) return;
    this.active = true;
    markets.forEach((m) => this.connect(m));
    this.capsRefresh();
    this.timers.push(
      setInterval(() => this.tick(), 1000),
      setInterval(() => this.flush(), 8000),
      setInterval(() => this.capsRefresh(), 600000),
    );
  }
  stop() {
    this.active = false;
    this.timers.forEach(clearInterval);
    this.timers = [];
    markets.forEach((m) => this.disconnect(m));
    this.flush();
  }
  disconnect(m: Market) {
    this.status[m].run++;
    this.stops[m].forEach((fn) => fn());
    this.stops[m] = [];
    this.status[m].sockets = {};
    this.status[m].last = 0;
    for (const r of this.rows.values())
      if (r.market === m) {
        r.speed = new Speed();
        r.at = 0;
      }
  }
  tracked(r: Row) {
    const p = this.prefs;
    return (
      p.scope === "all" ||
      p.quotes.includes(r.quote) ||
      p.favorites.includes(r.id) ||
      Object.values(p.groups).some((g) => g.includes(r.id)) ||
      p.rules.some(
        (q) =>
          q.enabled &&
          (q.market === "all" || q.market === r.market) &&
          groupHas(p, q.scope, r.id),
      )
    );
  }
  async connect(m: Market) {
    this.disconnect(m);
    if (!this.active) return;
    const st = this.status[m],
      run = st.run;
    const valid = () => this.active && st.run === run;
    const ep = ends(this.prefs, m);
    st.error = "";
    st.stage = "正在连接";
    st.left = 0;
    let retry = 3000;
    while (valid()) {
      try {
        const clock = await this.api.get(m, "/time", {}, true);
        if (!valid()) return;
        if (!Number.isFinite(clock.data.serverTime))
          throw Error("时钟同步失败");
        st.offset = clock.data.serverTime - now();
        const info = (await this.api.get(m, "/exchangeInfo", {}, true)).data;
        if (!valid()) return;
        const tick = (await this.api.get(m, "/ticker/24hr", {}, true)).data;
        if (!valid()) return;
        if (!info?.symbols?.length || !Array.isArray(tick) || !tick.length)
          throw Error("未取得交易清单");
        const listed = new Set<string>();
        for (const s of info.symbols) {
          if (
            s.status !== "TRADING" ||
            (m === "spot"
              ? s.isSpotTradingAllowed === false
              : !["USDT", "USDC"].includes(s.marginAsset))
          )
            continue;
          const id = m + ":" + s.symbol;
          listed.add(id);
          if (!this.rows.has(id))
            this.rows.set(id, {
              id,
              market: m,
              symbol: s.symbol,
              base: s.baseAsset,
              quote: s.quoteAsset,
              contract: s.contractType || "",
              price: 0,
              vol: 0,
              baseVol: 0,
              change: 0,
              at: 0,
              high: 0,
              low: 0,
              metrics: {},
              live: {},
              speed: new Speed(),
              cap: capFor(s.baseAsset, this.caps),
            });
        }
        if (!listed.size) throw Error("清单为空");
        for (const [id, r] of this.rows)
          if (r.market === m && !listed.has(id)) this.rows.delete(id);
        for (const x of tick) this.ticker(m, x, true);
        st.stage = "等待推送";
        st.error = "";
        st.lastMeta = now();
        this.update();
        const open = (
          key: string,
          streams: string[],
          accept: (v: any) => void,
        ) => {
          this.stops[m].push(
            socket(
              ep.ws,
              streams,
              (v) => {
                if (valid()) accept(v);
              },
              (state) => {
                if (!valid()) return;
                st.sockets[key] = state;
                if (key === "ticker") {
                  st.stage = state;
                  if (state !== "实时") {
                    st.last = 0;
                    for (const r of this.rows.values())
                      if (r.market === m) r.speed = new Speed();
                  }
                }
              },
              () => this.api.paused[m] || 0,
            ),
          );
        };
        open("ticker", ["!miniTicker@arr"], (data) => {
          if (!Array.isArray(data)) return;
          st.last = now();
          for (const x of data) this.ticker(m, x, false);
        });
        const all = Array.from(this.rows.values())
          .filter((r) => r.market === m && this.tracked(r))
          .sort((a, b) => b.vol - a.vol);
        for (let i = 0; i < all.length && valid(); i += 180) {
          const keys = all
            .slice(i, i + 180)
            .flatMap((r) =>
              intervals.map((p) => r.symbol.toLowerCase() + "@kline_" + p),
            );
          open("K" + i, keys, (x) => {
            if (x?.k && intervals.includes(x.k.i)) {
              const r = this.rows.get(m + ":" + x.s);
              if (r) this.receive(r, x.k.i, candle(x.k), x.k.x);
            }
          });
          await wait(240);
        }
        if (!valid()) return;
        this.backfill(m, valid).catch((e) => {
          if (valid()) st.error = fail(e);
        });
        return;
      } catch (e) {
        if (!valid()) return;
        st.error = fail(e);
        st.stage = "重试中";
        this.update();
        await wait(retry);
        retry = Math.min(60000, retry * 2);
      }
    }
  }
  ticker(m: Market, x: any, rest: boolean) {
    const r = this.rows.get(m + ":" + (rest ? x.symbol : x.s));
    if (!r) return;
    const t = +(rest ? x.closeTime : x.E),
      v = +(rest ? x.lastPrice : x.c);
    if (!(t >= r.at && v > 0 && Number.isFinite(v))) return;
    r.price = v;
    r.at = t;
    r.vol = +(rest ? x.quoteVolume : x.q);
    r.baseVol = +(rest ? x.volume : x.v);
    r.high = +(rest ? x.highPrice : x.h);
    r.low = +(rest ? x.lowPrice : x.l);
    r.change = rest
      ? +x.priceChangePercent
      : +x.o > 0
        ? (v / x.o - 1) * 100
        : 0;
    if (!rest && Math.abs(t - this.clock(m)) < 5000) r.speed.push(t, v);
  }
  receive(r: Row, p: Period, b: Bar, closed: boolean) {
    const k = r.id + "/" + p,
      a = this.history.get(k) || [];
    if (!a.length || b.t > a[a.length - 1].t) {
      a.push(b);
      if (a.length > (p === "1m" ? 332 : 34)) a.shift();
    } else if (a[a.length - 1].t === b.t) a[a.length - 1] = b;
    else return;
    this.history.set(k, a);
    if (closed) this.dirty.add(k);
    if (closed || this.prefs.preview || this.showForming)
      this.compute(
        r,
        p,
        a,
        closed ? b.t + duration[p] : this.clock(r.market),
        closed ? "closed" : "live",
      );
  }
  compute(
    r: Row,
    p: Period,
    bars: Bar[],
    t: number,
    mode: "closed" | "live" | "load",
  ) {
    for (const d of p === "1m" ? periods.slice(0, 3) : [p]) {
      if (mode === "closed" && t % duration[d] !== 0) continue;
      if (mode !== "live") r.metrics[d] = measure(bars, d, t);
      if (this.prefs.preview || this.showForming)
        r.live[d] = measure(bars, d, t, true);
      if (mode !== "load" && Math.abs(this.clock(r.market) - t) < 30000)
        this.check(r, d, mode);
    }
    if (p === "1m" && mode !== "live")
      r.spark = bars.slice(-60).map((b) => b.c);
  }
  async backfill(m: Market, valid: () => boolean) {
    const st = this.status[m];
    while (valid()) {
      const rows = Array.from(this.rows.values()).filter(
        (r) => r.market === m && this.tracked(r),
      );
      const fav = new Set(this.prefs.favorites);
      rows.sort(
        (a, b) =>
          Number(fav.has(b.id)) - Number(fav.has(a.id)) || b.vol - a.vol,
      );
      const jobs = rows.flatMap((r) => intervals.map((p) => ({ r, p })));
      const needed = (r: Row, p: Period) =>
        r.metrics[p]?.t !==
          Math.floor(this.clock(m) / duration[p]) * duration[p] - duration[p] ||
        r.metrics[p]?.ratio == null;
      const todo = jobs.filter((j) => needed(j.r, j.p));
      st.left = todo.length;
      for (let i = 0; i < todo.length && valid(); i++) {
        if (i % 32 === 0) {
          const score = ({ r, p }: (typeof todo)[number]) =>
            (r.id === this.focus || r.symbol === "BTCUSDT" ? 1e15 : 0) +
            (fav.has(r.id) ? 1e14 : 0) +
            (p === this.priority ? 1e13 : 0) +
            (p === "1m" ? 1e12 : 0) +
            Math.min(1e11, r.vol);
          const first = todo
            .slice(i)
            .sort((a, b) => score(b) - score(a))
            .slice(0, 32);
          for (let z = 0; z < first.length; z++) {
            const idx = todo.indexOf(first[z], i + z);
            [todo[i + z], todo[idx]] = [todo[idx], todo[i + z]];
          }
        }
        const { r, p } = todo[i],
          k = r.id + "/" + p;
        st.left = todo.length - i;
        if (!needed(r, p)) continue;
        try {
          if (!this.pending.has(k)) {
            this.pending.add(k);
            const saved = await load("bars:" + k).catch(() => null);
            if (!valid()) return;
            if (saved) {
              const arr = mergeBars(
                JSON.parse(saved),
                this.history.get(k) || [],
                p === "1m" ? 332 : 34,
              );
              this.history.set(k, arr);
              this.compute(r, p, arr, this.clock(m), "load");
            }
          }
          if (!needed(r, p)) continue;
          const payload = await this.api.get(m, "/klines", {
            symbol: r.symbol,
            interval: p,
            limit: p === "1m" ? 330 : 32,
          });
          if (!valid()) return;
          const bars = mergeBars(
            payload.data.map(candle),
            this.history.get(k) || [],
            p === "1m" ? 332 : 34,
          );
          this.history.set(k, bars);
          this.compute(r, p, bars, this.clock(m), "load");
          this.dirty.add(k);
          st.error = "";
        } catch (e) {
          if (!valid()) return;
          st.error = fail(e);
          await wait(2000);
        }
      }
      if (!valid()) return;
      st.left = 0;
      await wait(30000);
    }
  }
  private flush() {
    for (const k of Array.from(this.dirty).slice(0, 120)) {
      this.dirty.delete(k);
      const a = this.history.get(k);
      if (a) save("bars:" + k, JSON.stringify(a)).catch(() => {});
    }
  }
  async capsRefresh() {
    if (this.capBusy) return;
    this.capBusy = true;
    try {
      const raw = JSON.parse(
        await request(
          "https://www.binance.com/bapi/apex/v1/friendly/apex/marketing/complianceSymbolList",
        ),
      );
      const table = new Map<string, number>();
      for (const x of raw.data)
        if (
          !x.onlyFutures &&
          !x.hideTokenInfo &&
          x.marketCap > 0 &&
          (!table.has(x.baseAsset) || x.symbol.endsWith("USDT"))
        )
          table.set(x.baseAsset, +x.marketCap);
      if (!table.size) throw Error("未匹配市值");
      this.caps = table;
      this.capsAt = now();
      this.capError = "";
      for (const r of this.rows.values()) r.cap = capFor(r.base, table);
    } catch (e) {
      this.capError = fail(e);
    } finally {
      this.capBusy = false;
    }
  }
  private tick() {
    for (const m of markets) {
      const st = this.status[m];
      if (st.last && now() - st.last > 10000) st.stage = "推送延迟";
      if (st.lastMeta && now() - st.lastMeta > 600000 && st.stage === "实时") {
        st.lastMeta = now();
        this.refreshCatalog(m).catch(() => {});
      }
    }
    // The all-market stream omits unchanged symbols. Only carry a confirmed
    // live price forward while this connection is still delivering events.
    for (const r of this.rows.values()) {
      const s = this.status[r.market];
      if (!r.speed.last) continue;
      if (
        !s.last ||
        now() - s.last > 5000 ||
        this.clock(r.market) - r.speed.last > 5000
      )
        r.speed = new Speed();
      else r.speed.push(this.clock(r.market), r.price);
    }
    if (
      !this.derivBusy &&
      now() - this.derivAt > 60000 &&
      this.status.futures.last
    )
      this.derivatives();
    if (
      this.prefs.enabled &&
      this.prefs.rules.some((q) => q.enabled && q.mode === "live")
    )
      for (const r of this.rows.values()) this.check(r, "1m", "tick");
    if (++this.reload % 30 === 0) this.review();
    if (this.capsAt && now() - this.capsAt > 86400000) {
      this.caps.clear();
      this.capsAt = 0;
      for (const r of this.rows.values()) r.cap = undefined;
    }
    this.update();
  }
  async refreshCatalog(m: Market) {
    const info = (await this.api.get(m, "/exchangeInfo")).data;
    const live = info.symbols.filter(
      (s: any) =>
        s.status === "TRADING" &&
        (m === "spot"
          ? s.isSpotTradingAllowed !== false
          : ["USDC", "USDT"].includes(s.marginAsset)),
    );
    if (
      live.length &&
      (live.length !==
        Array.from(this.rows.values()).filter((r) => r.market === m).length ||
        live.some((s: any) => !this.rows.has(m + ":" + s.symbol)))
    )
      this.connect(m);
  }
  async derivatives() {
    if (this.derivBusy) return;
    this.derivBusy = true;
    this.derivAt = now();
    const run = this.status.futures.run;
    try {
      const get = async (path: string, params = {}) =>
        (await this.api.get("futures", path, params)).data;
      const all = await get("/premiumIndex");
      for (const v of all) {
        const r = this.rows.get("futures:" + v.symbol);
        if (r && v.lastFundingRate !== "") {
          r.funding = +v.lastFundingRate * 100;
          r.fundAt = +v.time || now();
          r.nextFund = +v.nextFundingTime;
        }
      }
      const rules = await get("/fundingInfo").catch(() => []);
      for (const v of rules) {
        const r = this.rows.get("futures:" + v.symbol);
        if (r) r.fundHours = +v.fundingIntervalHours;
      }
      const score = (r: Row) =>
        r.id === this.focus
          ? 1e16
          : this.prefs.favorites.includes(r.id)
            ? 1e15
            : r.vol;
      const picks = Array.from(this.rows.values())
        .filter(
          (r) =>
            r.market === "futures" &&
            r.contract === "PERPETUAL" &&
            (!r.oiAt || now() - r.oiAt >= 300000),
        )
        .sort((a, b) => score(b) - score(a))
        .slice(0, this.prefs.samples);
      for (const r of picks) {
        if (!this.active || run !== this.status.futures.run) return;
        const data = await get("/futures/data/openInterestHist", {
          symbol: r.symbol,
          period: "5m",
          limit: 13,
        });
        const last = data[data.length - 1];
        if (!last) continue;
        r.oi = +last.sumOpenInterest;
        r.value = +last.sumOpenInterestValue;
        r.oiAt = +last.timestamp;
        r.oiMetrics = {};
        for (const [n, tag] of [
          [1, "5m"],
          [3, "15m"],
          [12, "1h"],
        ] as const) {
          const b = data.find(
            (x: any) => +x.timestamp === r.oiAt! - n * 300000,
          );
          if (b?.sumOpenInterest > 0)
            r.oiMetrics[tag + "持仓变化"] =
              (r.oi / b.sumOpenInterest - 1) * 100;
          if (b?.sumOpenInterestValue > 0)
            r.oiMetrics[tag + "持仓价值变化"] =
              (r.value / b.sumOpenInterestValue - 1) * 100;
        }
      }
      this.derivError = "";
    } catch (e) {
      this.derivError = fail(e);
    } finally {
      this.derivBusy = false;
    }
  }
  get derivativeStatus() {
    return this.derivError;
  }
  check(r: Row, p: Period, mode: "closed" | "live" | "tick") {
    const pref = this.prefs,
      t = this.clock(r.market);
    if (!pref.enabled || t - r.at > 120000 || !r.price) return;
    const v = mode === "live" ? r.live[p] : r.metrics[p];
    if (
      mode !== "tick" &&
      v &&
      r.vol >= pref.min24 &&
      pref.quotes.includes(r.quote)
    ) {
      if (
        pref.windows.includes(p) &&
        v.ratio != null &&
        v.ratio >= pref.ratio[p] &&
        v.amount >= pref.amount[p] &&
        (mode === "closed" ||
          (pref.preview && v.progress * 100 >= pref.progress))
      )
        this.signal(
          r,
          p + (mode === "live" ? " 盘中预估" : " 收盘放量"),
          p + " " + v.ratio.toFixed(2) + "×",
          pref.cooldown,
          mode === "live",
        );
      if (
        mode === "closed" &&
        pref.price.includes(p) &&
        Math.abs(v.change) >= pref.change
      )
        this.signal(r, p + " 价格异动", pct(v.change), pref.cooldown);
    }
    if (mode === "live") return;
    for (const rule of pref.rules) {
      if (
        !rule.enabled ||
        (rule.market !== "all" && r.market !== rule.market) ||
        !groupHas(pref, rule.scope, r.id) ||
        (mode === "closed"
          ? rule.mode !== "closed" || rule.period !== p
          : rule.mode !== "live")
      )
        continue;
      const id = rule.id + r.id,
        d = metricData(r, rule.period, t),
        ok = testRule(rule, d, this.previous.get(id));
      this.previous.set(id, d);
      if (ok) this.signal(r, rule.name, price(r.price), rule.cooldown);
    }
  }
  signal(r: Row, name: string, msg: string, sec: number, preview = false) {
    const key = r.id + name,
      t = now();
    if ((this.locks.get(key) || 0) > t) return;
    this.locks.set(
      key,
      t + (preview ? Math.max(sec * 1000, 60000) : sec * 1000),
    );
    if (!preview) {
      this.reviews.unshift({
        key: r.id,
        name,
        price: r.price,
        time: t,
        returns: {},
      });
      this.reviews.length = Math.min(this.reviews.length, 200);
      this.saveReview();
    }
    if (!isQuiet(this.prefs, new Date()) && t - this.warnAt > 2800) {
      this.warnAt = t;
      this.toast(
        label(r.market) +
          " · " +
          r.symbol +
          " " +
          name +
          " " +
          msg +
          (preview ? " 未确认" : ""),
      );
      if (this.prefs.haptic)
        Haptics.notificationAsync(
          Haptics.NotificationFeedbackType.Warning,
        ).catch(() => {});
    }
  }
  private saveReview() {
    save("review", JSON.stringify(this.reviews)).catch(() => {});
  }
  review() {
    let changed = false;
    for (const item of this.reviews) {
      const r = this.rows.get(item.key);
      if (!r || !r.at || Math.abs(this.clock(r.market) - r.at) > 30000)
        continue;
      for (const h of [1, 4, 24]) {
        const delta = now() - item.time - h * 3600000;
        if (delta >= 0 && delta < 120000 && item.returns[h] == null) {
          item.returns[h] = (r.price / item.price - 1) * 100;
          changed = true;
        }
      }
    }
    if (changed) this.saveReview();
  }
}
export function validate(value: Partial<Pref>): Pref {
  const p = { ...initial };
  for (const key of Object.keys(initial) as Array<keyof Pref>)
    if (Object.prototype.hasOwnProperty.call(value, key))
      Object.assign(p, { [key]: value[key] });
  if (
    !["official", "pipai"].includes(p.rest) ||
    !["official", "me"].includes(p.ws)
  )
    throw Error("无效来源");
  for (const [field, v] of Object.entries(initial))
    if (typeof v !== typeof (p as any)[field]) throw Error("设置格式错误");
  for (const n of [
    p.min24,
    p.change,
    p.cooldown,
    p.progress,
    p.samples,
    p.inPrice,
    p.outPrice,
    p.tokens,
    p.daily,
    ...periods.flatMap((d) => [p.ratio[d], p.amount[d]]),
  ])
    if (!Number.isFinite(n) || n < 0) throw Error("请输入有效的非负数");
  if (
    p.tokens < 256 ||
    p.tokens > 65536 ||
    p.samples < 1 ||
    p.samples > 50 ||
    p.progress < 5 ||
    p.progress > 90 ||
    p.cooldown < 60 ||
    p.cooldown > 86400 ||
    p.change <= 0 ||
    periods.some((d) => p.ratio[d] <= 1)
  )
    throw Error(
      "量比须大于 1，冷却 60–86400 秒，预估进度 5–90%，采样 1–50，Token 256–65536",
    );
  if (![p.start, p.end].every((s) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s)))
    throw Error("时间格式应为 HH:mm");
  if (
    !Array.isArray(p.quotes) ||
    !p.quotes.length ||
    !p.quotes.every((v) => typeof v === "string") ||
    !Array.isArray(p.windows) ||
    !Array.isArray(p.price) ||
    !p.groups ||
    Array.isArray(p.groups) ||
    ![...p.windows, ...p.price].every((v) => periods.includes(v))
  )
    throw Error("请检查计价币与周期");
  if (
    !Array.isArray(p.favorites) ||
    !p.favorites.every((v) => typeof v === "string") ||
    !Object.values(p.groups).every(
      (g) => Array.isArray(g) && g.every((v) => typeof v === "string"),
    ) ||
    !Array.isArray(p.rules) ||
    !p.rules.every(
      (q) =>
        typeof q.name === "string" &&
        typeof q.id === "string" &&
        typeof q.scope === "string" &&
        ["live", "closed"].includes(q.mode) &&
        ["all", "any"].includes(q.match) &&
        ["spot", "futures", "all"].includes(q.market) &&
        Number.isFinite(q.cooldown) &&
        q.cooldown >= 0 &&
        periods.includes(q.period) &&
        Array.isArray(q.conditions) &&
        q.conditions.length &&
        q.conditions.every(
          (c) =>
            typeof c.key === "string" &&
            typeof c.op === "string" &&
            Number.isFinite(c.value),
        ),
    )
  )
    throw Error("分组或规则格式不正确");
  return p;
}
export const engine = new Engine();
