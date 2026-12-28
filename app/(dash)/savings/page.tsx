"use client";

import { useState } from "react";
import { usePortfolio } from "@/lib/store";
import { emergencyStatus, installmentStatus, isDeposit, monthlyFlow, savingsTotal } from "@/lib/calc";
import { manwon, pct } from "@/lib/format";
import { Card, Progress, Ring } from "@/components/ui";
import { SAVINGS_COLOR, savingsByKind } from "@/components/savingsKinds";
import { EmptyState } from "@/components/EmptyState";
import { EMERGENCY, SUBSCRIPTION, SavingsEditSheets } from "@/components/SavingsEditor";

// 청약 납입 회차 이정표 (민영 1순위 24회 등 일반적 기준)
const SUB_MILESTONES = [
  { count: 12, label: "수도권 외 1순위" },
  { count: 24, label: "1순위(수도권)" },
  { count: 60, label: "공공 가점 유리" },
  { count: 120, label: "10년 납입" },
];

export default function SavingsPage() {
  const { portfolio: p } = usePortfolio();
  // 카드의 "수정"을 누르면 그 자리에서 수정 창 (내 정보 입력까지 가지 않아도 됨)
  const [editing, setEditing] = useState<string | null>(null);
  const editBtn = (id: string) => (
    <button className="shrink-0 text-sm font-bold text-accent hover:brightness-125" onClick={() => setEditing(id)}>
      수정
    </button>
  );
  const { installments, emergency, subscription } = p.savings;
  const total = savingsTotal(p);
  const flow = monthlyFlow(p);
  const em = emergencyStatus(p);
  const subMax = Math.max(120, subscription.paidCount);
  const monthly = flow.installments + flow.subscription;
  const byKind = savingsByKind(p);
  // 가장 가까운 만기
  const next = installments
    .map((i) => ({ i, d: installmentStatus(i).dDay }))
    .filter((x) => x.d > 0)
    .sort((a, b) => a.d - b.d)[0];

  return (
    <div className="space-y-4">
      {/* 저축 합계: 큰 숫자 + 종류별 비율 + 핵심 숫자 4개 */}
      <section className="card overflow-hidden">
        <div className="grid gap-6 p-5 sm:p-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-center">
          <div>
            <p className="text-sm text-fg-2">저축 합계</p>
            <p className="num mt-1">
              <span className="text-5xl font-black tracking-tight sm:text-6xl">{Math.round(total / 1e4).toLocaleString("ko-KR")}</span>
              <span className="ml-1 text-2xl font-bold">만원</span>
            </p>
            <p className="mt-2 text-sm text-fg-2">
              {monthly > 0 ? (
                <>
                  매달 <b className="num text-fg">{manwon(monthly)}</b>씩 쌓여서, 1년 뒤엔 약 <b className="num text-fg">{manwon(total + monthly * 12)}</b>이 돼요
                </>
              ) : (
                "매달 넣는 적금·청약을 등록하면 1년 뒤 금액을 알려 드려요"
              )}
            </p>
          </div>
          {byKind.length > 0 && (
            <div>
              <div className="flex h-3 gap-1 overflow-hidden rounded-full" aria-hidden>
                {byKind.map((c) => (
                  <div key={c.key} className="first:rounded-l-full last:rounded-r-full" style={{ width: `${(c.value / total) * 100}%`, background: c.color }} />
                ))}
              </div>
              <ul className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
                {byKind.map((c) => (
                  <li key={c.key} className="flex items-center gap-2">
                    <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: c.color }} aria-hidden />
                    <span className="text-fg-2">{c.key}</span>
                    <span className="ml-auto text-right">
                      <b className="num">{manwon(c.value)}</b>
                      <span className="num ml-1.5 text-xs text-muted">{pct((c.value / total) * 100, 0)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
        <dl className="grid grid-cols-2 border-t border-line sm:grid-cols-4">
          {[
            { k: "월 납입", v: manwon(monthly), sub: "적금 · 청약" },
            { k: "비상금", v: manwon(emergency.balance), sub: p.profile.monthlyExpense ? `생활비 ${em.months.toFixed(1)}개월치` : "생활비 미입력" },
            { k: "청약 납입", v: `${subscription.paidCount}회`, sub: manwon(subscription.balance) },
            { k: "다음 만기", v: next ? `D-${next.d.toLocaleString("ko-KR")}` : "없음", sub: next ? next.i.name : "등록된 예금·적금 없음" },
          ].map((x, n) => (
            <div key={x.k} className={`min-w-0 px-5 py-4 sm:px-7 ${n % 2 ? "border-l border-line" : ""} ${n >= 2 ? "border-t border-line sm:border-t-0" : ""} ${n === 2 ? "sm:border-l" : ""}`}>
              <dt className="text-xs text-fg-2">{x.k}</dt>
              <dd className="num mt-1 truncate text-lg font-bold">{x.v}</dd>
              <dd className="truncate text-xs text-muted">{x.sub}</dd>
            </div>
          ))}
        </dl>
      </section>

      <h2 className="pt-2 text-sm font-semibold text-fg-2">만기 예금·적금 현황</h2>
      {installments.length === 0 && (
        <div className="card">
          <EmptyState compact title="등록된 예금·적금이 없어요" desc="정기예금·청년도약계좌·정기적금 등을 등록하면 만기 D-Day가 표시돼요." href="/record?tab=savings" cta="예금·적금 등록 →" />
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        {installments.map((i) => {
          const s = installmentStatus(i);
          const done = s.dDay <= 0;
          return (
            <Card key={i.id}>
              <div className="flex items-center gap-4">
                <Ring value={s.progress} size={88} color={SAVINGS_COLOR[isDeposit(i) ? "예금" : "적금"]}>
                  <span className={`num font-bold ${s.dDay >= 1000 ? "text-xs" : "text-sm"}`}>{done ? "만기" : `D-${s.dDay}`}</span>
                  <span className="text-[11px] text-muted">{pct(s.progress * 100, 0)}</span>
                </Ring>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs text-muted">{i.bank}</p>
                    {editBtn(i.id)}
                  </div>
                  <p className="truncate font-semibold">{i.name}</p>
                  <p className="num mt-1 text-xl">{manwon(i.balance)}</p>
                  {i.autoPay && <p className="text-xs text-muted">매월 {i.autoPay.day}일 자동 반영</p>}
                </div>
              </div>
              <dl className="mt-4 grid grid-cols-3 gap-2 border-t border-line pt-3 text-xs">
                <div>
                  <dt className="text-muted">{isDeposit(i) ? "예금" : "월 납입"}</dt>
                  <dd className="num mt-0.5 text-sm">{isDeposit(i) ? "목돈 예치" : manwon(i.monthly)}</dd>
                </div>
                <div>
                  <dt className="text-muted">금리</dt>
                  <dd className="num mt-0.5 text-sm">연 {i.rate}%</dd>
                </div>
                <div>
                  <dt className="text-muted">만기 {i.maturityDate.slice(0, 7).replace("-", ".")}</dt>
                  <dd className="num mt-0.5 text-sm" title={isDeposit(i) ? "원금 × (1 + 금리 × 기간), 단리·세전" : "월납입 × 개월 + 단리 이자 근사, 세전"}>
                    ≈ {manwon(s.maturityEstimate)}
                  </dd>
                </div>
              </dl>
            </Card>
          );
        })}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card
          title="비상금 파킹통장"
          action={
            <span className="flex items-center gap-3">
              <span className="text-xs text-muted">
                {emergency.name} · 연 {emergency.rate}%
              </span>
              {editBtn(EMERGENCY)}
            </span>
          }
        >
          <div className="flex items-baseline justify-between">
            <p className="num text-2xl">{manwon(emergency.balance)}</p>
            <p className="text-sm text-fg-2">
              목표 <span className="num">{manwon(em.target)}</span>
            </p>
          </div>
          <div className="relative mt-3">
            <Progress value={em.ratio} height={12} label="비상금 달성률" />
            {/* 3개월 / 6개월 눈금 */}
            {[3, 6].filter((m) => m < emergency.targetMonths + 0.01).map((m) => (
              <span
                key={m}
                className="absolute top-0 h-3 w-0.5 bg-surface"
                style={{ left: `${(m / emergency.targetMonths) * 100}%` }}
                aria-hidden
              />
            ))}
          </div>
          <div className="relative mt-1.5 h-4 text-xs text-muted">
            <span className="absolute left-0">0</span>
            {emergency.targetMonths > 3 && (
              <span className="absolute -translate-x-1/2" style={{ left: `${(3 / emergency.targetMonths) * 100}%` }}>
                3개월
              </span>
            )}
            <span className="absolute right-0">{emergency.targetMonths}개월</span>
          </div>
          <p className="mt-3 text-sm text-fg-2">
            {p.profile.monthlyExpense === 0 ? (
              <span className="text-muted">월간 기록에서 월 생활비를 입력하면 목표 금액이 계산돼요.</span>
            ) : em.ratio >= 1 ? (
              "목표 달성! 초과분은 투자나 주거 시드로 옮겨도 좋아요."
            ) : (
              <>
                월 생활비 {manwon(p.profile.monthlyExpense)} 기준 <b className="text-fg">{manwon(em.target - emergency.balance)}</b> 더 모으면 목표 달성 (
                {pct(em.ratio * 100, 0)})
              </>
            )}
          </p>
        </Card>

        <Card
          title={subscription.name}
          action={
            <span className="flex items-center gap-3">
              <span className="text-xs text-muted">{subscription.startDate ? `${subscription.startDate.slice(0, 7)} 가입` : "가입일 미입력"}</span>
              {editBtn(SUBSCRIPTION)}
            </span>
          }
        >
          <div className="flex items-baseline justify-between">
            <p className="num text-2xl">
              {subscription.paidCount}
              <span className="text-base font-medium text-muted">회</span>
            </p>
            <p className="num text-sm text-fg-2">{manwon(subscription.balance)}</p>
          </div>
          <div className="relative mt-3">
            <Progress value={subscription.paidCount / subMax} height={12} label="청약 납입 회차" />
          </div>
          <ul className="mt-3 space-y-1.5 text-sm">
            {SUB_MILESTONES.map((m) => {
              const ok = subscription.paidCount >= m.count;
              return (
                <li key={m.count} className="flex items-center gap-2">
                  <span className={`grid size-4 place-items-center rounded-full text-[10px] ${ok ? "bg-savings text-white" : "border border-line text-muted"}`} aria-hidden>
                    {ok ? "✓" : ""}
                  </span>
                  <span className={ok ? "text-fg" : "text-muted"}>
                    {m.count}회 · {m.label}
                  </span>
                  {!ok && <span className="ml-auto text-xs text-muted">{m.count - subscription.paidCount}회 남음</span>}
                </li>
              );
            })}
          </ul>
          <p className="mt-3 text-xs text-muted">
            월 {manwon(subscription.monthly)} 납입 중{subscription.autoPay ? ` · 매월 ${subscription.autoPay.day}일 자동 반영` : ""} · 회차 기준은 일반적 예시로, 공고별 조건을
            확인하세요.
          </p>
        </Card>
      </div>

      <SavingsEditSheets editing={editing} onClose={() => setEditing(null)} />
    </div>
  );
}
