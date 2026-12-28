"use client";

import { useState } from "react";
import { manwon } from "@/lib/format";

// 입력 화면 공용 부품: 글자·숫자 입력(Field)

export const uid = (p: string) => `${p}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

export type FieldProps =
  | { label: string; value: string; text: true; type?: string; autoFocus?: boolean; placeholder?: string; onChange: (v: string) => void; decimal?: never }
  | { label: string; value: number; text?: false; type?: never; autoFocus?: boolean; placeholder?: string; decimal?: boolean; onChange: (v: number) => void };

export function Field(props: FieldProps) {
  const { label } = props;
  if (props.text) {
    return (
      <label className="block">
        <span className="label">{label}</span>
        <input
          className="input mt-1"
          type={props.type ?? "text"}
          value={props.value}
          autoFocus={props.autoFocus}
          placeholder={props.placeholder}
          onChange={(e) => props.onChange(e.target.value)}
        />
      </label>
    );
  }
  return <NumberField label={label} value={props.value} decimal={props.decimal} autoFocus={props.autoFocus} placeholder={props.placeholder} onChange={props.onChange} />;
}

/** 입력칸 아래 읽기 쉬운 값: 딱 떨어지면 "50만원", 아니면 "약 90만원" (5만↔50만 같은 자릿수 실수를 바로 알아보게) */
export function amountHint(v: number) {
  if (v < 10000) return null;
  return v % 10000 === 0 ? manwon(v) : `약 ${manwon(v)}`;
}

/**
 * 숫자 입력: 천 단위 콤마 표시, 숫자만 저장.
 * 0이면 칸을 비우고 회색 예시만 (0 앞에 커서가 놓여 5만이 50만이 되는 일 방지),
 * 값이 있으면 누를 때 전체 선택 → 바로 새 값을 칠 수 있음
 */
export function NumberField({
  label,
  value,
  decimal,
  autoFocus,
  placeholder,
  onChange,
}: {
  label: string;
  value: number;
  decimal?: boolean;
  autoFocus?: boolean;
  placeholder?: string;
  onChange: (v: number) => void;
}) {
  const [focused, setFocused] = useState(false);
  const [text, setText] = useState("");
  const display = focused ? text : value === 0 ? "" : decimal ? String(value) : value.toLocaleString("ko-KR");
  const hint = decimal ? null : amountHint(value);
  return (
    <label className="block">
      <span className="label">{label}</span>
      <input
        className="input num mt-1 text-right font-medium placeholder:font-normal placeholder:text-muted/70"
        inputMode={decimal ? "decimal" : "numeric"}
        autoFocus={autoFocus}
        placeholder={placeholder ?? "0"}
        value={display}
        onFocus={(e) => {
          setFocused(true);
          setText(value === 0 ? "" : String(value));
          const el = e.currentTarget;
          requestAnimationFrame(() => el.select());
        }}
        onBlur={() => setFocused(false)}
        onChange={(e) => {
          const raw = e.target.value.replace(/[^\d.]/g, "");
          setText(raw);
          const n = decimal ? parseFloat(raw) : parseInt(raw.replace(/\./g, ""), 10);
          onChange(Number.isFinite(n) ? n : 0);
        }}
      />
      {hint && <span className="num mt-1 block text-right text-xs text-fg-2">{hint}</span>}
    </label>
  );
}
