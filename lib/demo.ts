import type { Portfolio, Snapshot } from "./types";
import type { SessionUser } from "./session";

// 데모 둘러보기: Google 로그인 없이 가짜 데이터로 앱을 체험. 드라이브에는 아무것도 저장하지 않음.
export const DEMO_USER: SessionUser = { sub: "demo", email: "데모 모드 · 저장되지 않아요", name: "데모 사용자" };

const pad = (n: number) => String(n).padStart(2, "0");
const ym = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
const ymd = (d: Date) => `${ym(d)}-${pad(d.getDate())}`;
const shift = (base: Date, months: number, day = 1) => new Date(base.getFullYear(), base.getMonth() + months, day);

/** 오늘 날짜를 기준으로 만든 가짜 포트폴리오 (언제 열어도 최근 1년 기록이 있도록) */
export function demoPortfolio(now = new Date()): Portfolio {
  const today = ymd(now);

  // 지난 12개월 자산 추이: 저축은 꾸준히, 투자는 오르내리며 증가
  const history: Snapshot[] = Array.from({ length: 12 }, (_, i) => {
    const k = 12 - i; // k개월 전
    const savings = 31_000_000 - k * 1_150_000;
    const principal = 24_000_000 - k * 900_000;
    const wobble = [0.02, -0.03, 0.05, 0.01, -0.02, 0.06, 0.04, -0.01, 0.07, 0.03, 0.08, 0.1][i];
    return { month: ym(shift(now, -k)), savings, principal, investing: Math.round(principal * (1 + wobble)) };
  });

  return {
    version: 1,
    updatedAt: today,
    profile: { name: "데모", monthlyIncome: 3_800_000, monthlyExpense: 1_700_000 },
    savings: {
      installments: [
        {
          id: "demo-inst-1",
          name: "청년도약계좌",
          bank: "국민은행",
          monthly: 700_000,
          balance: 12_950_000,
          rate: 6,
          startDate: ymd(shift(now, -18, 10)),
          maturityDate: ymd(shift(now, 42, 10)),
          autoPay: { day: 10, asOf: today },
        },
        {
          id: "demo-inst-2",
          name: "자유적금",
          bank: "카카오뱅크",
          monthly: 300_000,
          balance: 2_400_000,
          rate: 3.5,
          startDate: ymd(shift(now, -8, 25)),
          maturityDate: ymd(shift(now, 4, 25)),
        },
        {
          id: "demo-dep-1",
          kind: "deposit",
          name: "정기예금",
          bank: "신한은행",
          monthly: 0,
          balance: 5_000_000,
          rate: 3.2,
          startDate: ymd(shift(now, -5, 3)),
          maturityDate: ymd(shift(now, 7, 3)),
        },
      ],
      emergency: { name: "비상금 통장", balance: 8_000_000, rate: 2.5, targetMonths: 6 },
      subscription: {
        name: "주택청약종합저축",
        monthly: 250_000,
        paidCount: 38,
        balance: 8_900_000,
        startDate: ymd(shift(now, -38, 5)),
        autoPay: { day: 5, asOf: today },
      },
    },
    investing: {
      usdkrw: 1400,
      avgBuyRate: 0,
      accounts: [
        { id: "demo-isa", type: "ISA", name: "ISA 중개형", broker: "미래에셋증권", cash: 320_000, cashRate: 0, yearContribution: 9_000_000 },
        { id: "demo-pension", type: "연금저축", name: "연금저축펀드", broker: "한국투자증권", cash: 150_000, cashRate: 0, yearContribution: 4_800_000 },
        { id: "demo-general", type: "일반", name: "해외주식", broker: "토스증권", cash: 0, cashRate: 0, yearContribution: 0 },
      ],
      holdings: [
        { id: "demo-h1", accountId: "demo-isa", ticker: "360750", name: "TIGER 미국S&P500", market: "KR", assetClass: "growth", quantity: 320, avgPrice: 17_800, currentPrice: 21_500, monthlyContribution: 500_000 },
        { id: "demo-h2", accountId: "demo-isa", ticker: "005930", name: "삼성전자", market: "KR", assetClass: "growth", quantity: 40, avgPrice: 62_000, currentPrice: 70_000, monthlyContribution: 0 },
        { id: "demo-h3", accountId: "demo-pension", ticker: "458730", name: "TIGER 미국배당다우존스", market: "KR", assetClass: "dividend", quantity: 300, avgPrice: 10_300, currentPrice: 11_600, monthlyContribution: 400_000 },
        { id: "demo-h4", accountId: "demo-general", ticker: "QQQ", name: "Invesco QQQ Trust", market: "US", assetClass: "growth", quantity: 6, avgPrice: 455, currentPrice: 520, monthlyContribution: 300_000 },
        { id: "demo-h5", accountId: "demo-general", ticker: "SCHD", name: "Schwab US Dividend Equity ETF", market: "US", assetClass: "dividend", quantity: 40, avgPrice: 26.5, currentPrice: 28, monthlyContribution: 0 },
      ],
    },
    home: {
      type: "전세",
      region: "서울 마포구",
      targetPrice: 300_000_000,
      targetDate: ym(shift(now, 30)),
      seedAccountIds: ["housing-sub", "demo-inst-1"],
      extraSeed: 5_000_000,
      loan: { rate: 3.8, years: 2, annualIncome: 52_000_000, existingAnnualDebtPayment: 0, ltv: 80, dsr: 40, cap: 200_000_000 },
      timeline: [
        { id: "demo-t1", title: "청약 통장 24회 채우기", date: ym(shift(now, -14)), done: true },
        { id: "demo-t2", title: "전세대출 한도 조회", date: ym(shift(now, 6)), done: false },
        { id: "demo-t3", title: "지역·매물 임장", date: ym(shift(now, 18)), done: false },
        { id: "demo-t4", title: "전세 계약", date: ym(shift(now, 30)), done: false },
      ],
    },
    history,
    goals: [
      { id: "demo-g1", title: "총자산 1억", metric: "total", target: 100_000_000, current: 0, due: ym(shift(now, 24)) },
      { id: "demo-g2", title: "투자 5천", metric: "investing", target: 50_000_000, current: 0, due: ym(shift(now, 18)) },
      { id: "demo-g3", title: "여행 자금", metric: "custom", target: 3_000_000, current: 1_800_000, due: ym(shift(now, 5)) },
    ],
    expenses: [
      { id: "demo-e1", name: "월세", category: "주거", amount: 550_000, day: 25 },
      { id: "demo-e2", name: "관리비", category: "주거", amount: 120_000, day: 25 },
      { id: "demo-e3", name: "휴대폰 요금", category: "통신", amount: 59_000, day: 15 },
      { id: "demo-e4", name: "인터넷", category: "통신", amount: 33_000, day: 15 },
      { id: "demo-e5", name: "실손보험", category: "보험", amount: 42_000, day: 5 },
      { id: "demo-e6", name: "넷플릭스", category: "구독", amount: 17_000, day: 3 },
      { id: "demo-e7", name: "유튜브 프리미엄", category: "구독", amount: 14_900, day: 12 },
      { id: "demo-e8", name: "교통 정기권", category: "교통", amount: 62_000, day: 1 },
    ],
  };
}
