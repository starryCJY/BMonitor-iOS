export const cleanText = (t: string) =>
  t
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|\s+/g, " ")
    .replace(/&amp;/g, "&")
    .trim();
export function fedItems(rss: string) {
  const items = [];
  for (const item of rss.split("<item>").slice(1, 10)) {
    const val = (tag: string) =>
      cleanText(
        item.split("<" + tag + ">")[1]?.split("</" + tag + ">")[0] || "",
      );
    const url = val("link");
    if (url.startsWith("https://www.federalreserve.gov/") && val("title"))
      items.push({ title: val("title"), url, date: val("pubDate") });
  }
  return items;
}
export function beaDates(html: string, url: string) {
  const year = html.match(/>\s*Year (20\d\d)\s*</)?.[1];
  if (!year) return [];
  const out = [];
  for (const row of html.split(/<tr\b/i).slice(1)) {
    const date = row.match(/class="release-date">([^<]+)</)?.[1]?.trim(),
      time = row.match(/<small[^>]*>([^<]+)</)?.[1]?.trim();
    const title = cleanText(
      row.match(/<td class="release-title[^>]*>([\s\S]*?)<\/td>/)?.[1] ?? "",
    );
    if (
      !date ||
      !time ||
      !/(Personal Income and Outlays|Gross Domestic Product)/i.test(title)
    )
      continue;
    const day = Date.parse(date + ", " + year + " 12:00:00 GMT");
    if (!Number.isFinite(day)) continue;
    out.push({
      time: new Date(day).toISOString().slice(0, 10) + " " + time + " 美东",
      title: title
        .replace("Personal Income and Outlays", "个人收入与支出（含 PCE）")
        .replace("Gross Domestic Product", "美国 GDP"),
      url,
    });
  }
  return out;
}
export function missingEvidence(
  prompt: string,
  macro: {
    events: { title: string }[];
    series: { name: string }[];
    policy: { title: string; excerpt?: string }[];
  },
) {
  const missing = [];
  const schedule = /何时|日程|哪天|时间|什么时候|几号|几点|预告/.test(prompt);
  for (const [pattern, name] of [
    [/非农/i, "非农"],
    [/失业率/, "失业率"],
    [/CPI/i, "CPI"],
    [/PCE/i, "PCE"],
  ] as const) {
    if (!pattern.test(prompt)) continue;
    const match = schedule
      ? macro.events.some((e) =>
          e.title.includes(
            name === "CPI"
              ? "消费者价格指数"
              : name === "失业率"
                ? "非农"
                : name,
          ),
        )
      : macro.series.some((x) => x.name.includes(name));
    if (!match) missing.push(name);
  }
  if (
    /议息|利率决议|FOMC/i.test(prompt) &&
    (schedule
      ? !macro.events.some((e) => e.title.includes("FOMC"))
      : !macro.policy.some((e) => e.excerpt))
  )
    missing.push("美联储");
  return missing;
}
