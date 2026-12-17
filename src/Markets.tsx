import React, { useState, useEffect } from "react";
import {
  View,
  Pressable,
  FlatList,
  RefreshControl,
  useWindowDimensions,
} from "react-native";
import {
  Search,
  Settings2,
  Star,
  SlidersHorizontal,
  ArrowUpRight,
  Activity,
  Download,
  Check,
} from "lucide-react-native";
import {
  C,
  Row,
  Box,
  S,
  T,
  Btn,
  Field,
  Tabs,
  Hint,
  Heading,
  Title,
  Sheet,
  Spark,
  MarketSwitch,
  Coin,
  Empty,
  Go,
  guard,
  tint,
  Toggle,
} from "./ui";
import { engine as E } from "./engine";
import { share } from "./storage";
import {
  Row as Asset,
  Market,
  Period,
  periods,
  speeds,
  label,
  price,
  pct,
  compact,
  duration,
  groupHas,
  now,
} from "./core";
const columns = ["最新价", "涨跌幅", "成交额", "现货市值", "量比", "成交量"];
function Hero({ m, rows, go }: { m: Market; rows: Asset[]; go: Go }) {
  const btc = E.rows.get(m + ":BTCUSDT"),
    width = useWindowDimensions().width;
  const up = rows.filter((x) => x.change > 0).length,
    down = rows.filter((x) => x.change < 0).length;
  const state = E.status[m],
    fresh = now() - state.last < 10000;
  return (
    <Box
      style={{
        backgroundColor: C.dark,
        padding: 18,
        gap: 13,
        overflow: "hidden",
      }}
    >
      <Row>
        <View
          style={{
            height: 7,
            width: 7,
            borderRadius: 4,
            backgroundColor: fresh ? C.mint : "#fed280",
          }}
        />
        <T size={12} color="#c1e1d8">
          {fresh ? "实时行情" : state.stage} · {rows.length} 个交易对
        </T>
        <View style={S.flex} />
        <Pressable hitSlop={10} onPress={() => go("health")}>
          <Activity size={19} color="#aad8cc" />
        </Pressable>
      </Row>
      <Pressable disabled={!btc} onPress={() => btc && go("detail", btc.id)}>
        <Row>
          <View style={{ flex: 1, gap: 5 }}>
            <T color="#c1e1d8" size={13} bold>
              BTC / USDT
            </T>
            <T color="#fff" size={width < 375 ? 24 : 29} number bold lines={1}>
              {price(btc?.at ? btc.price : undefined)}
            </T>
            <T
              size={13}
              bold
              color={!btc || btc.change >= 0 ? C.mint : "#ff98a2"}
            >
              {btc && E.clock(m) - btc.at < 120000
                ? pct(btc.change) + "  24h"
                : "等待更新"}
            </T>
          </View>
          <View style={{ alignItems: "flex-end", gap: 3 }}>
            {btc?.spark?.length ? (
              <>
                <Spark
                  points={btc.spark}
                  width={Math.min(167, width * 0.32)}
                  height={66}
                  color={btc.spark.at(-1)! >= btc.spark[0] ? C.mint : "#ff9ca9"}
                />
                <T size={10} color="#afcfc4">
                  最近 60 分钟
                </T>
              </>
            ) : (
              <T size={12} color="#acd4c9">
                等待分钟线
              </T>
            )}
          </View>
        </Row>
      </Pressable>
      <Row style={{ gap: 3 }}>
        <View
          style={{
            height: 5,
            borderRadius: 4,
            backgroundColor: C.mint,
            flex: up || 0.001,
          }}
        />
        <View
          style={{
            height: 5,
            borderRadius: 4,
            backgroundColor: "#ff8995",
            flex: down || 0.001,
          }}
        />
      </Row>
      <Row style={{ marginTop: -5, justifyContent: "space-between" }}>
        <T size={12} color="#c0f7df">
          上涨 {up}
        </T>
        <T size={12} color="#ffd2d7">
          下跌 {down}
        </T>
      </Row>
    </Box>
  );
}
export function Markets({ page, go }: { page: string; go: Go }) {
  const home = page === "home",
    radar = page === "radar",
    favs = page === "favorites";
  const saved = E.views[page] || {};
  const [market, setMarket] = useState<Market | "all">(
    saved.market ?? (radar || favs ? "all" : "spot"),
  );
  const [query, search] = useState(""),
    [showSearch, show] = useState(false),
    [group, g] = useState<string>(
      saved.group &&
        Object.prototype.hasOwnProperty.call(E.prefs.groups, saved.group)
        ? saved.group
        : favs
          ? "favorites"
          : saved.group === "favorites"
            ? "favorites"
            : "all",
    );
  const [mode, rank] = useState<string>(saved.mode ?? "涨幅榜"),
    [period, per] = useState<Period | "24h">(
      saved.period ?? (radar ? "1m" : "24h"),
    ),
    [windowSec, setSec] = useState<number>(saved.windowSec ?? 60);
  const [sort, sortBy] = useState<string>(
      saved.sort ?? (home ? "涨跌幅" : radar ? "量比" : "成交额"),
    ),
    [asc, order] = useState<boolean>(saved.asc ?? false),
    [quote, q] = useState<string>(saved.quote ?? (favs ? "全部" : "USDT"));
  const [filter, setFilter] = useState(false),
    [min, minimum] = useState<string>(saved.min ?? ""),
    [preview, setLive] = useState(false),
    [only, match] = useState<boolean>(saved.only ?? true);
  const [extra, setExtra] = useState<string>(saved.extra ?? "成交额");
  const speed = home && mode.includes("速"),
    sub = period === "24h" ? "1m" : period;
  useEffect(() => {
    E.setPriority("", sub);
  }, [sub]);
  useEffect(() => {
    E.showForming = preview;
    return () => {
      E.showForming = false;
    };
  }, [preview]);
  useEffect(() => {
    if (
      group !== "all" &&
      group !== "favorites" &&
      !Object.prototype.hasOwnProperty.call(E.prefs.groups, group)
    )
      g(favs ? "favorites" : "all");
  }, [group, E.prefs.groups]);
  useEffect(() => {
    E.rememberView(page, {
      market,
      group,
      mode,
      period,
      windowSec,
      sort,
      asc,
      quote,
      min,
      only,
      extra,
    });
  }, [
    page,
    market,
    group,
    mode,
    period,
    windowSec,
    sort,
    asc,
    quote,
    min,
    only,
    extra,
  ]);
  const data = Array.from(E.rows.values()).filter(
    (r) =>
      (market === "all" || r.market === market) &&
      r.price > 0 &&
      (quote === "全部" || r.quote === quote) &&
      r.vol >= Number(min || 0) &&
      (!favs || E.prefs.favorites.includes(r.id)) &&
      groupHas(E.prefs, group, r.id) &&
      r.symbol.includes(query.trim().toUpperCase()),
  );
  const clocks = { spot: E.clock("spot"), futures: E.clock("futures") };
  const valid = (r: Asset) =>
    speed
      ? !!r.speed.last && Math.abs(clocks[r.market] - r.speed.last) <= 5000
      : Math.abs(clocks[r.market] - r.at) < 120000;
  const samples = new Map(
    data.map(
      (r) =>
        [
          r.id,
          speed ? r.speed.sample(windowSec, clocks[r.market]) : undefined,
        ] as const,
    ),
  );
  const metric = (r: Asset) => {
    const v = preview ? r.live[sub] : r.metrics[sub],
      sz = duration[sub];
    if (
      v &&
      v.t === Math.floor(E.clock(r.market) / sz) * sz - (preview ? 0 : sz)
    )
      return v;
  };
  function val(r: Asset, k: string) {
    if (!valid(r)) return;
    switch (k) {
      case "涨跌幅":
        return speed
          ? samples.get(r.id)?.perMinute
          : period === "24h"
            ? r.change
            : metric(r)?.change;
      case "成交额":
        return period === "24h" || speed ? r.vol : metric(r)?.amount;
      case "成交量":
        return r.baseVol;
      case "最新价":
        return r.price;
      case "量比":
        return metric(r)?.ratio;
      case "现货市值":
        return r.cap;
    }
  }
  const key = sort;
  const rows = data.filter((r) => {
    if (home) {
      const v = val(r, "涨跌幅");
      return v != null && (mode.includes("跌") ? v < 0 : v > 0);
    }
    if (radar) {
      const v = metric(r);
      return (
        valid(r) &&
        v?.ratio != null &&
        (!preview || v.progress * 100 >= E.prefs.progress) &&
        (!only ||
          (v.ratio >= E.prefs.ratio[sub] &&
            v.amount >= E.prefs.amount[sub] &&
            r.vol >= E.prefs.min24))
      );
    }
    return true;
  });
  if (home) {
    rows.sort(
      (a, b) =>
        (mode.includes("跌") ? 1 : -1) *
        (val(a, "涨跌幅")! - val(b, "涨跌幅")!),
    );
    if (speed) rows.splice(50);
  }
  rows.sort((a, b) => {
    const x = val(a, key),
      y = val(b, key);
    return x == null
      ? y == null
        ? 0
        : 1
      : y == null
        ? -1
        : (asc ? 1 : -1) * (x - y);
  });
  const choose = (k: string) => {
    if (sort === k) order(!asc);
    else {
      sortBy(k);
      order(false);
    }
  };
  const sorting = (k: string) => k + (k === key ? (asc ? " ↑" : " ↓") : "");
  const status =
    market === "all" ? [E.status.spot, E.status.futures] : [E.status[market]];
  const error = status.find((s) => s.error)?.error;
  const header = (
    <>
      <Title
        text={home ? "币监控" : favs ? "我的自选" : radar ? "放量雷达" : "行情"}
        right={
          <>
            {!favs && !radar && <MarketSwitch value={market} set={setMarket} />}
            <Btn
              title="搜索"
              mode="plain"
              onPress={() => {
                show(!showSearch);
                search("");
              }}
            >
              <Search color={C.ink} size={22} />
            </Btn>
            <Btn
              title="筛选与导出"
              mode="plain"
              onPress={() => setFilter(true)}
            >
              <SlidersHorizontal color={C.ink} size={21} />
            </Btn>
          </>
        }
      />
      <View style={{ paddingHorizontal: 16, gap: 10, paddingBottom: 5 }}>
        {(radar || favs) && (
          <Row>
            <MarketSwitch all value={market} set={setMarket} />
            <View style={S.flex} />
            {favs ? (
              <Btn mode="plain" onPress={() => go("groups")}>
                管理分组
              </Btn>
            ) : (
              <Btn mode="plain" onPress={() => go("settings", "监控")}>
                设置阈值
              </Btn>
            )}
          </Row>
        )}
        {showSearch && (
          <Field
            value={query}
            set={search}
            placeholder="输入币种或交易对"
            style={{ backgroundColor: C.white }}
          />
        )}
        {home && (
          <>
            <Hero go={go} m={market as Market} rows={data.filter(valid)} />
            <Tabs
              items={["涨幅榜", "跌幅榜", "实时涨速", "实时跌速"]}
              value={mode}
              onChange={(v: string) => {
                rank(v);
                sortBy("涨跌幅");
                order(v.includes("跌"));
              }}
            />
          </>
        )}
        {radar && (
          <Row>
            <Tabs
              small
              items={["收盘确认", "盘中预估"]}
              value={preview ? "盘中预估" : "收盘确认"}
              onChange={(x) => setLive(x === "盘中预估")}
            />
            <View style={S.flex} />
            <Btn mode="plain" onPress={() => match(!only)}>
              {only ? "仅达标 ✓" : "全部量比"}
            </Btn>
          </Row>
        )}
        {favs && (
          <Tabs
            small
            items={["favorites", ...Object.keys(E.prefs.groups)]}
            labels={["全部自选", ...Object.keys(E.prefs.groups)]}
            value={group}
            onChange={g}
          />
        )}
        {speed ? (
          <Tabs
            small
            items={speeds}
            labels={["15 秒", "30 秒", "1 分钟", "3 分钟", "5 分钟"]}
            value={windowSec}
            onChange={setSec}
          />
        ) : (
          <Tabs
            small
            items={radar ? periods : ["24h", ...periods]}
            value={period}
            onChange={per}
          />
        )}
        {speed && (
          <Hint>
            每分钟涨跌 · 就绪 {[...samples.values()].filter(Boolean).length}/
            {data.length} · 最快 50 对
          </Hint>
        )}
        {radar && (
          <Hint>
            {preview
              ? "盘中线性估算 · 尚未收盘"
              : "最近完整周期 ÷ 前 20 个周期均值"}{" "}
            · 已就绪 {data.filter((r) => metric(r)?.ratio != null).length}/
            {data.length}
          </Hint>
        )}
        {(quote !== "USDT" && !favs) || min || (group !== "all" && !favs) ? (
          <Hint>
            {quote} · 24h 成交额 ≥ {compact(+min)} · {rows.length} 对
          </Hint>
        ) : null}
        {!!error && (
          <Pressable onPress={() => go("health")}>
            <Hint warn>{error} · 查看连接</Hint>
          </Pressable>
        )}
        <Row style={{ gap: 8, paddingHorizontal: 10, paddingVertical: 6 }}>
          <Pressable
            style={{ flex: 1.34 }}
            onPress={() => choose(speed ? "涨跌幅" : extra)}
          >
            <T size={11} color={C.sub} lines={1}>
              币种 / {speed ? "采样时长" : sorting(extra)}
            </T>
          </Pressable>
          <Pressable
            style={{ flex: 1, alignItems: "flex-end" }}
            onPress={() => choose("最新价")}
          >
            <T size={11} color={C.sub}>
              {sorting("最新价")}
            </T>
          </Pressable>
          <Pressable
            style={{ width: 81, alignItems: "flex-end" }}
            onPress={() => choose(radar ? "量比" : "涨跌幅")}
          >
            <T size={11} color={C.sub}>
              {speed
                ? "涨跌/分" + (key === "涨跌幅" ? (asc ? " ↑" : " ↓") : "")
                : sorting(radar ? "量比" : "涨跌幅")}
            </T>
          </Pressable>
        </Row>
      </View>
    </>
  );
  return (
    <View style={{ flex: 1 }}>
      <FlatList
        data={rows}
        keyExtractor={(r) => r.id}
        ListHeaderComponent={header}
        initialNumToRender={12}
        windowSize={6}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{ paddingBottom: 22 }}
        renderItem={({ item: r, index }) => {
          const delta = val(r, "涨跌幅"),
            ratio = metric(r)?.ratio,
            side = val(r, extra),
            stale = !valid(r);
          return (
            <Pressable
              onPress={() => go("detail", r.id)}
              onLongPress={() => E.star(r.id)}
              style={({ pressed }) => ({
                marginHorizontal: 16,
                backgroundColor: pressed ? C.pale : C.white,
                paddingHorizontal: 11,
                borderTopLeftRadius: index === 0 ? 16 : 0,
                borderTopRightRadius: index === 0 ? 16 : 0,
                borderBottomLeftRadius: index === rows.length - 1 ? 16 : 0,
                borderBottomRightRadius: index === rows.length - 1 ? 16 : 0,
              })}
            >
              <Row
                style={{
                  gap: 8,
                  minHeight: 69,
                  borderTopWidth: index ? Style.hairlineWidth : 0,
                  borderColor: C.line,
                }}
              >
                <Row style={{ flex: 1.34, gap: 8 }}>
                  <Coin base={r.base} />
                  <View style={{ flex: 1, gap: 5 }}>
                    <Row style={{ gap: 3 }}>
                      <T size={15} bold lines={1} style={{ flexShrink: 1 }}>
                        {r.base}
                      </T>
                      {E.prefs.favorites.includes(r.id) && (
                        <Star size={12} color="#e3a83f" fill="#e3a83f" />
                      )}
                    </Row>
                    <T size={11} color={C.sub} lines={1}>
                      {market === "all" ? label(r.market) + " " : ""}
                      {r.quote}
                      {speed
                        ? " · " + samples.get(r.id)?.elapsed.toFixed(1) + "s"
                        : ""}
                      {r.symbol.includes("_")
                        ? " " + r.symbol.split("_")[1]
                        : ""}
                    </T>
                  </View>
                </Row>
                <View style={{ flex: 1, alignItems: "flex-end", gap: 4 }}>
                  <T
                    number
                    size={15}
                    lines={1}
                    bold
                    color={stale ? C.dim : C.ink}
                  >
                    {price(r.price)}
                  </T>
                  <T color={C.sub} number size={11} lines={1}>
                    {stale
                      ? "已过期"
                      : extra === "量比"
                        ? side == null
                          ? "—"
                          : side.toFixed(2) + "×"
                        : compact(side)}
                  </T>
                </View>
                <View style={{ width: 81, alignItems: "center", gap: 3 }}>
                  <View
                    style={{
                      alignSelf: "stretch",
                      borderRadius: 9,
                      backgroundColor: radar
                        ? "#fff3dc"
                        : delta == null
                          ? "#eef2f4"
                          : delta >= 0
                            ? C.pale
                            : "#ffebee",
                      paddingVertical: 9,
                    }}
                  >
                    <T
                      size={14}
                      style={{ textAlign: "center" }}
                      lines={1}
                      number
                      color={radar ? C.amber : tint(delta)}
                      bold
                    >
                      {radar ? ratio?.toFixed(2) + "×" : pct(delta)}
                    </T>
                  </View>
                  {speed && (
                    <T color={tint(delta)} size={11}>
                      区间 {pct(samples.get(r.id)?.change)}
                    </T>
                  )}
                  {radar && (
                    <T color={tint(delta)} size={11}>
                      {pct(delta)}
                    </T>
                  )}
                </View>
              </Row>
            </Pressable>
          );
        }}
        ListEmptyComponent={
          <Empty
            loading={!data.length && !error && !E.rows.size}
            text={
              error && !data.length
                ? "当前来源连接失败，请在设置中检查数据源。"
                : favs && !data.length
                  ? "暂无匹配的自选。长按行情行即可收藏。"
                  : !data.length
                    ? E.rows.size
                      ? "没有匹配的交易对"
                      : "正在读取交易对清单…"
                    : speed
                      ? "等待连续实时行情，窗口为 " + windowSec + " 秒"
                      : radar
                        ? "暂无符合条件的放量，历史正在按需补齐。"
                        : "暂无匹配结果，历史数据会逐步补齐。"
            }
            press={error ? () => go("settings") : undefined}
          />
        }
      />
      {filter && (
        <Sheet title="筛选与显示" close={() => setFilter(false)}>
          <Box>
            <Heading>计价币</Heading>
            <Tabs
              small
              items={["USDT", "USDC", "全部"]}
              value={quote}
              onChange={q}
            />
            <Heading>24h 最低成交额</Heading>
            <Field
              numeric
              placeholder="不限"
              value={min}
              set={(s) => {
                if (/^\d*\.?\d*$/.test(s)) minimum(s);
              }}
            />
            {!favs && (
              <>
                <Heading>分组</Heading>
                <Tabs
                  small
                  items={["all", "favorites", ...Object.keys(E.prefs.groups)]}
                  labels={["全市场", "自选", ...Object.keys(E.prefs.groups)]}
                  value={group}
                  onChange={g}
                />
              </>
            )}
            <Heading>价格下方显示</Heading>
            <Tabs
              small
              items={["成交额", "现货市值", "成交量", "量比"]}
              value={extra}
              onChange={setExtra}
            />
            {
              <>
                <Heading>排序</Heading>
                <Tabs small items={columns} value={sort} onChange={sortBy} />
                <Toggle name="从低到高" value={asc} set={order} />
              </>
            }
            <Btn
              mode="soft"
              onPress={() =>
                guard(() =>
                  share(
                    "Market",
                    rows.map((r) => ({
                      symbol: r.symbol,
                      market: r.market,
                      at: r.at,
                      price: r.price,
                      change: speed
                        ? samples.get(r.id)?.change
                        : val(r, "涨跌幅"),
                      speed: speed
                        ? { windowSec, ...samples.get(r.id) }
                        : undefined,
                      volume: r.vol,
                      metric: metric(r),
                      cap: r.cap,
                    })),
                  ),
                )
              }
            >
              导出当前结果
            </Btn>
            <Btn
              mode="plain"
              onPress={() => {
                q(favs ? "全部" : "USDT");
                minimum("");
                search("");
                g(favs ? "favorites" : "all");
                setExtra("成交额");
                sortBy(home ? "涨跌幅" : radar ? "量比" : "成交额");
                order(home && mode.includes("跌"));
              }}
            >
              重置筛选与排序
            </Btn>
            <Btn onPress={() => setFilter(false)}>
              查看 {rows.length} 个交易对
            </Btn>
          </Box>
        </Sheet>
      )}
    </View>
  );
}
import { StyleSheet as Style } from "react-native";
