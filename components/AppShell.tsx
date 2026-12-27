"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { PortfolioProvider, usePortfolio } from "@/lib/store";
import type { SessionUser } from "@/lib/session";
import { SyncBanner, SyncMenu } from "./SyncStatus";
import { GoalStrip } from "./GoalStrip";
import { Dropdown } from "./Dropdown";
import { buildAlerts } from "@/lib/calc";
import { SpaceBackdrop } from "./SpaceBackdrop";
import { IconBell, IconChart, IconChevron, IconDashboard, IconDownload, IconEdit, IconHouse, IconLogout, IconMenu, IconPiggy } from "./icons";

type NavItem = { href: string; label: string; icon: React.ReactNode; group: "MAIN" | "DATA" | "MY PAGE" };

export const NAV: NavItem[] = [
  { href: "/", label: "대시보드", icon: <IconDashboard />, group: "MAIN" },
  { href: "/savings", label: "저축", icon: <IconPiggy />, group: "MAIN" },
  { href: "/investing", label: "투자", icon: <IconChart />, group: "MAIN" },
  { href: "/home", label: "내 집 마련", icon: <IconHouse />, group: "MAIN" },
  { href: "/record", label: "월간 기록", icon: <IconEdit />, group: "DATA" },
  { href: "/record?tab=data", label: "데이터 관리", icon: <IconDownload />, group: "DATA" },
  { href: "/logout", label: "로그아웃", icon: <IconLogout />, group: "MY PAGE" },
];

const GROUP_OF: Record<string, string> = { "/": "MAIN", "/savings": "MAIN", "/investing": "MAIN", "/home": "MAIN", "/record": "DATA" };

