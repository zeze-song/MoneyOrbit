import { isDeposit } from "@/lib/calc";
import type { Portfolio } from "@/lib/types";

// 저축 종류별 색·합계 (저축 화면 요약과 내 정보 입력 › 저축에서 함께 씀)
export type SavingsKind = "적금" | "예금" | "비상금" | "청약";
export const SAVINGS_KINDS: SavingsKind[] = ["적금", "예금", "비상금", "청약"];
export const SAVINGS_COLOR: Record<SavingsKind, string> = { 적금: "var(--c-savings)", 예금: "var(--c-dividend)", 비상금: "var(--c-growth)", 청약: "var(--accent)" };

/** 종류별 잔액 (0인 종류는 빼고, 큰 순서로) */
export function savingsByKind(p: Portfolio) {
  const { installments, emergency, subscription } = p.savings;
  const sum = (deposit: boolean) => installments.filter((i) => isDeposit(i) === deposit).reduce((s, i) => s + i.balance, 0);
  const value: Record<SavingsKind, number> = { 적금: sum(false), 예금: sum(true), 비상금: emergency.balance, 청약: subscription.balance };
  return SAVINGS_KINDS.map((key) => ({ key, color: SAVINGS_COLOR[key], value: value[key] }))
    .filter((c) => c.value > 0)
    .sort((a, b) => b.value - a.value);
}
