"use client";

import { useState } from "react";
import Link from "next/link";
import { usePortfolio } from "@/lib/store";
import { GOAL_METRIC_LABEL, MAX_GOALS, buildAlerts, monthlyFlow, currentMonth, goalTrack, homeTrack, investingSummary, isEmptyPortfolio, monthsBetween, savingsTotal, trendSeries, type AlertItem, type GoalKind, type Track } from "@/lib/calc";
import { OrbitPath, StatusLine, toneClass, trackStatus } from "@/components/Orbit";
import { manwon, pct, ymLong } from "@/lib/format";
import { GrowthLineChart } from "@/components/charts/TrendChart";
import { Delta } from "@/components/ui";
import { Welcome } from "@/components/Welcome";
import { PriceFreshness } from "@/components/PriceFreshness";
import { PricesLoading, Skeleton } from "@/components/Loading";

export default function Dashboard() {
  const { portfolio: p, settled } = usePortfolio();
  if (isEmptyPortfolio(p)) return <Welcome />;
  if (!settled) return <DashboardLoading />;
  return <DashboardBody />;
}

/** 시세·환율을 받는 동안: 숫자 대신 뼈대 (금액이 바뀌어 보이지 않게) */
function DashboardLoading() {
  return (
    <div className="space-y-4" aria-busy="true">
      <section className="card overflow-hidden">
        <div className="grid lg:grid-cols-[2fr_3fr]">
          <div className="flex flex-col gap-6 p-5 sm:p-7">
            <div>
              <p className="text-sm text-fg-2">총자산</p>
              <Skeleton className="mt-2 h-14 w-56" />
              <PricesLoading className="mt-4" />
            </div>
            <Skeleton className="h-20 w-full" />
            <div className="mt-auto">
              <Skeleton className="h-2.5 w-full rounded-full" />
              <Skeleton className="mt-3 h-4 w-48" />
            </div>
          </div>
          <div className="border-t border-line p-5 sm:p-7 lg:border-l lg:border-t-0">
            <Skeleton className="h-7 w-64" />
            <Skeleton className="mt-6 h-40 w-full" />
            <Skeleton className="mt-6 h-5 w-3/4" />
          </div>
        </div>
      </section>
      <div className="grid gap-4 lg:grid-cols-[2fr_3fr]">
        <section className="card card-pad">
          <Skeleton className="h-5 w-28" />
          <Skeleton className="mt-6 h-12 w-full" />
          <Skeleton className="mt-3 h-12 w-full" />
        </section>
        <section className="card card-pad">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="mt-6 h-40 w-full" />
        </section>
      </div>
    </div>
  );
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
  // 한 달 흐름: 매달 모으는 돈 · 고정지출 · 1년 뒤
  const flow = monthlyFlow(p);
  const fixed = (p.expenses ?? []).reduce((s, x) => s + x.amount, 0);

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
            {/* 좁은 화면은 3칸 한 줄, 넓은 화면은 설명을 붙여 세 줄 */}
            <dl className="grid grid-cols-3 gap-2 rounded-xl border border-line bg-white/[0.02] p-3 sm:p-4 lg:grid-cols-1 lg:gap-0 lg:divide-y lg:divide-line lg:p-0">
              <MiniStat label="매달 모으는 돈" value={manwon(flow.total)} sub={`저축 ${manwon(flow.installments + flow.subscription)} · 투자 ${manwon(flow.investing)}`} href="/record?tab=savings" />
              <MiniStat
                label="월 고정지출"
                value={fixed ? manwon(fixed) : "미입력"}
                sub={fixed && p.profile.monthlyIncome ? `월급의 ${pct((fixed / p.profile.monthlyIncome) * 100, 0)}` : "월세·통신·구독 등"}
                href="/record?tab=expenses"
              />
              <MiniStat label="1년 뒤 예상" value={manwon(total + flow.total * 12)} sub="지금 자산 + 1년 동안 모을 돈 (수익 제외)" />
            </dl>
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
  if (a.id === "home") {
    const late = a.remain.endsWith("개월 지연") ? `지금 속도면 ${a.remain.replace(" 지연", "")} 늦어요` : a.remain;
    return { title: "내 집 마련 계획 점검하기", sub: late, action: "보기" };
  }
  if (a.id === "emergency") {
    const left = a.remain.replace(" 부족", "");
    return { title: `비상금 ${left}원 더 모으기`, sub: a.progress !== null ? `목표의 ${pct(a.progress * 100, 0)}를 모았어요` : a.remain, action: "보기" };
  }
  return { title: a.title, sub: a.remain, action: "보기" };
}

