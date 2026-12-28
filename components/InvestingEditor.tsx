"use client";

import { useState } from "react";
import { usePortfolio } from "@/lib/store";
import { ACCOUNT_TYPES, applyTrades, investingSummary, tradeLedger } from "@/lib/calc";
import { eulReul, manwon, pct, signedPct } from "@/lib/format";
import { toastUndo } from "@/components/Toast";
import { Field, uid } from "@/components/fields";
import { PageActions } from "@/components/PageActions";
import { AutoSaveNote, Sheet } from "@/components/Sheet";
import { AccountBadge } from "@/components/AccountBadge";
import { SymbolSearch } from "@/components/SymbolSearch";
import { PriceFreshness } from "@/components/PriceFreshness";
import { PricesLoading, Skeleton } from "@/components/Loading";
import { applyQuotes, fetchQuotes, guessAssetClass, type SymbolHit } from "@/lib/quotes";
import type { AccountType, AssetClass, Holding, InvestAccount, Portfolio, Trade } from "@/lib/types";

const CLASS: { key: AssetClass | "cash"; label: string; color: string }[] = [
  { key: "growth", label: "성장", color: "var(--c-growth)" },
  { key: "dividend", label: "배당", color: "var(--c-dividend)" },
  { key: "safe", label: "안전", color: "var(--c-safe)" },
  { key: "cash", label: "현금", color: "var(--c-savings)" },
];
const DEFAULT_NAME: Record<AccountType, string> = { 일반: "일반 위탁계좌", CMA: "CMA", 연금저축: "연금저축펀드", IRP: "개인형 IRP", ISA: "ISA 중개형" };
const PENSION: AccountType[] = ["IRP", "ISA", "연금저축"];
const won = manwon;
const retClass = (n: number) => (n > 0.05 ? "text-up" : n < -0.05 ? "text-down" : "text-fg-2");

type Editing = { kind: "account" | "holding" | "add"; id: string } | null;
type Investing = Portfolio["investing"];

