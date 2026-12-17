import { ends, mapPath, Market, Pref, now, fail } from "./core";
export const wait = (ms: number) =>
  new Promise<void>((res) => setTimeout(res, ms));
export async function request(
  url: string,
  opts: RequestInit = {},
  timeout = 14000,
) {
  const controller = new AbortController(),
    abort = () => controller.abort();
  const timer = setTimeout(abort, timeout);
  if (opts.signal?.aborted) abort();
  opts.signal?.addEventListener("abort", abort);
  try {
    const r = await fetch(url, {
      ...opts,
      credentials: "omit",
      redirect: "error",
      signal: controller.signal,
    });
    const text = await r.text();
    if (!r.ok)
      throw Object.assign(Error("HTTP " + r.status), {
        status: r.status,
        delay: Number(r.headers.get("Retry-After")),
      });
    return text;
  } catch (e) {
    if (controller.signal.aborted)
      throw Error(opts.signal?.aborted ? "已停止" : "请求超时");
    throw e;
  } finally {
    clearTimeout(timer);
    opts.signal?.removeEventListener("abort", abort);
  }
}
export function queryString(params: Record<string, any>) {
  return Object.entries(params)
    .filter(([, v]) => v != null && v !== "")
    .map(
      ([k, v]) =>
        encodeURIComponent(k) +
        "=" +
        encodeURIComponent(
          typeof v === "object" ? JSON.stringify(v) : String(v),
        ),
    )
    .join("&");
}
export class API {
  next: Record<string, number> = {};
  paused: Record<string, number> = {};
  constructor(
    public preferences: () => Pref,
    public persist: () => void,
  ) {}
  async get(
    m: Market,
    path: string,
    params: Record<string, any> = {},
    priority = false,
  ) {
    const ep = ends(this.preferences(), m);
    return this.route(
      m,
      path.startsWith("/fapi/") ||
        path.startsWith("/futures/") ||
        path.startsWith("/api/")
        ? path
        : ep.prefix + path,
      params,
      priority,
    );
  }
  async route(
    m: string,
    path: string,
    params: Record<string, any> = {},
    priority = true,
    key = "",
  ) {
    const ep = ends(this.preferences(), m === "futures" ? "futures" : "spot");
    const host =
      m === "coin"
        ? "https://dapi.binance.com"
        : m === "options"
          ? "https://eapi.binance.com"
          : m === "spot" &&
              /historical|executionRules|referencePrice/.test(path)
            ? "https://api.binance.com"
            : ep.rest;
    if (
      !/^\/[A-Za-z0-9_/-]+$/.test(path) ||
      Object.keys(params).some((k) =>
        /signature|token|api.?key|secret|authorization/i.test(k),
      )
    )
      throw Error("只能查询公开行情");
    if (key && host !== "https://api.binance.com")
      throw Error("仅官方现货历史成交接口可使用密钥");
    const url = host + mapPath(path, host === "https://api-dev.pipai.org");
    const q = queryString(params);
    const begin = now();
    while (true) {
      if ((this.paused[m] || 0) > now())
        throw Error(
          "接口等待至 " + new Date(this.paused[m]).toLocaleTimeString(),
        );
      const hold = (this.next[m] || 0) - now();
      if (hold <= 0) break;
      if (now() - begin > 25000) throw Error("请求队列繁忙");
      await wait(hold + (priority ? 0 : 75));
    }
    this.next[m] = now() + (priority ? 300 : 460);
    if (m === "futures" && ends(this.preferences(), "futures").rest !== ep.rest)
      throw Error("来源已变更");
    const started = now();
    try {
      const data = JSON.parse(
        await request(url + (q ? "?" + q : ""), {
          headers: key ? { "X-MBX-APIKEY": key } : {},
        }),
      );
      if (
        m === "futures" &&
        ends(this.preferences(), "futures").rest !== ep.rest
      )
        throw Error("来源已变更");
      if (data?.code < 0) throw Error("行情接口错误 " + data.code);
      if (data?.symbol && params.symbol && data.symbol !== params.symbol)
        throw Error("交易对不匹配");
      return { data, url, captured: now(), started, params };
    } catch (e: any) {
      if ([418, 429, 451].includes(e.status)) {
        this.paused[m] =
          now() +
          1000 *
            Math.max(
              e.status === 418 ? 3600 : e.status === 451 ? 600 : 60,
              e.delay || 0,
            );
        this.persist();
      }
      throw Error(fail(e) + " · " + host.slice(8));
    }
  }
}
export function socket(
  url: string,
  streams: string[],
  message: (x: any) => void,
  state: (s: string) => void,
  paused: () => number = () => 0,
) {
  let dead = false,
    ws: WebSocket | undefined,
    retry = 1500,
    timer: any,
    check: any;
  function connect() {
    if (dead) return;
    const delay = paused() - now();
    if (delay > 0) {
      timer = setTimeout(connect, Math.min(delay, 60000));
      return;
    }
    state("连接中");
    let last = now();
    try {
      const s = (ws = new WebSocket(url));
      s.onopen = () => {
        if (!dead)
          s.send(
            JSON.stringify({ method: "SUBSCRIBE", id: 1, params: streams }),
          );
      };
      s.onmessage = (e) => {
        if (dead || ws !== s) return;
        try {
          const raw = JSON.parse(String(e.data));
          const d = raw.data ?? raw;
          if (d.code != null || d.e === "serverShutdown") {
            s.close();
            return;
          }
          if (!Array.isArray(d) && !d.e) return;
          last = now();
          retry = 1500;
          message(d);
          state("实时");
        } catch {
          state("数据异常");
        }
      };
      s.onerror = () => s.close();
      s.onclose = () => {
        if (!dead && ws === s) again();
      };
      check = setInterval(() => {
        if (now() - last > 45000) {
          ws = undefined;
          s.close();
          again();
        }
      }, 5000);
    } catch {
      again();
    }
  }
  function again() {
    clearInterval(check);
    if (dead) return;
    state("重连中");
    clearTimeout(timer);
    timer = setTimeout(connect, retry + Math.random() * 500);
    retry = Math.min(60000, retry * 2);
  }
  connect();
  return () => {
    dead = true;
    clearInterval(check);
    clearTimeout(timer);
    ws?.close();
  };
}
export async function mcp(
  url: string,
  name: string,
  params: any,
  token: string,
) {
  if (!/^https:\/\/[^/?#@\s]+(?:\/[^#]*)?$/.test(url))
    throw Error("请先配置独立的 HTTPS MCP 服务");
  let session = "";
  async function send(method: string, args: any, id?: number) {
    const h: Record<string, string> = {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
    };
    if (token) h.Authorization = "Bearer " + token;
    if (session) h["Mcp-Session-Id"] = session;
    const c = new AbortController(),
      timer = setTimeout(() => c.abort(), 22000);
    try {
      const r = await fetch(url, {
        method: "POST",
        headers: h,
        body: JSON.stringify({ jsonrpc: "2.0", id, method, params: args }),
        credentials: "omit",
        redirect: "error",
        signal: c.signal,
      });
      if (!r.ok) throw Error("MCP HTTP " + r.status);
      session = r.headers.get("Mcp-Session-Id") || session;
      if (!id) return;
      const raw = await r.text();
      const msg = raw.trim().startsWith("{")
        ? JSON.parse(raw)
        : raw
            .split(/\r?\n/)
            .filter((l) => l.startsWith("data:"))
            .map((l) => JSON.parse(l.slice(5)))
            .find((x) => x.id === id);
      if (msg?.id !== id || msg.error || msg.result?.isError)
        throw Error("MCP 查询失败");
      return msg.result;
    } finally {
      clearTimeout(timer);
    }
  }
  await send(
    "initialize",
    {
      protocolVersion: "2025-03-26",
      capabilities: {},
      clientInfo: { name: "BMonitor", version: "1.0.0" },
    },
    1,
  );
  await send("notifications/initialized", {});
  return send("tools/call", { name, arguments: params }, 2);
}
