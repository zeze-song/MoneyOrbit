"use client";

import { useRef, useState } from "react";
import { usePortfolio } from "@/lib/store";
import { currentMonth } from "@/lib/calc";
import { Card } from "@/components/ui";

/** 백업(JSON 내보내기·불러오기)과 초기화 */
export default function DataPage() {
  const { portfolio, replace, reset, demo } = usePortfolio();
  const fileRef = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState("");
  const flash = (m: string) => {
    setMsg(m);
    setTimeout(() => setMsg(""), 2500);
  };

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(portfolio, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `MoneyOrbit-${currentMonth()}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const importJson = async (file: File) => {
    try {
      replace(JSON.parse(await file.text()));
      flash("불러오기 완료");
    } catch (e) {
      flash(e instanceof Error ? e.message : "불러오기 실패");
    }
  };

  return (
    <div className="space-y-4">
      <Card title="백업">
        <p className="text-sm leading-relaxed text-fg-2">
          {demo ? "데모 모드라서 드라이브에는 저장하지 않아요. 바꾼 내용은 이 탭을 닫으면 사라져요. " : null}
          데이터는 로그인한 Google 계정의 드라이브에 <code className="rounded bg-surface-2 px-1">MoneyOrbit.json</code>으로 자동 저장돼요. 같은 계정으로 로그인하면 어느 기기에서든 같은 데이터를
          볼 수 있어요. JSON 내보내기로 따로 백업해 둘 수도 있어요.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button className="btn" onClick={exportJson}>
            JSON 내보내기
          </button>
          <button className="btn" onClick={() => fileRef.current?.click()}>
            JSON 불러오기
          </button>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files?.[0] && importJson(e.target.files[0])} />
          {msg && (
            <span className="text-sm text-fg-2" role="status">
              {msg}
            </span>
          )}
        </div>
      </Card>

      <Card title={demo ? "데모 처음으로" : "초기화"}>
        <p className="text-sm leading-relaxed text-fg-2">
          {demo ? "데모 데이터를 처음 상태로 되돌려요." : "입력한 모든 데이터와 월별 기록을 지워요. Google Drive의 파일도 빈 데이터로 바뀌고 되돌릴 수 없어요. 먼저 JSON 내보내기로 백업하세요."}
        </p>
        <button
          className="btn-danger mt-4"
          onClick={() => {
            const msg = demo ? "데모 데이터를 처음 상태로 되돌릴까요?" : "입력한 모든 데이터와 월별 기록을 지울까요? Google Drive의 파일도 빈 데이터로 바뀌어요. 되돌릴 수 없어요.";
            if (!confirm(msg)) return;
            reset().finally(() => location.reload());
          }}
        >
          {demo ? "데모 처음으로" : "전체 초기화"}
        </button>
      </Card>
    </div>
  );
}
