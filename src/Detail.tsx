import React, { useState, useEffect } from "react";
import { View, Pressable, useWindowDimensions, Linking } from "react-native";
import {
  Star,
  Maximize2,
  Minimize2,
  Share2,
  Sparkles,
} from "lucide-react-native";
import {
  C,
  Row,
  Box,
  S,
  T,
  Btn,
  Tabs,
  Hint,
  Heading,
  Title,
  Screen,
  Empty,
  Go,
  guard,
  tint,
} from "./ui";
import { engine as E } from "./engine";
import { socket } from "./net";
import { Chart } from "./Chart";
import { Book, Ladder } from "./depth";
import { share } from "./storage";
import {
  Bar,
  Period,
  periods,
  label,
  price,
  pct,
  compact,
  ends,
  candle,
  mergeBars,
  fail,
  stamp,
} from "./core";
export function Detail({
  id,
  go,
  back,
}: {
  id: string;
  go: Go;
  back: () => void;
}) {
  const asset = E.rows.get(id);
  if (!asset)
    return (
      <>
        <Title back={back} text="交易对详情" />
        <Empty text="正在等待交易对清单" loading />
      </>
    );
  return <Body id={id} go={go} back={back} />;
}
function Body({ id, go, back }: { id: string; go: Go; back: () => void }) {
  const r = E.rows.get(id)!,
    m = r.market,
    symbol = r.symbol,
    fav = E.prefs.favorites.includes(id);
  const [tab, select] = useState("K 线"),
    [period, set] = useState<Period>("15m"),
    [bars, update] = useState<Bar[]>([]),
    [depth, book] = useState<Ladder>(),
    [status, notify] = useState("连接中"),
    [full, enlarge] = useState(false),
    [rev, retry] = useState(0);
  const size = useWindowDimensions(),
    ep = ends(E.prefs, m);
  useEffect(() => {
    E.setPriority(id, period);
    if (!E.online) return;
    let off = false,
      stop = () => {},
      timer: any,
      snapshot = 0,
      last = 0,
      staged: Bar[] = [],
      generation = 0;
    notify("同步中");
    update([]);
    book(undefined);
    function repeat(e: any) {
      if (off) return;
      stop();
      notify(fail(e) + " · 正在重新同步");
      book(undefined);
      clearTimeout(timer);
      timer = setTimeout(() => retry((v) => v + 1), 3500);
    }
    const get = (path: string, args: any) =>
      E.api.get(m, path, { symbol, ...args }, true);
    if (tab === "K 线") {
      get("/klines", { interval: period, limit: 300 })
        .then((x) => {
          if (!off) {
            staged = mergeBars(x.data.map(candle), staged);
            update(staged);
          }
        })
        .catch(repeat);
      stop = socket(
        ep.ws,
        [symbol.toLowerCase() + "@kline_" + period],
        (x) => {
          if (!x.k || x.s !== symbol) return;
          staged = mergeBars(staged, [candle(x.k)]);
          if (Date.now() - last > 500 || x.k.x) {
            last = Date.now();
            update(staged);
          }
        },
        (s) => {
          if (s === "重连中") repeat("推送断开");
          else notify(s);
        },
        () => E.api.paused[m] || 0,
      );
    } else if (tab === "盘口") {
      const b = new Book(m),
        buf: any[] = [];
      const push = (x: any) => {
        try {
          if (b.apply(x) && Date.now() - last > 300) {
            book(b.snapshot());
            last = Date.now();
            notify("盘口已同步");
          }
        } catch (e) {
          repeat(e);
        }
      };
      stop = socket(
        ep.depth,
        [symbol.toLowerCase() + "@depth@100ms"],
        (x) => {
          if (x.s !== symbol) return;
          if (snapshot === 2) {
            push(x);
            return;
          }
          buf.push(x);
          if (buf.length > 2000) {
            repeat("盘口缓冲超限");
            return;
          }
          if (snapshot === 0) {
            snapshot = 1;
            notify("校验盘口序列…");
            get("/depth", { limit: 1000 })
              .then((y) => {
                if (off) return;
                b.reset(y.data);
                snapshot = 2;
                for (const v of buf) push(v);
                buf.length = 0;
              })
              .catch(repeat);
          }
        },
        (s) => {
          if (s === "重连中") repeat("连接中断");
        },
        () => E.api.paused[m] || 0,
      );
    } else {
      notify("合约概览");
      E.derivatives();
    }
    return () => {
      off = true;
      stop();
      clearTimeout(timer);
    };
  }, [tab, period, id, rev, ep.ws, ep.rest, E.online]);
  const maximum = Math.max(
    1,
    ...[...(depth?.asks || []), ...(depth?.bids || [])].map((v) => v[1]),
  );
  const latest = bars.at(-1);
  function stat(k: string, v: string) {
    return (
      <View key={k} style={{ width: "47%", gap: 5 }}>
        <Hint>{k}</Hint>
        <T bold size={15} number>
          {v}
        </T>
      </View>
    );
  }
  const oi = !!r.oiAt && E.clock(m) - r.oiAt < 600000;
  return (
    <>
      <Title
        text={r.symbol}
        sub={label(m) + " · " + status}
        back={back}
        right={
          <>
            <Btn title="收藏" mode="plain" onPress={() => E.star(id)}>
              <Star
                color={fav ? "#dd9523" : C.sub}
                fill={fav ? "#ffbb44" : "transparent"}
                size={23}
              />
            </Btn>
            <Btn
              title="分享数据"
              mode="plain"
              onPress={() =>
                guard(() =>
                  share(symbol, {
                    symbol,
                    market: m,
                    source: ep,
                    period,
                    bars,
                    depth,
                    at: r.at,
                  }),
                )
              }
            >
              <Share2 size={21} color={C.sub} />
            </Btn>
          </>
        }
      />
      <Screen>
        {!full && (
          <Row>
            <View style={S.flex}>
              <T size={30} bold number>
                {price(r.price)}
              </T>
              <T size={14} bold color={tint(r.change)}>
                {E.clock(m) - r.at < 120000
                  ? pct(r.change) + "  24h"
                  : "行情已过期"}
              </T>
            </View>
            <Btn mode="soft" onPress={() => go("ai", id)}>
              <Row>
                <Sparkles size={16} color={C.green} />
                <T color={C.green} bold>
                  AI 分析
                </T>
              </Row>
            </Btn>
          </Row>
        )}
        {!full && (
          <Tabs
            items={m === "spot" ? ["K 线", "盘口"] : ["K 线", "盘口", "合约"]}
            value={tab}
            onChange={select}
          />
        )}
        {tab === "K 线" ? (
          <Box style={{ padding: 10 }}>
            <Tabs small items={periods} value={period} onChange={set} />
            <Row>
              <T color="#bb841a" size={12}>
                MA 7
              </T>
              <T color="#7864d9" size={12}>
                MA 25
              </T>
              <T color="#3281bb" size={12}>
                MA 99
              </T>
              <View style={S.flex} />
              <Btn
                title="调整图表高度"
                mode="plain"
                onPress={() => enlarge(!full)}
              >
                {full ? (
                  <Minimize2 color={C.sub} size={19} />
                ) : (
                  <Maximize2 color={C.sub} size={19} />
                )}
              </Btn>
            </Row>
            {bars.length ? (
              <Chart
                key={id + period}
                bars={bars}
                height={full ? Math.max(370, size.height - 310) : 320}
              />
            ) : (
              <Empty loading text={status} />
            )}
            <Pressable
              onPress={() => Linking.openURL("https://www.tradingview.com/")}
            >
              <Hint>
                成交额 {compact(latest?.q)} · 图表由 TradingView Lightweight
                Charts™ 提供
              </Hint>
            </Pressable>
          </Box>
        ) : tab === "盘口" ? (
          <Box>
            <Row style={{ justifyContent: "space-between" }}>
              <Hint>买量 / 买价</Hint>
              <Hint>卖价 / 卖量</Hint>
            </Row>
            {!depth ? (
              <Empty loading text={status} />
            ) : (
              depth.bids.map(([p, q], i) => {
                const a = depth.asks[i];
                if (!a) return null;
                return (
                  <Row key={i}>
                    {[false, true].map((sell) => {
                      const amt = sell ? a[1] : q;
                      return (
                        <Row
                          key={String(sell)}
                          style={{
                            flex: 1,
                            height: 23,
                            justifyContent: "space-between",
                            flexDirection: sell ? "row-reverse" : "row",
                            gap: 2,
                          }}
                        >
                          <View
                            style={{
                              position: "absolute",
                              height: "100%",
                              width: ((amt / maximum) * 100 + "%") as any,
                              ...(sell ? { left: 0 } : { right: 0 }),
                              backgroundColor: sell ? "#ffecef" : C.pale,
                            }}
                          />
                          <T size={11} lines={1} style={{ flexShrink: 1 }}>
                            {compact(amt)}
                          </T>
                          <T number size={12} color={sell ? C.red : C.green}>
                            {price(sell ? a[0] : p)}
                          </T>
                        </Row>
                      );
                    })}
                  </Row>
                );
              })
            )}
            <Hint>有限深度快照与增量同步，展示前 16 档。</Hint>
          </Box>
        ) : (
          <Box>
            <Heading>{r.contract}</Heading>
            <Row style={{ flexWrap: "wrap" }}>
              {stat(
                "资金费率",
                pct(
                  E.clock(m) - (r.fundAt || 0) < 120000 ? r.funding : undefined,
                  4,
                ),
              )}
              {stat("结算间隔", r.fundHours ? r.fundHours + " 小时" : "—")}
              {stat("持仓数量", compact(oi ? r.oi : undefined))}
              {stat("持仓名义价值", compact(oi ? r.value : undefined))}
              {oi &&
                Object.entries(r.oiMetrics || {}).map(([name, v]) =>
                  stat(name, pct(v)),
                )}
            </Row>
            <Hint>
              下次结算 {r.nextFund ? stamp(r.nextFund) : "—"} · 持仓按 5
              分钟统计
            </Hint>
          </Box>
        )}
        {!full && (
          <Box>
            <Heading>市场数据</Heading>
            <Row style={{ flexWrap: "wrap" }}>
              {stat("24h 最高", price(r.high))}
              {stat("24h 最低", price(r.low))}
              {stat("24h 成交额", compact(r.vol))}
              {stat("24h 成交量", compact(r.baseVol))}
              {stat("现货流通市值 USD", compact(r.cap))}
              {stat("计价币", r.quote)}
            </Row>
            <Hint>
              {ep.rest.slice(8)} · {ep.ws.split("/")[2]}
            </Hint>
          </Box>
        )}
      </Screen>
    </>
  );
}