/** 내 정보 입력 › 투자: 계좌별 종목 표 + 수정 패널(모바일은 아래 시트). 바꾸면 바로 저장 */
export function InvestingEditor() {
  const { portfolio: p, update, fx, settled } = usePortfolio();
  const { accounts, holdings } = p.investing;
  const [editing, setEditing] = useState<Editing>(null);
  const [note, setNote] = useState<{ text: string; ok: boolean } | null>(null);
  const [loading, setLoading] = useState(false);
  const close = () => setEditing(null);

  const setInv = (fn: (x: Investing) => Investing) => update((q) => ({ ...q, investing: fn(q.investing) }));
  const editAccount = (id: string, patch: Partial<InvestAccount>) => setInv((x) => ({ ...x, accounts: x.accounts.map((a) => (a.id === id ? { ...a, ...patch } : a)) }));
  const editHolding = (id: string, next: Holding) => setInv((x) => ({ ...x, holdings: x.holdings.map((h) => (h.id === id ? next : h)) }));

  const addAccount = () => {
    const a: InvestAccount = { id: uid("acc"), type: "ISA", name: DEFAULT_NAME.ISA, broker: "", cash: 0, cashRate: 0, yearContribution: 0 };
    setInv((x) => ({ ...x, accounts: [...x.accounts, a] }));
    setEditing({ kind: "account", id: a.id });
  };

  /** 검색에서 고르면 그 계좌에 종목 추가 + 현재가 채우기 */
  const addHolding = async (acc: InvestAccount, hit: SymbolHit | null) => {
    if (hit && holdings.some((h) => h.accountId === acc.id && h.market === hit.market && h.ticker === hit.code)) {
      setNote({ text: `${hit.name}은(는) 이미 ${acc.name || acc.type}에 있어요`, ok: false });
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
    setInv((x) => ({ ...x, holdings: [h, ...x.holdings] }));
    setEditing({ kind: "holding", id: h.id });
    if (!hit) return;
    try {
      const r = await fetchQuotes([h]);
      const q = r.quotes[`${hit.market}:${hit.code}`];
      if (!q) return setNote({ text: r.errors[hit.market] ?? `${hit.name} 현재가를 찾지 못했어요. 직접 입력하세요.`, ok: false });
      setInv((x) => ({
        ...x,
        holdings: x.holdings.map((y) => (y.id === h.id ? { ...y, currentPrice: q.price, avgPrice: !y.avgPrice && !y.trades?.length ? q.price : y.avgPrice } : y)),
      }));
    } catch {
      setNote({ text: "현재가를 불러오지 못했어요. 직접 입력하세요.", ok: false });
    }
  };

  const loadQuotes = async () => {
    setLoading(true);
    setNote(null);
    try {
      const r = await fetchQuotes(holdings);
      let summary = { updated: 0, missing: [] as string[] };
      setInv((x) => {
        const a = applyQuotes(x.holdings, r);
        summary = { updated: a.updated, missing: a.missing };
        return { ...x, holdings: a.holdings, priceMeta: a.meta };
      });
      const parts = [`${summary.updated}개 종목 현재가 반영`];
      if (summary.missing.length) parts.push(`못 찾음: ${summary.missing.map((m) => m.split(":")[1]).join(", ")}`);
      const errs = [r.errors.KR, r.errors.US].filter(Boolean);
      if (errs.length) parts.push(errs.join(" · "));
      setNote({ text: parts.join(" · "), ok: summary.updated > 0 });
    } catch {
      setNote({ text: "시세 서버에 연결하지 못했어요", ok: false });
    } finally {
      setLoading(false);
    }
  };

  const all = investingSummary(p, fx.rate);
  const rowOf = new Map(all.rows.map((r) => [r.id, r]));
  const byClass = CLASS.map((c) => ({ ...c, value: c.key === "cash" ? all.cash : all.byClass.find((b) => b.key === c.key)?.value ?? 0 }))
    .filter((c) => c.value > 0)
    .sort((a, b) => b.value - a.value);

  const acc = editing?.kind !== "holding" ? accounts.find((a) => a.id === editing?.id) : undefined;
  const hold = editing?.kind === "holding" ? holdings.find((h) => h.id === editing.id) : undefined;
  const open = !!acc || !!hold;

  return (
    <>
      <PageActions>
        <button className="btn-primary px-4 py-2" onClick={addAccount}>
          계좌 추가
        </button>
      </PageActions>

      {/* 요약 */}
      <section className="card overflow-hidden">
        <div className="grid gap-6 p-5 sm:p-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-center">
          <div>
            <p className="text-sm text-fg-2">투자 합계</p>
            {!settled ? (
              <>
                <Skeleton className="mt-2 h-12 w-64" />
                <PricesLoading className="mt-3" />
              </>
            ) : (
            <>
            <p className="num mt-1">
              <span className="text-5xl font-black tracking-tight sm:text-6xl">{Math.round(all.value / 1e4).toLocaleString("ko-KR")}</span>
              <span className="ml-1 text-2xl font-bold">만원</span>
            </p>
            <p className="mt-2 text-sm text-fg-2">
              {all.cost - all.cash > 0 ? (
                <>
                  수익 <b className={`num ${retClass(all.ret)}`}>{(all.pnl > 0 ? "+" : "") + manwon(all.pnl)}</b> (
                  <b className={`num ${retClass(all.ret)}`}>{signedPct(all.ret)}</b>)
                </>
              ) : (
                "종목을 추가하면 수익이 보여요"
              )}
              {all.monthly > 0 && (
                <>
                  {" "}
                  · 매달 <b className="num text-fg">{manwon(all.monthly)}</b> 적립
                </>
              )}
            </p>
            </>
            )}
          </div>
          {settled && byClass.length > 0 && (
            <div>
              <div className="flex h-3 gap-1 overflow-hidden rounded-full" aria-hidden>
                {byClass.map((c) => (
                  <div key={c.key} className="first:rounded-l-full last:rounded-r-full" style={{ width: `${(c.value / all.value) * 100}%`, background: c.color }} />
                ))}
              </div>
              <ul className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
                {byClass.map((c) => (
                  <li key={c.key} className="flex items-center gap-2">
                    <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: c.color }} aria-hidden />
                    <span className="text-fg-2">{c.label}</span>
                    <span className="ml-auto text-right">
                      <b className="num">{manwon(c.value)}</b>
                      <span className="num ml-1.5 text-xs text-muted">{pct((c.value / all.value) * 100, 0)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
        {/* 현재가 */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line px-5 py-3 sm:px-7">
          <button className="btn px-3 py-1.5 text-xs" onClick={loadQuotes} disabled={loading || holdings.length === 0}>
            {loading ? "불러오는 중…" : "현재가 불러오기"}
          </button>
          <PriceFreshness />
          <p className={`basis-full text-xs sm:basis-0 sm:flex-1 ${note ? (note.ok ? "text-fg" : "text-neon-amber") : "text-muted"}`} role="status">
            {note?.text ?? "앱을 열면 자동으로 채워져요 (미국: 현재가 · 국내: 최근 거래일 종가). 미국 종목 가격은 USD예요."}
          </p>
        </div>
      </section>

      <div className={`grid items-start gap-4 ${open ? "lg:grid-cols-[minmax(0,1fr)_26rem]" : ""}`}>
        <section className="card overflow-hidden">
          {accounts.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <p className="font-bold">아직 등록한 투자 계좌가 없어요</p>
              <p className="mt-1 text-sm text-fg-2">ISA · IRP · 연금저축 · CMA · 일반 계좌를 추가하고 종목을 넣어 보세요.</p>
              <button className="btn-primary mt-5" onClick={addAccount}>
                첫 계좌 추가
              </button>
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead className="border-b border-line text-left text-fg-2">
                <tr>
                  <th className="px-4 py-3 font-medium sm:px-5">종목</th>
                  <th className="hidden px-3 py-3 text-right font-medium sm:table-cell">수량</th>
                  <th className="hidden px-3 py-3 text-right font-medium sm:table-cell">수익률</th>
                  <th className="px-3 py-3 text-right font-medium">평가금액</th>
                  <th className="w-16 px-3 py-3">
                    <span className="sr-only">수정</span>
                  </th>
                </tr>
              </thead>
              {accounts.map((a) => {
                const list = all.rows.filter((r) => r.accountId === a.id);
                const value = list.reduce((s, r) => s + r.value, 0) + a.cash;
                return (
                  <tbody key={a.id} className="border-b border-line last:border-0">
                    {/* 계좌 줄 */}
                    <tr
                      onClick={() => setEditing({ kind: "account", id: a.id })}
                      className={`cursor-pointer bg-white/[0.035] transition ${editing?.kind === "account" && editing.id === a.id ? "bg-white/[0.08]" : "hover:bg-white/[0.06]"}`}
                    >
                      <td className="px-4 py-3 sm:px-5">
                        <div className="flex min-w-0 items-center gap-2">
                          <AccountBadge type={a.type} />
                          <p className="truncate font-bold">{a.name || "이름 없는 계좌"}</p>
                        </div>
                        <p className="mt-0.5 text-xs text-fg-2">
                          {[a.broker, a.type === "CMA" ? `잔액 ${manwon(a.cash)}` : `예수금 ${manwon(a.cash)}`, a.type !== "CMA" && `종목 ${list.length}개`].filter(Boolean).join(" · ")}
                        </p>
                      </td>
                      <td className="hidden sm:table-cell" />
                      <td className="hidden sm:table-cell" />
                      <td className="num whitespace-nowrap px-3 py-3 text-right font-bold">{won(value)}</td>
                      <td className="px-3 py-3 text-right">
                        <button
                          className="font-bold text-accent hover:brightness-125"
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditing({ kind: "account", id: a.id });
                          }}
                        >
                          수정
                        </button>
                      </td>
                    </tr>
                    {/* 종목 줄 */}
                    {list.map((r) => (
                      <tr
                        key={r.id}
                        onClick={() => setEditing({ kind: "holding", id: r.id })}
                        className={`cursor-pointer border-t border-line transition ${editing?.kind === "holding" && editing.id === r.id ? "bg-white/[0.06]" : "hover:bg-white/[0.03]"}`}
                      >
                        <td className="py-3 pl-7 pr-4 sm:pl-9">
                          <p className="font-semibold">{r.name}</p>
                          <p className="mt-0.5 text-xs text-fg-2">
                            {r.ticker || "코드 없음"} · {r.market === "US" ? "미국" : "국내"}
                            {/* 좁은 화면: 수익률을 이름 아래로 */}
                            <span className={`num sm:hidden ${retClass(r.ret)}`}> · {signedPct(r.ret)}</span>
                          </p>
                        </td>
                        <td className="num hidden px-3 py-3 text-right text-fg-2 sm:table-cell">{fmtQty(r.quantity)}</td>
                        <td className={`num hidden px-3 py-3 text-right sm:table-cell ${retClass(r.ret)}`}>{r.cost ? signedPct(r.ret) : "–"}</td>
                        <td className="num whitespace-nowrap px-3 py-3 text-right">{won(r.value)}</td>
                        <td className="px-3 py-3 text-right">
                          <button
                            className="font-bold text-accent hover:brightness-125"
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditing({ kind: "holding", id: r.id });
                            }}
                          >
                            수정
                          </button>
                        </td>
                      </tr>
                    ))}
                    {a.type !== "CMA" && (
                      <tr className="border-t border-line">
                        <td colSpan={5} className="py-2 pl-7 pr-4 sm:pl-9">
                          <button className="text-sm font-bold text-accent hover:brightness-125" onClick={() => setEditing({ kind: "add", id: a.id })}>
                            + 종목 추가
                          </button>
                        </td>
                      </tr>
                    )}
                  </tbody>
                );
              })}
            </table>
          )}
        </section>

        {/* 계좌 수정 */}
        {acc && editing?.kind === "account" && (
          <Sheet title="계좌 수정" side onClose={close}>
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="label">유형</span>
                  <select
                    className="input mt-1"
                    value={acc.type}
                    onChange={(e) => {
                      const t = e.target.value as AccountType;
                      // 이름을 안 바꿨으면 유형에 맞는 기본 이름으로
                      editAccount(acc.id, { type: t, ...(acc.name === DEFAULT_NAME[acc.type] || !acc.name ? { name: DEFAULT_NAME[t] } : {}) });
                    }}
                  >
                    {ACCOUNT_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </label>
                <Field label="증권사" text value={acc.broker} onChange={(v) => editAccount(acc.id, { broker: v })} />
              </div>
              <Field label="계좌 이름" text value={acc.name} onChange={(v) => editAccount(acc.id, { name: v })} />
              <div className="grid grid-cols-2 gap-3">
                <Field label={acc.type === "CMA" ? "CMA 잔액 (원)" : "예수금 (원)"} value={acc.cash} onChange={(v) => editAccount(acc.id, { cash: v })} />
                <Field label="이율 %" decimal value={acc.cashRate} onChange={(v) => editAccount(acc.id, { cashRate: v })} />
                {PENSION.includes(acc.type) && <Field label="올해 납입액 (원)" value={acc.yearContribution} onChange={(v) => editAccount(acc.id, { yearContribution: v })} />}
              </div>
              <AutoSaveNote />
              <div className="flex items-center justify-between gap-3 pt-1">
                <button
                  className="btn-danger"
                  onClick={() => {
                    // 바로 지우고 "실행 취소" (안의 종목까지 함께 되살림)
                    const gone = holdings.filter((h) => h.accountId === acc.id);
                    const idx = accounts.findIndex((y) => y.id === acc.id);
                    setInv((x) => ({ ...x, accounts: x.accounts.filter((y) => y.id !== acc.id), holdings: x.holdings.filter((h) => h.accountId !== acc.id) }));
                    close();
                    toastUndo(`${acc.name || "이름 없는 계좌"} 계좌${gone.length ? `와 종목 ${gone.length}개` : ""}를 삭제했어요`, () =>
                      setInv((x) =>
                        x.accounts.some((y) => y.id === acc.id)
                          ? x
                          : { ...x, accounts: [...x.accounts.slice(0, idx), acc, ...x.accounts.slice(idx)], holdings: [...x.holdings, ...gone] }
                      )
                    );
                  }}
                >
                  계좌 삭제
                </button>
                <button className="btn" onClick={close}>
                  완료
                </button>
              </div>
            </div>
          </Sheet>
        )}

        {/* 종목 추가: 검색해서 고르면 바로 추가 */}
        {acc && editing?.kind === "add" && (
          <Sheet title={`${acc.name || acc.type}에 종목 추가`} side onClose={close}>
            <div className="min-h-[18rem] space-y-3">
              <SymbolSearch autoFocus onPick={(hit) => addHolding(acc, hit)} />
              <p className="text-xs text-muted">예: 삼성전자, 360750, QQQ, apple. 고르면 현재가까지 채워져요.</p>
              <button className="btn w-full py-2 text-sm" onClick={() => addHolding(acc, null)}>
                검색에 없으면 직접 입력
              </button>
            </div>
          </Sheet>
        )}

        {/* 종목 수정 */}
        {hold && (
          <Sheet title="종목 수정" side onClose={close}>
            <HoldingEditor
              value={hold}
              accounts={accounts}
              summary={rowOf.get(hold.id)}
              onChange={(next) => editHolding(hold.id, next)}
              onDelete={() => {
                const idx = holdings.findIndex((h) => h.id === hold.id);
                setInv((x) => ({ ...x, holdings: x.holdings.filter((h) => h.id !== hold.id) }));
                close();
                toastUndo(`${eulReul(hold.name)} 삭제했어요`, () =>
                  setInv((x) => (x.holdings.some((h) => h.id === hold.id) ? x : { ...x, holdings: [...x.holdings.slice(0, idx), hold, ...x.holdings.slice(idx)] }))
                );
              }}
              onClose={close}
            />
          </Sheet>
        )}
      </div>
    </>
  );
}

// ── 종목 수정 패널 ───────────────────────────

const fmtQty = (n: number) => n.toLocaleString("ko-KR", { maximumFractionDigits: 6 });
const fmtPrice = (n: number, market: Holding["market"]) =>
  market === "US" ? `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 4 })}` : `${n.toLocaleString("ko-KR", { maximumFractionDigits: 2 })}원`;
const today = () => new Date().toLocaleDateString("sv-SE"); // YYYY-MM-DD (현지 날짜)

function HoldingEditor({
  value: v,
  accounts,
  summary,
  onChange,
  onDelete,
  onClose,
}: {
  value: Holding;
  accounts: InvestAccount[];
  summary?: { value: number; ret: number; cost: number };
  onChange: (v: Holding) => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const set = <K extends keyof Holding>(k: K, x: Holding[K]) => onChange(applyTrades({ ...v, [k]: x }));
  const unit = v.market === "US" ? "USD" : "원";
  const auto = !!v.trades?.length; // 매수·매도 기록이 있으면 수량·평단은 자동 계산
  // 직접 입력한 종목(코드 없음)은 이름·코드가 필요하니 펼쳐서 시작
  const [detail, setDetail] = useState(!v.ticker);
  const acc = accounts.find((a) => a.id === v.accountId);

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between gap-3 rounded-lg border border-line bg-white/[0.02] px-3 py-2.5">
        <div className="min-w-0">
          <p className="truncate font-bold">{v.name}</p>
          <p className="text-xs text-fg-2">
            {v.ticker || "코드 없음"} · {v.market === "US" ? "미국" : "국내"} · 현재가 {fmtPrice(v.currentPrice, v.market)}
          </p>
        </div>
        {summary && (
          <div className="shrink-0 text-right">
            <p className="num font-bold">{won(summary.value)}</p>
            {summary.cost > 0 && <p className={`num text-xs ${retClass(summary.ret)}`}>{signedPct(summary.ret)}</p>}
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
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
        <Field label="월 적립 (원)" value={v.monthlyContribution} placeholder="예: 300,000" onChange={(x) => set("monthlyContribution", x)} />
        <Field label={`현재가 (${unit})`} decimal value={v.currentPrice} onChange={(x) => set("currentPrice", x)} />
      </div>

      {acc && PENSION.includes(acc.type) && v.market === "US" && (
        <p className="text-xs text-neon-amber">
          ⚠ {acc.type} 계좌에서는 해외 상장 종목을 직접 살 수 없어요. 국내 상장 해외 ETF(예: TIGER 미국S&P500)로 등록하세요.
        </p>
      )}

      <TradeLog value={v} onChange={onChange} />

      <div>
        <button className="btn w-full py-2 text-xs" onClick={() => setDetail((d) => !d)} aria-expanded={detail}>
          {detail ? "상세 설정 접기 ▲" : "상세 설정 (이름 · 코드 · 시장 · 자산군 · 계좌) ▼"}
        </button>
        {detail && (
          <div className="mt-3 grid grid-cols-2 gap-3">
            <Field label="이름" text value={v.name} onChange={(x) => set("name", x)} />
            <Field label="티커/코드" text value={v.ticker} onChange={(x) => set("ticker", x)} />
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
            <label className="col-span-2 block">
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
          </div>
        )}
      </div>

      <AutoSaveNote />
      <div className="flex items-center justify-between gap-3 pt-1">
        <button className="btn-danger" onClick={onDelete}>
          삭제
        </button>
        <button className="btn" onClick={onClose}>
          완료
        </button>
      </div>
    </div>
  );
}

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
      <button className="btn w-full border-dashed py-2 text-xs" onClick={openForm}>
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
          <div className="mb-2 grid grid-cols-2 gap-2">
            <Field label="기록 전 보유 수량" decimal value={v.base?.quantity ?? 0} onChange={(x) => setBase("quantity", x)} />
            <Field label={`기록 전 평단 (${unit})`} decimal value={v.base?.avgPrice ?? 0} onChange={(x) => setBase("avgPrice", x)} />
          </div>
          <div className="max-h-56 overflow-y-auto">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-surface-solid text-left text-muted">
                <tr>
                  <th className="py-1.5 font-medium">날짜</th>
                  <th className="py-1.5 font-medium">구분</th>
                  <th className="py-1.5 text-right font-medium">수량</th>
                  <th className="py-1.5 text-right font-medium">단가</th>
                  <th className="py-1.5 text-right font-medium">이후 평단</th>
                  <th className="w-6" />
                </tr>
              </thead>
              <tbody>
                {ledger.rows.map(({ trade: t, avgPrice, oversold }) => (
                  <tr key={t.id} className="border-t border-line">
                    <td className="num py-1.5">{t.date.slice(2)}</td>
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
                    <td className="num py-1.5 text-right">{fmtPrice(avgPrice, v.market)}</td>
                    <td className="py-1.5 text-right">
                      <button className="text-muted hover:text-danger" aria-label={`${t.date} 기록 삭제`} onClick={() => dropTrade(t.id)}>
                        ✕
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {ledger.rows.some((r) => r.oversold) && (
            <p className="mt-1 text-xs text-neon-amber">⚠ 보유 수량보다 많이 판 기록이 있어요. 날짜나 기록 전 보유 수량을 확인하세요.</p>
          )}
        </>
      )}

      {open && (
        <div className="mt-2 grid grid-cols-2 items-end gap-2">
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
          <div className="col-span-2 flex gap-2">
            <button className="btn-primary flex-1 py-2 text-xs" onClick={add}>
              기록 추가
            </button>
            {trades.length === 0 && (
              <button className="btn py-2 text-xs" onClick={() => setOpen(false)}>
                취소
              </button>
            )}
          </div>
          {err && <p className="col-span-2 text-xs text-neon-amber">{err}</p>}
          {trades.length === 0 && (
            <p className="col-span-2 text-xs text-muted">
              지금 수량 {fmtQty(v.quantity)} · 평단 {fmtPrice(v.avgPrice, v.market)}을 기록 전 보유분으로 두고, 이후 기록으로 수량·평단을 계산해요.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
