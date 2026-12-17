import { strFromU8, unzipSync } from "fflate";
import { Period, Market, Bar, candle, duration, now, fail } from "./core";
import { engine as E } from "./engine";
import { request } from "./net";
const names: Record<string, string> = {
  SP500: "标普 500",
  NASDAQCOM: "纳斯达克综合",
  VIXCLS: "VIX",
  DGS10: "美债 10 年收益率 %",
  DTWEXBGS: "美元贸易加权指数",
  DFEDTARL: "联邦基金目标下限 %",
  DFEDTARU: "联邦基金目标上限 %",
  PAYEMS: "非农就业人数（千人）",
  UNRATE: "失业率 %",
  CPIAUCSL: "CPI 指数",
  PCEPILFE: "核心 PCE 指数",
};
const fed = "https://www.federalreserve.gov",
  bls = "https://www.bls.gov/schedule/news_release/bls.ics";
import { cleanText as text, fedItems, beaDates } from "./official";
export type Macro = {
  at: number;
  series: {
    name: string;
    date: string;
    value: number;
    delta?: number;
    url: string;
  }[];
  events: { time: string; title: string; url: string }[];
  policy: { title: string; url: string; date: string; excerpt?: string }[];
  gaps: string[];
};
export let macroCache: Macro | undefined;
export async function getMacro(force = false) {
  if (!force && macroCache && now() - macroCache.at < 300000) return macroCache;
  const result: Macro = {
    at: now(),
    series: [],
    events: [],
    policy: [],
    gaps: [],
  };
  const fred = async () => {
    const c = new AbortController(),
      timer = setTimeout(() => c.abort(), 16000);
    try {
      const url =
        "https://fred.stlouisfed.org/graph/fredgraph.csv?id=" +
        Object.keys(names).join(",") +
        "&cosd=" +
        new Date(now() - 550 * 86400000).toISOString().slice(0, 10);
      const res = await fetch(url, { signal: c.signal });
      if (!res.ok) throw Error("HTTP " + res.status);
      const raw = new Uint8Array(await res.arrayBuffer());
      if (raw.length > 6000000) throw Error("导出过大");
      const csvs =
        raw[0] === 80 && raw[1] === 75
          ? Object.values(
              unzipSync(raw, {
                filter: (f) =>
                  f.name.endsWith(".csv") && f.originalSize < 3000000,
              }),
            )
          : [raw];
      for (const csv of csvs) {
        const lines = strFromU8(csv).trim().split(/\r?\n/),
          fields = lines.shift()!.split(",");
        fields.forEach((k, i) => {
          if (!names[k]) return;
          const rows = lines
            .map((l) => l.split(","))
            .filter((v) => v[i] && Number.isFinite(+v[i]))
            .slice(-2);
          if (!rows.length) return;
          const last = rows.at(-1)!;
          result.series.push({
            name: names[k],
            date: last[0],
            value: +last[i],
            delta: rows.length > 1 ? +last[i] - Number(rows[0][i]) : undefined,
            url: "https://fred.stlouisfed.org/series/" + k,
          });
        });
      }
      if (!result.series.length) throw Error("无有效观测");
    } finally {
      clearTimeout(timer);
    }
  };
  const labor = async () => {
    const data = await request(bls);
    for (const e of data.split("BEGIN:VEVENT").slice(1)) {
      const title = e.match(/SUMMARY:(.*)/)?.[1],
        dt = e.match(/DTSTART[^:]*:(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)\d\d(Z)?/);
      if (
        !title ||
        !dt ||
        !/Employment Situation|Consumer Price Index|Producer Price Index|JOLTS|Job Openings/i.test(
          title,
        )
      )
        continue;
      const time =
        dt[1] +
        "-" +
        dt[2] +
        "-" +
        dt[3] +
        " " +
        dt[4] +
        ":" +
        dt[5] +
        (dt[6] ? " UTC" : " 美东");
      result.events.push({
        time,
        title: title
          .replace("Employment Situation", "非农就业报告")
          .replace("Consumer Price Index", "消费者价格指数"),
        url: bls,
      });
    }
    if (!result.events.length) throw Error("无可识别日程");
  };
  const policy = async () => {
    const rss = await request(fed + "/feeds/press_monetary.xml");
    result.policy.push(...fedItems(rss));
    if (!result.policy.length) throw Error("暂无政策正文");
    const latest = result.policy.find((p) =>
      p.title.toLowerCase().includes("statement"),
    );
    if (latest) {
      const html = await request(latest.url);
      latest.excerpt = text(
        html
          .split('id="article"')
          .at(-1)!
          .split("For media inquiries")[0]
          .replace(/<script[\s\S]*?<\/script>/gi, ""),
      ).slice(0, 3800);
    }
  };
  const calendar = async () => {
    const url = fed + "/monetarypolicy/fomccalendars.htm",
      html = await request(url);
    let count = 0;
    for (const group of html.split(/(?=20\d\d FOMC Meetings)/)) {
      const y = group.match(/^(20\d\d) FOMC Meetings/)?.[1];
      if (!y) continue;
      for (const row of group.split("fomc-meeting__month").slice(1)) {
        const mo = text(row.split("</div>")[0].split(">").slice(1).join(">"))
            .split("/")
            .pop(),
          day = row.match(
            /fomc-meeting__date[^>]*>\s*(?:\d+\s*-\s*)?(\d+)/,
          )?.[1];
        if (!mo || !day) continue;
        const t = Date.parse(mo + " " + day + ", " + y + " 12:00:00 GMT");
        if (Number.isFinite(t)) {
          count++;
          result.events.push({
            title: "FOMC 议息会议结束日",
            time: new Date(t).toISOString().slice(0, 10) + " 美国日期",
            url,
          });
        }
      }
    }
    if (!count) throw Error("未取得议息日期");
  };
  const bea = async () => {
    const urls = ["https://www.bea.gov/news/schedule/full"];
    if (new Date().getUTCMonth() >= 10)
      urls.push("https://www.bea.gov/news/schedule/next-year");
    const entries = await Promise.allSettled(
      urls.map(async (url) => beaDates(await request(url), url)),
    );
    const dates = entries.flatMap((v) =>
      v.status === "fulfilled" ? v.value : [],
    );
    if (!dates.length) throw Error("未取得个人收入与支出日程");
    result.events.push(...dates);
  };
  const tasks = await Promise.allSettled([
    fred(),
    labor(),
    policy(),
    calendar(),
    bea(),
  ]);
  tasks.forEach((v, i) => {
    if (v.status === "rejected")
      result.gaps.push(
        ["FRED", "BLS", "美联储声明", "议息日历", "BEA"][i] +
          " · " +
          fail(v.reason),
      );
  });
  result.events = result.events
    .filter(
      (v) =>
        v.time.slice(0, 10) >=
        new Date(now() - 30 * 86400000).toISOString().slice(0, 10),
    )
    .sort((a, b) => a.time.localeCompare(b.time))
    .slice(0, 28);
  macroCache = result;
  return result;
}
export function indicators(bars: Bar[], p: Period, t: number) {
  const step = duration[p],
    end = Math.floor(t / step) * step;
  const closed = bars.filter((b) => b.t < end);
  if (
    closed.length < 26 ||
    closed.at(-1)?.t !== end - step ||
    closed.slice(-26).some((v, i) => v.t !== end - (26 - i) * step)
  )
    throw Error(p + " 收盘数据过期或存在缺口");
  const last = closed.at(-1)!,
    prior = closed.slice(-21, -1),
    base = prior.reduce((s, b) => s + b.q, 0) / 20;
  const ema = (n: number) =>
    closed.reduce((x, b) => x + ((b.c - x) * 2) / (n + 1), closed[0].c);
  let gain = 0,
    loss = 0,
    tr = 0;
  for (let i = closed.length - 14; i < closed.length; i++) {
    const b = closed[i],
      c = closed[i - 1].c;
    gain += Math.max(0, b.c - c);
    loss += Math.max(0, c - b.c);
    tr += Math.max(b.h - b.l, Math.abs(b.h - c), Math.abs(b.l - c));
  }
  return {
    last,
    closeTime: end - 1,
    ema12: ema(12),
    ema26: ema(26),
    rsi14Simple: gain + loss ? (100 * gain) / (gain + loss) : 50,
    atr14: tr / 14,
    ratio: base ? last.q / base : null,
    buyShare: last.q ? last.buy / last.q : null,
    closes: closed.slice(-12).map((x) => x.c),
    forming: bars.at(-1)?.t === end ? bars.at(-1) : null,
  };
}
export const horizons: Record<string, Period[]> = {
  超短线: ["1m", "5m", "15m"],
  日内: ["15m", "1h"],
  波段: ["4h", "1d"],
  综合: ["15m", "1h", "4h", "1d"],
};
export async function collect(
  m: Market,
  symbols: string[],
  h: string,
  signal: AbortSignal,
  status: (v: string) => void,
) {
  const sources: any[] = [],
    gaps: string[] = [],
    targets: any[] = [];
  const check = () => {
    if (signal.aborted) throw Error("已停止");
  };
  const get = async (
    market: Market,
    symbol: string,
    path: string,
    extra: any = {},
    optional = false,
  ) => {
    check();
    try {
      const r = await E.api.get(market, path, { symbol, ...extra }, true);
      check();
      if (r.captured - r.started > 15000) throw Error("获取延迟过大");
      sources.push({ symbol, source: r.url, at: r.captured, ...extra });
      return r.data;
    } catch (e) {
      if (!optional) throw e;
      gaps.push(symbol + path + " " + fail(e));
      return null;
    }
  };
  status("核对市场背景与宏观资料…");
  const macro = await getMacro(true);
  const btc = await get(
    "spot",
    "BTCUSDT",
    "/klines",
    { interval: "1h", limit: 80 },
    true,
  );
  let benchmark;
  try {
    if (btc) benchmark = indicators(btc.map(candle), "1h", E.clock("spot"));
  } catch {
    gaps.push("BTC 基准不完整");
  }
  for (const symbol of symbols) {
    status("采集 " + symbol + " · " + h + " K 线");
    const target: any = { symbol, market: m, periods: {} };
    for (const p of horizons[h]) {
      const d = await get(m, symbol, "/klines", { interval: p, limit: 120 });
      target.periods[p] = indicators(d.map(candle), p, E.clock(m));
    }
    if (m === "futures") {
      const stats = { period: "5m", limit: 12 };
      target.mark = await get(m, symbol, "/premiumIndex", {}, true);
      target.oi = await get(m, symbol, "/openInterest", {}, true);
      target.oiHistory = await get(
        m,
        symbol,
        "/futures/data/openInterestHist",
        stats,
        true,
      );
      target.longShort = await get(
        m,
        symbol,
        "/futures/data/globalLongShortAccountRatio",
        stats,
        true,
      );
    }
    targets.push(target);
  }
  status("复核报价与盘口时效…");
  for (const target of targets) {
    const ticker = await get(m, target.symbol, "/ticker/24hr");
    const depth = await get(m, target.symbol, "/depth", { limit: 20 });
    if (
      !depth.bids?.length ||
      !depth.asks?.length ||
      !(+depth.bids[0][0] < +depth.asks[0][0]) ||
      !(+ticker.lastPrice > 0)
    )
      throw Error("报价或盘口异常");
    target.ticker = ticker;
    target.depth = {
      bids: depth.bids,
      asks: depth.asks,
      event: depth.E || null,
      receivedAt: E.clock(m),
    };
  }
  check();
  for (const a of targets) {
    const t = E.clock(m);
    if (
      !a.ticker.closeTime ||
      Math.abs(t - a.ticker.closeTime) > 15000 ||
      Math.abs(t - (a.depth.event || a.depth.receivedAt)) > 10000
    )
      throw Error(a.symbol + " 行情过期，已停止发送");
    for (const p of horizons[h])
      if (
        a.periods[p].closeTime !==
        Math.floor(t / duration[p]) * duration[p] - 1
      )
        throw Error("跨过收盘边界，请重试");
  }
  return {
    targets,
    benchmark,
    macro,
    sources,
    gaps: [...gaps, ...macro.gaps],
    at: now(),
  };
}
export async function model(messages: any[], key: string, signal: AbortSignal) {
  const p = E.prefs;
  const body: any = {
    model: p.model,
    messages,
    max_tokens: p.tokens,
    stream: false,
  };
  if (!["deepseek-chat", "deepseek-reasoner"].includes(p.model))
    body.thinking = { type: p.thinking ? "enabled" : "disabled" };
  if (p.web)
    body.tools = [
      { type: "deepseek_web_search" },
      { type: "deepseek_read_url" },
    ];
  const raw = JSON.parse(
    await request(
      "https://api.deepseek.com/chat/completions",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + key,
        },
        body: JSON.stringify(body),
        signal,
      },
      240000,
    ),
  );
  const choice = raw.choices?.[0];
  if (!choice?.message?.content) throw Error("模型没有返回正文");
  return {
    answer: choice.message.content as string,
    cut: choice.finish_reason === "length",
    usage: raw.usage,
    model: raw.model,
  };
}
