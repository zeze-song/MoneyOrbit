"use client";

import { useState } from "react";

// 입력 화면 공용 부품: 카드 안 묶음(Row), 글자·숫자 입력(Field)

export const uid = (p: string) => `${p}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

export function Row({ title, onRemove, children }: { title?: string; onRemove?: () => void; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-line p-3">
      {(title || onRemove) && (
        <div className="mb-2 flex items-center justify-between">
          {title && <p className="min-w-0 truncate text-sm font-semibold">{title}</p>}
          {onRemove && (
            <button
              className="ml-auto text-xs text-fg-2 hover:text-danger"
              onClick={() => confirm("삭제할까요? (저장해야 반영돼요)") && onRemove()}
            >
              삭제
            </button>
          )}
        </div>
      )}
      {children}
    </div>
  );
}

export type FieldProps =
  | { label: string; value: string; text: true; type?: string; onChange: (v: string) => void; decimal?: never }
  | { label: string; value: number; text?: false; type?: never; decimal?: boolean; onChange: (v: number) => void };

export function Field(props: FieldProps) {
  const { label } = props;
  if (props.text) {
    return (
      <label className="block">
        <span className="label">{label}</span>
        <input className="input mt-1" type={props.type ?? "text"} value={props.value} onChange={(e) => props.onChange(e.target.value)} />
      </label>
    );
  }
  return <NumberField label={label} value={props.value} decimal={props.decimal} onChange={props.onChange} />;
}

/** 금액 입력: 천 단위 콤마 표시, 숫자만 저장 */
export function NumberField({ label, value, decimal, onChange }: { label: string; value: number; decimal?: boolean; onChange: (v: number) => void }) {
  const [focused, setFocused] = useState(false);
  const [text, setText] = useState("");
  const display = focused ? text : decimal ? String(value) : value.toLocaleString("ko-KR");
  return (
    <label className="block">
      <span className="label">{label}</span>
      <input
        className="input num mt-1 text-right font-medium"
        inputMode={decimal ? "decimal" : "numeric"}
        value={display}
        onFocus={() => {
          setFocused(true);
          setText(String(value));
        }}
        onBlur={() => setFocused(false)}
        onChange={(e) => {
          const raw = e.target.value.replace(/[^\d.]/g, "");
          setText(raw);
          const n = decimal ? parseFloat(raw) : parseInt(raw.replace(/\./g, ""), 10);
          onChange(Number.isFinite(n) ? n : 0);
        }}
      />
    </label>
  );
}
