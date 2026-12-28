const nf = new Intl.NumberFormat("ko-KR");

/** 1,234,567원 */
export function won(n: number) {
  return `${nf.format(Math.round(n))}원`;
}

/** 1억 2,345만 / 3,450만 / 12만 — 큰 흐름을 보기 위한 축약 표기 */
export function manwon(n: number, opts: { unit?: boolean } = {}) {
  const sign = n < 0 ? "-" : "";
  const abs = Math.abs(n);
  const eok = Math.floor(abs / 1e8);
  const man = Math.round((abs % 1e8) / 1e4);
  const suffix = opts.unit === false ? "" : "원";
  if (eok > 0 && man > 0) return `${sign}${eok}억 ${nf.format(man)}만${suffix}`;
  if (eok > 0) return `${sign}${eok}억${suffix}`;
  if (man > 0) return `${sign}${nf.format(man)}만${suffix}`;
  return `${sign}${nf.format(Math.round(abs))}${suffix ? "원" : ""}`;
}

/** 읽기 쉬운 원 표기 (반올림 없음): 1억 2,950만원 · 89만 7,900원 · 7,900원 */
export function koWon(n: number) {
  const sign = n < 0 ? "-" : "";
  const abs = Math.round(Math.abs(n));
  const eok = Math.floor(abs / 1e8);
  const man = Math.floor((abs % 1e8) / 1e4);
  const rest = abs % 1e4;
  const parts = [eok && `${nf.format(eok)}억`, man && `${nf.format(man)}만`, rest && nf.format(rest)].filter(Boolean);
  return parts.length ? `${sign}${parts.join(" ")}원` : "0원";
}

/** 차트 축용: 4,500만 / 1.2억 */
export function axisWon(n: number) {
  if (Math.abs(n) >= 1e8) return `${(n / 1e8).toFixed(1).replace(/\.0$/, "")}억`;
  if (Math.abs(n) >= 1e4) return `${nf.format(Math.round(n / 1e4))}만`;
  return nf.format(n);
}

export function pct(n: number, digits = 1) {
  return `${n.toFixed(digits)}%`;
}

export function signedPct(n: number, digits = 1) {
  const v = Number(n.toFixed(digits)) || 0; // -0.0 → 0.0
  return `${v > 0 ? "+" : ""}${v.toFixed(digits)}%`;
}

export function usd(n: number) {
  return `$${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
}

export function monthLabel(ym: string) {
  const [y, m] = ym.split("-");
  return `${y.slice(2)}.${m}`;
}

export function ymLong(ym: string) {
  const [y, m] = ym.split("-");
  return `${y}년 ${Number(m)}월`;
}

/** 받침에 맞춘 목적격 조사: 헬스장을 · 넷플릭스를 · QQQ을(를) */
export function eulReul(word: string) {
  const c = word.trim().charCodeAt(word.trim().length - 1);
  if (!(c >= 0xac00 && c <= 0xd7a3)) return `${word}을(를)`;
  return `${word}${(c - 0xac00) % 28 ? "을" : "를"}`;
}
