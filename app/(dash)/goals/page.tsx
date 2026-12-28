"use client";

import { useState } from "react";
import Link from "next/link";
import { usePortfolio } from "@/lib/store";
import { GOAL_METRIC_LABEL, MAX_GOALS, goalCount, goalTrack, homeTrack } from "@/lib/calc";
import { Field, uid } from "@/components/fields";
import { GoalCard } from "@/components/Orbit";
import { PageActions } from "@/components/PageActions";
import { toast, toastUndo, useFlash } from "@/components/Toast";
import { PricesLoading, Skeleton } from "@/components/Loading";
import { AutoSaveNote, Sheet } from "@/components/Sheet";
import type { Goal, GoalMetric } from "@/lib/types";

const GOAL_METRICS: GoalMetric[] = ["total", "savings", "investing", "custom"];
const BASIS: Record<GoalMetric, string> = { total: "총자산 기준", savings: "저축 기준", investing: "투자 평가액 기준", custom: "직접 입력한 금액 기준" };

/** 목표마다 궤도 카드 한 장. 내 집 마련 계획이 있으면 함께 보여줌 (계획은 내 집 마련 화면에서) */
export default function GoalsPage() {
  const { portfolio: p, update, fx, settled } = usePortfolio();
  const goals = p.goals ?? [];
  const [editing, setEditing] = useState<string | null>(null);
  const setGoals = (fn: (g: Goal[]) => Goal[]) => update((q) => ({ ...q, goals: fn(q.goals ?? []) }));
  const edit = (id: string, patch: Partial<Goal>) => setGoals((gs) => gs.map((g) => (g.id === id ? { ...g, ...patch } : g)));
  const used = goalCount(p); // 내 집 마련도 목표 1개로 셈
  const full = used >= MAX_GOALS;
  // 꽉 찼을 때 누르면 왜 안 되는지 알려줌
  const [notice, setNotice] = useState(false);
  const add = () => {
    if (full) {
      setNotice(true);
      return;
    }
    setEditing(null);
    setAdding({ id: uid("goal"), title: "", metric: "total", target: 0, current: 0, due: "" });
  };
  // 추가는 따로 적어 두었다가, 이름과 목표 금액을 넣고 "추가"를 눌러야 목록에 들어감 (빈 목표가 남지 않게)
  const [adding, setAdding] = useState<Goal | null>(null);
  const [flash, setFlash] = useFlash();
  const canAdd = !!adding && adding.title.trim() !== "" && adding.target > 0;
  const commitAdd = () => {
    if (!adding || !canAdd) return;
    const g = { ...adding, title: adding.title.trim() };
    setGoals((gs) => [...gs, g]);
    setAdding(null);
    setFlash(g.id);
    toast(`'${g.title}' 목표를 추가했어요`);
  };
  const home = homeTrack(p);
  const current = goals.find((g) => g.id === editing);

  const editBtn = (onClick: () => void) => (
    <button
      className="shrink-0 text-sm font-bold text-accent hover:brightness-125"
      onClick={() => {
        setAdding(null);
        onClick();
      }}
    >
      수정
    </button>
  );

  return (
    <>
      <PageActions>
        <span className={`num text-xs ${full ? "font-bold text-neon-amber" : "text-fg-2"}`}>
          {used} / {MAX_GOALS}개
        </span>
        <button className={`btn-primary px-4 py-2 ${full ? "opacity-50" : ""}`} onClick={add} aria-describedby={full ? "goal-limit" : undefined}>
          목표 추가
        </button>
      </PageActions>

      {notice && full && (
        <div id="goal-limit" role="status" className="mb-4 flex items-start gap-3 rounded-lg border border-neon-amber/40 bg-neon-amber/10 px-4 py-3 text-sm">
          <div className="flex-1">
            <p className="font-bold text-neon-amber">목표는 {MAX_GOALS}개까지예요</p>
            <p className="mt-0.5 text-fg-2">내 집 마련도 목표 1개로 세요. 쓰지 않는 목표를 지우면 새로 추가할 수 있어요.</p>
          </div>
          <button className="text-fg-2 hover:text-fg" onClick={() => setNotice(false)} aria-label="안내 닫기">
            ✕
          </button>
        </div>
      )}

      {used > MAX_GOALS && (
        <p className="mb-4 rounded-lg border border-neon-amber/40 bg-neon-amber/10 px-3 py-2 text-sm text-neon-amber">
          목표가 {used}개 있어요. 내 집 마련을 포함해 {MAX_GOALS}개까지라 필요 없는 목표를 지워 주세요.
        </p>
      )}

      {/* 시세·환율을 받는 동안은 숫자 대신 뼈대 (금액이 바뀌어 보이지 않게) */}
      {!settled ? (
        <div className="grid gap-4 md:grid-cols-2" aria-busy="true">
          {Array.from({ length: Math.max(1, Math.min(used, MAX_GOALS)) }, (_, i) => (
            <section key={i} className="card card-pad">
              <Skeleton className="h-7 w-40" />
              <Skeleton className="mt-2 h-4 w-24" />
              <Skeleton className="mt-6 h-32 w-full" />
              <Skeleton className="mt-6 h-5 w-3/4" />
              {i === 0 && <PricesLoading className="mt-4" />}
            </section>
          ))}
        </div>
      ) : goals.length === 0 && !home ? (
        <section className="card px-6 py-12 text-center">
          <p className="text-lg font-bold">아직 목표가 없어요</p>
          <p className="mt-1 text-sm text-fg-2">&ldquo;2028년까지 총자산 1억&rdquo;처럼 목표를 정하면 지금 속도로 언제 도착하는지 알려 드려요.</p>
          <button className="btn-primary mt-5" onClick={add}>
            첫 목표 만들기
          </button>
        </section>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {goals.slice(0, 1).map((g) => (
            <div key={g.id} data-row={g.id} className={`rounded-2xl transition-shadow duration-700 ${g.id === flash ? "ring-2 ring-accent/70" : ""}`}>
              <GoalCard title={g.title || "이름 없는 목표"} basis={BASIS[g.metric]} kind={g.metric} t={goalTrack(g, p, fx.rate)} action={editBtn(() => setEditing(g.id))} />
            </div>
          ))}
          {home && (
            <GoalCard
              title="내 집 마련"
              basis="대출을 뺀 내 돈 기준"
              kind="home"
              t={home}
              action={
                <Link href="/home" className="shrink-0 text-sm font-bold text-accent hover:brightness-125">
                  계획 보기 →
                </Link>
              }
            />
          )}
          {goals.slice(1).map((g) => (
            <div key={g.id} data-row={g.id} className={`rounded-2xl transition-shadow duration-700 ${g.id === flash ? "ring-2 ring-accent/70" : ""}`}>
              <GoalCard title={g.title || "이름 없는 목표"} basis={BASIS[g.metric]} kind={g.metric} t={goalTrack(g, p, fx.rate)} action={editBtn(() => setEditing(g.id))} />
            </div>
          ))}
        </div>
      )}

      {adding && (
        <Sheet title="목표 추가" onClose={() => setAdding(null)}>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              commitAdd();
            }}
          >
            <GoalFields value={adding} onChange={(patch) => setAdding((a) => a && { ...a, ...patch })} autoFocus />
            <p className="text-sm text-fg-2">이름과 목표 금액을 넣으면 추가할 수 있어요.</p>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button type="button" className="btn" onClick={() => setAdding(null)}>
                취소
              </button>
              <button type="submit" className="btn-primary disabled:opacity-40" disabled={!canAdd}>
                추가
              </button>
            </div>
          </form>
        </Sheet>
      )}

      {current && (
        <Sheet title="목표 수정" onClose={() => setEditing(null)}>
          <div className="space-y-4">
            <GoalFields value={current} onChange={(patch) => edit(current.id, patch)} />
            <AutoSaveNote />
            <div className="flex items-center justify-between gap-3 pt-1">
              <button
                className="btn-danger"
                onClick={() => {
                  const g = current;
                  const idx = goals.findIndex((x) => x.id === g.id);
                  setGoals((gs) => gs.filter((x) => x.id !== g.id));
                  setEditing(null);
                  toastUndo(`'${g.title || "이름 없는 목표"}' 목표를 삭제했어요`, () =>
                    setGoals((gs) => (gs.some((x) => x.id === g.id) ? gs : [...gs.slice(0, idx), g, ...gs.slice(idx)]))
                  );
                }}
              >
                삭제
              </button>
              <button className="btn" onClick={() => setEditing(null)}>
                완료
              </button>
            </div>
          </div>
        </Sheet>
      )}
    </>
  );
}

