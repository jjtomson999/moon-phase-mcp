// moon-phase アプリの src/lib/astro.ts をコピーしたもの(MCP 用に一部の関数を export しただけで、計算は同じ)
// 太陽の方向を固定した座標系(地球中心)で、地球・月・太陽の位置関係を時刻 t だけから決める。
// 操作できるのは t だけなので、ありえない組み合わせ(例:昼の南中に満月)は作れない。
//
// t は「基準日時 2026/11/1 0:00(日本時間)」からの日数。
// 角度は「北(公転面の上)から見て反時計回り、太陽の方向 = 0」。
//
// 月の位置:実際の新月・満月の時刻(Meeus『Astronomical Algorithms』49章)を求め、その間を補間する。
// 単純化:地軸の傾き(23.4°)と月の軌道の傾き(5.1°)は 0 とみなす。秤動と均時差も無視。

export const SYNODIC_MONTH = 29.530588861; // 朔望月(平均):満ち欠けの周期
export const SIDEREAL_MONTH = 27.321662; // 恒星月:星に対して月が一周する日数(= 月の自転周期)

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;
export const DAY_MS = 86_400_000;
const JD_UNIX_EPOCH = 2440587.5;
const DELTA_T_DAYS = 69 / 86400; // 地球時(TT)と世界時(UT)の差(2026年ごろ約69秒)

export const OBS_LON = 139.7; // 観測地の経度(東京)
const JST_OFFSET_MS = 9 * 3600_000;
export const BASE_LABEL = "2026/11/1 0:00";
export const BASE_UNIX_MS = Date.UTC(2026, 10, 1) - JST_OFFSET_MS; // 2026/11/1 0:00 JST
const BASE_JD = BASE_UNIX_MS / DAY_MS + JD_UNIX_EPOCH;

export const mod = (x: number, m: number) => ((x % m) + m) % m;

// 角度差を (−π, π] に収める
export function wrapAngle(a: number): number {
  return mod(a + Math.PI, TAU) - Math.PI;
}

export const jdOf = (t: number) => BASE_JD + t;
export const tOfJd = (jd: number) => jd - BASE_JD;

// --- 新月・満月の時刻(Meeus 49章。主要な補正項のみで誤差は数分程度)---
// h が整数なら新月、h + 0.5 なら満月。戻り値は世界時の JD
export function phaseJd(h: number): number {
  const T = h / 1236.85;
  const jde =
    2451550.09766 + SYNODIC_MONTH * h + 0.00015437 * T * T - 0.00000015 * T ** 3 + 0.00000000073 * T ** 4;
  const E = 1 - 0.002516 * T - 0.0000074 * T * T;
  const M = (2.5534 + 29.1053567 * h - 0.0000014 * T * T) * DEG;
  const Mp = (201.5643 + 385.81693528 * h + 0.0107582 * T * T + 0.00001238 * T ** 3) * DEG;
  const F = (160.7108 + 390.67050284 * h - 0.0016118 * T * T - 0.00000227 * T ** 3) * DEG;
  const Om = (124.7746 - 1.56375588 * h + 0.0020672 * T * T) * DEG;
  const full = mod(h, 1) !== 0;
  const c = full
    ? [-0.40614, 0.17302, 0.01614, 0.01043, 0.00734, -0.00515, 0.00209]
    : [-0.4072, 0.17241, 0.01608, 0.01039, 0.00739, -0.00514, 0.00208];
  const corr =
    c[0] * Math.sin(Mp) +
    c[1] * E * Math.sin(M) +
    c[2] * Math.sin(2 * Mp) +
    c[3] * Math.sin(2 * F) +
    c[4] * E * Math.sin(Mp - M) +
    c[5] * E * Math.sin(Mp + M) +
    c[6] * E * E * Math.sin(2 * M) -
    0.00111 * Math.sin(Mp - 2 * F) -
    0.00057 * Math.sin(Mp + 2 * F) +
    0.00056 * E * Math.sin(2 * Mp + M) -
    0.00042 * Math.sin(3 * Mp) +
    0.00042 * E * Math.sin(M + 2 * F) +
    0.00038 * E * Math.sin(M - 2 * F) -
    0.00024 * E * Math.sin(2 * Mp - M) -
    0.00017 * Math.sin(Om);
  return jde + corr - DELTA_T_DAYS;
}

// jd を挟む「新月/満月」の区間 [h, h + 0.5)
export function phaseSegment(jd: number) {
  let h = Math.floor((jd - 2451550.09766) / SYNODIC_MONTH) - 1;
  while (phaseJd(h + 0.5) <= jd) h += 0.5;
  return { h, start: phaseJd(h), end: phaseJd(h + 0.5) };
}

