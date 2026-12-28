import { redirect } from "next/navigation";

// 월 고정지출은 내 정보 입력의 탭으로 옮김 (예전 링크 호환)
export default function ExpensesPage() {
  redirect("/record?tab=expenses");
}
