"use client";

import { useState } from "react";
import { usePortfolio } from "@/lib/store";
import { installmentStatus, isDeposit, monthlyFlow, savingsTotal } from "@/lib/calc";
import { eulReul, manwon, pct } from "@/lib/format";
import { toast, toastUndo, useFlash } from "@/components/Toast";
import { Field, uid } from "@/components/fields";
import { PageActions } from "@/components/PageActions";
import { AutoSaveNote, Sheet } from "@/components/Sheet";
import { AutoPayControl, touchAutoPay } from "@/components/AutoPay";
import { SAVINGS_COLOR, savingsByKind, type SavingsKind } from "@/components/savingsKinds";
import type { Emergency, HousingSubscription, Installment } from "@/lib/types";

type Kind = SavingsKind;
const COLOR = SAVINGS_COLOR;
export const EMERGENCY = "emergency";
export const SUBSCRIPTION = "subscription";
// 자산은 만원 단위로 (저축 화면과 같게)
const won = manwon;

type RowItem = { id: string; kind: Kind; name: string; sub: string; monthly: number | null; balance: number };

/** 내 정보 입력 › 저축: 표로 보고, 수정은 옆 패널(모바일은 아래 시트). 바꾸면 바로 저장 */
export function SavingsEditor() {
  const { portfolio: p, update } = usePortfolio();
  const { installments, emergency, subscription } = p.savings;
  const [editing, setEditing] = useState<string | null>(null);

  const setSavings = (fn: (s: typeof p.savings) => typeof p.savings) => update((q) => ({ ...q, savings: fn(q.savings) }));
  const [flash, setFlash] = useFlash();
  const add = (deposit: boolean) => {
    const today = new Date().toLocaleDateString("sv-SE");
    const x: Installment = { id: uid(deposit ? "dep" : "ins"), name: "", bank: "", monthly: 0, balance: 0, rate: 3, startDate: today, maturityDate: today };
    if (deposit) x.kind = "deposit";
    setEditing(null);
    setAdding(x);
  };
  // 추가는 따로 적어 두었다가, 이름과 금액을 넣고 "추가"를 눌러야 목록에 들어감 (빈 항목이 남지 않게)
  const [adding, setAdding] = useState<Installment | null>(null);
  const canAdd = !!adding && adding.name.trim() !== "" && (adding.balance > 0 || adding.monthly > 0);
  const commitAdd = () => {
    if (!adding || !canAdd) return;
    const x = { ...adding, name: adding.name.trim() };
    setSavings((s) => ({ ...s, installments: [...s.installments, x] }));
    setAdding(null);
    setFlash(x.id);
    toast(`${eulReul(x.name)} 추가했어요`);
  };

  const rows: RowItem[] = [
    ...installments.map((i) => ({
      id: i.id,
      kind: (isDeposit(i) ? "예금" : "적금") as Kind,
      name: i.name || `이름 없는 ${isDeposit(i) ? "예금" : "적금"}`,
      sub: [i.bank, `연 ${i.rate}%`, i.maturityDate && `만기 ${i.maturityDate.slice(0, 7).replace("-", ".")}`].filter(Boolean).join(" · "),
      monthly: isDeposit(i) ? null : i.monthly,
      balance: i.balance,
    })),
    { id: EMERGENCY, kind: "비상금", name: emergency.name || "비상금", sub: `연 ${emergency.rate}% · 목표 ${emergency.targetMonths}개월치`, monthly: null, balance: emergency.balance },
    { id: SUBSCRIPTION, kind: "청약", name: subscription.name || "주택청약", sub: `${subscription.paidCount}회 납입`, monthly: subscription.monthly, balance: subscription.balance },
  ];

  const total = savingsTotal(p);
  const flow = monthlyFlow(p);
  const monthly = flow.installments + flow.subscription;
  const income = p.profile.monthlyIncome;
  const byKind = savingsByKind(p);

  const open = installments.some((x) => x.id === editing) || !!adding || editing === EMERGENCY || editing === SUBSCRIPTION;
  const close = () => setEditing(null);

  return (
    <>
      <PageActions>
        <div className="flex gap-2">
          <button className="btn px-4 py-2" onClick={() => add(true)}>
            예금 추가
          </button>
          <button className="btn-primary px-4 py-2" onClick={() => add(false)}>
            적금 추가
          </button>
        </div>
      </PageActions>

      <section className="card p-5 sm:p-7">
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-2">
          <div>
            <p className="text-sm text-fg-2">저축 합계</p>
            <p className="num mt-1">
              <span className="text-5xl font-black tracking-tight sm:text-6xl">{Math.round(total / 1e4).toLocaleString("ko-KR")}</span>
              <span className="ml-1 text-2xl font-bold">만원</span>
            </p>
          </div>
          <p className="text-sm text-fg-2">
            매달 <b className="num text-fg">{won(monthly)}</b>씩 넣고 있어요
            {income > 0 && monthly > 0 && (
              <>
                {" "}
                · 월급의 <b className="text-fg">{pct((monthly / income) * 100, 0)}</b>
              </>
            )}
          </p>
        </div>
        {byKind.length > 0 && (
          <>
            <div className="mt-5 flex h-3 gap-1 overflow-hidden rounded-full" aria-hidden>
              {byKind.map((c) => (
                <div key={c.key} className="first:rounded-l-full last:rounded-r-full" style={{ width: `${(c.value / total) * 100}%`, background: c.color }} />
              ))}
            </div>
            <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm">
              {byKind.map((c) => (
                <li key={c.key} className="flex items-center gap-2" title={won(c.value)}>
                  <span className="size-2.5 rounded-[3px]" style={{ background: c.color }} aria-hidden />
                  <span className="text-fg-2">{c.key}</span>
                  <b className="num">{pct((c.value / total) * 100, 0)}</b>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <div className={`grid items-start gap-4 ${open ? "lg:grid-cols-[minmax(0,1fr)_24rem]" : ""}`}>
        <section className="card overflow-hidden">
          <table className="w-full text-sm">
            <thead className="border-b border-line text-left text-fg-2">
              <tr>
                <th className="px-4 py-3 font-medium sm:px-5">항목</th>
                <th className="hidden px-3 py-3 font-medium sm:table-cell">종류</th>
                <th className="hidden px-3 py-3 text-right font-medium sm:table-cell">월 납입</th>
                <th className="px-3 py-3 text-right font-medium">잔액</th>
                <th className="w-16 px-3 py-3">
                  <span className="sr-only">수정</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr
                  key={r.id}
                  data-row={r.id}
                  onClick={() => {
                    setAdding(null);
                    setEditing(r.id);
                  }}
                  className={`cursor-pointer border-b border-line last:border-0 transition-colors duration-700 ${
                    r.id === flash ? "bg-accent/20" : r.id === editing ? "bg-white/[0.06]" : "hover:bg-white/[0.03]"
                  }`}
                >
                  <td className="px-4 py-3.5 sm:px-5">
                    <p className="font-bold">{r.name}</p>
                    <p className="mt-0.5 hidden text-xs text-fg-2 sm:block">{r.sub}</p>
                    {/* 좁은 화면: 종류·월 납입을 이름 아래로 */}
                    <p className="mt-0.5 flex items-center gap-1.5 text-xs text-fg-2 sm:hidden">
                      <span className="size-2 rounded-[2px]" style={{ background: COLOR[r.kind] }} aria-hidden />
                      {r.kind}
                      {r.monthly != null && ` · 월 ${won(r.monthly)}`}
                    </p>
                  </td>
                  <td className="hidden px-3 py-3.5 sm:table-cell">
                    <span className="flex items-center gap-2 text-fg-2">
                      <span className="size-2.5 rounded-[3px]" style={{ background: COLOR[r.kind] }} aria-hidden />
                      {r.kind}
                    </span>
                  </td>
                  <td className="num hidden px-3 py-3.5 text-right text-fg-2 sm:table-cell">{r.monthly == null ? "–" : won(r.monthly)}</td>
                  <td className="num whitespace-nowrap px-3 py-3.5 text-right">{won(r.balance)}</td>
                  <td className="px-3 py-3.5 text-right">
                    <button
                      className="font-bold text-accent hover:brightness-125"
                      onClick={(e) => {
                        e.stopPropagation();
                        setAdding(null);
                        setEditing(r.id);
                      }}
                    >
                      수정
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        {adding && (
          <Sheet title={isDeposit(adding) ? "예금 추가" : "적금 추가"} side onClose={() => setAdding(null)}>
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                commitAdd();
              }}
            >
              <InstallmentFields value={adding} onChange={(fn) => setAdding((a) => a && fn(a))} autoFocus />
              <p className="text-sm text-fg-2">상품명과 {isDeposit(adding) ? "맡긴 금액" : "잔액이나 월 납입"}을 넣으면 추가할 수 있어요.</p>
              <div className="flex items-center justify-end gap-2 pt-1">
                <button type="button" className="btn" onClick={() => setAdding(null)}>
                  취소
                </button>
                <button type="submit" className="btn-primary disabled:opacity-40" disabled={!canAdd}>
                  추가
                </button>
              </div>
            </form>
          </Sheet>
        )}

        <SavingsEditSheets editing={editing} onClose={close} side />
      </div>
    </>
  );
}

/** 예금·적금·비상금·청약 수정 창. 내 정보 입력 › 저축과 저축 화면에서 함께 씀 */
export function SavingsEditSheets({ editing, onClose: close, side }: { editing: string | null; onClose: () => void; side?: boolean }) {
  const { portfolio: p, update } = usePortfolio();
  const { installments, emergency, subscription } = p.savings;
  const setSavings = (fn: (s: typeof p.savings) => typeof p.savings) => update((q) => ({ ...q, savings: fn(q.savings) }));
  const editInstallment = (id: string, fn: (i: Installment) => Installment) =>
    setSavings((s) => ({ ...s, installments: s.installments.map((x) => (x.id === id ? fn(x) : x)) }));
  const editEmergency = (patch: Partial<Emergency>) => setSavings((s) => ({ ...s, emergency: { ...s.emergency, ...patch } }));
  const editSubscription = (fn: (x: HousingSubscription) => HousingSubscription) => setSavings((s) => ({ ...s, subscription: fn(s.subscription) }));
  // 바로 지우고 "실행 취소"
  const removeInstallment = (x: Installment) => {
    const idx = installments.findIndex((y) => y.id === x.id);
    setSavings((s) => ({ ...s, installments: s.installments.filter((y) => y.id !== x.id) }));
    close();
    toastUndo(`${eulReul(x.name || (isDeposit(x) ? "이름 없는 예금" : "이름 없는 적금"))} 삭제했어요`, () =>
      setSavings((s) => (s.installments.some((y) => y.id === x.id) ? s : { ...s, installments: [...s.installments.slice(0, idx), x, ...s.installments.slice(idx)] }))
    );
  };
  const ins = installments.find((x) => x.id === editing);

  return (
    <>
        {ins && (
          <Sheet title={isDeposit(ins) ? "예금 수정" : "적금 수정"} side={side} onClose={close}>
            <div className="space-y-4">
              <InstallmentFields value={ins} onChange={(fn) => editInstallment(ins.id, fn)} />
              <AutoSaveNote />
              <div className="flex items-center justify-between gap-3 pt-1">
                <button
                  className="btn-danger"
                  onClick={() => removeInstallment(ins)}
                >
                  삭제
                </button>
                <button className="btn" onClick={close}>
                  완료
                </button>
              </div>
            </div>
          </Sheet>
        )}

        {editing === EMERGENCY && (
          <Sheet title="비상금 수정" side={side} onClose={close}>
            <div className="space-y-4">
              <Field label="통장 이름" text value={emergency.name} onChange={(v) => editEmergency({ name: v })} />
              <Field label="잔액 (원)" value={emergency.balance} onChange={(v) => editEmergency({ balance: v })} />
              <div className="grid grid-cols-2 gap-3">
                <Field label="금리 %" decimal value={emergency.rate} onChange={(v) => editEmergency({ rate: v })} />
                <Field label="목표 (개월치)" value={emergency.targetMonths} onChange={(v) => editEmergency({ targetMonths: v })} />
              </div>
              <AutoSaveNote />
              <div className="flex justify-end pt-1">
                <button className="btn" onClick={close}>
                  완료
                </button>
              </div>
            </div>
          </Sheet>
        )}

        {editing === SUBSCRIPTION && (
          <Sheet title="주택청약 수정" side={side} onClose={close}>
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <Field label="잔액 (원)" value={subscription.balance} onChange={(v) => editSubscription((x) => touchAutoPay({ ...x, balance: v }))} />
                <Field label="납입 회차" value={subscription.paidCount} onChange={(v) => editSubscription((x) => touchAutoPay({ ...x, paidCount: v }))} />
                <Field label="월 납입 (원)" value={subscription.monthly} placeholder="예: 250,000" onChange={(v) => editSubscription((x) => ({ ...x, monthly: v }))} />
                <Field label="가입일" text type="date" value={subscription.startDate} onChange={(v) => editSubscription((x) => ({ ...x, startDate: v }))} />
              </div>
              <AutoPayControl
                value={subscription.autoPay}
                startDate={subscription.startDate}
                effect="잔액 +월 납입 · 회차 +1"
                onChange={(a) => editSubscription((x) => ({ ...x, autoPay: a }))}
              />
              <AutoSaveNote />
              <div className="flex justify-end pt-1">
                <button className="btn" onClick={close}>
                  완료
                </button>
              </div>
            </div>
          </Sheet>
        )}
    </>
  );
}

/** 예금·적금 입력 칸 */
function InstallmentFields({ value: v, onChange, autoFocus }: { value: Installment; onChange: (fn: (i: Installment) => Installment) => void; autoFocus?: boolean }) {
  const dep = isDeposit(v);
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <Field label="상품명" text value={v.name} autoFocus={autoFocus} placeholder={dep ? "예: 정기예금" : "예: 청년도약계좌"} onChange={(x) => onChange((i) => ({ ...i, name: x }))} />
        <Field label="은행" text value={v.bank} onChange={(x) => onChange((i) => ({ ...i, bank: x }))} />
        {dep ? (
          <Field label="맡긴 금액 (원)" value={v.balance} placeholder="예: 5,000,000" onChange={(x) => onChange((i) => ({ ...i, balance: x }))} />
        ) : (
          <>
            <Field label="현재 잔액 (원)" value={v.balance} placeholder="예: 1,000,000" onChange={(x) => onChange((i) => touchAutoPay({ ...i, balance: x }))} />
            <Field label="월 납입 (원)" value={v.monthly} placeholder="예: 300,000" onChange={(x) => onChange((i) => ({ ...i, monthly: x }))} />
          </>
        )}
        <Field label="금리 %" decimal value={v.rate} onChange={(x) => onChange((i) => ({ ...i, rate: x }))} />
        {!dep && <div />}
        <Field label="가입일" text type="date" value={v.startDate} onChange={(x) => onChange((i) => ({ ...i, startDate: x }))} />
        <Field label="만기일" text type="date" value={v.maturityDate} onChange={(x) => onChange((i) => ({ ...i, maturityDate: x }))} />
      </div>
      {dep ? (
        <p className="rounded-lg border border-line bg-white/[0.02] px-3 py-2 text-sm text-fg-2">
          만기에 받을 돈 약 <b className="num text-fg">{manwon(installmentStatus(v).maturityEstimate)}</b>
          <span className="text-xs text-muted"> (단리·세전)</span>
        </p>
      ) : (
        <AutoPayControl value={v.autoPay} startDate={v.startDate} effect="잔액 +월 납입 (만기일까지)" onChange={(a) => onChange((i) => ({ ...i, autoPay: a }))} />
      )}
    </>
  );
}
