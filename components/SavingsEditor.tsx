"use client";

import { useState } from "react";
import { usePortfolio } from "@/lib/store";
import { installmentStatus, isDeposit, monthlyFlow, savingsTotal } from "@/lib/calc";
import { pct } from "@/lib/format";
import { Field, uid } from "@/components/fields";
import { PageActions } from "@/components/PageActions";
import { AutoSaveNote, Sheet } from "@/components/Sheet";
import { AutoPayControl, touchAutoPay } from "@/components/AutoPay";
import { SAVINGS_COLOR, savingsByKind, type SavingsKind } from "@/components/savingsKinds";
import type { Emergency, HousingSubscription, Installment } from "@/lib/types";

type Kind = SavingsKind;
const COLOR = SAVINGS_COLOR;
const EMERGENCY = "emergency";
const SUBSCRIPTION = "subscription";
const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;

type RowItem = { id: string; kind: Kind; name: string; sub: string; monthly: number | null; balance: number };

/** 내 정보 입력 › 저축: 표로 보고, 수정은 옆 패널(모바일은 아래 시트). 바꾸면 바로 저장 */
export function SavingsEditor() {
  const { portfolio: p, update } = usePortfolio();
  const { installments, emergency, subscription } = p.savings;
  const [editing, setEditing] = useState<string | null>(null);

  const setSavings = (fn: (s: typeof p.savings) => typeof p.savings) => update((q) => ({ ...q, savings: fn(q.savings) }));
  const editInstallment = (id: string, fn: (i: Installment) => Installment) =>
    setSavings((s) => ({ ...s, installments: s.installments.map((x) => (x.id === id ? fn(x) : x)) }));
  const editEmergency = (patch: Partial<Emergency>) => setSavings((s) => ({ ...s, emergency: { ...s.emergency, ...patch } }));
  const editSubscription = (fn: (x: HousingSubscription) => HousingSubscription) => setSavings((s) => ({ ...s, subscription: fn(s.subscription) }));
  const add = (deposit: boolean) => {
    const today = new Date().toLocaleDateString("sv-SE");
    const x: Installment = { id: uid(deposit ? "dep" : "ins"), name: "", bank: "", monthly: 0, balance: 0, rate: 3, startDate: today, maturityDate: today };
    if (deposit) x.kind = "deposit";
    setSavings((s) => ({ ...s, installments: [...s.installments, x] }));
    setEditing(x.id);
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

  const ins = installments.find((x) => x.id === editing);
  const open = !!ins || editing === EMERGENCY || editing === SUBSCRIPTION;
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
              <span className="text-4xl font-black sm:text-5xl">{total.toLocaleString("ko-KR")}</span>
              <span className="ml-1 text-xl font-bold">원</span>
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
                  onClick={() => setEditing(r.id)}
                  className={`cursor-pointer border-b border-line last:border-0 transition ${r.id === editing ? "bg-white/[0.06]" : "hover:bg-white/[0.03]"}`}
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

        {ins && (
          <Sheet title={isDeposit(ins) ? "예금 수정" : "적금 수정"} side onClose={close}>
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <Field label="상품명" text value={ins.name} onChange={(v) => editInstallment(ins.id, (x) => ({ ...x, name: v }))} />
                <Field label="은행" text value={ins.bank} onChange={(v) => editInstallment(ins.id, (x) => ({ ...x, bank: v }))} />
                {isDeposit(ins) ? (
                  <Field label="맡긴 금액 (원)" value={ins.balance} onChange={(v) => editInstallment(ins.id, (x) => ({ ...x, balance: v }))} />
                ) : (
                  <>
                    <Field label="현재 잔액 (원)" value={ins.balance} onChange={(v) => editInstallment(ins.id, (x) => touchAutoPay({ ...x, balance: v }))} />
                    <Field label="월 납입 (원)" value={ins.monthly} onChange={(v) => editInstallment(ins.id, (x) => ({ ...x, monthly: v }))} />
                  </>
                )}
                <Field label="금리 %" decimal value={ins.rate} onChange={(v) => editInstallment(ins.id, (x) => ({ ...x, rate: v }))} />
                {!isDeposit(ins) && <div />}
                <Field label="가입일" text type="date" value={ins.startDate} onChange={(v) => editInstallment(ins.id, (x) => ({ ...x, startDate: v }))} />
                <Field label="만기일" text type="date" value={ins.maturityDate} onChange={(v) => editInstallment(ins.id, (x) => ({ ...x, maturityDate: v }))} />
              </div>
              {isDeposit(ins) ? (
                <p className="rounded-lg border border-line bg-white/[0.02] px-3 py-2 text-sm text-fg-2">
                  만기에 받을 돈 약 <b className="num text-fg">{won(installmentStatus(ins).maturityEstimate)}</b>
                  <span className="text-xs text-muted"> (단리·세전)</span>
                </p>
              ) : (
                <AutoPayControl
                  value={ins.autoPay}
                  startDate={ins.startDate}
                  effect="잔액 +월 납입 (만기일까지)"
                  onChange={(a) => editInstallment(ins.id, (x) => ({ ...x, autoPay: a }))}
                />
              )}
              <AutoSaveNote />
              <div className="flex items-center justify-between gap-3 pt-1">
                <button
                  className="btn-danger"
                  onClick={() => {
                    if (!confirm(`'${ins.name || (isDeposit(ins) ? "이름 없는 예금" : "이름 없는 적금")}'을(를) 삭제할까요?`)) return;
                    setSavings((s) => ({ ...s, installments: s.installments.filter((y) => y.id !== ins.id) }));
                    close();
                  }}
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
          <Sheet title="비상금 수정" side onClose={close}>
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
          <Sheet title="주택청약 수정" side onClose={close}>
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <Field label="잔액 (원)" value={subscription.balance} onChange={(v) => editSubscription((x) => touchAutoPay({ ...x, balance: v }))} />
                <Field label="납입 회차" value={subscription.paidCount} onChange={(v) => editSubscription((x) => touchAutoPay({ ...x, paidCount: v }))} />
                <Field label="월 납입 (원)" value={subscription.monthly} onChange={(v) => editSubscription((x) => ({ ...x, monthly: v }))} />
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
      </div>
    </>
  );
}
