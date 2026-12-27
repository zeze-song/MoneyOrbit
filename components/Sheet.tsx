"use client";

import { useEffect, type ReactNode } from "react";

/**
 * 수정 패널. 기본은 화면 가운데 팝업 (모바일은 아래에서 올라오는 시트).
 * side면 넓은 화면(lg 이상)에서는 옆에 붙은 패널로 보여줌.
 */
export function Sheet({ title, onClose, side, children }: { title: string; onClose: () => void; side?: boolean; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <>
      <button className={`fixed inset-0 z-40 bg-black/60 ${side ? "lg:hidden" : ""}`} aria-label="닫기" onClick={onClose} />
      <section
        role="dialog"
        aria-label={title}
        className={`card fixed inset-x-0 bottom-0 z-50 max-h-[85dvh] overflow-y-auto rounded-b-none bg-surface-solid p-5 sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:w-[28rem] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl ${
          side ? "lg:sticky lg:top-20 lg:z-auto lg:w-auto lg:translate-x-0 lg:translate-y-0 lg:max-h-none" : ""
        }`}
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-lg font-bold">{title}</h2>
          <button className="rounded-md p-1 text-fg-2 hover:bg-white/[0.06] hover:text-fg" onClick={onClose} aria-label="닫기">
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden>
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>
        {children}
      </section>
    </>
  );
}

/** 바꾸면 바로 저장된다는 안내 */
export function AutoSaveNote() {
  return (
    <p className="flex items-center gap-1.5 text-sm text-fg-2">
      <svg viewBox="0 0 24 24" className="size-4 text-accent" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M5 12.5l4.5 4.5L19 7" />
      </svg>
      바꾸면 자동으로 저장돼요
    </p>
  );
}