export default function AppShell({ user, demo = false, children }: { user: SessionUser; demo?: boolean; children: React.ReactNode }) {
  return (
    <PortfolioProvider user={user} demo={demo}>
      <Shell>{children}</Shell>
    </PortfolioProvider>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { hydrated } = usePortfolio();
  const [open, setOpen] = useState(false); // 모바일 드로어

  useEffect(() => setOpen(false), [pathname]);

  const current = NAV.find((n) => n.href === pathname) ?? NAV[0];

  return (
    <>
      <SpaceBackdrop />
      <div className="relative z-[1] flex min-h-dvh">
        {/* 사이드바 */}
        <aside
          className={`fixed inset-y-0 left-0 z-40 w-56 border-r border-line bg-sidebar backdrop-blur-xl transition-transform duration-200 lg:translate-x-0 ${
            open ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          <Link href="/" className="flex h-14 items-center gap-2.5 px-5">
            <span className="relative grid size-7 place-items-center" aria-hidden>
              <span className="size-4 rounded-full bg-[radial-gradient(circle_at_35%_30%,#c4b5fd,#6d5dfc_55%,#1e1b4b)] shadow-[0_0_12px_rgba(124,92,255,0.8)]" />
              <span className="absolute h-2 w-7 -rotate-[20deg] rounded-[50%] border border-accent/70" />
            </span>
            <span className="font-brand text-[13px] font-extrabold tracking-[0.12em]">
              LIFE <span className="text-gradient">PORTFOLIO</span>
            </span>
          </Link>
          <nav className="mt-2 space-y-5 px-3 pb-6" aria-label="주 메뉴">
            {(["MAIN", "DATA", "MY PAGE"] as const).map((g) => (
              <div key={g}>
                <p className="font-display px-2 pb-1.5 text-[10.5px] font-bold tracking-[0.2em] text-violet/90">{g}</p>
                <ul className="space-y-0.5">
                  {NAV.filter((n) => n.group === g).map((n) => {
                    const active = n.href === pathname;
                    const Comp = n.href === "/logout" ? "a" : Link;
                    return (
                      <li key={n.href}>
                        <Comp
                          href={n.href}
                          aria-current={active ? "page" : undefined}
                          className={`flex items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] font-medium transition ${
                            active
                              ? "bg-gradient-to-r from-accent/25 via-violet/15 to-transparent text-fg shadow-[inset_2px_0_0_var(--accent)] [&_svg]:text-accent"
                              : "text-fg-2 hover:bg-white/[0.05] hover:text-fg"
                          }`}
                        >
                          {n.icon}
                          {n.label}
                        </Comp>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </nav>
        </aside>
        {open && <button className="fixed inset-0 z-30 bg-black/50 lg:hidden" aria-label="메뉴 닫기" onClick={() => setOpen(false)} />}

        <div className="flex min-w-0 flex-1 flex-col lg:pl-56">
          <TopBar onMenu={() => setOpen((o) => !o)} />

          <main className="flex-1 px-4 pb-14 pt-5 sm:px-6">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
              <h1 className="font-display text-gradient text-2xl font-bold">{current.label}</h1>
              <p className="flex items-center gap-1 text-xs font-medium text-fg-2">
                {GROUP_OF[pathname] ?? "MAIN"} <IconChevron className="size-3 text-muted" /> <span className="text-fg">{current.label}</span>
              </p>
            </div>
            <SyncBanner />
            {hydrated ? children : <div className="h-[70vh] animate-pulse rounded-xl bg-white/[0.04]" />}
          </main>
        </div>
      </div>
    </>
  );
}

function TopBar({ onMenu }: { onMenu: () => void }) {
  const { portfolio, hydrated } = usePortfolio();
  const alerts = useMemo(() => (hydrated ? buildAlerts(portfolio) : []), [portfolio, hydrated]);
  const high = alerts.filter((a) => a.level === "높음").length;

  return (
    <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-line bg-[#05061a]/60 px-4 backdrop-blur-xl sm:px-6">
      {/* 데스크톱은 사이드바가 항상 보이므로 메뉴 버튼은 모바일에서만 */}
      <button onClick={onMenu} className="shrink-0 rounded-md p-1.5 text-fg-2 hover:bg-white/[0.06] hover:text-fg lg:hidden" aria-label="메뉴 열기">
        <IconMenu />
      </button>
      <GoalStrip />
      <div className="ml-auto flex shrink-0 items-center gap-2">
        <Dropdown
          button={(toggle) => (
            <button onClick={toggle} className="relative rounded-md p-1.5 text-fg-2 hover:bg-white/[0.06] hover:text-fg" aria-label={`알림 ${alerts.length}개`}>
              <IconBell />
              {alerts.length > 0 && (
                <span className="absolute -right-0.5 -top-0.5 grid min-w-4 place-items-center rounded-full bg-neon-pink px-1 text-[10px] font-bold leading-4 text-white">
                  {alerts.length}
                </span>
              )}
            </button>
          )}
        >
          <div className="w-80">
            <p className="border-b border-line px-4 py-3 text-sm font-bold">
              알림 <span className="text-muted">· 중요 {high}건</span>
            </p>
            <ul className="max-h-80 overflow-y-auto py-1">
              {alerts.map((a) => (
                <li key={a.id}>
                  <Link href={a.href} className="flex items-center gap-3 px-4 py-2.5 text-sm hover:bg-white/[0.05]">
                    <LevelDot level={a.level} />
                    <span className="min-w-0 flex-1 truncate">{a.title}</span>
                    <span className="num shrink-0 text-xs text-fg-2">{a.remain}</span>
                  </Link>
                </li>
              ))}
              {alerts.length === 0 && <li className="px-4 py-6 text-center text-sm text-muted">새 알림이 없어요</li>}
            </ul>
          </div>
        </Dropdown>
        <SyncMenu />
      </div>
    </header>
  );
}

export function LevelDot({ level }: { level: "높음" | "보통" | "낮음" }) {
  const c = level === "높음" ? "var(--neon-pink)" : level === "보통" ? "var(--neon-amber)" : "var(--neon-cyan)";
  return <span className="size-2 shrink-0 rounded-full" style={{ background: c, boxShadow: `0 0 8px ${c}` }} aria-label={`중요도 ${level}`} />;
}
