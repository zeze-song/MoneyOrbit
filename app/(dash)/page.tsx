"use client";

import { useState } from "react";
import Link from "next/link";
import { usePortfolio } from "@/lib/store";
import { GOAL_METRIC_LABEL, MAX_GOALS, addMonths, buildAlerts, currentMonth, goalProgress, investingSummary, isEmptyPortfolio, monthlyFlow, monthsBetween, savingsTotal, trendSeries, type AlertItem } from "@/lib/calc";
import { manwon, pct, ymLong } from "@/lib/format";
import { GrowthLineChart } from "@/components/charts/TrendChart";
import { Delta } from "@/components/ui";
import { Welcome } from "@/components/Welcome";
import { PriceFreshness } from "@/components/PriceFreshness";

export default function Dashboard() {
  const { portfolio: p } = usePortfolio();
  if (isEmptyPortfolio(p)) return <Welcome />;
  return <DashboardBody />;
}

// 한눈에: 총자산과 목표까지의 궤도 → 이번 달 할 일 → 1년 동안의 변화
function DashboardBody() {
  const { portfolio: p, fx } = usePortfolio();
  const savings = savingsTotal(p);
  const inv = investingSummary(p, fx.rate);
  const total = savings + inv.value;
  const series = trendSeries(p, fx.rate);
  const prev = series.length > 1 ? series[series.length - 2] : null;
  const todos = buildAlerts(p).slice(0, 3);

  // 1년 동안의 변화: 최근 13개 지점(12개월 전 ~ 지금)
  const year = series.slice(-13);
  const span = year.length > 1 ? monthsBetween(year[0].month, year[year.length - 1].month) : 0;
  const growth = year.length > 1 ? year[year.length - 1].total - year[0].total : 0;

  return (
    <div className="space-y-4">
      <section className="card overflow-hidden shadow-[0_0_50px_-20px_var(--accent)]">
        <div className="grid lg:grid-cols-[2fr_3fr]">
          {/* 총자산 */}
          <div className="flex flex-col gap-6 p-5 sm:p-7">
            <div>
              <p className="text-sm text-fg-2">총자산</p>
              <p className="num mt-1">
                <span className="text-5xl font-black tracking-tight sm:text-6xl">{Math.round(total / 1e4).toLocaleString("ko-KR")}</span>
                <span className="ml-1 text-xl font-bold">만원</span>
              </p>
              <p className="mt-3 text-sm text-fg-2">
                {prev ? (
                  <>
                    지난 기록보다 <Delta value={total - prev.total}>{manwon(Math.abs(total - prev.total))}</Delta>
                  </>
                ) : (
                  "첫 기록이에요"
                )}
              </p>
            </div>
            <div className="mt-auto">
              <div className="flex h-2.5 gap-1 overflow-hidden rounded-full" aria-hidden>
                {savings > 0 && <div className="rounded-full bg-savings" style={{ width: `${(savings / total) * 100}%` }} />}
                {inv.value > 0 && <div className="rounded-full bg-violet" style={{ width: `${(inv.value / total) * 100}%` }} />}
              </div>
              <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm">
                <Legend color="bg-savings" label="저축" value={manwon(savings)} href="/savings" />
                <Legend color="bg-violet" label="투자" value={manwon(inv.value)} href="/investing" />
              </dl>
            </div>
          </div>

          {/* 목표까지의 궤도 */}
          <GoalOrbit />
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-[2fr_3fr]">
        <section className="card card-pad">
          <h2 className="card-title text-base">이번 달 할 일</h2>
          {todos.length === 0 ? (
            <p className="py-10 text-center text-sm text-fg-2">이번 달 챙길 일이 없어요 👍</p>
          ) : (
            <ul className="mt-2 divide-y divide-line">
              {todos.map((a) => {
                const t = todoText(a);
                return (
                  <li key={a.id} className="flex items-center gap-4 py-4">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-bold">{t.title}</p>
                      <p className="mt-0.5 truncate text-sm text-fg-2">{t.sub}</p>
                    </div>
                    <Link href={a.href} className="shrink-0 text-sm font-bold text-accent hover:brightness-125">
                      {t.action}
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="card card-pad">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="card-title text-base">
              {span === 0
                ? "자산 추이"
                : `${span >= 12 ? "1년" : `${span}개월`} 동안 ${manwon(Math.abs(growth))} ${growth >= 0 ? "늘었어요" : "줄었어요"}`}
            </h2>
            <p className="flex gap-4 text-xs text-fg-2" aria-hidden>
              <span className="flex items-center gap-1.5">
                <span className="h-0.5 w-4 rounded bg-fg" />
                총자산
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-0.5 w-4 rounded bg-savings" />
                저축
              </span>
            </p>
          </div>
          <GrowthLineChart data={year} height={210} />
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <Link href="/history" className="text-sm font-bold text-accent hover:brightness-125">
              월별 기록 전체 보기
            </Link>
            <PriceFreshness />
          </div>
        </section>
      </div>
    </div>
  );
}

function Legend({ color, label, value, href }: { color: string; label: string; value: string; href: string }) {
  return (
    <Link href={href} className="flex items-center gap-2 hover:brightness-125">
      <span className={`size-2.5 rounded-[3px] ${color}`} aria-hidden />
      <dt className="text-fg-2">{label}</dt>
      <dd className="num">{value}</dd>
    </Link>
  );
}

/** 알림 → 할 일 문장 (제목 · 설명 · 버튼) */
function todoText(a: AlertItem): { title: string; sub: string; action: string } {
  if (a.kind === "기록") return { title: `${Number(currentMonth().slice(5))}월 자산 기록 남기기`, sub: "1분이면 끝나요", action: "기록하기" };
  if (a.kind === "만기") {
    const d = a.remain.startsWith("D-") ? `${a.remain.slice(2)}일 남았어요` : a.remain;
    return { title: `${a.title} 준비하기`, sub: d, action: "보기" };
  }
  if (a.id === "emergency") {
    const left = a.remain.replace(" 부족", "");
    return { title: `비상금 ${left}원 더 모으기`, sub: a.progress !== null ? `목표의 ${pct(a.progress * 100, 0)}를 모았어요` : a.remain, action: "보기" };
  }
  return { title: a.title, sub: a.remain, action: "보기" };
}

/** 목표까지의 궤도: 목표 금액 중 얼마나 왔는지 + 지금 적립 속도로 언제 도착하는지 */
function GoalOrbit() {
  const { portfolio: p, fx } = usePortfolio();
  const goals = (p.goals ?? []).slice(0, MAX_GOALS); // 예전에 더 만들어 둔 목표가 있어도 3개까지만
  const [pick, setPick] = useState(0);
  const g = goals[Math.min(pick, goals.length - 1)];

  if (!g) {
    return (
      <div className="flex flex-col items-start justify-center gap-3 border-t border-line p-5 sm:p-7 lg:border-l lg:border-t-0">
        <p className="font-display text-xl font-bold">목표까지, 어디쯤 왔을까요?</p>
        <p className="text-sm text-fg-2">&ldquo;총자산 1억&rdquo;처럼 목표를 정하면 지금 속도로 언제 도착하는지 알려 드려요.</p>
        <Link href="/goals" className="btn-primary mt-2">
          목표 정하기
        </Link>
      </div>
    );
  }

  const s = goalProgress(g, p, fx.rate);
  const ratio = Math.min(1, Math.max(0, s.ratio));
  const left = Math.max(0, g.target - s.current);
  // 지금 속도 = 그 목표에 쌓이는 월 적립액 (직접 입력 목표는 알 수 없음)
  const flow = monthlyFlow(p);
  const speed = g.metric === "total" ? flow.total : g.metric === "savings" ? flow.installments + flow.subscription : g.metric === "investing" ? flow.investing : 0;
  const months = left > 0 && speed > 0 ? Math.ceil(left / speed) : null;
  const eta = months !== null ? addMonths(currentMonth(), months) : null;
  const late = eta && g.due ? monthsBetween(g.due, eta) : null;

  let status: React.ReactNode;
  if (s.done) status = <b className="text-neon-cyan">목표를 달성했어요! 🎉</b>;
  else if (!eta) status = <span>{g.metric === "custom" ? `${manwon(left)} 남았어요.` : "매달 쌓이는 돈이 없어 도착 시점을 알 수 없어요."}</span>;
  else {
    const when = ` 지금 속도라면 ${ymLong(eta)}에 도착해요.`;
    status =
      late === null ? (
        <span>{when.trim()}</span>
      ) : late > 0 ? (
        <>
          <b className="text-neon-amber">궤도보다 {late}개월 늦어요.</b>
          {when}
        </>
      ) : (
        <>
          <b className="text-neon-cyan">궤도 위에 있어요.</b>
          {when}
        </>
      );
  }

  return (
    <div className="flex flex-col border-t border-line p-5 sm:p-7 lg:border-l lg:border-t-0">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="font-display text-xl font-bold sm:text-2xl">
          {g.title || "목표"}까지 <span className="text-accent">{pct(ratio * 100, 0)}</span> 왔어요
        </p>
        <p className="text-xs text-fg-2">{g.metric === "custom" ? "직접 입력한 금액 기준" : `${GOAL_METRIC_LABEL[g.metric]} 기준`}</p>
      </div>
      {goals.length > 1 && (
        <div className="no-scrollbar mt-3 flex gap-1.5 overflow-x-auto" role="tablist" aria-label="목표 고르기">
          {goals.map((x, i) => (
            <button
              key={x.id}
              role="tab"
              aria-selected={x.id === g.id}
              onClick={() => setPick(i)}
              className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition ${
                x.id === g.id ? "bg-accent/20 text-fg" : "border border-line text-fg-2 hover:text-fg"
              }`}
            >
              {x.title || "이름 없는 목표"}
            </button>
          ))}
        </div>
      )}

      <OrbitPath ratio={ratio} />

      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="text-sm text-fg-2">지금</p>
          <p className="num text-lg">{manwon(s.current)}</p>
        </div>
        <div className="text-right">
          <p className="text-sm text-fg-2">{g.due ? `${ymLong(g.due)} 목표` : "목표"}</p>
          <p className="num text-lg">{manwon(g.target)}</p>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-line pt-4">
        <p className="min-w-0 flex-1 basis-60 text-sm text-fg-2">{status}</p>
        <Link href="/goals" className="btn-primary shrink-0 px-5">
          목표 조정하기
        </Link>
      </div>
    </div>
  );
}

/** 원호 궤도: 지나온 길은 실선, 남은 길은 점선, 끝에 목표 깃발 */
function OrbitPath({ ratio }: { ratio: number }) {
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
  const t = Math.max(0.02, ratio);
  const [sx, sy] = at(0);
  const [px, py] = at(t);
  const [hx, hy] = at(1);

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
      <path d={arc(0, t)} fill="none" stroke="var(--accent)" strokeWidth={5} strokeLinecap="round" />
      <circle cx={sx} cy={sy} r={7} fill="var(--accent)" />
      <circle cx={px} cy={py} r={15} fill="var(--accent)" opacity={0.18} />
      <circle cx={px} cy={py} r={9} fill="#fff" />
      <circle cx={hx} cy={hy} r={38} fill="var(--c-safe)" />
      <rect x={hx - 11} y={hy - 18} width={3.5} height={36} rx={1.5} fill="#f2f0ff" />
      <path d={`M${hx - 8},${hy - 18} H${hx + 16} L${hx + 9},${hy - 10} L${hx + 16},${hy - 2} H${hx - 8} Z`} fill="#f2f0ff" />
    </svg>
  );
}
