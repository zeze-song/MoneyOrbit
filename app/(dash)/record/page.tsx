"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { usePortfolio } from "@/lib/store";
import { Card } from "@/components/ui";
import { Field } from "@/components/fields";
import type { Portfolio } from "@/lib/types";
import { SavingsEditor } from "@/components/SavingsEditor";
import { ExpensesEditor } from "@/components/ExpensesEditor";
import { InvestingEditor } from "@/components/InvestingEditor";


// 한 번에 한 영역만 보여주는 탭. 입력 탭은 각자 저장 버튼으로 그 영역만 저장
const TABS = [
  { id: "profile", label: "기본 정보", desc: "소득 · 생활비" },
  { id: "expenses", label: "월 고정지출", desc: "월세 · 통신 · 구독" },
  { id: "savings", label: "저축", desc: "예금 · 적금 · 청약" },
  { id: "investing", label: "투자", desc: "계좌 · 종목 · 매매" },
  { id: "home", label: "내 집 마련", desc: "목표 · 시드" },
] as const;
type TabId = (typeof TABS)[number]["id"];
// 월 고정지출·저축·투자는 표 + 수정 패널에서 바로 저장, 나머지는 저장 버튼으로
type SectionKey = Exclude<TabId, "savings" | "expenses" | "investing">;
const SECTIONS: SectionKey[] = ["profile", "home"];
const isSection = (t: TabId): t is SectionKey => (SECTIONS as string[]).includes(t);
// 예전 링크 호환: /record?tab=history · /record#data 등은 따로 떨어진 화면으로
const MOVED: Record<string, string> = { history: "/history", data: "/data", goals: "/goals" };
const HASH_TAB: Record<string, TabId> = { investing: "investing", savings: "savings" };
const sameJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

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
  const [draft, setDraft] = useState<Portfolio>(portfolio);
  const [msg, setMsg] = useState("");
  // 영역별로 저장 안 한 변경이 있는지
  const dirtyOf = (k: SectionKey) => !sameJson(draft[k], portfolio[k]);
  const dirtySections = SECTIONS.filter(dirtyOf);

  // 다른 기기·드라이브에서 바뀐 내용은, 이 화면에서 손대지 않은 영역에만 반영
  const prevPortfolio = useRef(portfolio);
  useEffect(() => {
    const prev = prevPortfolio.current;
    prevPortfolio.current = portfolio;
    if (prev === portfolio) return;
    setDraft((d) => {
      let next = d;
      for (const k of SECTIONS) if (d[k] !== portfolio[k] && sameJson(d[k], prev[k])) next = { ...next, [k]: portfolio[k] };
      return next;
    });
  }, [portfolio]);

  // 저장 안 한 변경이 있으면 페이지를 떠날 때 경고
  const hasUnsaved = dirtySections.length > 0;
  useEffect(() => {
    if (!hasUnsaved) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [hasUnsaved]);
  const flash = (m: string) => {
    setMsg(m);
    setTimeout(() => setMsg(""), 2500);
  };

  const patch = (fn: (d: Portfolio) => Portfolio) => setDraft((d) => fn(structuredClone(d)));

  const labelOf = (k: TabId) => TABS.find((t) => t.id === k)!.label;
  const saveSection = (k: SectionKey) => {
    const value = structuredClone(draft[k]);
    update((p) => ({ ...p, [k]: value }));
    flash(`${labelOf(k)} 저장했어요`);
  };
  const revertSection = (k: SectionKey) => setDraft((d) => ({ ...d, [k]: portfolio[k] }));

  return (
    <div className="space-y-4">
      {/* 탭 */}
      <nav ref={tabNav} className="no-scrollbar relative -mx-1 flex gap-2 overflow-x-auto px-1 pb-1" aria-label="입력 영역">
        {TABS.map((t) => {
          const active = t.id === tab;
          const unsaved = isSection(t.id) && dirtySections.includes(t.id);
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
              {unsaved && <span className="absolute right-2 top-2 size-2 rounded-full bg-neon-amber" aria-label="저장 안 한 변경 있음" />}
            </button>
          );
        })}
      </nav>

      {/* 입력 탭 저장 바: 이 탭의 변경만 저장 */}
      {isSection(tab) && (
        <div className="card card-pad sticky top-[64px] z-[5] flex flex-wrap items-center gap-3">
          {dirtyOf(tab) ? (
            <p className="flex items-center gap-2 text-sm font-semibold text-neon-amber">
              <span className="size-2 rounded-full bg-neon-amber" aria-hidden />
              {labelOf(tab)}에 저장하지 않은 변경이 있어요
            </p>
          ) : (
            <p className="text-sm text-fg-2">{labelOf(tab)} · 저장된 상태예요. 수정하면 저장 버튼이 켜져요.</p>
          )}
          <div className="ml-auto flex items-center gap-2">
            {msg && (
              <span className="text-sm text-fg-2" role="status">
                {msg}
              </span>
            )}
            {dirtyOf(tab) && (
              <button className="btn" onClick={() => revertSection(tab)}>
                되돌리기
              </button>
            )}
            <button className="btn-primary disabled:opacity-40" disabled={!dirtyOf(tab)} onClick={() => saveSection(tab)}>
              {labelOf(tab)} 저장
            </button>
          </div>
        </div>
      )}

      {tab === "profile" && (
      <Card title="기본 정보">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="이름" value={draft.profile.name} text onChange={(v) => patch((d) => ((d.profile.name = v), d))} />
          <Field label="세후 월 소득" value={draft.profile.monthlyIncome} onChange={(v) => patch((d) => ((d.profile.monthlyIncome = v), d))} />
          <Field label="월 생활비" value={draft.profile.monthlyExpense} onChange={(v) => patch((d) => ((d.profile.monthlyExpense = v), d))} />
        </div>
      </Card>
      )}

      {tab === "savings" && <SavingsEditor />}

      {tab === "expenses" && <ExpensesEditor />}

      {tab === "investing" && <InvestingEditor />}

      {tab === "home" && (
      <Card title="집 계획">
        <div className="grid gap-3 sm:grid-cols-4">
          <Field label="목표 지역/형태" text value={draft.home.region} onChange={(v) => patch((d) => ((d.home.region = v), d))} />
          <Field label="목표 금액" value={draft.home.targetPrice} onChange={(v) => patch((d) => ((d.home.targetPrice = v), d))} />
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
