"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { usePortfolio } from "@/lib/store";
import { ACCOUNT_TYPES, GOAL_METRIC_LABEL, applyTrades, currentMonth, currentSnapshot, freshAutoPay, goalProgress, tradeLedger } from "@/lib/calc";
import { manwon, ymLong } from "@/lib/format";
import { Card, Progress } from "@/components/ui";
import type { AccountType, AutoPay, Goal, GoalMetric, Holding, Installment, InvestAccount, Portfolio, Trade } from "@/lib/types";
import { AccountBadge } from "@/components/AccountBadge";
import { applyQuotes, fetchQuotes, guessAssetClass, type SymbolHit } from "@/lib/quotes";
import { SymbolSearch } from "@/components/SymbolSearch";
import { PriceFreshness } from "@/components/PriceFreshness";

const uid = (p: string) => `${p}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

// 한 번에 한 영역만 보여주는 탭. 입력 탭은 각자 저장 버튼으로 그 영역만 저장
const TABS = [
  { id: "profile", label: "기본 정보", desc: "소득 · 생활비" },
  { id: "savings", label: "저축", desc: "적금 · 비상금 · 청약" },
  { id: "investing", label: "투자", desc: "계좌 · 종목 · 매매" },
  { id: "home", label: "내 집 마련", desc: "목표 · 시드" },
  { id: "history", label: "월별 기록", desc: "매달 자산 기록" },
  { id: "data", label: "데이터 관리", desc: "목표 · 백업" },
] as const;
type TabId = (typeof TABS)[number]["id"];
type SectionKey = "profile" | "savings" | "investing" | "home";
const SECTIONS: SectionKey[] = ["profile", "savings", "investing", "home"];
const isSection = (t: TabId): t is SectionKey => (SECTIONS as string[]).includes(t);
// 예전 링크(/record#investing 등) 호환
const HASH_TAB: Record<string, TabId> = { investing: "investing", savings: "savings", data: "data", goals: "data", history: "history" };
const sameJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export default function RecordPage() {
  const { portfolio, replace, update, saveSnapshot, reset, fx, demo } = usePortfolio();
  const router = useRouter();
  const params = useSearchParams();
  const tabParam = params.get("tab");
  const tab: TabId = TABS.some((t) => t.id === tabParam) ? (tabParam as TabId) : "profile";
  const goTab = (id: TabId) => router.replace(`/record?tab=${id}`, { scroll: false });
  useEffect(() => {
    const h = location.hash.slice(1);
    if (!tabParam && HASH_TAB[h]) router.replace(`/record?tab=${HASH_TAB[h]}`, { scroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [draft, setDraft] = useState<Portfolio>(portfolio);
  const [month, setMonth] = useState(currentMonth());
  const [msg, setMsg] = useState("");
  const [quoteMsg, setQuoteMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [loadingQuotes, setLoadingQuotes] = useState(false);

  const loadQuotes = async () => {
    setLoadingQuotes(true);
    setQuoteMsg(null);
    try {
      const r = await fetchQuotes(draft.investing.holdings);
      let summary = { updated: 0, missing: [] as string[] };
      setDraft((d) => {
        const a = applyQuotes(d.investing.holdings, r);
        summary = { updated: a.updated, missing: a.missing };
        return { ...d, investing: { ...d.investing, holdings: a.holdings, priceMeta: a.meta } };
      });
      const parts = [`${summary.updated}개 종목 현재가 반영`];
      if (summary.missing.length) parts.push(`못 찾음: ${summary.missing.map((m) => m.split(":")[1]).join(", ")}`);
      const errs = [r.errors.KR, r.errors.US].filter(Boolean);
      if (errs.length) parts.push(errs.join(" · "));
      setQuoteMsg({ text: summary.updated ? `${parts.join(" · ")} — 저장을 눌러야 반영돼요` : parts.join(" · "), ok: summary.updated > 0 });
    } catch {
      setQuoteMsg({ text: "시세 서버에 연결하지 못했어요", ok: false });
    } finally {
      setLoadingQuotes(false);
    }
  };

  // 자동 시세 갱신이 끝나면, 사용자가 손대지 않은 종목의 현재가만 초안에 반영
  const prevPrices = useRef(new Map(portfolio.investing.holdings.map((h) => [h.id, h.currentPrice])));
  const fetchedAt = portfolio.investing.priceMeta?.fetchedAt;
  useEffect(() => {
    const prev = prevPrices.current;
    const fresh = new Map(portfolio.investing.holdings.map((h) => [h.id, h]));
    setDraft((d) => ({
      ...d,
      investing: {
        ...d.investing,
        priceMeta: portfolio.investing.priceMeta,
        holdings: d.investing.holdings.map((h) => {
          const f = fresh.get(h.id);
          if (!f || f.currentPrice === h.currentPrice || prev.get(h.id) !== h.currentPrice) return h;
          return { ...h, currentPrice: f.currentPrice, name: h.name === "새 종목" ? f.name : h.name };
        }),
      },
    }));
    prevPrices.current = new Map(portfolio.investing.holdings.map((h) => [h.id, h.currentPrice]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchedAt]);
  const fileRef = useRef<HTMLInputElement>(null);

  // 영역별로 저장 안 한 변경이 있는지 (월별 기록·목표는 초안 없이 바로 저장)
  const dirtyOf = (k: SectionKey) => !sameJson(draft[k], portfolio[k]);
  const dirtySections = SECTIONS.filter(dirtyOf);
  const preview = currentSnapshot(portfolio, fx.rate, month);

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

  /** 검색 결과를 고르면 그 계좌 맨 위에 종목 추가 + 현재가 채우기 */
  const addHolding = async (acc: InvestAccount, hit: SymbolHit | null) => {
    if (hit && draft.investing.holdings.some((h) => h.accountId === acc.id && h.market === hit.market && h.ticker === hit.code)) {
      flash(`${hit.name}은(는) 이미 ${acc.name || acc.type}에 있어요`);
      return;
    }
    const h: Holding = {
      id: uid("h"),
      accountId: acc.id,
      ticker: hit?.code ?? "",
      name: hit?.name ?? "새 종목",
      market: hit?.market ?? (acc.type === "일반" ? "US" : "KR"),
      assetClass: hit ? guessAssetClass(hit.name, hit.code) : "growth",
      quantity: 0,
      avgPrice: 0,
      currentPrice: 0,
      monthlyContribution: 0,
    };
    patch((d) => (d.investing.holdings.unshift(h), d));
    if (!hit) return;
    try {
      const r = await fetchQuotes([h]);
      const q = r.quotes[`${hit.market}:${hit.code}`];
      if (!q) return flash(r.errors[hit.market] ?? `${hit.name} 현재가를 찾지 못했어요. 직접 입력하세요.`);
      patch((d) => {
        const x = d.investing.holdings.find((y) => y.id === h.id);
        if (x) {
          x.currentPrice = q.price;
          if (!x.avgPrice && !x.trades?.length) x.avgPrice = q.price;
        }
        return d;
      });
    } catch {
      flash("현재가를 불러오지 못했어요. 직접 입력하세요.");
    }
  };

  const labelOf = (k: TabId) => TABS.find((t) => t.id === k)!.label;
  const saveSection = (k: SectionKey) => {
    const value = structuredClone(draft[k]);
    update((p) => ({ ...p, [k]: value }));
    flash(`${labelOf(k)} 저장했어요`);
  };
  const revertSection = (k: SectionKey) => setDraft((d) => ({ ...d, [k]: portfolio[k] }));

  /** 월별 기록: 저장된 값으로 이 달 자산을 기록 (저장 안 한 변경은 includeDraft일 때만 먼저 저장) */
  const recordMonth = (includeDraft: boolean) => {
    if (includeDraft && dirtySections.length) {
      const merged = { ...portfolio };
      for (const k of dirtySections) Object.assign(merged, { [k]: structuredClone(draft[k]) });
      replace({ ...merged, updatedAt: new Date().toISOString().slice(0, 10) });
    }
    saveSnapshot(month);
    flash(`${ymLong(month)} 기록을 남겼어요`);
  };

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(portfolio, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `portfolio-${currentMonth()}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const importJson = async (file: File) => {
    try {
      const data = JSON.parse(await file.text());
      replace(data);
      setDraft(data);
      flash("불러오기 완료");
    } catch (e) {
      flash(e instanceof Error ? e.message : "불러오기 실패");
    }
  };

  const hist = [...portfolio.history].sort((a, b) => b.month.localeCompare(a.month));

  return (
    <div className="space-y-4">
      {/* 탭 */}
      <nav className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1" aria-label="입력 영역">
        {TABS.map((t) => {
          const active = t.id === tab;
          const unsaved = isSection(t.id) && dirtySections.includes(t.id);
          return (
            <button
              key={t.id}
              onClick={() => goTab(t.id)}
              aria-current={active ? "page" : undefined}
              className={`relative shrink-0 rounded-xl border px-4 py-2.5 text-left transition ${
                active ? "border-accent/60 bg-accent/[0.12] shadow-[0_0_20px_-8px_var(--accent)]" : "border-line bg-white/[0.03] hover:border-accent/40 hover:bg-white/[0.06]"
              }`}
            >
              <span className={`block text-sm font-bold ${active ? "text-fg" : "text-fg-2"}`}>{t.label}</span>
              <span className="block text-[11px] text-muted">{t.desc}</span>
              {unsaved && <span className="absolute right-2 top-2 size-2 rounded-full bg-neon-amber shadow-[0_0_6px_var(--neon-amber)]" aria-label="저장 안 한 변경 있음" />}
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
      {!isSection(tab) && msg && (
        <p className="text-sm text-fg-2" role="status">
          {msg}
        </p>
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

      {tab === "savings" && (
      <Card
        title="저축"
        action={
          <button
            className="btn"
            onClick={() =>
              patch((d) => {
                const today = new Date().toISOString().slice(0, 10);
                d.savings.installments.push({ id: uid("ins"), name: "새 적금", bank: "", monthly: 0, balance: 0, rate: 3, startDate: today, maturityDate: today });
                return d;
              })
            }
          >
            + 적금 추가
          </button>
        }
      >
        <div className="space-y-3">
          {draft.savings.installments.map((it, idx) => (
            <Row key={it.id} onRemove={() => patch((d) => ((d.savings.installments = d.savings.installments.filter((x) => x.id !== it.id)), d))}>
              <InstallmentFields
                value={it}
                onChange={(next) =>
                  patch((d) => {
                    d.savings.installments[idx] = next;
                    return d;
                  })
                }
              />
            </Row>
          ))}

          <Row title="비상금">
            <div className="grid gap-3 sm:grid-cols-4">
              <Field label="통장 이름" text value={draft.savings.emergency.name} onChange={(v) => patch((d) => ((d.savings.emergency.name = v), d))} />
              <Field label="잔액" value={draft.savings.emergency.balance} onChange={(v) => patch((d) => ((d.savings.emergency.balance = v), d))} />
              <Field label="금리 %" value={draft.savings.emergency.rate} decimal onChange={(v) => patch((d) => ((d.savings.emergency.rate = v), d))} />
              <Field label="목표 (개월치)" value={draft.savings.emergency.targetMonths} onChange={(v) => patch((d) => ((d.savings.emergency.targetMonths = v), d))} />
            </div>
          </Row>

          <Row title="주택청약">
            <div className="grid gap-3 sm:grid-cols-4">
              <Field
                label="잔액"
                value={draft.savings.subscription.balance}
                onChange={(v) => patch((d) => ((d.savings.subscription = touchAutoPay({ ...d.savings.subscription, balance: v })), d))}
              />
              <Field
                label="납입 회차"
                value={draft.savings.subscription.paidCount}
                onChange={(v) => patch((d) => ((d.savings.subscription = touchAutoPay({ ...d.savings.subscription, paidCount: v })), d))}
              />
              <Field label="월 납입" value={draft.savings.subscription.monthly} onChange={(v) => patch((d) => ((d.savings.subscription.monthly = v), d))} />
              <Field label="가입일" text type="date" value={draft.savings.subscription.startDate} onChange={(v) => patch((d) => ((d.savings.subscription.startDate = v), d))} />
            </div>
            <AutoPayControl
              value={draft.savings.subscription.autoPay}
              startDate={draft.savings.subscription.startDate}
              effect="잔액 +월 납입 · 회차 +1"
              onChange={(a) => patch((d) => ((d.savings.subscription.autoPay = a), d))}
            />
          </Row>
        </div>
      </Card>
      )}

      {tab === "investing" && (
      <Card
        title="투자 계좌"
        id="investing"
        className="scroll-mt-20"
        action={
          <div className="flex flex-wrap justify-end gap-1.5">
            {ACCOUNT_TYPES.map((t) => (
              <button
                key={t}
                className="btn px-2.5 py-1.5 text-xs"
                onClick={() =>
                  patch((d) => {
                    d.investing.accounts.push({
                      id: uid("acc"),
                      type: t,
                      name: t === "일반" ? "일반 위탁계좌" : t === "CMA" ? "CMA" : t === "연금저축" ? "연금저축펀드" : t === "IRP" ? "개인형 IRP" : "ISA 중개형",
                      broker: "",
                      cash: 0,
                      cashRate: 0,
                      yearContribution: 0,
                    });
                    return d;
                  })
                }
              >
                + {t}
              </button>
            ))}
          </div>
        }
      >
        <p className="mb-4 text-xs text-muted">미국 종목 가격은 USD로 입력하세요. 원화로는 자동으로 환산돼요.</p>

        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-accent/25 bg-accent/[0.04] px-3 py-2.5">
          <button className="btn-primary px-3 py-2 text-xs" onClick={loadQuotes} disabled={loadingQuotes}>
            {loadingQuotes ? "불러오는 중…" : "현재가 지금 불러오기"}
          </button>
          <p className={`min-w-0 flex-1 text-xs ${quoteMsg ? (quoteMsg.ok ? "text-fg" : "text-neon-amber") : "text-muted"}`} role="status">
            {quoteMsg?.text ?? "현재가는 앱을 열면 자동으로 채워져요 (미국: 현재가 · 국내: 최근 거래일 종가). 종목은 아래 검색으로 추가하세요."}
          </p>
          <PriceFreshness />
        </div>

        <div className="space-y-4">
          {draft.investing.accounts.map((acc) => {
            const holdings = draft.investing.holdings.filter((h) => h.accountId === acc.id);
            const setAcc = <K extends keyof InvestAccount>(k: K, v: InvestAccount[K]) =>
              patch((d) => {
                const a = d.investing.accounts.find((x) => x.id === acc.id);
                if (a) a[k] = v;
                return d;
              });
            return (
              <div key={acc.id} className="rounded-xl border border-accent/25 bg-accent/[0.03] p-3 sm:p-4">
                <div className="mb-3 flex items-center gap-2">
                  <AccountBadge type={acc.type} />
                  <p className="font-bold">{acc.name || "이름 없는 계좌"}</p>
                  <span className="text-xs text-muted">종목 {holdings.length}개</span>
                  <button
                    className="ml-auto text-xs text-muted hover:text-up"
                    onClick={() => {
                      if (!confirm(`'${acc.name}' 계좌를 삭제할까요?${holdings.length ? ` 안의 종목 ${holdings.length}개도 함께 삭제돼요.` : ""} (저장해야 반영돼요)`)) return;
                      patch((d) => {
                        d.investing.accounts = d.investing.accounts.filter((x) => x.id !== acc.id);
                        d.investing.holdings = d.investing.holdings.filter((h) => h.accountId !== acc.id);
                        return d;
                      });
                    }}
                  >
                    계좌 삭제
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                  <label className="block">
                    <span className="label">유형</span>
                    <select className="input mt-1" value={acc.type} onChange={(e) => setAcc("type", e.target.value as AccountType)}>
                      {ACCOUNT_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </label>
                  <Field label="계좌 이름" text value={acc.name} onChange={(v) => setAcc("name", v)} />
                  <Field label="증권사" text value={acc.broker} onChange={(v) => setAcc("broker", v)} />
                  <Field label={acc.type === "CMA" ? "CMA 잔액" : "예수금"} value={acc.cash} onChange={(v) => setAcc("cash", v)} />
                  <Field label="이율 %" decimal value={acc.cashRate} onChange={(v) => setAcc("cashRate", v)} />
                  {acc.type === "IRP" || acc.type === "ISA" || acc.type === "연금저축" ? (
                    <Field label="올해 납입액" value={acc.yearContribution} onChange={(v) => setAcc("yearContribution", v)} />
                  ) : (
                    <div />
                  )}
                </div>

                {acc.type !== "CMA" && (
                  <div className="mt-3 space-y-2.5">
                    {/* 종목 추가: 검색해서 고르면 바로 추가 */}
                    <div className="flex items-start gap-2">
                      <div className="min-w-0 flex-1">
                        <SymbolSearch onPick={(hit) => addHolding(acc, hit)} placeholder={`${acc.name || acc.type}에 종목 추가 — 검색 (예: 삼성전자, 360750, QQQ, apple)`} />
                      </div>
                      <button className="btn shrink-0 py-2 text-xs" onClick={() => addHolding(acc, null)} title="검색되지 않는 종목을 직접 입력">
                        직접 입력
                      </button>
                    </div>
                    {holdings.map((h) => (
                      <Row key={h.id} onRemove={() => patch((d) => ((d.investing.holdings = d.investing.holdings.filter((x) => x.id !== h.id)), d))}>
                        <HoldingFields
                          value={h}
                          accounts={draft.investing.accounts}
                          onChange={(next) =>
                            patch((d) => {
                              const i = d.investing.holdings.findIndex((x) => x.id === h.id);
                              d.investing.holdings[i] = next;
                              return d;
                            })
                          }
                        />
                        {(acc.type === "IRP" || acc.type === "ISA" || acc.type === "연금저축") && h.market === "US" && (
                          <p className="mt-2 text-[11px] text-neon-amber">
                            ⚠ {acc.type} 계좌에서는 해외 상장 종목을 직접 살 수 없어요. 국내 상장 해외 ETF(예: TIGER 미국S&P500)로 등록하세요.
                          </p>
                        )}
                      </Row>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
          {draft.investing.accounts.length === 0 && <p className="text-sm text-muted">오른쪽 위 버튼으로 IRP · ISA · 연금저축 · CMA 계좌를 추가하세요.</p>}
        </div>
      </Card>
      )}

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
            {[...draft.savings.installments.map((i) => ({ id: i.id, name: i.name })), { id: "housing-sub", name: draft.savings.subscription.name }].map((a) => {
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

      {tab === "history" && (
      <div className="space-y-4">
        <Card title="이 달 자산 기록 남기기">
          <p className="text-sm leading-relaxed text-fg-2">
            매달 한 번, 저장된 저축·투자 금액을 기록해 두면 대시보드에 자산 추이 그래프가 그려져요. 같은 달을 다시 기록하면 덮어써요.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-sm">
              <span className="text-fg-2">기록 월</span>
              <input type="month" className="input w-auto" value={month} onChange={(e) => setMonth(e.target.value)} />
            </label>
            <p className="text-sm text-fg-2">
              저축 <span className="num text-fg">{manwon(preview.savings)}</span> · 투자 <span className="num text-fg">{manwon(preview.investing)}</span> · 합계{" "}
              <span className="num font-bold text-fg">{manwon(preview.savings + preview.investing)}</span>
            </p>
            <button className="btn-primary ml-auto" onClick={() => recordMonth(false)}>
              {portfolio.history.some((h) => h.month === month) ? `${ymLong(month)} 덮어쓰기` : `${ymLong(month)} 기록 남기기`}
            </button>
          </div>
          {dirtySections.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-3 rounded-lg border border-neon-amber/40 bg-neon-amber/10 px-3 py-2 text-xs text-neon-amber">
              <p className="flex-1">
                {dirtySections.map(labelOf).join(" · ")} 탭에 저장하지 않은 변경이 있어요. 위 금액은 저장된 값 기준이에요.
              </p>
              <button className="btn px-2.5 py-1 text-xs" onClick={() => recordMonth(true)}>
                모두 저장하고 기록
              </button>
            </div>
          )}
        </Card>

        <Card title="월별 기록" action={<span className="text-xs text-muted">{hist.length}개월</span>}>
          {hist.length === 0 ? (
            <p className="text-sm text-muted">아직 기록이 없어요.</p>
          ) : (
            <div className="max-h-80 overflow-y-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-surface text-left text-xs text-muted">
                  <tr>
                    <th className="py-2 font-medium">월</th>
                    <th className="py-2 text-right font-medium">저축</th>
                    <th className="py-2 text-right font-medium">투자</th>
                    <th className="py-2 text-right font-medium">합계</th>
                    <th className="w-10" />
                  </tr>
                </thead>
                <tbody>
                  {hist.map((h) => (
                    <tr key={h.month} className="border-t border-line">
                      <td className="num py-2">{h.month}</td>
                      <td className="num py-2 text-right font-medium">{manwon(h.savings, { unit: false })}</td>
                      <td className="num py-2 text-right font-medium">{manwon(h.investing, { unit: false })}</td>
                      <td className="num py-2 text-right">{manwon(h.savings + h.investing, { unit: false })}</td>
                      <td className="py-2 text-right">
                        <button
                          className="text-xs text-muted hover:text-up"
                          aria-label={`${h.month} 기록 삭제`}
                          onClick={() => {
                            if (!confirm(`${h.month} 기록을 삭제할까요?`)) return;
                            replace({ ...portfolio, history: portfolio.history.filter((x) => x.month !== h.month) });
                          }}
                        >
                          ✕
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
      )}

      {tab === "data" && (
        <Card title="데이터 관리" id="data">
          <GoalEditor />

          <h3 className="mt-6 border-t border-line pt-5 text-sm font-bold">백업</h3>
          <p className="mt-1.5 text-sm leading-relaxed text-fg-2">
            {demo ? "데모 모드라서 드라이브에는 저장하지 않아요. 바꾼 내용은 이 탭을 닫으면 사라져요. " : null}
            데이터는 로그인한 Google 계정의 드라이브에 <code className="rounded bg-surface-2 px-1">LifePortfolio.json</code>으로 자동 저장돼요. 같은 계정으로 로그인하면 어느
            기기에서든 같은 데이터를 볼 수 있어요. JSON 내보내기로 따로 백업해 둘 수도 있어요.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button className="btn" onClick={exportJson}>
              JSON 내보내기
            </button>
            <button className="btn" onClick={() => fileRef.current?.click()}>
              JSON 불러오기
            </button>
            <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files?.[0] && importJson(e.target.files[0])} />
            <button
              className="btn text-up"
              onClick={() => {
                const msg = demo
                  ? "데모 데이터를 처음 상태로 되돌릴까요?"
                  : "입력한 모든 데이터와 월별 기록을 지울까요? Google Drive의 파일도 빈 데이터로 바뀌어요. 되돌릴 수 없어요.";
                if (!confirm(msg)) return;
                reset().finally(() => location.reload());
              }}
            >
              {demo ? "데모 처음으로" : "전체 초기화"}
            </button>
          </div>
        </Card>
      )}
    </div>
  );
}

// ── 목표 ───────────────────────────────────

const GOAL_METRICS: GoalMetric[] = ["total", "savings", "investing", "custom"];

/** 목표 추가·수정·삭제: 저장 버튼 없이 바로 반영 (상단 바에 진행률 표시) */
function GoalEditor() {
  const { portfolio, update, fx } = usePortfolio();
  const goals = portfolio.goals ?? [];
  const setGoals = (fn: (g: Goal[]) => Goal[]) => update((p) => ({ ...p, goals: fn(p.goals ?? []) }));
  const edit = (id: string, patch: Partial<Goal>) => setGoals((gs) => gs.map((g) => (g.id === id ? { ...g, ...patch } : g)));
  const add = () => setGoals((gs) => [...gs, { id: uid("goal"), title: "", metric: "total", target: 0, current: 0, due: "" }]);

  return (
    <section id="goals" className="scroll-mt-20">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold">목표</h3>
          <p className="mt-0.5 text-xs text-muted">상단 바에 진행률이 표시돼요. 바꾸면 바로 저장돼요.</p>
        </div>
        <button className="btn shrink-0 px-2.5 py-1 text-xs" onClick={add}>
          + 목표 추가
        </button>
      </div>

      {goals.length === 0 ? (
        <p className="mt-3 rounded-lg border border-dashed border-line px-3 py-4 text-center text-sm text-muted">
          아직 목표가 없어요. 예: &ldquo;2027년까지 총자산 1억&rdquo;
        </p>
      ) : (
        <ul className="mt-3 space-y-3">
          {goals.map((g) => {
            const s = goalProgress(g, portfolio, fx.rate);
            return (
              <li key={g.id} className="rounded-xl border border-line p-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="목표 이름" value={g.title} text onChange={(v) => edit(g.id, { title: v })} />
                  <label className="block">
                    <span className="label">기준</span>
                    <select className="input mt-1" value={g.metric} onChange={(e) => edit(g.id, { metric: e.target.value as GoalMetric })}>
                      {GOAL_METRICS.map((m) => (
                        <option key={m} value={m}>
                          {m === "custom" ? "직접 입력" : `${GOAL_METRIC_LABEL[m]} (자동)`}
                        </option>
                      ))}
                    </select>
                  </label>
                  <Field label="목표 금액" value={g.target} onChange={(v) => edit(g.id, { target: v })} />
                  {g.metric === "custom" ? (
                    <Field label="현재 금액" value={g.current} onChange={(v) => edit(g.id, { current: v })} />
                  ) : (
                    <Field label="목표 월 (선택)" value={g.due} text type="month" onChange={(v) => edit(g.id, { due: v })} />
                  )}
                  {g.metric === "custom" && <Field label="목표 월 (선택)" value={g.due} text type="month" onChange={(v) => edit(g.id, { due: v })} />}
                </div>
                <div className="mt-3 flex items-center gap-3">
                  <Progress value={s.ratio} color={s.done ? "var(--neon-cyan)" : "var(--accent)"} height={6} label={`${g.title || "목표"} 진행률`} />
                  <span className="num shrink-0 text-xs text-fg-2">
                    {manwon(s.current)} / {manwon(g.target)} · <b className="text-fg">{Math.round(Math.min(1, s.ratio) * 100)}%</b>
                  </span>
                  <button
                    className="shrink-0 text-xs text-muted hover:text-up"
                    onClick={() => confirm(`'${g.title || "이름 없는 목표"}' 목표를 삭제할까요?`) && setGoals((gs) => gs.filter((x) => x.id !== g.id))}
                  >
                    삭제
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

// ── 입력 부품 ───────────────────────────────

function Row({ title, onRemove, children }: { title?: string; onRemove?: () => void; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-line p-3">
      {(title || onRemove) && (
        <div className="mb-2 flex items-center justify-between">
          {title && <p className="text-sm font-semibold">{title}</p>}
          {onRemove && (
            <button
              className="ml-auto text-xs text-muted hover:text-up"
              onClick={() => confirm("삭제할까요? (저장해야 반영돼요)") && onRemove()}
            >
              삭제
            </button>
          )}
        </div>
      )}
      {children}
    </div>
  );
}

type FieldProps =
  | { label: string; value: string; text: true; type?: string; onChange: (v: string) => void; decimal?: never }
  | { label: string; value: number; text?: false; type?: never; decimal?: boolean; onChange: (v: number) => void };

function Field(props: FieldProps) {
  const { label } = props;
  if (props.text) {
    return (
      <label className="block">
        <span className="label">{label}</span>
        <input className="input mt-1" type={props.type ?? "text"} value={props.value} onChange={(e) => props.onChange(e.target.value)} />
      </label>
    );
  }
  return <NumberField label={label} value={props.value} decimal={props.decimal} onChange={props.onChange} />;
}

/** 금액 입력: 천 단위 콤마 표시, 숫자만 저장 */
function NumberField({ label, value, decimal, onChange }: { label: string; value: number; decimal?: boolean; onChange: (v: number) => void }) {
  const [focused, setFocused] = useState(false);
  const [text, setText] = useState("");
  const display = focused ? text : decimal ? String(value) : value.toLocaleString("ko-KR");
  return (
    <label className="block">
      <span className="label">{label}</span>
      <input
        className="input num mt-1 text-right font-medium"
        inputMode={decimal ? "decimal" : "numeric"}
        value={display}
        onFocus={() => {
          setFocused(true);
          setText(String(value));
        }}
        onBlur={() => setFocused(false)}
        onChange={(e) => {
          const raw = e.target.value.replace(/[^\d.]/g, "");
          setText(raw);
          const n = decimal ? parseFloat(raw) : parseInt(raw.replace(/\./g, ""), 10);
          onChange(Number.isFinite(n) ? n : 0);
        }}
      />
    </label>
  );
}

function InstallmentFields({ value: v, onChange }: { value: Installment; onChange: (v: Installment) => void }) {
  const set = <K extends keyof Installment>(k: K, x: Installment[K]) => onChange(k === "balance" ? touchAutoPay({ ...v, [k]: x }) : { ...v, [k]: x });
  return (
    <>
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <Field label="상품명" text value={v.name} onChange={(x) => set("name", x)} />
      <Field label="은행" text value={v.bank} onChange={(x) => set("bank", x)} />
      <Field label="현재 잔액" value={v.balance} onChange={(x) => set("balance", x)} />
      <Field label="월 납입" value={v.monthly} onChange={(x) => set("monthly", x)} />
      <Field label="금리 %" decimal value={v.rate} onChange={(x) => set("rate", x)} />
      <Field label="가입일" text type="date" value={v.startDate} onChange={(x) => set("startDate", x)} />
      <Field label="만기일" text type="date" value={v.maturityDate} onChange={(x) => set("maturityDate", x)} />
    </div>
    <AutoPayControl value={v.autoPay} startDate={v.startDate} effect="잔액 +월 납입 (만기일까지)" onChange={(a) => onChange({ ...v, autoPay: a })} />
    </>
  );
}

/** 잔액·회차를 직접 고치면 "지금 값이 오늘 기준"이 되도록 자동 납입 기준일을 오늘로 */
function touchAutoPay<T extends { autoPay?: AutoPay }>(x: T): T {
  return x.autoPay ? { ...x, autoPay: freshAutoPay(x.autoPay.day) } : x;
}

const DAYS = Array.from({ length: 31 }, (_, i) => i + 1);

/** 매월 납입일이 지나면 잔액(·회차)을 자동으로 올리는 설정 */
function AutoPayControl({ value, startDate, effect, onChange }: { value?: AutoPay; startDate: string; effect: string; onChange: (a: AutoPay | undefined) => void }) {
  const fromStart = Number(startDate?.slice(8, 10));
  const defaultDay = fromStart >= 1 && fromStart <= 31 ? fromStart : new Date().getDate();
  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-line bg-white/[0.02] px-3 py-2 text-xs">
      <label className="flex cursor-pointer items-center gap-2 font-semibold">
        <input type="checkbox" className="accent-[var(--accent)]" checked={!!value} onChange={(e) => onChange(e.target.checked ? freshAutoPay(defaultDay) : undefined)} />
        매월 자동 납입
      </label>
      {value ? (
        <>
          <label className="flex items-center gap-1.5 text-fg-2">
            매월
            <select className="input w-auto px-2 py-1 text-xs" value={value.day} onChange={(e) => onChange(freshAutoPay(Number(e.target.value)))}>
              {DAYS.map((d) => (
                <option key={d} value={d}>
                  {d}일
                </option>
              ))}
            </select>
            에 {effect}
          </label>
          <span className="text-muted">· {value.asOf} 기준 값에서 이어서 계산 (29~31일은 짧은 달엔 말일)</span>
        </>
      ) : (
        <span className="text-muted">켜면 납입일이 지날 때마다 {effect}. 이자는 은행 앱 잔액으로 가끔 맞춰 주세요.</span>
      )}
    </div>
  );
}

function HoldingFields({ value: v, accounts, onChange }: { value: Holding; accounts: InvestAccount[]; onChange: (v: Holding) => void }) {
  const set = <K extends keyof Holding>(k: K, x: Holding[K]) => onChange(applyTrades({ ...v, [k]: x }));
  const unit = v.market === "US" ? "USD" : "원";
  const auto = !!v.trades?.length; // 매수·매도 기록이 있으면 수량·평단은 자동 계산

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-10">
      <Field label="티커/코드" text value={v.ticker} onChange={(x) => set("ticker", x)} />
      <Field label="이름" text value={v.name} onChange={(x) => set("name", x)} />
      <label className="block">
        <span className="label">시장</span>
        <select className="input mt-1" value={v.market} onChange={(e) => set("market", e.target.value as Holding["market"])}>
          <option value="US">미국</option>
          <option value="KR">국내</option>
        </select>
      </label>
      <label className="block">
        <span className="label">자산군</span>
        <select className="input mt-1" value={v.assetClass} onChange={(e) => set("assetClass", e.target.value as Holding["assetClass"])}>
          <option value="growth">성장</option>
          <option value="dividend">배당</option>
          <option value="safe">안전</option>
        </select>
      </label>
      {auto ? (
        <>
          <ReadOnly label="수량 (자동)" value={fmtQty(v.quantity)} />
          <ReadOnly label={`평단 (${unit}, 자동)`} value={fmtPrice(v.avgPrice, v.market)} />
        </>
      ) : (
        <>
          <Field label="수량" decimal value={v.quantity} onChange={(x) => set("quantity", x)} />
          <Field label={`평단 (${unit})`} decimal value={v.avgPrice} onChange={(x) => set("avgPrice", x)} />
        </>
      )}
      <Field label={`현재가 (${unit})`} decimal value={v.currentPrice} onChange={(x) => set("currentPrice", x)} />
      <Field label="월 적립 (원)" value={v.monthlyContribution} onChange={(x) => set("monthlyContribution", x)} />
      <label className="col-span-2 block sm:col-span-4 lg:col-span-2">
        <span className="label">계좌 (이동)</span>
        <select className="input mt-1" value={v.accountId} onChange={(e) => set("accountId", e.target.value)}>
          {accounts
            .filter((a) => a.type !== "CMA")
            .map((a) => (
              <option key={a.id} value={a.id}>
                [{a.type}] {a.name}
              </option>
            ))}
        </select>
      </label>
      <div className="col-span-2 sm:col-span-4 lg:col-span-10">
        <TradeLog value={v} onChange={onChange} />
      </div>
    </div>
  );
}

const fmtQty = (n: number) => n.toLocaleString("ko-KR", { maximumFractionDigits: 6 });
const fmtPrice = (n: number, market: Holding["market"]) =>
  market === "US" ? `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 4 })}` : `${n.toLocaleString("ko-KR", { maximumFractionDigits: 2 })}원`;
const today = () => new Date().toLocaleDateString("sv-SE"); // YYYY-MM-DD (현지 날짜)

function ReadOnly({ label, value }: { label: string; value: string }) {
  return (
    <div className="block">
      <span className="label">{label}</span>
      <p className="input num mt-1 cursor-default bg-white/[0.02] text-right font-medium text-fg-2" title="매수·매도 기록으로 자동 계산돼요">
        {value}
      </p>
    </div>
  );
}

/** 날짜별 매수·매도 기록 → 수량·평단 자동 계산 */
function TradeLog({ value: v, onChange }: { value: Holding; onChange: (h: Holding) => void }) {
  const trades = v.trades ?? [];
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<{ date: string; side: Trade["side"]; quantity: number; price: number }>({ date: today(), side: "buy", quantity: 0, price: 0 });
  const [err, setErr] = useState<string | null>(null);
  const unit = v.market === "US" ? "USD" : "원";
  const ledger = tradeLedger(v);

  const openForm = () => {
    setOpen(true);
    setForm((f) => ({ ...f, date: today(), price: f.price || v.currentPrice }));
  };

  const add = () => {
    if (form.quantity <= 0) return setErr("수량을 입력하세요");
    if (form.price <= 0) return setErr("단가를 입력하세요");
    // 첫 기록이면 지금 수량·평단을 "기록 전 보유분"으로 보관
    const base = trades.length ? v.base : { quantity: v.quantity, avgPrice: v.avgPrice };
    onChange(applyTrades({ ...v, base, trades: [...trades, { id: uid("t"), ...form }] }));
    setErr(null);
    setForm((f) => ({ ...f, quantity: 0 }));
  };

  const dropTrade = (id: string) => {
    const rest = trades.filter((t) => t.id !== id);
    if (rest.length) return onChange(applyTrades({ ...v, trades: rest }));
    // 기록을 모두 지우면 기록 전 상태로 돌아가 직접 입력
    onChange({ ...v, trades: [], base: undefined, quantity: v.base?.quantity ?? 0, avgPrice: v.base?.avgPrice ?? 0 });
  };

  const setBase = (k: "quantity" | "avgPrice", x: number) => onChange(applyTrades({ ...v, base: { quantity: 0, avgPrice: 0, ...v.base, [k]: x } }));

  if (!open && trades.length === 0) {
    return (
      <button className="btn w-full border-dashed py-1.5 text-xs" onClick={openForm}>
        + 매수·매도 기록 추가 (수량·평단 자동 계산)
      </button>
    );
  }

  return (
    <div className="rounded-lg border border-line bg-white/[0.02] p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-xs font-bold">
          매수·매도 기록 <span className="font-normal text-muted">· {trades.length}건 · 이동평균법</span>
        </p>
        {trades.length > 0 && (
          <button className="text-xs text-accent hover:brightness-125" onClick={() => (open ? setOpen(false) : openForm())}>
            {open ? "접기" : "+ 기록 추가"}
          </button>
        )}
      </div>

      {trades.length > 0 && (
        <>
          <div className="mb-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Field label="기록 전 보유 수량" decimal value={v.base?.quantity ?? 0} onChange={(x) => setBase("quantity", x)} />
            <Field label={`기록 전 평단 (${unit})`} decimal value={v.base?.avgPrice ?? 0} onChange={(x) => setBase("avgPrice", x)} />
          </div>
          <div className="max-h-56 overflow-y-auto">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-surface text-left text-muted">
                <tr>
                  <th className="py-1.5 font-medium">날짜</th>
                  <th className="py-1.5 font-medium">구분</th>
                  <th className="py-1.5 text-right font-medium">수량</th>
                  <th className="py-1.5 text-right font-medium">단가</th>
                  <th className="py-1.5 text-right font-medium">이후 보유</th>
                  <th className="py-1.5 text-right font-medium">이후 평단</th>
                  <th className="w-8" />
                </tr>
              </thead>
              <tbody>
                {ledger.rows.map(({ trade: t, quantity, avgPrice, oversold }) => (
                  <tr key={t.id} className="border-t border-line">
                    <td className="num py-1.5">{t.date}</td>
                    <td className={`py-1.5 font-semibold ${t.side === "buy" ? "text-up" : "text-down"}`}>{t.side === "buy" ? "매수" : "매도"}</td>
                    <td className="num py-1.5 text-right">
                      {fmtQty(t.quantity)}
                      {oversold && (
                        <span className="ml-1 text-neon-amber" title="이 시점 보유 수량보다 많이 팔았어요">
                          ⚠
                        </span>
                      )}
                    </td>
                    <td className="num py-1.5 text-right">{fmtPrice(t.price, v.market)}</td>
                    <td className="num py-1.5 text-right">{fmtQty(quantity)}</td>
                    <td className="num py-1.5 text-right">{fmtPrice(avgPrice, v.market)}</td>
                    <td className="py-1.5 text-right">
                      <button className="text-muted hover:text-up" aria-label={`${t.date} 기록 삭제`} onClick={() => dropTrade(t.id)}>
                        ✕
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {ledger.rows.some((r) => r.oversold) && (
            <p className="mt-1 text-[11px] text-neon-amber">⚠ 보유 수량보다 많이 판 기록이 있어요. 날짜나 기록 전 보유 수량을 확인하세요.</p>
          )}
        </>
      )}

      {open && (
        <div className="mt-2 grid grid-cols-2 items-end gap-2 sm:grid-cols-5">
          <Field label="날짜" text type="date" value={form.date} onChange={(x) => setForm((f) => ({ ...f, date: x }))} />
          <label className="block">
            <span className="label">구분</span>
            <select className="input mt-1" value={form.side} onChange={(e) => setForm((f) => ({ ...f, side: e.target.value as Trade["side"] }))}>
              <option value="buy">매수</option>
              <option value="sell">매도</option>
            </select>
          </label>
          <Field label="수량" decimal value={form.quantity} onChange={(x) => setForm((f) => ({ ...f, quantity: x }))} />
          <Field label={`단가 (${unit})`} decimal value={form.price} onChange={(x) => setForm((f) => ({ ...f, price: x }))} />
          <div className="flex gap-2">
            <button className="btn-primary flex-1 py-2 text-xs" onClick={add}>
              추가
            </button>
            {trades.length === 0 && (
              <button className="btn py-2 text-xs" onClick={() => setOpen(false)}>
                취소
              </button>
            )}
          </div>
          {err && <p className="col-span-2 text-[11px] text-neon-amber sm:col-span-5">{err}</p>}
          {trades.length === 0 && (
            <p className="col-span-2 text-[11px] text-muted sm:col-span-5">
              지금 수량 {fmtQty(v.quantity)} · 평단 {fmtPrice(v.avgPrice, v.market)}을 기록 전 보유분으로 두고, 이후 기록으로 수량·평단을 계산해요.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