// 太陽から見た月の位置(0 = 新月, π/2 = 上弦, π = 満月, 3π/2 = 下弦)
export function moonAngle(t: number): number {
  const jd = jdOf(t);
  const { h, start, end } = phaseSegment(jd);
  const base = mod(h, 1) === 0 ? 0 : Math.PI;
  return mod(base + (Math.PI * (jd - start)) / (end - start), TAU);
}

// 直前の新月からの日数
export function moonAge(t: number): number {
  const jd = jdOf(t);
  const { h, start } = phaseSegment(jd);
  return jd - (mod(h, 1) === 0 ? start : phaseJd(h - 0.5));
}

// t より後の最初の満月の t
export function nextFullMoon(t: number): number {
  const { h } = phaseSegment(jdOf(t));
  // 新月→満月の区間なら次の満月は h + 0.5、満月→新月の区間なら h + 1
  return tOfJd(phaseJd(mod(h, 1) === 0 ? h + 0.5 : h + 1));
}

// 観測地の子午線の向き(0 = 太陽の方向 = 地方平均太陽時の正午)
export function meridianAngle(t: number): number {
  const ut = mod(jdOf(t) + 0.5, 1); // 世界時の 0 時からの日数
  return mod(TAU * (ut + OBS_LON / 360) - Math.PI, TAU);
}

// 星空に対する太陽の位置(地球の公転)。太陽の方向を固定した図では、星空がこの分だけ逆に回る
export function sunEclipticAngle(t: number): number {
  const d = jdOf(t) - 2451545.0;
  return mod((280.46 + 0.9856474 * d) * DEG, TAU);
}

// 地球から見て、月の円盤のうち太陽に照らされている割合
export function illumination(t: number): number {
  return (1 - Math.cos(moonAngle(t))) / 2;
}

const PHASE_NAMES = ["新月", "三日月", "上弦の月", "十三夜", "満月", "寝待月", "下弦の月", "有明月"];

export function phaseName(t: number): string {
  const step = TAU / PHASE_NAMES.length;
  return PHASE_NAMES[Math.floor(mod(moonAngle(t) + step / 2, TAU) / step)];
}

// 公転面上の角度 bodyAngle にある天体の、観測地(緯度 latDeg)での高度と方位。
// 方位は南 = 0、西まわりが正(ラジアン)。赤緯 0 の天体として計算する。
export function horizontal(bodyAngle: number, t: number, latDeg: number) {
  const lat = latDeg * DEG;
  const H = meridianAngle(t) - bodyAngle; // 時角
  const altitude = Math.asin(Math.cos(lat) * Math.cos(H));
  const azimuth = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(lat));
  return { altitude, azimuth };
}

// --- 日付と t の変換(表示は日本時間)---
const WEEKDAYS = ["日", "月", "火", "水", "木", "金", "土"];

function jstParts(t: number) {
  const d = new Date(BASE_UNIX_MS + t * DAY_MS + JST_OFFSET_MS);
  return {
    y: d.getUTCFullYear(),
    mo: d.getUTCMonth() + 1,
    d: d.getUTCDate(),
    w: WEEKDAYS[d.getUTCDay()],
    h: d.getUTCHours(),
    mi: d.getUTCMinutes(),
  };
}

const pad = (n: number) => String(n).padStart(2, "0");

export function formatDate(t: number): string {
  const p = jstParts(t);
  return `${p.y}/${p.mo}/${p.d}(${p.w})`;
}

export function formatTime(t: number): string {
  const p = jstParts(t);
  return `${pad(p.h)}:${pad(p.mi)}`;
}

// <input type="date"> 用の "YYYY-MM-DD"
export function toDateInput(t: number): string {
  const p = jstParts(t);
  return `${p.y}-${pad(p.mo)}-${pad(p.d)}`;
}

// 日付だけ変えて、時刻はそのまま残す
export function withDate(t: number, dateInput: string): number {
  const [y, mo, d] = dateInput.split("-").map(Number);
  const dayStart = (Date.UTC(y, mo - 1, d) - JST_OFFSET_MS - BASE_UNIX_MS) / DAY_MS;
  return dayStart + mod(t, 1);
}

// 一番近い日本時間の 0 時(t が整数のとき 0 時)
export const nearestMidnight = (t: number) => Math.round(t);

// テスト用:t を UTC の Date に
export const toDate = (t: number) => new Date(BASE_UNIX_MS + t * DAY_MS);
