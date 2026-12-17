import React, { useState } from "react";
import { Alert, Platform, View, Pressable, Linking } from "react-native";
import {
  Activity,
  Layers,
  Database,
  Settings2,
  ChartCandlestick,
  ClipboardList,
  CalendarDays,
  FolderOpen,
  ChevronRight,
  CloudDownload,
  SquareArrowOutUpRight,
  Server,
} from "lucide-react-native";
import {
  T,
  C,
  S,
  Row,
  Box,
  Hint,
  Heading,
  Btn,
  Line,
  Sheet,
  Title,
  Tabs,
  Screen,
  Toggle,
  Field,
  Go,
  guard,
  Empty,
  tint,
} from "./ui";
import { engine as E, validate } from "./engine";
import {
  Period,
  Pref,
  periods,
  markets,
  label,
  Market,
  Rule,
  price,
  pct,
  compact,
  ends,
  stamp,
  metricData,
  testRule,
  now,
  fail,
} from "./core";
import { load, save, share, pick, readKey, writeKey } from "./storage";
import { mcp, request } from "./net";
import catalog from "./catalog.json";
export const secrets = { key: "", mcp: "", mcpUrl: "" };
export function confirm(title: string, body: string, yes: () => void) {
  if (Platform.OS === "web") {
    if (window.confirm(title + " " + body)) yes();
    return;
  }
  Alert.alert(title, body, [
    { text: "取消", style: "cancel" },
    { text: "确认", onPress: yes },
  ]);
}
export function More({ go }: { go: Go }) {
  const blocks = [
    [
      ["health", "监控健康", "连接状态、数据来源与历史进度", Activity],
      ["settings", "偏好设置", "切换行情源、监控周期及 AI 模型", Settings2],
    ],
    [
      ["groups", "自选分组", "管理常看的币种组合", FolderOpen],
      ["rules", "组合规则", "价格、量比、资金费率与持仓条件", Layers],
      [
        "derivatives",
        "合约研究",
        "资金费率与 5 分钟持仓统计",
        ChartCandlestick,
      ],
      ["macro", "宏观日历", "美股、非农、通胀与美联储", CalendarDays],
      ["review", "信号复盘", "1 小时、4 小时和 24 小时表现", ClipboardList],
    ],
    [
      ["query", "数据查询", "行情接口与增强资讯", Database],
      ["backup", "数据维护", "本机备份、恢复与诊断", CloudDownload],
    ],
  ] as const;
  return (
    <>
      <Title
        text="工作台"
        right={
          <Btn mode="plain" onPress={() => go("settings")}>
            <Settings2 color={C.ink} />
          </Btn>
        }
      />
      <Screen>
        {blocks.map((group, i) => (
          <Box key={i} style={{ gap: 7 }}>
            {group.map(([page, name, detail, Icon], j) => (
              <View key={page}>
                {j > 0 && <View style={S.divider} />}
                <Line
                  name={name}
                  detail={detail}
                  icon={
                    <View
                      style={{
                        padding: 9,
                        borderRadius: 12,
                        backgroundColor: C.pale,
                      }}
                    >
                      <Icon color={C.green} size={20} />
                    </View>
                  }
                  onPress={() => go(page)}
                />
              </View>
            ))}
          </Box>
        ))}
        <Hint>
          BMonitor 1.0 · 仅前台监控，退出或锁屏后暂停。只读行情，无交易功能。
        </Hint>
      </Screen>
    </>
  );
}
const swap = <A,>(arr: A[], item: A) =>
  arr.includes(item) ? arr.filter((k) => k !== item) : [...arr, item];
