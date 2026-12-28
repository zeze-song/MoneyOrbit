"use client";

import { useEffect, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { usePortfolio } from "@/lib/store";
import { Card } from "@/components/ui";
import { Field } from "@/components/fields";
import { AutoSaveNote } from "@/components/Sheet";
import type { Portfolio } from "@/lib/types";
import { SavingsEditor } from "@/components/SavingsEditor";
import { ExpensesEditor } from "@/components/ExpensesEditor";
import { InvestingEditor } from "@/components/InvestingEditor";


// 한 번에 한 영역만 보여주는 탭. 모든 탭이 바꾸면 바로 저장
const TABS = [
  { id: "profile", label: "기본 정보", desc: "소득 · 생활비" },
  { id: "expenses", label: "월 고정지출", desc: "월세 · 통신 · 구독" },
  { id: "savings", label: "저축", desc: "예금 · 적금 · 청약" },
  { id: "investing", label: "투자", desc: "계좌 · 종목 · 매매" },
  { id: "home", label: "내 집 마련", desc: "목표 · 시드" },
] as const;
type TabId = (typeof TABS)[number]["id"];
// 예전 링크 호환: /record?tab=history · /record#data 등은 따로 떨어진 화면으로
const MOVED: Record<string, string> = { history: "/history", data: "/data", goals: "/goals" };
const HASH_TAB: Record<string, TabId> = { investing: "investing", savings: "savings" };

export default function RecordPage() {
  const { portfolio, update } = usePortfolio();
  const router = useRouter();
  const params = useSearchParams();
  const tabParam = params.get("tab");
  const tab: TabId = TABS.some((t) => t.id === tabParam) ? (tabParam as TabId) : "profile";
  const goTab = (id: TabId) => router.replace(`/record?tab=${id}`, { scroll: false });
  // 좁은 화면에서 고른 탭이 가로 스크롤 밖에 있으면 보이게
  const tabNav = useRef<HTMLElement>(null);
  useEffect(() => {
    const nav = tabNav.current;
    const el = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (nav && el) nav.scrollTo({ left: el.offsetLeft - (nav.clientWidth - el.offsetWidth) / 2, behavior: "smooth" });
  }, [tab]);
  useEffect(() => {
    const h = location.hash.slice(1);
    const moved = MOVED[tabParam ?? ""] ?? (!tabParam ? MOVED[h] : undefined);
    if (moved) router.replace(moved);
    else if (!tabParam && HASH_TAB[h]) router.replace(`/record?tab=${HASH_TAB[h]}`, { scroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // 모든 탭이 바꾸면 바로 저장 (저장 버튼 없음)
  const patch = (fn: (d: Portfolio) => Portfolio) => update((p) => fn(structuredClone(p)));
  const draft = portfolio;

  return (
    <div className="space-y-4">
      {/* 탭 */}
      <nav ref={tabNav} className="no-scrollbar relative -mx-1 flex gap-2 overflow-x-auto px-1 pb-1" aria-label="입력 영역">
        {TABS.map((t) => {
          const active = t.id === tab;
          return (
            <button
              key={t.id}
              onClick={() => goTab(t.id)}
              aria-current={active ? "page" : undefined}
              className={`relative shrink-0 rounded-xl border px-4 py-2.5 text-left transition ${
                active ? "border-accent/60 bg-accent/[0.12]" : "border-line bg-white/[0.03] hover:border-accent/40 hover:bg-white/[0.06]"
              }`}
            >
              <span className={`block text-sm font-bold ${active ? "text-fg" : "text-fg-2"}`}>{t.label}</span>
              <span className="block text-xs text-muted">{t.desc}</span>
            </button>
          );
        })}
      </nav>

      {tab === "profile" && (
      <Card title="기본 정보" action={<AutoSaveNote />}>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="이름" value={draft.profile.name} text onChange={(v) => patch((d) => ((d.profile.name = v), d))} />
          <Field label="세후 월 소득" value={draft.profile.monthlyIncome} placeholder="예: 3,000,000" onChange={(v) => patch((d) => ((d.profile.monthlyIncome = v), d))} />
          <Field label="월 생활비" value={draft.profile.monthlyExpense} placeholder="예: 1,500,000" onChange={(v) => patch((d) => ((d.profile.monthlyExpense = v), d))} />
        </div>
      </Card>
      )}

      {tab === "savings" && <SavingsEditor />}

      {tab === "expenses" && <ExpensesEditor />}

      {tab === "investing" && <InvestingEditor />}

      {tab === "home" && (
      <Card title="집 계획" action={<AutoSaveNote />}>
        <div className="grid gap-3 sm:grid-cols-4">
          <Field label="목표 지역/형태" text value={draft.home.region} onChange={(v) => patch((d) => ((d.home.region = v), d))} />
          <Field label="목표 금액" value={draft.home.targetPrice} placeholder="예: 400,000,000" onChange={(v) => patch((d) => ((d.home.targetPrice = v), d))} />
          <Field label="목표 시점" text type="month" value={draft.home.targetDate} onChange={(v) => patch((d) => ((d.home.targetDate = v), d))} />
          <Field label="그 밖의 주거 전용 자금" value={draft.home.extraSeed} onChange={(v) => patch((d) => ((d.home.extraSeed = v), d))} />
        </div>
        <fieldset className="mt-4">
          <legend className="label mb-2">주거 시드로 셀 계좌</legend>
          <div className="flex flex-wrap gap-2">
            {[...portfolio.savings.installments.map((i) => ({ id: i.id, name: i.name })), { id: "housing-sub", name: portfolio.savings.subscription.name }].map((a) => {
              const on = draft.home.seedAccountIds.includes(a.id);
              return (
                <label key={a.id} className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-1.5 text-sm ${on ? "border-fg/40 bg-surface-2" : "border-line"}`}>
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={() =>
                      patch((d) => {
                        d.home.seedAccountIds = on ? d.home.seedAccountIds.filter((x) => x !== a.id) : [...d.home.seedAccountIds, a.id];
                        return d;
                      })
                    }
                  />
                  {a.name}
                </label>
              );
            })}
          </div>
        </fieldset>
      </Card>
      )}

    </div>
  );
}
