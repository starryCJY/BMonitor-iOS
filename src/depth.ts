import { Market } from "./core";
export type Ladder = { bids: number[][]; asks: number[][]; at: number };
export class Book {
  bids = new Map<number, number>();
  asks = new Map<number, number>();
  last = 0;
  sync = false;
  constructor(public market: Market) {}
  put(side: Map<number, number>, entries: any[]) {
    for (const [p, q] of entries) {
      if (!Number.isFinite(+p) || !Number.isFinite(+q) || +p <= 0 || +q < 0)
        throw Error("盘口数值无效");
      if (+q === 0) side.delete(+p);
      else side.set(+p, +q);
    }
  }
  reset(s: any) {
    this.last = +s.lastUpdateId;
    this.sync = false;
    this.bids.clear();
    this.asks.clear();
    this.put(this.bids, s.bids);
    this.put(this.asks, s.asks);
  }
  apply(e: any) {
    if (this.market === "spot") {
      if (e.u <= this.last) return false;
      if (e.U > this.last + 1) throw Error("盘口跳号");
    } else {
      if (e.u < this.last || (this.sync && e.u === this.last)) return false;
      if (
        this.sync ? e.pu !== this.last : !(e.U <= this.last && e.u >= this.last)
      )
        throw Error("快照与增量不连续");
    }
    this.put(this.bids, e.b);
    this.put(this.asks, e.a);
    this.sync = true;
    this.last = e.u;
    return true;
  }
  snapshot(): Ladder {
    const bids = [...this.bids].sort((a, b) => b[0] - a[0]).slice(0, 16),
      asks = [...this.asks].sort((a, b) => a[0] - b[0]).slice(0, 16);
    if (
      !bids.length ||
      !asks.length ||
      bids[0][0] >= asks[0][0] ||
      this.bids.size + this.asks.size > 16000
    )
      throw Error("重新校准盘口");
    return { bids, asks, at: Date.now() };
  }
}
