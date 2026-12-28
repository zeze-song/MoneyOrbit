"use client";

import { useState } from "react";
import { usePortfolio } from "@/lib/store";
import { eulReul, pct, won } from "@/lib/format";
import { toast, toastUndo, useFlash } from "@/components/Toast";
import { Field, uid } from "@/components/fields";
import { PageActions } from "@/components/PageActions";
import { AutoSaveNote, Sheet } from "@/components/Sheet";
import type { ExpenseCategory, FixedExpense } from "@/lib/types";

const CATEGORIES: { key: ExpenseCategory; color: string }[] = [
  { key: "주거", color: "var(--c-savings)" },
  { key: "통신", color: "var(--c-growth)" },
  { key: "교통", color: "var(--accent)" },
  { key: "보험", color: "var(--c-dividend)" },
  { key: "구독", color: "#c4b5fd" },
  { key: "대출", color: "var(--danger)" },
  { key: "기타", color: "var(--muted)" },
];
const COLOR = Object.fromEntries(CATEGORIES.map((c) => [c.key, c.color])) as Record<ExpenseCategory, string>;
const DAYS = Array.from({ length: 31 }, (_, i) => i + 1);
const dayText = (d: number) => (d ? `매월 ${d}일` : "미정");

/** 내 정보 입력 › 월 고정지출: 표로 보고, 수정은 옆 패널(모바일은 아래 시트). 바꾸면 바로 저장 */
export function ExpensesEditor() {
  const { portfolio: p, update } = usePortfolio();
  const list = p.expenses ?? [];
  const [editing, setEditing] = useState<string | null>(null);
  const setList = (fn: (x: FixedExpense[]) => FixedExpense[]) => update((q) => ({ ...q, expenses: fn(q.expenses ?? []) }));
  const edit = (id: string, patch: Partial<FixedExpense>) => setList((xs) => xs.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  // 추가는 따로 적어 두었다가, 이름과 금액을 넣고 "추가"를 눌러야 목록에 들어감 (빈 지출이 남지 않게)
  const [adding, setAdding] = useState<FixedExpense | null>(null);
  const add = () => {
    setEditing(null);
    setAdding({ id: uid("exp"), name: "", category: "기타", amount: 0, day: 0 });
  };
  const canAdd = !!adding && adding.name.trim() !== "" && adding.amount > 0;
  const commitAdd = () => {
    if (!adding || !canAdd) return;
    const x = { ...adding, name: adding.name.trim() };
    setList((xs) => [...xs, x]);
    setAdding(null);
    setFlash(x.id);
    toast(`${eulReul(x.name)} 추가했어요`);
  };
  const [flash, setFlash] = useFlash();
  const remove = (x: FixedExpense) => {
    const idx = list.findIndex((y) => y.id === x.id);
    setList((xs) => xs.filter((y) => y.id !== x.id));
    setEditing(null);
    toastUndo(`${eulReul(x.name || "이름 없는 지출")} 삭제했어요`, () =>
      setList((xs) => (xs.some((y) => y.id === x.id) ? xs : [...xs.slice(0, idx), x, ...xs.slice(idx)]))
    );
  };

  const total = list.reduce((s, x) => s + x.amount, 0);
  const income = p.profile.monthlyIncome;
  const byCat = CATEGORIES.map((c) => ({ ...c, value: list.filter((x) => x.category === c.key).reduce((s, x) => s + x.amount, 0) }))
    .filter((c) => c.value > 0)
    .sort((a, b) => b.value - a.value);
  // 결제일 순 (미정은 맨 뒤)
  const rows = [...list].sort((a, b) => (a.day || 99) - (b.day || 99));
  const current = list.find((x) => x.id === editing);

  return (
    <>
      <PageActions>
        <button className="btn-primary px-4 py-2" onClick={add}>
          지출 추가
        </button>
      </PageActions>

      <section className="card p-5 sm:p-7">
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-2">
          <div>
            <p className="text-sm text-fg-2">한 달 고정지출</p>
            <p className="num mt-1">
              <span className="text-5xl font-black tracking-tight sm:text-6xl">{total.toLocaleString("ko-KR")}</span>
              <span className="ml-1 text-2xl font-bold">원</span>
            </p>
          </div>
          <p className="text-sm text-fg-2">
            {income > 0 ? (
              <>
                월급의 <b className="text-fg">{pct((total / income) * 100, 0)}</b>가 고정으로 나가요
              </>
            ) : (
              "기본 정보 탭에서 월 소득을 넣으면 월급 대비 비율이 보여요"
            )}
          </p>
        </div>
        {byCat.length > 0 && (
          <>
            <div className="mt-5 flex h-3 gap-1 overflow-hidden rounded-full" aria-hidden>
              {byCat.map((c) => (
                <div key={c.key} className="first:rounded-l-full last:rounded-r-full" style={{ width: `${(c.value / total) * 100}%`, background: c.color }} />
              ))}
            </div>
            <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm">
              {byCat.map((c) => (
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

      <div className={`grid items-start gap-4 ${current || adding ? "lg:grid-cols-[minmax(0,1fr)_22rem]" : ""}`}>
        <section className="card overflow-hidden">
          {rows.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <p className="font-bold">아직 입력한 고정지출이 없어요</p>
              <p className="mt-1 text-sm text-fg-2">월세·통신비·보험·구독처럼 매달 나가는 돈을 적어 두세요.</p>
              <button className="btn-primary mt-5" onClick={add}>
                첫 지출 추가
              </button>
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead className="border-b border-line text-left text-fg-2">
                <tr>
                  <th className="px-4 py-3 font-medium sm:px-5">항목</th>
                  <th className="hidden px-3 py-3 font-medium sm:table-cell">분류</th>
                  <th className="hidden px-3 py-3 font-medium sm:table-cell">결제일</th>
                  <th className="px-3 py-3 text-right font-medium">월 금액</th>
                  <th className="w-16 px-3 py-3">
                    <span className="sr-only">수정</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((x) => (
                  <tr
                    key={x.id}
                    data-row={x.id}
                    onClick={() => {
                      setAdding(null);
                      setEditing(x.id);
                    }}
                    className={`cursor-pointer border-b border-line last:border-0 transition-colors duration-700 ${
                      x.id === flash ? "bg-accent/20" : x.id === editing ? "bg-white/[0.06]" : "hover:bg-white/[0.03]"
                    }`}
                  >
                    <td className="px-4 py-3.5 sm:px-5">
                      <p className="font-bold">{x.name || "이름 없는 지출"}</p>
                      {/* 좁은 화면: 분류·결제일을 이름 아래로 */}
                      <p className="mt-0.5 flex items-center gap-1.5 text-xs text-fg-2 sm:hidden">
                        <span className="size-2 rounded-[2px]" style={{ background: COLOR[x.category] }} aria-hidden />
                        {x.category} · {dayText(x.day)}
                      </p>
                    </td>
                    <td className="hidden px-3 py-3.5 sm:table-cell">
                      <span className="flex items-center gap-2 text-fg-2">
                        <span className="size-2.5 rounded-[3px]" style={{ background: COLOR[x.category] }} aria-hidden />
                        {x.category}
                      </span>
                    </td>
                    <td className="hidden px-3 py-3.5 text-fg-2 sm:table-cell">{dayText(x.day)}</td>
                    <td className="num px-3 py-3.5 text-right">{won(x.amount)}</td>
                    <td className="px-3 py-3.5 text-right">
                      <button
                        className="font-bold text-accent hover:brightness-125"
                        onClick={(e) => {
                          e.stopPropagation();
                          setAdding(null);
                          setEditing(x.id);
                        }}
                      >
                        수정
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        {adding && (
          <Sheet title="지출 추가" side onClose={() => setAdding(null)}>
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                commitAdd();
              }}
            >
              <ExpenseFields value={adding} onChange={(patch) => setAdding((a) => a && { ...a, ...patch })} autoFocus />
              <p className="text-sm text-fg-2">이름과 월 금액을 넣으면 추가할 수 있어요.</p>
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

        {current && (
          <Sheet title="지출 수정" side onClose={() => setEditing(null)}>
            <div className="space-y-4">
              <ExpenseFields value={current} onChange={(patch) => edit(current.id, patch)} />
              <AutoSaveNote />
              <div className="flex items-center justify-between gap-3 pt-1">
                <button
                  className="btn-danger"
                  onClick={() => remove(current)}
                >
                  삭제
                </button>
                <button className="btn" onClick={() => setEditing(null)}>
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

/** 지출 입력 칸: 항목 · 월 금액 · 분류 · 결제일 */
function ExpenseFields({ value: v, onChange, autoFocus }: { value: FixedExpense; onChange: (patch: Partial<FixedExpense>) => void; autoFocus?: boolean }) {
  return (
    <>
      <Field label="항목" text value={v.name} autoFocus={autoFocus} placeholder="예: 월세, 휴대폰 요금" onChange={(x) => onChange({ name: x })} />
      <Field label="월 금액 (원)" value={v.amount} placeholder="예: 50,000" onChange={(x) => onChange({ amount: x })} />
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="label">분류</span>
          <select className="input mt-1" value={v.category} onChange={(e) => onChange({ category: e.target.value as ExpenseCategory })}>
            {CATEGORIES.map((c) => (
              <option key={c.key} value={c.key}>
                {c.key}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="label">결제일</span>
          <select className="input mt-1" value={v.day} onChange={(e) => onChange({ day: Number(e.target.value) })}>
            <option value={0}>미정</option>
            {DAYS.map((d) => (
              <option key={d} value={d}>
                매월 {d}일
              </option>
            ))}
          </select>
        </label>
      </div>
    </>
  );
}
