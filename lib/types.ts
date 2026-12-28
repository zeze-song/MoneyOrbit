// 금액은 모두 원(KRW) 정수. 단, 미국 종목의 가격(avgPrice/currentPrice)은 USD.

export type Installment = {
  id: string;
  kind?: "deposit"; // 없으면 적금, "deposit"이면 예금 (목돈을 한 번에 넣고 월 납입 없음)
  name: string; // 예) 청년도약계좌
  bank: string;
  monthly: number; // 월 납입액
  balance: number; // 현재 잔액(원금+이자)
  rate: number; // 연 금리 %
  startDate: string; // YYYY-MM-DD
  maturityDate: string; // YYYY-MM-DD
  autoPay?: AutoPay;
};

/**
 * 자동 납입: 매월 day일이 지날 때마다 잔액(+월 납입)·청약 회차(+1)를 올림.
 * asOf = 잔액·회차가 정확했던(마지막으로 반영한) 날짜. 그 이후 지난 납입일만 반영하므로 두 번 반영되지 않음.
 */
export type AutoPay = { day: number; asOf: string /* YYYY-MM-DD */ };

export type Emergency = {
  name: string;
  balance: number;
  rate: number;
  targetMonths: number; // 생활비 몇 개월치를 목표로
};

export type HousingSubscription = {
  name: string;
  monthly: number;
  paidCount: number; // 인정 납입 회차
  balance: number;
  startDate: string;
  autoPay?: AutoPay;
};

export type AssetClass = "safe" | "growth" | "dividend";
export type Market = "US" | "KR";

export type AccountType = "IRP" | "ISA" | "연금저축" | "CMA" | "일반";

export type InvestAccount = {
  id: string;
  type: AccountType;
  name: string; // 예) ISA 중개형
  broker: string; // 증권사
  cash: number; // 예수금 / CMA 잔액 (원)
  cashRate: number; // 예수금·CMA 연 이율 %
  yearContribution: number; // 올해 납입액 (세액공제·납입한도 추적용)
};

export type Holding = {
  id: string;
  accountId: string;
  ticker: string;
  name: string;
  market: Market;
  assetClass: AssetClass;
  quantity: number;
  avgPrice: number; // US=USD, KR=KRW
  currentPrice: number; // US=USD, KR=KRW
  monthlyContribution: number; // 월 적립액(원)
  // 매수·매도 기록이 있으면 quantity·avgPrice는 base + trades로 자동 계산한 값
  trades?: Trade[];
  base?: { quantity: number; avgPrice: number }; // 기록을 시작하기 전 보유분
};

/** 날짜별 매수·매도 기록. price는 avgPrice와 같은 통화(US=USD, KR=KRW) */
export type Trade = {
  id: string;
  date: string; // YYYY-MM-DD
  side: "buy" | "sell";
  quantity: number;
  price: number;
};

export type PriceMeta = {
  fetchedAt: string; // 시세를 불러온 시각 (ISO)
  signature: string; // 그때의 종목 목록 — 종목이 바뀌면 즉시 다시 불러옴
  krAsOf: string | null; // 국내 시세 기준 시각 (종가 기준일)
  usAsOf: string | null; // 미국 시세 기준 시각 (마지막 체결)
  errors: { KR: string | null; US: string | null };
};

export type HomeType = "전세" | "매매";

export type TimelineItem = {
  id: string;
  title: string;
  date: string; // YYYY-MM
  done: boolean;
};

export type HomePlan = {
  type: HomeType;
  region: string;
  targetPrice: number;
  targetDate: string; // YYYY-MM
  seedAccountIds: string[]; // 주거 시드로 셀 저축 상품 id (installment id 또는 "housing-sub")
  extraSeed: number; // 그 밖의 주거 전용 자금
  loan: {
    rate: number; // 연 %
    years: number; // 상환 기간
    annualIncome: number;
    existingAnnualDebtPayment: number; // 기존 대출 연간 원리금
    ltv: number; // %
    dsr: number; // %
    cap: number; // 상품 한도(원), 0이면 없음
  };
  timeline: TimelineItem[];
};

export type Snapshot = {
  month: string; // YYYY-MM
  savings: number;
  investing: number;
  principal: number; // 투자 원금(원화)
};

/** 목표: 기준 자산(총자산·저축·투자)으로 진행률을 자동 계산하거나, 현재 금액을 직접 입력 */
export type GoalMetric = "total" | "savings" | "investing" | "custom";
export type Goal = {
  id: string;
  title: string;
  metric: GoalMetric;
  target: number; // 목표 금액(원)
  current: number; // metric이 custom일 때만 사용
  due: string; // 목표 월 YYYY-MM, 없으면 ""
};

/** 월 고정지출: 매달 나가는 돈 (월세·통신비·보험·구독 등) */
export type ExpenseCategory = "주거" | "통신" | "보험" | "구독" | "교통" | "대출" | "기타";
export type FixedExpense = {
  id: string;
  name: string; // 예) 월세, 넷플릭스
  category: ExpenseCategory;
  amount: number; // 월 금액(원)
  day: number; // 매월 결제일, 0이면 미정
};

export type Portfolio = {
  version: 1;
  updatedAt: string;
  profile: {
    name: string;
    monthlyIncome: number; // 세후 월 소득
    monthlyExpense: number; // 월 생활비
  };
  savings: {
    installments: Installment[];
    emergency: Emergency;
    subscription: HousingSubscription;
  };
  investing: {
    usdkrw: number; // 마지막으로 기록한 환율 (실시간 환율 실패 시 사용)
    avgBuyRate: number; // 달러 평균 매입 환율
    accounts: InvestAccount[];
    holdings: Holding[];
    priceMeta?: PriceMeta; // 마지막 시세 자동 갱신 정보
  };
  home: HomePlan;
  history: Snapshot[];
  goals?: Goal[]; // 목표 기능 이전 파일에는 없음
  expenses?: FixedExpense[]; // 월 고정지출 기능 이전 파일에는 없음
};