/** 목표까지의 궤도: 목표 금액 중 얼마나 왔는지 + 제때 도착하려면 / 지금 속도면 */
function GoalOrbit() {
  const { portfolio: p, fx } = usePortfolio();
  const [pick, setPick] = useState(0);
  // 목표 화면과 같은 순서: 첫 목표 → 내 집 마련 → 나머지
  type Item = { key: string; title: string; basis: string; kind: GoalKind; t: Track };
  const mine: Item[] = (p.goals ?? []).slice(0, MAX_GOALS).map((g) => ({
    key: g.id,
    title: g.title || "이름 없는 목표",
    basis: g.metric === "custom" ? "직접 입력한 금액 기준" : `${GOAL_METRIC_LABEL[g.metric]} 기준`,
    kind: g.metric,
    t: goalTrack(g, p, fx.rate),
  }));
  const home = homeTrack(p);
  const homeItem: Item[] = home ? [{ key: "home", title: "내 집 마련", basis: "대출을 뺀 내 돈 기준", kind: "home", t: home }] : [];
  const items = [...mine.slice(0, 1), ...homeItem, ...mine.slice(1)];
  const it = items[Math.min(pick, items.length - 1)];

  if (!it) {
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

  const t = it.t;
  const st = trackStatus(t);

  return (
    <div className="flex flex-col border-t border-line p-5 sm:p-7 lg:border-l lg:border-t-0">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="font-display text-xl font-bold sm:text-2xl">
          {it.title}까지 <span className={toneClass(st.tone)}>{pct(t.ratio * 100, 0)}</span> 왔어요
        </p>
        <p className="text-xs text-fg-2">{it.basis}</p>
      </div>
      {items.length > 1 && (
        <div className="no-scrollbar mt-3 flex gap-1.5 overflow-x-auto" role="tablist" aria-label="목표 고르기">
          {items.map((x, i) => (
            <button
              key={x.key}
              role="tab"
              aria-selected={x.key === it.key}
              onClick={() => setPick(i)}
              className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition ${
                x.key === it.key ? "bg-accent/20 text-fg" : "border border-line text-fg-2 hover:text-fg"
              }`}
            >
              {x.title}
            </button>
          ))}
        </div>
      )}

      <OrbitPath ratio={t.ratio} tone={st.tone} kind={it.kind} />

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

      <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-line pt-4">
        <div className="min-w-0 flex-1 basis-60">
          <StatusLine t={t} />
        </div>
        <Link href={it.key === "home" ? "/home" : "/goals"} className="btn-primary shrink-0 px-5">
          {it.key === "home" ? "계획 조정하기" : "목표 보기"}
        </Link>
      </div>
    </div>
  );
}

function MiniStat({ label, value, sub, href }: { label: string; value: string; sub: string; href?: string }) {
  const cls = "min-w-0 lg:flex lg:items-center lg:justify-between lg:gap-4 lg:px-4 lg:py-3.5";
  const body = (
    <>
      <div className="min-w-0">
        <dt className="truncate text-xs text-fg-2 lg:text-sm">{label}</dt>
        <p className="hidden truncate text-xs text-muted lg:block">{sub}</p>
      </div>
      <dd className="num mt-1 truncate text-base font-bold sm:text-lg lg:mt-0 lg:shrink-0">{value}</dd>
    </>
  );
  return href ? (
    <Link href={href} className={`${cls} rounded-lg transition hover:bg-white/[0.03] [&_dd]:hover:text-accent`}>
      {body}
    </Link>
  ) : (
    <div className={cls} title={sub}>
      {body}
    </div>
  );
}
