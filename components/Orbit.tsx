"use client";

import type { ReactNode } from "react";
import { manwon, pct, ymLong } from "@/lib/format";
import type { GoalKind, Track } from "@/lib/calc";

// 목표 궤도 그림 + 상태 문구. 대시보드와 목표 화면이 함께 씀

export type Tone = "ok" | "late";
const TONE_COLOR: Record<Tone, string> = { ok: "var(--accent)", late: "var(--neon-amber)" };
export const toneClass = (t: Tone) => (t === "ok" ? "text-accent" : "text-neon-amber");

/** 늦는지 · 제때인지 + 한 줄 설명 */
export function trackStatus(t: Track): { tone: Tone; strong: string; rest: string } {
  if (t.done) return { tone: "ok", strong: "목표를 달성했어요! 🎉", rest: "" };
  const needText = t.need !== null ? manwon(t.need) : null;
  if (!t.speedKnown) {
    return { tone: "ok", strong: "", rest: needText ? `월 ${needText}씩 모으면 제때 도착해요.` : `${manwon(t.left)} 남았어요.` };
  }
  if (!t.eta) {
    return { tone: "late", strong: "매달 쌓이는 돈이 없어요.", rest: needText ? `월 ${needText}이면 제때 도착해요.` : "적립을 시작하면 도착 시점을 알려 드려요." };
  }
  if (t.late === null) return { tone: "ok", strong: "", rest: `지금 속도라면 ${ymLong(t.eta)}에 도착해요.` };
  if (t.late > 0) return { tone: "late", strong: `지금 속도면 ${t.late}개월 늦어요.`, rest: needText ? `월 ${needText}이면 제때 도착해요.` : `${ymLong(t.eta)}에 도착해요.` };
  return { tone: "ok", strong: "궤도 위에 있어요.", rest: needText ? `월 ${needText}씩이면 충분해요.` : "" };
}

export function StatusLine({ t }: { t: Track }) {
  const s = trackStatus(t);
  return (
    <p className="text-sm text-fg-2">
      {s.strong && <b className={toneClass(s.tone)}>{s.strong}</b>}
      {s.strong && s.rest ? " " : null}
      {s.rest}
    </p>
  );
}

const KIND: Record<GoalKind, { color: string; icon: string; label: string }> = {
  total: { color: "#6656d8", icon: "M6 21V4M6 4h11l-2.5 4L17 12H6", label: "깃발" },
  home: { color: "#a85a2a", icon: "M4 11.5 12 4l8 7.5M6.5 10v10h11V10M10 20v-5.5h4V20", label: "집" },
  investing: { color: "#22795f", icon: "M3 17l6-6 4 4 8-8M15 7h6v6", label: "상승" },
  savings: { color: "#2a7fc2", icon: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M7.5 9l2 7 2.5-5 2.5 5 2-7M7 12h10", label: "저축" },
  custom: { color: "#2f6bb0", icon: "M4 8h16v11H4zM9 8V5h6v3M9 8v11M15 8v11", label: "가방" },
};

/** 원호 궤도: 지나온 길은 실선, 남은 길은 점선, 끝에 목표 아이콘 */
export function OrbitPath({ ratio, tone = "ok", kind = "total" }: { ratio: number; tone?: Tone; kind?: GoalKind }) {
  // 원 (cx, cy, R) 위의 호. 각도에 비례해 길이가 늘어서 진행률을 그대로 각도로 씀
  const cx = 300,
    cy = 510,
    R = 430;
  const a0 = (127 * Math.PI) / 180;
  const a1 = (56 * Math.PI) / 180;
  const at = (t: number) => {
    const a = a0 + (a1 - a0) * t;
    return [cx + R * Math.cos(a), cy - R * Math.sin(a)] as const;
  };
  const arc = (from: number, to: number) => {
    const [x0, y0] = at(from);
    const [x1, y1] = at(to);
    return `M${x0.toFixed(1)},${y0.toFixed(1)} A${R},${R} 0 0 1 ${x1.toFixed(1)},${y1.toFixed(1)}`;
  };
  const t = Math.min(1, Math.max(0.02, ratio));
  const [sx, sy] = at(0);
  const [px, py] = at(t);
  const [hx, hy] = at(1);
  const color = TONE_COLOR[tone];
  const k = KIND[kind];
  const sc = 1.45;

  return (
    <svg viewBox="0 0 600 200" className="my-2 w-full" role="img" aria-label={`목표까지 ${Math.round(ratio * 100)}% 진행`}>
      {[
        [130, 40],
        [300, 20],
        [400, 100],
        [250, 140],
        [470, 130],
        [520, 50],
      ].map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r={1.6} fill="var(--muted)" opacity={0.6} />
      ))}
      {t < 1 && <path d={arc(t, 1)} fill="none" stroke="var(--muted)" strokeWidth={3} strokeDasharray="2 9" strokeLinecap="round" opacity={0.7} />}
      <path d={arc(0, t)} fill="none" stroke={color} strokeWidth={5} strokeLinecap="round" />
      <circle cx={sx} cy={sy} r={7} fill={color} />
      <circle cx={px} cy={py} r={15} fill={color} opacity={0.18} />
      <circle cx={px} cy={py} r={9} fill="#fff" />
      <circle cx={hx} cy={hy} r={38} fill={k.color} />
      <g transform={`translate(${hx - 12 * sc},${hy - 12 * sc}) scale(${sc})`} aria-label={k.label}>
        <path d={k.icon} fill="none" stroke="#fff" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </svg>
  );
}

/** 목표 카드: 제목 + %, 기준, 궤도, 지금 → 목표, 상태 */
export function GoalCard({ title, basis, kind, t, action }: { title: string; basis: string; kind: GoalKind; t: Track; action?: ReactNode }) {
  const s = trackStatus(t);
  return (
    <section className="card flex flex-col p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="truncate text-lg font-bold sm:text-xl">
            {title} <span className={toneClass(s.tone)}>{pct(t.ratio * 100, 0)}</span>
          </h2>
          <p className="mt-0.5 text-sm text-fg-2">{basis}</p>
        </div>
        {action}
      </div>
      <OrbitPath ratio={t.ratio} tone={s.tone} kind={kind} />
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="text-sm text-fg-2">지금</p>
          <p className="num text-lg">{manwon(t.current)}</p>
        </div>
        <div className="text-right">
          <p className="text-sm text-fg-2">{t.due ? `${ymLong(t.due)} 목표` : "목표"}</p>
          <p className="num text-lg">{manwon(t.target)}</p>
        </div>
      </div>
      <div className="mt-4 border-t border-line pt-4">
        <StatusLine t={t} />
      </div>
    </section>
  );
}
