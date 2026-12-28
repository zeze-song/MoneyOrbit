"use client";

import { freshAutoPay } from "@/lib/calc";
import type { AutoPay } from "@/lib/types";

/** 잔액·회차를 직접 고치면 "지금 값이 오늘 기준"이 되도록 자동 납입 기준일을 오늘로 */
export function touchAutoPay<T extends { autoPay?: AutoPay }>(x: T): T {
  return x.autoPay ? { ...x, autoPay: freshAutoPay(x.autoPay.day) } : x;
}

const DAYS = Array.from({ length: 31 }, (_, i) => i + 1);

/** 매월 납입일이 지나면 잔액(·회차)을 자동으로 올리는 설정 */
export function AutoPayControl({ value, startDate, effect, onChange }: { value?: AutoPay; startDate: string; effect: string; onChange: (a: AutoPay | undefined) => void }) {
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