function NumberBox({
  name,
  value,
  change,
}: {
  name: string;
  value: number;
  change: (n: number) => void;
}) {
  const [str, set] = useState(String(value));
  return (
    <Row>
      <T style={S.flex}>{name}</T>
      <Field
        style={{ width: 122, textAlign: "right" }}
        value={str}
        set={(s) => {
          set(s);
          change(s.trim() === "" ? NaN : Number(s));
        }}
        numeric
      />
    </Row>
  );
}
export function Settings({
  back,
  tabName,
}: {
  back: () => void;
  tabName: string;
}) {
  const [tab, set] = useState(tabName || "数据源"),
    [p, edit] = useState(E.prefs),
    [d, period] = useState<Period>("1m"),
    [key, keySet] = useState(secrets.key),
    [token, tokenSet] = useState(secrets.mcp),
    [msg, say] = useState("");
  const patch = (obj: Partial<Pref>) => {
    edit((old) => ({ ...old, ...obj }));
    say("有未保存的修改");
  };
  const num = (name: string, k: keyof Pref) => (
    <NumberBox
      key={k}
      name={name}
      value={p[k] as number}
      change={(v) => patch({ [k]: v })}
    />
  );
  const tog = (name: string, k: keyof Pref) => (
    <Toggle key={k} name={name} value={!!p[k]} set={(v) => patch({ [k]: v })} />
  );
  const commit = async () => {
    const clean = validate({
      ...p,
      favorites: E.prefs.favorites,
      groups: E.prefs.groups,
      rules: E.prefs.rules,
    });
    if (clean.mcp && !/^https:\/\/[^/?#@\s]+(?:\/[^?#]*)?$/.test(clean.mcp))
      throw Error("MCP 必须使用不带密钥的 HTTPS 地址");
    if (clean.web && clean.model !== "deepseek-flash")
      throw Error("请为此模型关闭联网检索");
    if (clean.remember !== E.prefs.remember || key !== secrets.key)
      await writeKey(clean.remember ? key.trim() : "");
    await E.configure(clean);
    secrets.key = key.trim();
    secrets.mcp = token.trim();
    secrets.mcpUrl = p.mcp;
    say("设置已保存");
    E.toast("设置已保存");
  };
  return (
    <>
      <Title
        text="偏好设置"
        back={back}
        right={<Btn onPress={() => guard(commit)}>保存</Btn>}
      />
      <Screen>
        <Tabs
          items={["数据源", "监控", "提醒", "AI 模型"]}
          value={tab}
          onChange={set}
        />
        {!!msg && <Hint>{msg}</Hint>}
        {tab === "数据源" && (
          <>
            <Box>
              <Heading>U 本位合约</Heading>
              <Hint>交易对清单、快照与历史 K 线 · REST</Hint>
              <Tabs
                small
                items={["official", "pipai"]}
                labels={["币安官方", "PipAI 第三方镜像"]}
                value={p.rest}
                onChange={(rest) => patch({ rest })}
              />
              <T bold>{ends(p, "futures").rest.slice(8)}</T>
              {p.rest === "pipai" && (
                <Hint warn>
                  镜像会收到查询币种与参数，仅发送公开行情请求。基差等部分统计项不可用。
                </Hint>
              )}
              <View style={S.divider} />
              <Hint>实时行情与盘口 · WebSocket</Hint>
              <Tabs
                small
                items={["official", "me"]}
                labels={["币安官方", "备用地址"]}
                value={p.ws}
                onChange={(ws) => patch({ ws })}
              />
              <T bold>{ends(p, "futures").ws.split("/")[2]}</T>
              {p.ws === "me" && (
                <Hint warn>该备用地址未列入官方接口文档。</Hint>
              )}
              <Hint>
                保存后仅重连所选来源。iPhone 遵循本机网络和 VPN
                设置，无法由应用强制绕过系统代理。
              </Hint>
            </Box>
            <Box>
              <Heading>现货</Heading>
              <T>data-api.binance.vision</T>
              <T>data-stream.binance.vision</T>
            </Box>
            <Box>
              <Heading>独立 MCP 服务</Heading>
              <Hint>仅查询中心使用。连接自有的可信服务，令牌仅本次有效。</Hint>
              <Field
                value={p.mcp}
                set={(mcp) => {
                  patch({ mcp });
                  tokenSet("");
                }}
                placeholder="https://…/mcp"
              />
              <Field
                value={token}
                set={tokenSet}
                secure
                placeholder="访问令牌"
              />
              {tog("查询优先使用 MCP", "pluginFirst")}
            </Box>
          </>
        )}
        {tab === "监控" && (
          <>
            <Box>
              <Heading>历史扫描范围</Heading>
              <Tabs
                small
                items={["stable", "all"]}
                labels={["计价币与关注分组", "全市场"]}
                value={p.scope}
                onChange={(scope) => patch({ scope })}
              />
              <Row>
                {["USDT", "USDC"].map((k) => (
                  <Btn
                    key={k}
                    mode={p.quotes.includes(k) ? "dark" : "soft"}
                    onPress={() => patch({ quotes: swap(p.quotes, k) })}
                  >
                    {k}
                  </Btn>
                ))}
              </Row>
              {num("最低 24h 成交额", "min24")}
              {num("持仓采样数量", "samples")}
              <Hint>
                首次启动按成交额和自选顺序补齐历史。全市场模式会增加流量和耗电。
              </Hint>
            </Box>
            <Box>
              <Heading>放量与涨跌阈值</Heading>
              <Tabs small items={periods} value={d} onChange={period} />
              <Toggle
                name={"监控 " + d + " 放量"}
                value={p.windows.includes(d)}
                set={() => patch({ windows: swap(p.windows, d) })}
              />
              <NumberBox
                key={d + "r"}
                name="最低量比"
                value={p.ratio[d]}
                change={(v) => patch({ ratio: { ...p.ratio, [d]: v } })}
              />
              <NumberBox
                key={d + "v"}
                name="最低周期成交额"
                value={p.amount[d]}
                change={(v) => patch({ amount: { ...p.amount, [d]: v } })}
              />
              <Toggle
                name={"监控 " + d + " 涨跌"}
                value={p.price.includes(d)}
                set={() => patch({ price: swap(p.price, d) })}
              />
              {num("涨跌幅绝对值 %", "change")}
              {tog("盘中预估", "preview")}
              {p.preview && num("最低周期进度 %", "progress")}
              <Hint>
                预估仅按已过时间线性推算。收盘量比使用前 20 个完整周期。
              </Hint>
            </Box>
          </>
        )}
        {tab === "提醒" && (
          <Box>
            <Heading>前台提醒</Heading>
            {tog("启用应用内提醒", "enabled")}
            {tog("触感反馈", "haptic")}
            {num("冷却时间（秒）", "cooldown")}
            {tog("定时静音", "quiet")}
            {p.quiet && (
              <Row>
                <Field
                  style={S.flex}
                  value={p.start}
                  set={(start) => patch({ start })}
                />
                <T>至</T>
                <Field
                  style={S.flex}
                  value={p.end}
                  set={(end) => patch({ end })}
                />
              </Row>
            )}
            <Hint>
              静音时段使用手机时间，仅抑制提示。锁屏后不保持行情连接。
            </Hint>
          </Box>
        )}
        {tab === "AI 模型" && (
          <Box>
            <Heading>DeepSeek</Heading>
            <Field secure value={key} set={keySet} placeholder="API Key" />
            <Field
              value={p.model}
              set={(model) => patch({ model })}
              placeholder="模型名称"
            />
            <Btn
              mode="soft"
              onPress={() =>
                guard(async () => {
                  if (!key) throw Error("请填写密钥");
                  const x = JSON.parse(
                    await request("https://api.deepseek.com/models", {
                      headers: { Authorization: "Bearer " + key.trim() },
                    }),
                  );
                  say("连接成功 · " + x.data.map((t: any) => t.id).join(" / "));
                })
              }
            >
              测试连接并查看可用模型
            </Btn>
            {Platform.OS !== "web" && tog("钥匙串保存密钥", "remember")}
            {tog("深度思考", "thinking")}
            {tog("联网检索", "web")}
            {num("输出 Token 上限", "tokens")}
            {num("每日请求上限，0 不限", "daily")}
            {num("输入单价 / 百万", "inPrice")}
            {num("输出单价 / 百万", "outPrice")}
            <Hint>
              提问时会向 api.deepseek.com
              发送问题、近期上下文和公开行情快照，可能产生模型费用。密钥不进入备份。
            </Hint>
          </Box>
        )}
      </Screen>
    </>
  );
}
export function Health({ back, go }: { back: () => void; go: Go }) {
  return (
    <>
      <Title
        text="监控健康"
        back={back}
        right={
          <Btn mode="plain" onPress={() => go("settings")}>
            切换来源
          </Btn>
        }
      />
      <Screen>
        {markets.map((m) => {
          const s = E.status[m],
            ep = ends(E.prefs, m),
            rows = [...E.rows.values()].filter((r) => r.market === m),
            streams = Object.values(s.sockets);
          return (
            <Box key={m}>
              <Row>
                <Heading>{label(m)}</Heading>
                <View style={S.flex} />
                <T bold color={s.stage === "实时" ? C.green : C.amber}>
                  {s.stage}
                </T>
              </Row>
              <Hint>
                {ep.rest.slice(8)} · {ep.ws.split("/")[2]}
              </Hint>
              <T>
                {rows.length} 对　{streams.filter((z) => z === "实时").length}/
                {streams.length} 条推送活跃　待补 {s.left}
              </T>
              <Row style={{ flexWrap: "wrap" }}>
                {periods.map((p) => (
                  <View key={p} style={{ width: "29%", gap: 4 }}>
                    <Hint>{p} 就绪</Hint>
                    <T bold>
                      {rows.filter((r) => r.metrics[p]?.ratio != null).length}
                    </T>
                  </View>
                ))}
              </Row>
              <Hint>最后推送 {s.last ? stamp(s.last) : "等待连接"}</Hint>
              {!!s.error && <Hint warn>{s.error}</Hint>}
              {E.api.paused[m] > now() && (
                <Hint warn>接口暂停至 {stamp(E.api.paused[m])}</Hint>
              )}
              <Btn mode="soft" onPress={() => E.connect(m)}>
                重新连接
              </Btn>
            </Box>
          );
        })}
        <Hint>
          现货市值 · {E.capError || E.caps.size + " 个币种"}　持仓采样 ·{" "}
          {E.derivativeStatus || "按需刷新"}
        </Hint>
      </Screen>
    </>
  );
}
export function Groups({ back }: { back: () => void }) {
  const [name, set] = useState(""),
    [members, change] = useState(""),
    [old, previous] = useState("");
  const clear = () => {
    set("");
    change("");
    previous("");
  };
  const apply = async () => {
    const n = name.trim();
    if (
      !n ||
      n.length > 32 ||
      n === "all" ||
      n === "favorites" ||
      n in Object.prototype ||
      (n !== old && n in E.prefs.groups)
    )
      throw Error("请填写不重复的分组名称");
    const groups = { ...E.prefs.groups };
    if (old) delete groups[old];
    const ids = members
      .trim()
      .split(/[\s,，]+/)
      .filter(Boolean)
      .flatMap((x) => {
        const v = x
          .toUpperCase()
          .replace("合约:", "FUTURES:")
          .replace("现货:", "SPOT:");
        const matches = Array.from(E.rows.values()).filter(
          (r) => r.id.toUpperCase() === v || r.symbol === v,
        );
        if (!matches.length) throw Error("未匹配 " + x);
        return matches.map((r) => r.id);
      });
    groups[n] = Array.from(new Set(ids));
    await E.configure({
      groups,
      rules: E.prefs.rules.map((q) =>
        old && q.scope === old ? { ...q, scope: n } : q,
      ),
    });
    clear();
  };
  return (
    <>
      <Title back={back} text="自选分组" />
      <Screen>
        <Box>
          <Field value={name} set={set} placeholder="分组名称" />
          <Field
            multi
            value={members}
            set={change}
            placeholder="BTCUSDT, 现货:ETHUSDT, 合约:SOLUSDT"
          />
          <Hint>
            不写市场前缀会加入所有匹配交易对。也可以先在行情列表长按收藏。
          </Hint>
          <Btn mode="soft" onPress={() => change(E.prefs.favorites.join(", "))}>
            填入当前自选
          </Btn>
          <Btn onPress={() => guard(apply)}>
            {old ? "保存修改" : "新建分组"}
          </Btn>
          {!!old && (
            <Btn mode="plain" onPress={clear}>
              取消编辑
            </Btn>
          )}
        </Box>
        {Object.entries(E.prefs.groups).map(([k, v]) => (
          <Box key={k}>
            <Heading>
              {k} · {v.length}
            </Heading>
            <Hint>{v.join("  ")}</Hint>
            <Row>
              <Btn
                mode="soft"
                onPress={() => {
                  previous(k);
                  set(k);
                  change(v.join(", "));
                }}
              >
                编辑
              </Btn>
              <Btn
                mode="danger"
                onPress={() =>
                  confirm("删除分组", k, () =>
                    guard(async () => {
                      if (E.prefs.rules.some((r) => r.scope === k))
                        throw Error("请先修改引用此分组的规则");
                      const groups = { ...E.prefs.groups };
                      delete groups[k];
                      await E.configure({ groups });
                      clear();
                    }),
                  )
                }
              >
                删除
              </Btn>
            </Row>
          </Box>
        ))}
      </Screen>
    </>
  );
}
export function draftRule(): Rule {
  return {
    id: String(now()),
    name: "",
    scope: "favorites",
    enabled: false,
    market: "all",
    period: "5m",
    mode: "closed",
    match: "all",
    cooldown: 600,
    conditions: [{ key: "收盘量比", op: ">=", value: 3 }],
  };
}
export function Rules({ back }: { back: () => void }) {
  const [q, edit] = useState<Rule>(),
    rules = E.prefs.rules;
  const patch = (v: Partial<Rule>) => edit({ ...q!, ...v });
  const saveRules = (rules: Rule[]) => E.configure({ rules });
  return (
    <>
      <Title
        text="组合规则"
        back={back}
        right={<Btn onPress={() => edit(draftRule())}>新建</Btn>}
      />
      <Screen>
        <Hint>
          多条件可选择同时满足或任一满足。首次观测只建立穿越基准，缺失指标不会触发。
        </Hint>
        {!rules.length && <Empty text="从一条自选币种的放量规则开始" />}
        {rules.map((r) => (
          <Box key={r.id}>
            <Toggle
              name={r.name}
              value={r.enabled}
              set={(enabled) =>
                guard(() =>
                  saveRules(
                    rules.map((o) => (o.id === r.id ? { ...o, enabled } : o)),
                  ),
                )
              }
            />
            <Hint>
              {r.period} · {r.mode === "live" ? "实时" : "收盘"} ·{" "}
              {r.conditions
                .map((c) => c.key + c.op + c.value)
                .join(r.match === "all" ? " 且 " : " 或 ")}
            </Hint>
            <Row>
              <Btn mode="soft" onPress={() => edit(r)}>
                编辑
              </Btn>
              <Btn
                mode="danger"
                onPress={() =>
                  confirm("删除规则", r.name, () =>
                    guard(() => saveRules(rules.filter((x) => x.id !== r.id))),
                  )
                }
              >
                删除
              </Btn>
            </Row>
          </Box>
        ))}
      </Screen>
      {q && (
        <Sheet title="配置条件" close={() => edit(undefined)}>
          <Box>
            <Field
              value={q.name}
              set={(name) => patch({ name })}
              placeholder="规则名称"
            />
            <Tabs
              small
              items={["all", "spot", "futures"]}
              labels={["全部市场", "现货", "U 本位"]}
              value={q.market}
              onChange={(market) => patch({ market })}
            />
            <Tabs
              small
              items={["favorites", "all", ...Object.keys(E.prefs.groups)]}
              labels={["自选", "全部交易对", ...Object.keys(E.prefs.groups)]}
              value={q.scope}
              onChange={(scope) => patch({ scope })}
            />
            <Tabs
              small
              items={periods}
              value={q.period}
              onChange={(period) => patch({ period })}
            />
            <Tabs
              small
              items={["closed", "live"]}
              labels={["收盘检查", "实时检查"]}
              value={q.mode}
              onChange={(mode) => patch({ mode })}
            />
            <Tabs
              small
              items={["all", "any"]}
              labels={["同时满足", "任意满足"]}
              value={q.match}
              onChange={(match) => patch({ match })}
            />
            {q.conditions.map((c, i) => {
              const set = (x: any) =>
                patch({
                  conditions: q.conditions.map((v, j) =>
                    i === j ? { ...v, ...x } : v,
                  ),
                });
              return (
                <View key={i + c.key} style={{ gap: 6 }}>
                  <View style={S.divider} />
                  <Tabs
                    small
                    items={[
                      "最新价",
                      "24h涨幅",
                      "24h成交额",
                      "周期涨幅",
                      "周期成交额",
                      "收盘量比",
                      "现货市值",
                      "资金费率",
                      ...["5m", "15m", "1h"].flatMap((p) => [
                        p + "持仓变化",
                        p + "持仓价值变化",
                      ]),
                    ]}
                    value={c.key}
                    onChange={(key) => set({ key })}
                  />
                  <Tabs
                    small
                    items={[">=", "<=", ">", "<", "绝对值≥", "上穿", "下穿"]}
                    value={c.op}
                    onChange={(op) => set({ op })}
                  />
                  <NumberBox
                    value={c.value}
                    name={c.key + " " + c.op}
                    change={(value) => set({ value })}
                  />
                  {q.conditions.length > 1 && (
                    <Btn
                      mode="plain"
                      onPress={() =>
                        patch({
                          conditions: q.conditions.filter((_, j) => j !== i),
                        })
                      }
                    >
                      移除条件
                    </Btn>
                  )}
                </View>
              );
            })}
            {q.conditions.length < 10 && (
              <Btn
                mode="soft"
                onPress={() =>
                  patch({
                    conditions: [
                      ...q.conditions,
                      { key: "周期涨幅", op: ">=", value: 2 },
                    ],
                  })
                }
              >
                添加条件
              </Btn>
            )}
            <NumberBox
              name="冷却秒数"
              value={q.cooldown}
              change={(cooldown) => patch({ cooldown })}
            />
            <Toggle
              name="启用规则"
              value={q.enabled}
              set={(enabled) => patch({ enabled })}
            />
            <Btn
              onPress={() =>
                guard(async () => {
                  if (
                    !q.name.trim() ||
                    !(q.cooldown >= 60 && q.cooldown <= 86400)
                  )
                    throw Error("请填写名称，冷却时间为 60–86400 秒");
                  await saveRules([...rules.filter((x) => x.id !== q.id), q]);
                  edit(undefined);
                })
              }
            >
              保存规则
            </Btn>
          </Box>
        </Sheet>
      )}
    </>
  );
}

export function Derivatives({ back, go }: { back: () => void; go: Go }) {
  const [which, set] = useState("资金费率"),
    [search, query] = useState(""),
    [asc, order] = useState(false);
  const sorted = Array.from(E.rows.values())
    .filter(
      (r) => r.market === "futures" && r.symbol.includes(search.toUpperCase()),
    )
    .map((r) => ({
      r,
      v:
        which === "资金费率"
          ? now() - (r.fundAt || 0) < 120000
            ? r.funding
            : undefined
          : now() - (r.oiAt || 0) < 600000
            ? which === "持仓价值"
              ? r.value
              : r.oiMetrics?.[which]
            : undefined,
    }))
    .filter((x) => x.v != null)
    .sort((a, b) => (asc ? 1 : -1) * (a.v! - b.v!));
  return (
    <>
      <Title
        back={back}
        text="合约研究"
        right={
          <Btn mode="plain" onPress={() => order(!asc)}>
            {asc ? "升序 ↑" : "降序 ↓"}
          </Btn>
        }
      />
      <Screen>
        <Field value={search} set={query} placeholder="筛选合约" />
        <Tabs
          small
          items={[
            "资金费率",
            "持仓价值",
            "5m持仓变化",
            "15m持仓变化",
            "1h持仓变化",
            "5m持仓价值变化",
            "15m持仓价值变化",
            "1h持仓价值变化",
          ]}
          value={which}
          onChange={set}
        />
        <Hint>
          有数据 {sorted.length} 对 · 持仓分批采样，优先自选和高成交额。
          {E.derivativeStatus}
        </Hint>
        <Box>
          {sorted.slice(0, 100).map(({ r, v }) => (
            <Pressable key={r.id} onPress={() => go("detail", r.id)}>
              <Row style={{ minHeight: 38 }}>
                <T bold style={S.flex}>
                  {r.symbol}
                </T>
                <Hint>{r.fundHours ? r.fundHours + "h" : "—"}</Hint>
                <T number color={tint(v)}>
                  {which === "持仓价值" ? compact(v) : pct(v, 4)}
                </T>
              </Row>
            </Pressable>
          ))}
          {sorted.length > 100 && (
            <Hint>显示前 100 项，可搜索指定交易对。</Hint>
          )}
          {!sorted.length && <Empty text="等待有效采样" />}
        </Box>
      </Screen>
    </>
  );
}
export function Review({ back }: { back: () => void }) {
  const [h, set] = useState(1);
  const complete = E.reviews.filter((v) => v.returns[h] != null);
  const mean = complete.reduce((s, r) => s + r.returns[h], 0) / complete.length;
  return (
    <>
      <Title
        text="信号复盘"
        back={back}
        right={
          <Btn
            mode="plain"
            onPress={() => guard(() => share("Signal-study", complete))}
          >
            导出
          </Btn>
        }
      />
      <Screen>
        <Tabs
          items={[1, 4, 24]}
          labels={["1 小时", "4 小时", "24 小时"]}
          value={h}
          onChange={set}
        />
        <Box>
          <Heading>
            有效样本 {complete.length} / {E.reviews.length}
          </Heading>
          <T size={26} bold color={tint(mean)}>
            {pct(mean)}
          </T>
          <Hint>
            触发后平均价格变化。仅保留最近 200
            个复盘样本，未在目标时间前台运行的样本缺失，不补造历史。
          </Hint>
        </Box>
        {Array.from(new Set(complete.map((v) => v.name))).map((n) => {
          const a = complete.filter((v) => v.name === n);
          return (
            <Box key={n}>
              <Heading>{n}</Heading>
              <Hint>
                样本 {a.length} · 上涨占比{" "}
                {pct(
                  (a.filter((x) => x.returns[h] > 0).length / a.length) * 100,
                )}{" "}
                · 均值 {pct(a.reduce((s, r) => s + r.returns[h], 0) / a.length)}
              </Hint>
            </Box>
          );
        })}
      </Screen>
    </>
  );
}
export function Backup({ back }: { back: () => void }) {
  return (
    <>
      <Title text="数据维护" back={back} />
      <Screen>
        <Box>
          <Heading>本机备份</Heading>
          <Hint>
            包含偏好、自选、分组、规则、复盘统计和对话内容。不会导出密钥、令牌或
            K 线缓存。请妥善保管导出的对话。
          </Hint>
          <Btn
            onPress={() =>
              guard(async () =>
                share("BMonitor-" + now(), {
                  format: "bm-ios-1",
                  preferences: {
                    ...E.prefs,
                    mcp: "",
                    pluginFirst: false,
                    remember: false,
                  },
                  reviews: E.reviews,
                  chats: JSON.parse((await load("chats")) || "[]"),
                }),
              )
            }
          >
            导出备份
          </Btn>
          <Btn
            mode="soft"
            onPress={() =>
              guard(async () => {
                const b = await pick();
                if (!b) return;
                if (
                  b.format !== "bm-ios-1" ||
                  !Array.isArray(b.chats) ||
                  !Array.isArray(b.reviews) ||
                  !b.reviews.every(
                    (r: any) => r.returns && typeof r.name === "string",
                  ) ||
                  !b.chats.every(
                    (c: any) =>
                      typeof c.name === "string" && Array.isArray(c.turns),
                  )
                )
                  throw Error("无效的手机备份");
                const prefs = validate({
                  ...b.preferences,
                  mcp: E.prefs.mcp,
                  remember: E.prefs.remember,
                  pluginFirst: E.prefs.pluginFirst,
                });
                confirm(
                  "恢复备份",
                  "覆盖手机端自选、设置和对话。合约来源将使用 " +
                    ends(prefs, "futures").rest +
                    " 与 " +
                    ends(prefs, "futures").ws,
                  () =>
                    guard(async () => {
                      await save(
                        "before-restore",
                        JSON.stringify({
                          preferences: E.prefs,
                          chats: await load("chats"),
                          review: E.reviews,
                        }),
                      );
                      await E.configure(prefs);
                      await save("chats", JSON.stringify(b.chats));
                      E.reviews = b.reviews.slice(0, 200);
                      await save("review", JSON.stringify(E.reviews));
                      E.toast("已恢复备份");
                    }),
                );
              })
            }
          >
            从文件恢复
          </Btn>
          <Btn
            mode="plain"
            onPress={() =>
              guard(async () => {
                const b = JSON.parse((await load("before-restore")) || "null");
                if (!b) throw Error("没有恢复前的副本");
                confirm("撤销上次恢复", "将使用恢复前的本机副本", () =>
                  guard(async () => {
                    await E.configure(b.preferences);
                    await save("chats", b.chats || "[]");
                    E.reviews = b.review;
                    await save("review", JSON.stringify(b.review));
                    E.toast("已撤销");
                  }),
                );
              })
            }
          >
            撤销上次恢复
          </Btn>
        </Box>
        <Box>
          <Heading>故障排查</Heading>
          <Btn
            mode="soft"
            onPress={() =>
              guard(() =>
                share("Diagnostics", {
                  time: now(),
                  status: E.status,
                  hosts: markets.map((m) => ends(E.prefs, m)),
                  counts: E.rows.size,
                  capStatus: E.capError,
                }),
              )
            }
          >
            导出连接诊断
          </Btn>
        </Box>
        <Hint>
          图表使用 TradingView Lightweight Charts™，版权归 TradingView, Inc.
          所有。Apache License 2.0。
        </Hint>
      </Screen>
    </>
  );
}
export function Query({ back }: { back: () => void }) {
  const [family, set] = useState("futures"),
    [n, choose] = useState(""),
    [keyword, search] = useState(""),
    [values, edit] = useState<Record<string, string>>({}),
    [result, show] = useState<any>(),
    [busy, loading] = useState(false),
    [key, secret] = useState("");
  const queryId = React.useRef(0);
  const cancel = () => {
    queryId.current++;
    show(null);
    loading(false);
  };
  const changeParams = (next: Record<string, string>) => {
    cancel();
    edit(next);
  };
  const tool = catalog.find((t) => t.name === n);
  const needKey =
    !!tool && /historicalTrades|historicalBlockTrades/.test(tool.path);
  const run = async () => {
    if (!tool || busy) return;
    const params: Record<string, any> = {};
    for (const p of tool.params) {
      const raw = values[p.name]?.trim();
      if (!raw) {
        if (p.required) throw Error("缺少" + p.label);
        continue;
      }
      const v =
        p.type === "number"
          ? Number(raw)
          : p.type.startsWith("Array")
            ? JSON.parse(raw)
            : p.type === "boolean"
              ? raw === "true"
              : raw;
      if (
        (p.type === "number" && (!Number.isSafeInteger(v) || v < 0)) ||
        (p.type.startsWith("Array") && !Array.isArray(v))
      )
        throw Error("参数错误 " + p.label);
      params[p.name] = v;
    }
    const id = ++queryId.current;
    const publish = (data: any) => {
      if (id === queryId.current) show(data);
    };
    loading(true);
    show(null);
    try {
      if (E.prefs.pluginFirst || family === "reports") {
        if (!E.prefs.mcp) throw Error("请先配置独立 MCP 服务或导入快照");
        publish({
          source: "MCP",
          data: await mcp(
            E.prefs.mcp,
            n,
            params,
            secrets.mcpUrl === E.prefs.mcp ? secrets.mcp : "",
          ),
        });
      } else {
        if (needKey && !key) throw Error("此查询需要只读 API Key");
        publish(
          await E.api.route(
            family,
            tool.path,
            params,
            true,
            needKey ? key : "",
          ),
        );
      }
    } catch (e) {
      if (id === queryId.current) throw e;
    } finally {
      if (id === queryId.current) loading(false);
    }
  };
  return (
    <>
      <Title
        text="数据查询"
        back={
          tool
            ? () => {
                choose("");
                cancel();
                secret("");
              }
            : back
        }
      />
      <Screen>
        {!tool ? (
          <>
            <Tabs
              items={["futures", "spot", "coin", "options", "reports"]}
              labels={["U 本位", "现货", "币本位", "期权", "增强资讯"]}
              value={family}
              onChange={set}
            />
            <Field value={keyword} set={search} placeholder="搜索 84 项查询" />
            <Box>
              {catalog
                .filter(
                  (t) =>
                    t.market === family &&
                    (t.label + t.name)
                      .toLowerCase()
                      .includes(keyword.toLowerCase()),
                )
                .map((t) => (
                  <Line
                    key={t.name}
                    name={t.label}
                    detail={t.path || "独立 MCP / 导入快照"}
                    onPress={() => {
                      choose(t.name);
                      edit({});
                      show(null);
                    }}
                  />
                ))}
            </Box>
          </>
        ) : (
          <>
            <Box>
              <Heading>{tool.label}</Heading>
              <Hint>{tool.path || "独立 MCP 服务"} · 只读</Hint>
              {tool.params.map((p) => (
                <View key={p.name} style={{ gap: 4 }}>
                  <Hint>
                    {p.label} {p.required ? "· 必填" : ""}
                  </Hint>
                  {p.enum.length > 0 ? (
                    <Tabs
                      small
                      items={p.required ? p.enum : ["不限", ...p.enum]}
                      value={values[p.name] || "不限"}
                      onChange={(v) =>
                        changeParams({
                          ...values,
                          [p.name]: v === "不限" ? "" : v,
                        })
                      }
                    />
                  ) : (
                    <Field
                      placeholder={p.name}
                      value={values[p.name] || ""}
                      set={(v) => changeParams({ ...values, [p.name]: v })}
                    />
                  )}
                </View>
              ))}
              {needKey && !E.prefs.pluginFirst && (
                <Field
                  secure
                  placeholder="币安只读 API Key · 仅本次"
                  value={key}
                  set={secret}
                />
              )}
              <Btn onPress={() => (busy ? cancel() : guard(run))}>
                {busy ? "取消查询" : "获取数据"}
              </Btn>
              <Btn
                mode="soft"
                onPress={() =>
                  guard(async () => {
                    cancel();
                    const id = queryId.current;
                    const data = await pick();
                    if (data && queryId.current === id)
                      show({
                        source: "导入快照 · 非实时",
                        data: data[n] ?? data,
                      });
                  })
                }
              >
                导入快照
              </Btn>
            </Box>
            {result && (
              <Box>
                <Row>
                  <Heading>查询结果</Heading>
                  <View style={S.flex} />
                  <Btn
                    mode="plain"
                    onPress={() => guard(() => share(n, result))}
                  >
                    导出完整 JSON
                  </Btn>
                </Row>
                <Hint>长结果仅预览前 8000 字符</Hint>
                <T size={12} select>
                  {JSON.stringify(result, null, 2).slice(0, 8000)}
                </T>
              </Box>
            )}
          </>
        )}
      </Screen>
    </>
  );
}
