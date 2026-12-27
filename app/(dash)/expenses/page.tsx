"use client";

import { usePortfolio } from "@/lib/store";
import { manwon, pct } from "@/lib/format";
import { Card } from "@/components/ui";
import { Field, uid } from "@/components/fields";
import type { ExpenseCategory, FixedExpense } from "@/lib/types";

const CATEGORIES: { key: ExpenseCategory; color: string }[] = [
  { key: "주거", color: "var(--c-savings)" },
  { key: "통신", color: "var(--c-growth)" },
  { key: "보험", color: "var(--c-dividend)" },
  { key: "구독", color: "var(--c-safe)" },
  { key: "교통", color: "var(--accent)" },
  { key: "대출", color: "var(--danger)" },
  { key: "기타", color: "var(--muted)" },
];
const COLOR = Object.fromEntries(CATEGORIES.map((c) => [c.key, c.color])) as Record<ExpenseCategory, string>;
const DAYS = Array.from({ length: 31 }, (_, i) => i + 1);

/** 월 고정지출: 매달 나가는 돈을 입력하고 분류별로 봄. 바꾸면 바로 저장 */
export default function ExpensesPage() {
  const { portfolio: p, update } = usePortfolio();
  const list = p.expenses ?? [];
  const setList = (fn: (x: FixedExpense[]) => FixedExpense[]) => update((q) => ({ ...q, expenses: fn(q.expenses ?? []) }));
  const edit = (id: string, patch: Partial<FixedExpense>) => setList((xs) => xs.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const add = () => setList((xs) => [...xs, { id: uid("exp"), name: "", category: "기타", amount: 0, day: 0 }]);

  const total = list.reduce((s, x) => s + x.amount, 0);
  const income = p.profile.monthlyIncome;
  const byCat = CATEGORIES.map((c) => ({ ...c, value: list.filter((x) => x.category === c.key).reduce((s, x) => s + x.amount, 0) }))
    .filter((c) => c.value > 0)
    .sort((a, b) => b.value - a.value);
  // 이번 달 아직 안 나간 지출 (결제일이 오늘 이후)
  const today = new Date().getDate();
  const upcoming = list.filter((x) => x.day > today).sort((a, b) => a.day - b.day);

  return (
    <div className="space-y-4">
      <section className="card card-pad">
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
          <div>
            <p className="text-sm text-fg-2">한 달 고정지출</p>
            <p className="num mt-1">
              <span className="text-4xl font-black">{Math.round(total / 1e4).toLocaleString("ko-KR")}</span>
              <span className="ml-1 text-lg font-bold">만원</span>
            </p>
          </div>
          <dl className="flex flex-wrap gap-x-8 gap-y-2 text-sm">
            <div>
              <dt className="text-xs text-fg-2">세후 소득 대비</dt>
              <dd className="num mt-0.5 text-lg">{income > 0 ? pct((total / income) * 100, 0) : "-"}</dd>
            </div>
            <div>
              <dt className="text-xs text-fg-2">1년이면</dt>
              <dd className="num mt-0.5 text-lg">{manwon(total * 12)}</dd>
            </div>
            <div>
              <dt className="text-xs text-fg-2">이번 달 남은 결제</dt>
              <dd className="num mt-0.5 text-lg">{manwon(upcoming.reduce((s, x) => s + x.amount, 0))}</dd>
            </div>
          </dl>
        </div>

        {byCat.length > 0 && (
          <div className="mt-5">
            <div className="flex h-3 gap-[2px] overflow-hidden rounded-full" aria-hidden>
              {byCat.map((c) => (
                <div key={c.key} style={{ width: `${(c.value / total) * 100}%`, background: c.color }} />
              ))}
            </div>
            <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
              {byCat.map((c) => (
                <li key={c.key} className="flex items-center gap-1.5">
                  <span className="size-2.5 rounded-[3px]" style={{ background: c.color }} aria-hidden />
                  <span className="text-fg-2">{c.key}</span>
                  <span className="num">{manwon(c.value)}</span>
                  <span className="text-xs text-fg-2">{pct((c.value / total) * 100, 0)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {income === 0 && <p className="mt-4 text-xs text-fg-2">내 정보 입력 → 기본 정보에서 세후 월 소득을 넣으면 소득 대비 비율이 보여요.</p>}
      </section>

      <Card
        title="지출 목록"
        action={
          <button className="btn-primary px-3 py-2 text-xs" onClick={add}>
            + 지출 추가
          </button>
        }
      >
        <p className="-mt-2 mb-4 text-sm text-fg-2">월세·통신비·보험·구독처럼 매달 나가는 돈을 적어 두세요. 바꾸면 바로 저장돼요.</p>
        {list.length === 0 ? (
          <p className="rounded-lg border border-dashed border-line px-3 py-8 text-center text-sm text-fg-2">아직 입력한 고정지출이 없어요.</p>
        ) : (
          <ul className="space-y-2">
            {list.map((x) => (
              <li key={x.id} className="grid grid-cols-2 items-end gap-3 rounded-xl border border-line p-3 sm:grid-cols-[1.5fr_1fr_1fr_0.8fr_auto]">
                <div className="col-span-2 sm:col-span-1">
                  <Field label="항목" text value={x.name} onChange={(v) => edit(x.id, { name: v })} />
                </div>
                <label className="block">
                  <span className="label">분류</span>
                  <select className="input mt-1" style={{ boxShadow: `inset 3px 0 0 ${COLOR[x.category]}` }} value={x.category} onChange={(e) => edit(x.id, { category: e.target.value as ExpenseCategory })}>
                    {CATEGORIES.map((c) => (
                      <option key={c.key} value={c.key}>
                        {c.key}
                      </option>
                    ))}
                  </select>
                </label>
                <Field label="월 금액 (원)" value={x.amount} onChange={(v) => edit(x.id, { amount: v })} />
                <label className="block">
                  <span className="label">결제일</span>
                  <select className="input mt-1" value={x.day} onChange={(e) => edit(x.id, { day: Number(e.target.value) })}>
                    <option value={0}>미정</option>
                    {DAYS.map((d) => (
                      <option key={d} value={d}>
                        매월 {d}일
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  className="pb-2.5 text-right text-xs text-fg-2 hover:text-danger"
                  onClick={() => confirm(`'${x.name || "이름 없는 지출"}'을(를) 삭제할까요?`) && setList((xs) => xs.filter((y) => y.id !== x.id))}
                >
                  삭제
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
