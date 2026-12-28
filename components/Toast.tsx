"use client";

import { useEffect, useState } from "react";

// 짧은 알림 한 줄 (+ 실행 취소). 어디서든 toast("…")로 띄우고, AppShell의 <Toaster />가 그림
type Action = { label: string; run: () => void };
type Item = { id: number; text: string; action?: Action };

let seq = 0;
const listeners = new Set<(t: Item) => void>();

export function toast(text: string, action?: Action) {
  const item = { id: ++seq, text, action };
  listeners.forEach((l) => l(item));
}

/** 지운 뒤 "실행 취소"를 붙여 알림 */
export function toastUndo(text: string, undo: () => void) {
  toast(text, { label: "실행 취소", run: undo });
}

export function Toaster() {
  const [item, setItem] = useState<Item | null>(null);
  useEffect(() => {
    const on = (t: Item) => setItem(t);
    listeners.add(on);
    return () => {
      listeners.delete(on);
    };
  }, []);
  // 실행 취소가 있으면 조금 더 오래
  useEffect(() => {
    if (!item) return;
    const t = setTimeout(() => setItem((cur) => (cur?.id === item.id ? null : cur)), item.action ? 6000 : 3000);
    return () => clearTimeout(t);
  }, [item]);

  if (!item) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-20 z-[60] flex justify-center px-4 lg:bottom-6 lg:pl-56">
      <div
        role="status"
        className="pointer-events-auto flex max-w-md items-center gap-3 rounded-xl border border-line bg-surface-solid px-4 py-3 text-sm shadow-[0_10px_40px_-10px_rgba(0,0,0,0.8)]"
      >
        <span className="min-w-0 flex-1">{item.text}</span>
        {item.action && (
          <button
            className="shrink-0 font-bold text-accent hover:brightness-125"
            onClick={() => {
              item.action!.run();
              setItem(null);
            }}
          >
            {item.action.label}
          </button>
        )}
      </div>
    </div>
  );
}

/** 방금 추가한 줄을 화면에 보이게 하고 잠깐 밝힘: const [flash, setFlash] = useFlash(); setFlash(id) */
export function useFlash(): [string | null, (id: string) => void] {
  const [id, setId] = useState<string | null>(null);
  useEffect(() => {
    if (!id) return;
    document.querySelector(`[data-row="${CSS.escape(id)}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" });
    const t = setTimeout(() => setId(null), 2200);
    return () => clearTimeout(t);
  }, [id]);
  return [id, setId];
}