/** 목표 입력 칸: 이름 · 기준 · 목표 금액 · 목표 월 (· 직접 입력이면 지금 모은 금액) */
function GoalFields({ value: v, onChange, autoFocus }: { value: Goal; onChange: (patch: Partial<Goal>) => void; autoFocus?: boolean }) {
  return (
    <>
      <Field label="목표 이름" value={v.title} text autoFocus={autoFocus} placeholder="예: 총자산 1억, 여행 자금" onChange={(x) => onChange({ title: x })} />
      <label className="block">
        <span className="label">기준</span>
        <select className="input mt-1" value={v.metric} onChange={(e) => onChange({ metric: e.target.value as GoalMetric })}>
          {GOAL_METRICS.map((m) => (
            <option key={m} value={m}>
              {m === "custom" ? "직접 입력" : `${GOAL_METRIC_LABEL[m]} (자동)`}
            </option>
          ))}
        </select>
      </label>
      <div className="grid grid-cols-2 gap-3">
        <Field label="목표 금액 (원)" value={v.target} placeholder="예: 100,000,000" onChange={(x) => onChange({ target: x })} />
        <Field label="목표 월" value={v.due} text type="month" onChange={(x) => onChange({ due: x })} />
      </div>
      {v.metric === "custom" && <Field label="지금 모은 금액 (원)" value={v.current} placeholder="예: 1,000,000" onChange={(x) => onChange({ current: x })} />}
    </>
  );
}
