import { koWon } from "@/lib/format";

/** 큰 금액 표시: 숫자는 크게, 단위(억·만·원)는 작게 → "89만 7,900원" */
export function BigWon({ value, className = "" }: { value: number; className?: string }) {
  const parts = koWon(value).split(/([\d,]+)/).filter(Boolean);
  return (
    <p className={`num ${className}`}>
      {parts.map((t, i) =>
        /\d/.test(t) ? (
          <span key={i} className="text-5xl font-black tracking-tight sm:text-6xl">
            {t}
          </span>
        ) : (
          <span key={i} className="mx-0.5 text-2xl font-bold">
            {t.trim()}
          </span>
        )
      )}
    </p>
  );
}
