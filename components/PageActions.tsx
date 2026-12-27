"use client";

import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

export const PAGE_ACTIONS_ID = "page-actions";

/** 화면 제목 줄 오른쪽에 버튼을 놓음 (예: 목표 추가 · 지출 추가) */
export function PageActions({ children }: { children: ReactNode }) {
  const [el, setEl] = useState<HTMLElement | null>(null);
  useEffect(() => setEl(document.getElementById(PAGE_ACTIONS_ID)), []);
  return el ? createPortal(children, el) : null;
}
