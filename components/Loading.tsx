// 처음 열 때 시세·환율을 받는 동안 보여주는 자리 표시 (숫자가 바뀌어 보이지 않게)

/** 숫자 자리에 들어가는 반짝이는 막대 */
export function Skeleton({ className = "" }: { className?: string }) {
  return <span className={`inline-block animate-pulse rounded-lg bg-white/[0.08] align-middle ${className}`} aria-hidden />;
}

/** "최신 시세를 불러오는 중" 안내 (스피너 + 문구) */
export function PricesLoading({ className = "" }: { className?: string }) {
  return (
    <p className={`flex items-center gap-2 text-sm text-fg-2 ${className}`} role="status">
      <svg viewBox="0 0 24 24" className="size-4 animate-spin text-accent" fill="none" aria-hidden>
        <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
        <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
      </svg>
      최신 시세를 불러오는 중이에요
    </p>
  );
}
