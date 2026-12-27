"use client";

import Link from "next/link";
import { usePortfolio } from "@/lib/store";
import { GOAL_METRIC_LABEL, goalProgress } from "@/lib/calc";
import { manwon } from "@/lib/format";

/** 상단 바: 목표 진행률 칩 (누르면 데이터 관리의 목표 편집으로) */
export function GoalStrip() {
  const { portfolio, fx, hydrated } = usePortfolio();
  const goals = portfolio.goals ?? [];

  if (!hydrated) return <div className="h-8 w-48 animate-pulse rounded-md bg-white/[0.05]" />;

  if (goals.length === 0) {
    return (
      <Link href="/record?tab=data" className="rounded-md border border-dashed border-line px-3 py-1.5 text-xs text-fg-2 transition hover:border-accent/60 hover:text-fg">
        + 목표 추가하기
      </Link>
    );
  }

  return (
    <ul className="no-scrollbar flex min-w-0 items-center gap-2 overflow-x-auto" aria-label="목표">
      {goals.map((g) => {
        const s = goalProgress(g, portfolio, fx.rate);
        const pct = Math.round(Math.min(1, s.ratio) * 100);
        const due = s.done ? "달성" : s.remainMonths === null ? null : s.remainMonths < 0 ? "기한 지남" : s.remainMonths === 0 ? "이번 달" : `${s.remainMonths}개월`;
        const color = s.done ? "var(--neon-cyan)" : s.remainMonths !== null && s.remainMonths < 0 ? "var(--up)" : "var(--accent)";
        return (
          <li key={g.id} className="shrink-0">
            <Link
              href="/record?tab=data"
              title={`${GOAL_METRIC_LABEL[g.metric]} ${manwon(s.current)} / 목표 ${manwon(g.target)}${g.due ? ` · ${g.due}까지` : ""}`}
              className="flex items-center gap-2.5 rounded-md border border-line bg-white/[0.04] px-3 py-1.5 transition hover:border-accent/60 hover:bg-white/[0.07]"
            >
              <span className="max-w-36 truncate text-xs font-semibold">{g.title || "이름 없는 목표"}</span>
              <span className="h-1.5 w-14 overflow-hidden rounded-full bg-white/[0.08]" aria-hidden>
                <span className="block h-full rounded-full" style={{ width: `${pct}%`, background: color, boxShadow: `0 0 6px ${color}` }} />
              </span>
              <span className="num text-xs font-bold" style={{ color }}>
                {pct}%
              </span>
              {due && <span className="text-[10.5px] text-muted">{due}</span>}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
