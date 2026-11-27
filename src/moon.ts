// MCP のツールから使う、月の計算のまとめ役。
// 計算そのものは astro.ts(アプリと同じ Meeus のアルゴリズム)に任せ、ここでは
// 「Date ⇄ アプリ内部の t」の変換と、返す JSON の形を決めるだけ。

import {
  BASE_UNIX_MS,
  DAY_MS,
  SYNODIC_MONTH,
  illumination,
  jdOf,
  moonAge,
  moonAngle,
  phaseJd,
  phaseName,
  phaseSegment,
  tOfJd,
} from "./astro.js";

const JD_UNIX_EPOCH = 2440587.5;

export const MIN_YEAR = 1900;
export const MAX_YEAR = 2100;

const PHASE_NAMES_EN: Record<string, string> = {
  新月: "New Moon",
  三日月: "Waxing Crescent",
  上弦の月: "First Quarter",
  十三夜: "Waxing Gibbous",
  満月: "Full Moon",
  寝待月: "Waning Gibbous",
  下弦の月: "Last Quarter",
  有明月: "Waning Crescent",
};

const tOfDate = (d: Date) => (d.getTime() - BASE_UNIX_MS) / DAY_MS;
const dateOfT = (t: number) => new Date(BASE_UNIX_MS + t * DAY_MS);
const dateOfJd = (jd: number) => new Date((jd - JD_UNIX_EPOCH) * DAY_MS);

const round = (x: number, digits: number) => Math.round(x * 10 ** digits) / 10 ** digits;

/** タイムゾーンを確認する。無効なら例外 */
export function checkTimeZone(timeZone: string): string {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    return timeZone;
  } catch {
    throw new Error(`Unknown time zone: "${timeZone}". Use an IANA name such as "Asia/Tokyo" or "UTC".`);
  }
}

/** 対応範囲の確認 */
export function checkRange(d: Date): Date {
  if (Number.isNaN(d.getTime())) throw new Error("Invalid date.");
  const y = d.getUTCFullYear();
  if (y < MIN_YEAR || y > MAX_YEAR) {
    throw new Error(`Date must be between ${MIN_YEAR} and ${MAX_YEAR}.`);
  }
  return d;
}

/** "2026-12-24T21:00:00" のようなタイムゾーン無しの日時を、指定タイムゾーンの壁時計として解釈する */
export function parseLocalDateTime(input: string, timeZone: string): Date {
  // 末尾に Z や +09:00 などがあれば、そのまま解釈する
  if (/(Z|[+-]\d{2}:?\d{2})$/i.test(input.trim())) return new Date(input);

  const m = input.trim().match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?$/);
  if (!m) throw new Error(`Could not read date "${input}". Use the form YYYY-MM-DD or YYYY-MM-DDTHH:mm.`);
  const [, y, mo, d, h = "0", mi = "0", s = "0"] = m;
  const asUtc = Date.UTC(+y, +mo - 1, +d, +h, +mi, +s);
  // 同じ壁時計の時刻になるよう、タイムゾーンの時差を2回あてて合わせる(夏時間の切り替わりにも対応)
  let guess = asUtc - offsetMs(new Date(asUtc), timeZone);
  guess = asUtc - offsetMs(new Date(guess), timeZone);
  return new Date(guess);
}

/** そのタイムゾーンの UTC からの時差(ミリ秒) */
function offsetMs(d: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(d);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const local = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return local - Math.floor(d.getTime() / 1000) * 1000;
}

/** 指定タイムゾーンでの読みやすい日時と ISO 文字列 */
export function describeTime(d: Date, timeZone: string) {
  const local = new Intl.DateTimeFormat("sv-SE", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  })
    .format(d)
    .replace(" ", "T");
  const off = offsetMs(d, timeZone) / 60000;
  const sign = off >= 0 ? "+" : "-";
  const abs = Math.abs(off);
  const offset = `${sign}${String(Math.floor(abs / 60)).padStart(2, "0")}:${String(abs % 60).padStart(2, "0")}`;
  return { local: `${local}${offset}`, utc: d.toISOString().replace(/\.\d{3}Z$/, "Z") };
}

/** ある時刻の月の様子 */
export function moonPhaseAt(d: Date, timeZone: string) {
  const t = tOfDate(d);
  const name = phaseName(t);
  const angle = moonAngle(t); // 0 = 新月, π = 満月
  return {
    time: describeTime(d, timeZone),
    timeZone,
    phaseName: name,
    phaseNameEn: PHASE_NAMES_EN[name] ?? name,
    moonAgeDays: round(moonAge(t), 1),
    illuminationPercent: round(illumination(t) * 100, 1),
    waxing: angle < Math.PI,
    phaseAngleDegrees: round((angle * 180) / Math.PI, 1),
    synodicMonthDays: SYNODIC_MONTH,
  };
}

/** d より後の新月・満月を、近い順に count 個 */
export function upcomingPhases(d: Date, count: number, timeZone: string, only?: "new" | "full") {
  const { h } = phaseSegment(jdOf(tOfDate(d)));
  const events: { type: "new" | "full"; nameJa: string; time: { local: string; utc: string } }[] = [];
  for (let k = h + 0.5; events.length < count; k += 0.5) {
    const type = k % 1 === 0 ? "new" : "full";
    if (only && type !== only) continue;
    const when = dateOfJd(phaseJd(k));
    if (when.getTime() <= d.getTime()) continue;
    events.push({ type, nameJa: type === "new" ? "新月" : "満月", time: describeTime(when, timeZone) });
  }
  return events;
}

/** 1か月分の毎日の月(各日の正午、指定タイムゾーン)と、その月の新月・満月 */
export function monthCalendar(year: number, month: number, timeZone: string) {
  const days = [];
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  for (let day = 1; day <= lastDay; day++) {
    const ymd = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const noon = parseLocalDateTime(`${ymd}T12:00`, timeZone);
    const t = tOfDate(noon);
    days.push({
      date: ymd,
      phaseName: phaseName(t),
      phaseNameEn: PHASE_NAMES_EN[phaseName(t)] ?? phaseName(t),
      moonAgeDays: round(moonAge(t), 1),
      illuminationPercent: round(illumination(t) * 100, 1),
    });
  }
  const start = parseLocalDateTime(`${year}-${String(month).padStart(2, "0")}-01T00:00`, timeZone);
  const end = parseLocalDateTime(
    month === 12 ? `${year + 1}-01-01T00:00` : `${year}-${String(month + 1).padStart(2, "0")}-01T00:00`,
    timeZone,
  );
  const events = upcomingPhases(new Date(start.getTime() - 1), 6, timeZone).filter(
    (e) => new Date(e.time.utc).getTime() < end.getTime(),
  );
  return { year, month, timeZone, note: "Daily values are for 12:00 local time.", events, days };
}

// 内部用:動作確認スクリプトから使う
export const _internal = { tOfDate, dateOfT, tOfJd };
