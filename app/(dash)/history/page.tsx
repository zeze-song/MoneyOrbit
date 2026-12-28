"use client";

import { useState } from "react";
import Link from "next/link";
import { usePortfolio } from "@/lib/store";
import { currentMonth, currentSnapshot } from "@/lib/calc";
import { manwon, ymLong } from "@/lib/format";
import { toastUndo } from "@/components/Toast";
import { Card } from "@/components/ui";

/** 월별 기록: 저장된 저축·투자 금액을 한 달에 한 번 남겨 자산 추이를 그림 */
export default function HistoryPage() {
  const { portfolio, update, saveSnapshot, fx } = usePortfolio();
  const [month, setMonth] = useState(currentMonth());
  const [msg, setMsg] = useState("");
  const preview = currentSnapshot(portfolio, fx.rate, month);
  const hist = [...portfolio.history].sort((a, b) => b.month.localeCompare(a.month));
  const exists = portfolio.history.some((h) => h.month === month);

  const record = () => {
    saveSnapshot(month);
    setMsg(`${ymLong(month)} 기록을 남겼어요`);
    setTimeout(() => setMsg(""), 2500);
  };

  return (
    <div className="space-y-4">
      <Card title="이 달 자산 기록 남기기">
        <p className="text-sm leading-relaxed text-fg-2">
          매달 한 번 기록해 두면 대시보드에 자산 추이 그래프가 그려져요. 금액은{" "}
          <Link href="/record" className="text-accent hover:underline">
            내 정보 입력
          </Link>
          에서 저장한 값 기준이에요. 같은 달을 다시 기록하면 덮어써요.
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
          <div className="ml-auto flex items-center gap-3">
            {msg && (
              <span className="text-sm text-fg-2" role="status">
                {msg}
              </span>
            )}
            <button className="btn-primary" onClick={record}>
              {exists ? `${ymLong(month)} 덮어쓰기` : `${ymLong(month)} 기록 남기기`}
            </button>
          </div>
        </div>
      </Card>

      <Card title="지난 기록" action={<span className="text-xs text-fg-2">{hist.length}개월</span>}>
        {hist.length === 0 ? (
          <p className="text-sm text-fg-2">아직 기록이 없어요.</p>
        ) : (
          <div className="max-h-[28rem] overflow-y-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-surface-solid text-left text-xs text-fg-2">
                <tr>
                  <th className="py-2 font-medium">월</th>
                  <th className="py-2 text-right font-medium">저축</th>
                  <th className="py-2 text-right font-medium">투자</th>
                  <th className="py-2 text-right font-medium">합계</th>
                  <th className="w-12" />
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
                        className="text-xs text-fg-2 hover:text-danger"
                        aria-label={`${h.month} 기록 삭제`}
                        onClick={() => {
                          update((q) => ({ ...q, history: q.history.filter((x) => x.month !== h.month) }));
                          toastUndo(`${ymLong(h.month)} 기록을 삭제했어요`, () =>
                            update((q) =>
                              q.history.some((x) => x.month === h.month) ? q : { ...q, history: [...q.history, h].sort((a, b) => a.month.localeCompare(b.month)) }
                            )
                          );
                        }}
                      >
                        삭제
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
  );
}
