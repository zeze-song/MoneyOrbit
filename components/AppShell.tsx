"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { PortfolioProvider, usePortfolio } from "@/lib/store";
import type { SessionUser } from "@/lib/session";
import { SyncBanner, SyncMenu } from "./SyncStatus";
import { Dropdown } from "./Dropdown";
import { buildAlerts, goalCount, type AlertItem } from "@/lib/calc";
import { PAGE_ACTIONS_ID } from "./PageActions";
import { Toaster } from "./Toast";
import { SpaceBackdrop } from "./SpaceBackdrop";
import { IconBell, IconCalendar, IconChart, IconDashboard, IconDots, IconDownload, IconEdit, IconHouse, IconLogout, IconPiggy, IconTarget } from "./icons";

type NavGroup = "자산" | "입력·기록" | "계정";
type NavItem = { href: string; label: string; icon: React.ReactNode; group: NavGroup };

export const NAV: NavItem[] = [
  { href: "/", label: "대시보드", icon: <IconDashboard />, group: "자산" },
  { href: "/savings", label: "저축", icon: <IconPiggy />, group: "자산" },
  { href: "/investing", label: "투자", icon: <IconChart />, group: "자산" },
  { href: "/home", label: "내 집 마련", icon: <IconHouse />, group: "자산" },
  { href: "/goals", label: "목표", icon: <IconTarget />, group: "자산" },
  { href: "/record", label: "내 정보 입력", icon: <IconEdit />, group: "입력·기록" },
  { href: "/history", label: "월별 기록", icon: <IconCalendar />, group: "입력·기록" },
  { href: "/data", label: "데이터 관리", icon: <IconDownload />, group: "입력·기록" },
  { href: "/logout", label: "로그아웃", icon: <IconLogout />, group: "계정" },
];

// 모바일 하단 탭: 자주 쓰는 화면 + 나머지는 "더보기"(사이드바)
const TABS = [
  { href: "/", label: "홈", icon: <IconDashboard className="size-5" /> },
  { href: "/savings", label: "저축", icon: <IconPiggy className="size-5" /> },
  { href: "/investing", label: "투자", icon: <IconChart className="size-5" /> },
  { href: "/goals", label: "목표", icon: <IconTarget className="size-5" /> },
];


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
  const { portfolio } = usePortfolio();
  const goals = goalCount(portfolio);
  // 화면 제목: 대시보드·목표는 문장으로
  const pageTitle =
    pathname === "/"
      ? `${new Date().getMonth() + 1}월, 내 돈은 어디쯤 왔을까요?`
      : pathname === "/goals"
        ? goals
          ? `${goals}개의 목표로 가는 중이에요`
          : "내 목표"
        : current.label;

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
            <span className="font-display text-[15px] font-extrabold tracking-[0.04em]">
              머니<span className="text-gradient">궤도</span>
            </span>
          </Link>
          <nav className="mt-2 space-y-5 px-3 pb-6" aria-label="주 메뉴">
            {(["자산", "입력·기록", "계정"] as const).map((g) => (
              <div key={g}>
                <p className="px-2 pb-1.5 text-xs font-bold tracking-wide text-violet/90">{g}</p>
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
          <TopBar />

          <main className="flex-1 px-4 pb-28 pt-5 sm:px-6 lg:pb-14">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
              <h1 className="font-display text-gradient text-xl font-bold sm:text-2xl" suppressHydrationWarning>
                {pageTitle}
              </h1>
              {/* 화면별 버튼 자리 (PageActions) */}
              <div id={PAGE_ACTIONS_ID} className="flex items-center gap-2" />
            </div>
            <SyncBanner />
            {hydrated ? children : <div className="h-[70vh] animate-pulse rounded-xl bg-white/[0.04]" />}
          </main>
          <Toaster />
        </div>

        <nav
          className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-[#05061a]/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden"
          aria-label="하단 메뉴"
        >
          {TABS.map((t) => {
            const active = t.href === pathname;
            return (
              <Link
                key={t.href}
                href={t.href}
                aria-current={active ? "page" : undefined}
                className={`flex flex-col items-center gap-0.5 py-2 text-xs font-medium ${active ? "text-accent" : "text-fg-2"}`}
              >
                {t.icon}
                {t.label}
              </Link>
            );
          })}
          <button
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            className={`flex flex-col items-center gap-0.5 py-2 text-xs font-medium ${open || !TABS.some((t) => t.href === pathname) ? "text-accent" : "text-fg-2"}`}
          >
            <IconDots />
            더보기
          </button>
        </nav>
      </div>
    </>
  );
}

function TopBar() {
  const { portfolio, hydrated } = usePortfolio();
  const alerts = useMemo(() => (hydrated ? buildAlerts(portfolio) : []), [portfolio, hydrated]);
  // 숫자는 30일 안에 챙길 급한 일만
  const urgent = alerts.filter((a) => a.urgent);
  const later = alerts.filter((a) => !a.urgent);

  return (
    <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-line bg-[#05061a]/60 px-4 backdrop-blur-xl sm:px-6">
      {/* 모바일 메뉴는 하단 탭으로 */}
      <div className="ml-auto flex shrink-0 items-center gap-2">
        <Dropdown
          button={(toggle) => (
            <button onClick={toggle} className="relative rounded-md p-1.5 text-fg-2 hover:bg-white/[0.06] hover:text-fg" aria-label={urgent.length ? `급한 알림 ${urgent.length}개` : "알림"}>
              <IconBell />
              {urgent.length > 0 && (
                <span className="absolute -right-0.5 -top-0.5 grid min-w-4 place-items-center rounded-full bg-danger px-1 text-[10px] font-bold leading-4 text-[#1a0d00]">
                  {urgent.length}
                </span>
              )}
            </button>
          )}
        >
          <div className="w-80">
            <p className="border-b border-line px-4 py-3 text-sm font-bold">
              알림 <span className="font-normal text-fg-2">· 30일 안에 챙길 일 {urgent.length}건</span>
            </p>
            <div className="max-h-96 overflow-y-auto py-1">
              {alerts.length === 0 && <p className="px-4 py-6 text-center text-sm text-muted">새 알림이 없어요</p>}
              {urgent.length > 0 && <AlertList title="곧 챙길 일" items={urgent} />}
              {later.length > 0 && <AlertList title="나중에 챙길 일" items={later} muted />}
            </div>
          </div>
        </Dropdown>
        <SyncMenu />
      </div>
    </header>
  );
}

function AlertList({ title, items, muted }: { title: string; items: AlertItem[]; muted?: boolean }) {
  return (
    <section>
      <p className="px-4 pb-1 pt-2.5 text-xs font-bold text-fg-2">{title}</p>
      <ul>
        {items.map((a) => (
          <li key={a.id}>
            <Link href={a.href} className={`flex items-center gap-3 px-4 py-2.5 text-sm hover:bg-white/[0.05] ${muted ? "text-fg-2" : ""}`}>
              <LevelDot level={a.level} />
              <span className="min-w-0 flex-1 truncate">{a.title}</span>
              <span className="num shrink-0 text-xs text-fg-2">{a.remain}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function LevelDot({ level }: { level: "높음" | "보통" | "낮음" }) {
  const c = level === "높음" ? "var(--danger)" : level === "보통" ? "var(--neon-amber)" : "var(--muted)";
  return <span className="size-2 shrink-0 rounded-full" style={{ background: c }} aria-label={`중요도 ${level}`} />;
}
