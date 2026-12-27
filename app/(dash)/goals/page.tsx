"use client";

import { usePortfolio } from "@/lib/store";
import { GOAL_METRIC_LABEL, MAX_GOALS, goalProgress } from "@/lib/calc";
import { manwon } from "@/lib/format";
import { Card, Progress } from "@/components/ui";
import { Field, uid } from "@/components/fields";
import type { Goal, GoalMetric } from "@/lib/types";

const GOAL_METRICS: GoalMetric[] = ["total", "savings", "investing", "custom"];

/** 목표 추가·수정·삭제: 저장 버튼 없이 바로 반영 (대시보드에 진행률 표시) */
export default function GoalsPage() {
  const { portfolio, update, fx } = usePortfolio();
  const goals = portfolio.goals ?? [];
  const setGoals = (fn: (g: Goal[]) => Goal[]) => update((p) => ({ ...p, goals: fn(p.goals ?? []) }));
  const edit = (id: string, patch: Partial<Goal>) => setGoals((gs) => gs.map((g) => (g.id === id ? { ...g, ...patch } : g)));
  const full = goals.length >= MAX_GOALS;
  const add = () => setGoals((gs) => (gs.length >= MAX_GOALS ? gs : [...gs, { id: uid("goal"), title: "", metric: "total", target: 0, current: 0, due: "" }]));

  return (
    <Card
      title="내 목표"
      action={
        <div className="flex items-center gap-3">
          <span className="text-xs text-fg-2">
            {goals.length} / {MAX_GOALS}개
          </span>
          <button className="btn-primary px-3 py-2 text-xs" onClick={add} disabled={full} title={full ? `목표는 ${MAX_GOALS}개까지 만들 수 있어요` : undefined}>
            + 목표 추가
          </button>
        </div>
      }
    >
      <p className="-mt-2 mb-4 text-sm text-fg-2">
        목표는 {MAX_GOALS}개까지 둘 수 있어요. 총자산·저축·투자 기준을 고르면 진행률이 자동으로 계산돼요. 바꾸면 바로 저장되고, 첫 번째 목표가 대시보드에 크게 표시돼요.
      </p>

      {goals.length > MAX_GOALS && (
        <p className="mb-4 rounded-lg border border-neon-amber/40 bg-neon-amber/10 px-3 py-2 text-sm text-neon-amber">
          목표가 {goals.length}개 있어요. 대시보드에는 위의 {MAX_GOALS}개만 보여요. 필요 없는 목표를 지워 {MAX_GOALS}개로 맞춰 주세요.
        </p>
      )}

      {goals.length === 0 ? (
        <p className="rounded-lg border border-dashed border-line px-3 py-8 text-center text-sm text-fg-2">
          아직 목표가 없어요. 예: &ldquo;2028년까지 총자산 1억&rdquo;
        </p>
      ) : (
        <ul className="space-y-3">
          {goals.map((g) => {
            const s = goalProgress(g, portfolio, fx.rate);
            const remain = Math.max(0, g.target - s.current);
            return (
              <li key={g.id} className="rounded-xl border border-line p-3 sm:p-4">
                <div className="mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <p className="font-bold">{g.title || "이름 없는 목표"}</p>
                  <p className="text-sm text-fg-2">
                    {s.done ? "달성했어요 🎉" : `${manwon(remain)} 남았어요`}
                    {g.due && !s.done && s.remainMonths !== null && (s.remainMonths < 0 ? " · 기한 지남" : ` · ${s.remainMonths}개월 남음`)}
                  </p>
                </div>
                <div className="mb-4 flex items-center gap-3">
                  <Progress value={s.ratio} color="var(--accent)" height={8} label={`${g.title || "목표"} 진행률`} />
                  <span className="num shrink-0 text-sm">
                    {manwon(s.current)} / {manwon(g.target)} · <b>{Math.round(Math.min(1, s.ratio) * 100)}%</b>
                  </span>
                </div>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <Field label="목표 이름" value={g.title} text onChange={(v) => edit(g.id, { title: v })} />
                  <label className="block">
                    <span className="label">기준</span>
                    <select className="input mt-1" value={g.metric} onChange={(e) => edit(g.id, { metric: e.target.value as GoalMetric })}>
                      {GOAL_METRICS.map((m) => (
                        <option key={m} value={m}>
                          {m === "custom" ? "직접 입력" : `${GOAL_METRIC_LABEL[m]} (자동)`}
                        </option>
                      ))}
                    </select>
                  </label>
                  <Field label="목표 금액" value={g.target} onChange={(v) => edit(g.id, { target: v })} />
                  {g.metric === "custom" && <Field label="현재 금액" value={g.current} onChange={(v) => edit(g.id, { current: v })} />}
                  <Field label="목표 월 (선택)" value={g.due} text type="month" onChange={(v) => edit(g.id, { due: v })} />
                </div>
                <div className="mt-3 text-right">
                  <button
                    className="text-xs text-fg-2 hover:text-danger"
                    onClick={() => confirm(`'${g.title || "이름 없는 목표"}' 목표를 삭제할까요?`) && setGoals((gs) => gs.filter((x) => x.id !== g.id))}
                  >
                    목표 삭제
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
