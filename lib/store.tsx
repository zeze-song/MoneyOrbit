"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import seed from "@/data/portfolio.json";
import { accrueAutoPay, currentSnapshot } from "./calc";
import { applyQuotes, fetchQuotes, needsRefresh } from "./quotes";
import type { SessionUser } from "./session";
import { demoPortfolio } from "./demo";
import type { Portfolio } from "./types";

// 데이터의 원본은 사용자의 Google Drive(MoneyOrbit.json).
// localStorage는 계정별 캐시: 화면을 빨리 띄우고, 오프라인일 때 바뀐 내용을 잠시 보관함.
const cacheKey = (sub: string) => `life-portfolio.v3:${sub}`;
// 드라이브 도입 전 저장분 — 첫 로그인 때 드라이브로 옮긴 뒤 삭제
const LEGACY_LOCAL = "life-portfolio.v2";
// 샘플 데이터가 들어 있던 더 이전 저장분 — 불러오지 않고 삭제
const LEGACY_KEYS = ["life-portfolio.v1"];
export const SEED = seed as Portfolio;
// 데모 둘러보기에서 바꾼 내용은 이 탭에만 (탭을 닫으면 사라짐)
// 데모 데이터 구성이 바뀌면 버전을 올려서, 예전 데모를 보던 탭도 새 데모 데이터로 시작
const DEMO_KEY = "life-portfolio.demo.v3";
const OLD_DEMO_KEYS = ["life-portfolio.demo", "life-portfolio.demo.v2"];

const SAVE_DELAY = 1500;
const RETRY_EVERY = 30_000;

type Fx = { rate: number; live: boolean; updatedAt: string | null };

export type SyncStatus = "loading" | "saved" | "pending" | "saving" | "offline" | "error" | "conflict" | "reauth" | "demo";
export type SyncInfo = { status: SyncStatus; lastSyncedAt: string | null; fileId: string | null; message: string | null };
export type Conflict = { remote: Portfolio; remoteTime: string; fileId: string };

type Cache = { data: Portfolio; syncedTime: string | null; fileId: string | null; dirty: boolean };
type DriveFile = { id: string; modifiedTime: string };

type Store = {
  user: SessionUser;
  demo: boolean;
  portfolio: Portfolio;
  hydrated: boolean;
  fx: Fx;
  update: (fn: (p: Portfolio) => Portfolio) => void;
  replace: (p: Portfolio) => void;
  reset: () => Promise<void>;
  saveSnapshot: (month: string) => void;
  quoteStatus: { loading: boolean; error: string | null };
  /** 처음 열 때 환율·시세까지 받아 숫자가 자리 잡았는지 (한 번 true면 계속 true) */
  settled: boolean;
  refreshQuotes: (force?: boolean) => Promise<void>;
  sync: SyncInfo;
  conflict: Conflict | null;
  resolveConflict: (keep: "remote" | "local") => void;
  syncNow: () => void;
};

const Ctx = createContext<Store | null>(null);

/** 계좌 기능 이전 데이터 → 모든 종목을 "일반" 계좌로 옮겨 호환 */
export function normalize(p: Portfolio): Portfolio {
  const accounts = Array.isArray(p.investing.accounts) ? p.investing.accounts : [];
  const fallback = { id: "acc-general", type: "일반" as const, name: "일반 위탁계좌", broker: "", cash: 0, cashRate: 0, yearContribution: 0 };
  // 계좌가 없는 종목이 있을 때만 "일반" 계좌를 만들어 옮김 (빈 데이터에는 아무것도 추가하지 않음)
  const needsFallback = p.investing.holdings.some((h) => !accounts.some((a) => a.id === h.accountId));
  const fixedAccounts = needsFallback && !accounts.some((a) => a.id === fallback.id) ? [...accounts, fallback] : accounts;
  return {
    ...p,
    goals: Array.isArray(p.goals) ? p.goals : [],
    expenses: Array.isArray(p.expenses) ? p.expenses : [],
    investing: {
      ...p.investing,
      accounts: fixedAccounts,
      holdings: p.investing.holdings.map((h) => (fixedAccounts.some((a) => a.id === h.accountId) ? h : { ...h, accountId: fallback.id })),
    },
  };
}

export function isPortfolio(x: unknown): x is Portfolio {
  const p = x as Portfolio;
  return !!p && p.version === 1 && !!p.savings && !!p.investing && !!p.home && Array.isArray(p.history);
}

const same = (a: Portfolio, b: Portfolio) => JSON.stringify(a) === JSON.stringify(b);

function readJson(key: string): unknown {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null; // 손상된 데이터는 무시
  }
}

export function PortfolioProvider({ user, demo = false, children }: { user: SessionUser; demo?: boolean; children: React.ReactNode }) {
  const [portfolio, setPortfolio] = useState<Portfolio>(SEED);
  const [hydrated, setHydrated] = useState(false);
  const [initTried, setInitTried] = useState(false); // 드라이브와 처음 맞춰 봤는지 (성공·실패 무관)
  const [liveFx, setLiveFx] = useState<{ rate: number; updatedAt: string } | null>(null);
  const [sync, setSync] = useState<SyncInfo>({ status: "loading", lastSyncedAt: null, fileId: null, message: null });
  const [conflict, setConflict] = useState<Conflict | null>(null);

  const portfolioRef = useRef(portfolio);
  portfolioRef.current = portfolio;

  // 동기화 상태는 렌더와 무관하게 즉시 읽고 써야 해서 ref로 관리
  const meta = useRef({
    syncedTime: null as string | null, // 마지막으로 맞춘 드라이브 파일의 modifiedTime
    fileId: null as string | null,
    dirty: false, // 드라이브에 아직 올리지 않은 변경이 있음
    initDone: false,
    initRunning: false,
    blocked: false, // 충돌 확인 또는 재로그인이 필요해 자동 저장을 멈춤
  });
  const applied = useRef<Portfolio | null>(null); // 드라이브·캐시에서 받아 적용한 값 → 변경으로 보지 않음
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saving = useRef<Promise<void> | null>(null);

  const writeCache = useCallback(
    (data: Portfolio) => {
      const m = meta.current;
      const c: Cache = { data, syncedTime: m.syncedTime, fileId: m.fileId, dirty: m.dirty };
      try {
        localStorage.setItem(cacheKey(user.sub), JSON.stringify(c));
      } catch {
        /* 저장 공간 부족 등 */
      }
    },
    [user.sub]
  );

  const setPortfolioFromSource = useCallback((p: Portfolio) => {
    applied.current = p;
    portfolioRef.current = p;
    setPortfolio(p);
  }, []);

  const markSynced = useCallback(
    (file: DriveFile, status: SyncStatus = "saved") => {
      const m = meta.current;
      m.syncedTime = file.modifiedTime;
      m.fileId = file.id;
      localStorage.removeItem(LEGACY_LOCAL); // 이전 버전 데이터는 이제 드라이브에 있음
      setSync({ status, lastSyncedAt: file.modifiedTime, fileId: file.id, message: null });
    },
    []
  );

  const applyRemote = useCallback(
    (data: Portfolio, file: DriveFile) => {
      const p = normalize(data);
      meta.current.dirty = false;
      markSynced(file);
      setPortfolioFromSource(p);
      writeCache(p);
    },
    [markSynced, setPortfolioFromSource, writeCache]
  );

  const save = useCallback(
    async (opts: { keepalive?: boolean } = {}) => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
      while (saving.current) await saving.current; // 한 번에 하나씩만 저장
      const m = meta.current;
      if (!m.initDone || m.blocked || !m.dirty) return;

      const data = portfolioRef.current;
      setSync((s) => ({ ...s, status: "saving" }));
      const run = (async () => {
        try {
          const res = await fetch("/api/drive", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ data, base: m.syncedTime, fileId: m.fileId }),
            keepalive: opts.keepalive,
          });
          const body = await res.json().catch(() => ({}));
          if (res.ok) {
            if (portfolioRef.current === data) {
              m.dirty = false; // 저장하는 동안 바뀐 게 없을 때만
              applied.current = data;
            }
            markSynced(body.file, m.dirty ? "pending" : "saved");
            writeCache(portfolioRef.current);
            if (m.dirty) timer.current = setTimeout(() => save(), SAVE_DELAY);
          } else if (res.status === 409 && body.file) {
            if (isPortfolio(body.data)) {
              m.blocked = true;
              m.fileId = body.file.id;
              setConflict({ remote: normalize(body.data), remoteTime: body.file.modifiedTime, fileId: body.file.id });
              setSync((s) => ({ ...s, status: "conflict", message: null }));
            } else {
              // 드라이브 파일이 손상됨 → 이 기기 데이터로 덮어씀
              m.syncedTime = body.file.modifiedTime;
              m.fileId = body.file.id;
              timer.current = setTimeout(() => save(), 0);
            }
          } else if (res.status === 401) {
            m.blocked = true;
            setSync((s) => ({ ...s, status: "reauth", message: body.message ?? null }));
          } else {
            setSync((s) => ({ ...s, status: "error", message: body.message ?? `저장 실패 (${res.status})` }));
          }
        } catch {
          setSync((s) => ({ ...s, status: "offline", message: null }));
        }
      })();
      saving.current = run;
      await run;
      saving.current = null;
    },
    [markSynced, writeCache]
  );

  /** 드라이브에서 처음 불러와 이 기기 데이터와 맞춤 */
  const init = useCallback(async () => {
    const m = meta.current;
    if (m.initDone || m.initRunning) return;
    m.initRunning = true;
    try {
      let res: Response;
      let body: { file?: DriveFile | null; data?: unknown; message?: string };
      try {
        res = await fetch("/api/drive", { cache: "no-store" });
        body = await res.json().catch(() => ({}));
      } catch {
        setSync((s) => ({ ...s, status: "offline" }));
        return;
      }
      if (res.status === 401) {
        m.blocked = true;
        setSync((s) => ({ ...s, status: "reauth", message: body.message ?? null }));
        return;
      }
      if (!res.ok) {
        setSync((s) => ({ ...s, status: "error", message: body.message ?? `불러오기 실패 (${res.status})` }));
        return;
      }

      m.initDone = true;
      const file = body.file ?? null;
      if (!file) {
        // 드라이브에 아직 파일이 없음 → 이 기기 데이터(캐시 · 이전 버전 · 빈 템플릿)로 새로 만듦
        m.syncedTime = null;
        m.fileId = null;
        m.dirty = true;
        await save();
        return;
      }
      if (!isPortfolio(body.data)) {
        // 파일이 손상됨 → 이 기기 데이터로 덮어씀
        m.syncedTime = file.modifiedTime;
        m.fileId = file.id;
        m.dirty = true;
        await save();
        return;
      }
      const remote = normalize(body.data);
      const local = portfolioRef.current;
      if (!m.dirty || same(local, remote)) {
        applyRemote(remote, file);
      } else if (m.syncedTime === file.modifiedTime) {
        m.fileId = file.id; // 이 기기만 바뀜 → 올림
        await save();
      } else {
        // 이 기기와 드라이브 양쪽이 바뀜 → 사용자에게 고르게 함
        m.blocked = true;
        m.fileId = file.id;
        setConflict({ remote, remoteTime: file.modifiedTime, fileId: file.id });
        setSync((s) => ({ ...s, status: "conflict", message: null }));
      }
    } finally {
      m.initRunning = false;
      setHydrated(true);
      setInitTried(true);
    }
  }, [applyRemote, save]);

  /** 다른 기기에서 바꾼 내용 가져오기 (이 기기에 안 올린 변경이 없을 때만) */
  const pull = useCallback(async () => {
    const m = meta.current;
    if (!m.initDone || m.blocked || m.dirty || saving.current) return;
    try {
      const res = await fetch("/api/drive", { cache: "no-store" });
      if (res.status === 401) {
        m.blocked = true;
        setSync((s) => ({ ...s, status: "reauth" }));
        return;
      }
      if (!res.ok) return;
      const body = (await res.json()) as { file: DriveFile | null; data: unknown };
      if (!body.file || m.dirty || saving.current) return;
      if (body.file.modifiedTime !== m.syncedTime && isPortfolio(body.data)) applyRemote(body.data, body.file);
    } catch {
      /* 오프라인: 다음 기회에 */
    }
  }, [applyRemote]);

  // 마운트: 캐시 → 화면, 그다음 드라이브와 맞춤
  useEffect(() => {
    const m = meta.current;
    if (demo) {
      // 드라이브 없이 가짜 데이터로. blocked라서 저장·불러오기·재시도가 모두 멈춤
      m.blocked = true;
      let saved: unknown = null;
      try {
        OLD_DEMO_KEYS.forEach((k) => sessionStorage.removeItem(k));
        saved = JSON.parse(sessionStorage.getItem(DEMO_KEY) ?? "null");
      } catch {
        /* 손상 → 새 데모 데이터 */
      }
      const fresh = demoPortfolio();
      // 저장된 데모에 새로 생긴 항목(예: 월 고정지출)이 없으면 데모 예시로 채움
      const restored = isPortfolio(saved) ? { ...saved, expenses: Array.isArray(saved.expenses) ? saved.expenses : fresh.expenses } : null;
      setPortfolioFromSource(restored ? normalize(restored) : fresh);
      setSync({ status: "demo", lastSyncedAt: null, fileId: null, message: null });
      setHydrated(true);
      setInitTried(true);
      return;
    }
    LEGACY_KEYS.forEach((k) => localStorage.removeItem(k));
    const cache = readJson(cacheKey(user.sub)) as Cache | null;
    const legacy = readJson(LEGACY_LOCAL);
    if (cache && isPortfolio(cache.data)) {
      Object.assign(m, { syncedTime: cache.syncedTime, fileId: cache.fileId, dirty: cache.dirty });
      setPortfolioFromSource(normalize(cache.data));
      setSync((s) => ({ ...s, lastSyncedAt: cache.syncedTime, fileId: cache.fileId }));
      setHydrated(true);
    } else if (isPortfolio(legacy)) {
      // 드라이브 도입 전에 이 브라우저에 입력해 둔 데이터 → 드라이브로 옮길 대상
      m.dirty = true;
      setPortfolioFromSource(normalize(legacy));
      setHydrated(true);
    } else {
      applied.current = portfolioRef.current; // 빈 템플릿 자체는 변경이 아님
    }
    // 캐시가 없는 새 기기는 드라이브에서 받을 때까지 로딩 화면 (빈 화면이 잠깐 보이지 않게)
    init();
  }, [demo, user.sub, init, setPortfolioFromSource]);

  // 변경 감지 → 캐시에 바로, 드라이브에는 잠시 모았다가
  useEffect(() => {
    if (!hydrated || portfolio === applied.current) return;
    if (demo) {
      try {
        sessionStorage.setItem(DEMO_KEY, JSON.stringify(portfolio));
      } catch {
        /* 저장 공간 부족 등 */
      }
      return;
    }
    const m = meta.current;
    m.dirty = true;
    writeCache(portfolio);
    if (!m.initDone || m.blocked) return;
    setSync((s) => ({ ...s, status: "pending" }));
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => save(), SAVE_DELAY);
  }, [demo, portfolio, hydrated, writeCache, save]);

  // 재시도 · 탭을 닫거나 숨길 때 바로 저장 · 돌아오면 다른 기기 변경 확인
  useEffect(() => {
    const retry = () => {
      const m = meta.current;
      if (m.blocked) return;
      if (!m.initDone) init();
      else if (m.dirty && !timer.current) save();
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        if (meta.current.dirty) save({ keepalive: true });
      } else pull();
    };
    const onHide = () => meta.current.dirty && save({ keepalive: true });
    const t = setInterval(retry, RETRY_EVERY);
    window.addEventListener("online", retry);
    window.addEventListener("pagehide", onHide);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      clearInterval(t);
      window.removeEventListener("online", retry);
      window.removeEventListener("pagehide", onHide);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [init, save, pull]);

  const resolveConflict = useCallback(
    (keep: "remote" | "local") => {
      if (!conflict) return;
      const m = meta.current;
      m.blocked = false;
      setConflict(null);
      if (keep === "remote") {
        applyRemote(conflict.remote, { id: conflict.fileId, modifiedTime: conflict.remoteTime });
      } else {
        // 드라이브 버전을 확인했다고 보고 그 위에 이 기기 데이터를 덮어씀
        m.syncedTime = conflict.remoteTime;
        m.fileId = conflict.fileId;
        m.dirty = true;
        save();
      }
    },
    [conflict, applyRemote, save]
  );

  const syncNow = useCallback(() => {
    const m = meta.current;
    if (sync.status === "reauth") {
      location.href = `/login?next=${encodeURIComponent(location.pathname)}`;
      return;
    }
    if (m.blocked) return;
    if (!m.initDone) init();
    else if (m.dirty) save();
    else pull();
  }, [sync.status, init, save, pull]);

  // 실시간 환율 (실패하면 마지막 기록 환율 사용)
  const [fxDone, setFxDone] = useState(false);
  useEffect(() => {
    let cancelled = false;
    fetch("/api/fx")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!cancelled && d?.rate) setLiveFx({ rate: d.rate, updatedAt: d.updatedAt });
      })
      .catch(() => {})
      .finally(() => !cancelled && setFxDone(true));
    return () => {
      cancelled = true;
    };
  }, []);

  const fx: Fx = liveFx
    ? { rate: liveFx.rate, live: true, updatedAt: liveFx.updatedAt }
    : { rate: portfolio.investing.usdkrw, live: false, updatedAt: null };

  const update = useCallback((fn: (p: Portfolio) => Portfolio) => {
    setPortfolio((p) => ({ ...fn(p), updatedAt: new Date().toISOString().slice(0, 10) }));
  }, []);

  const replace = useCallback((p: Portfolio) => {
    if (!isPortfolio(p)) throw new Error("형식이 올바르지 않은 파일이에요 (version: 1 포트폴리오 JSON 필요)");
    setPortfolio(normalize(p));
  }, []);

  /** 빈 템플릿으로 되돌리고 드라이브에도 바로 저장 */
  const reset = useCallback(async () => {
    if (demo) {
      sessionStorage.removeItem(DEMO_KEY); // 데모는 처음 데이터로
      return;
    }
    portfolioRef.current = SEED;
    setPortfolio(SEED);
    meta.current.dirty = true;
    writeCache(SEED);
    await save();
  }, [demo, writeCache, save]);

  // ── 시세 자동 갱신: 앱을 열 때·종목이 바뀔 때·1시간 지났을 때 ──
  // 드라이브와 처음 맞춘 뒤에 시작 (그 전에 가격이 바뀌면 다른 기기 변경과 충돌로 보일 수 있음)
  const [quoteStatus, setQuoteStatus] = useState<{ loading: boolean; error: string | null }>({ loading: false, error: null });
  const inFlight = useRef(false);

  const refreshQuotes = useCallback(async (force = false) => {
    const p = portfolioRef.current;
    if (inFlight.current || (!force && !needsRefresh(p.investing.holdings, p.investing.priceMeta))) return;
    if (!p.investing.holdings.length) return;
    inFlight.current = true;
    setQuoteStatus({ loading: true, error: null });
    try {
      const r = await fetchQuotes(p.investing.holdings);
      // 받는 동안 사용자가 바꾼 내용을 덮지 않도록 최신 상태에 반영 (updatedAt은 건드리지 않음)
      setPortfolio((cur) => {
        const a = applyQuotes(cur.investing.holdings, r);
        return { ...cur, investing: { ...cur.investing, holdings: a.holdings, priceMeta: a.meta } };
      });
      const err = [r.errors.KR, r.errors.US].filter(Boolean).join(" · ");
      setQuoteStatus({ loading: false, error: err || null });
    } catch (e) {
      setQuoteStatus({ loading: false, error: e instanceof Error ? e.message : "시세를 불러오지 못했어요" });
    } finally {
      inFlight.current = false;
    }
  }, []);

  const holdingsSig = portfolio.investing.holdings.map((h) => `${h.market}:${h.ticker}`).join(",");
  const quotesReady = hydrated && initTried && !conflict;
  const [firstQuotesDone, setFirstQuotesDone] = useState(false);
  useEffect(() => {
    if (quotesReady) refreshQuotes().finally(() => setFirstQuotesDone(true));
  }, [quotesReady, holdingsSig, refreshQuotes]);
  // 시세·환율이 늦어도 화면을 오래 막지 않도록 최대 8초
  const [settleTimeout, setSettleTimeout] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSettleTimeout(true), 8000);
    return () => clearTimeout(t);
  }, []);
  const settled = settleTimeout || (fxDone && firstQuotesDone);
  // 화면이 열려 있는 동안에도 주기적으로 확인
  useEffect(() => {
    if (!quotesReady) return;
    const t = setInterval(() => refreshQuotes(), 10 * 60 * 1000);
    return () => clearInterval(t);
  }, [quotesReady, refreshQuotes]);

  // ── 적금·청약 자동 납입: 지난 납입일만큼 잔액·회차 반영 ──
  // 드라이브와 처음 맞춘 뒤에만 (다른 기기 데이터 위에 두 번 반영하지 않도록). 반영할 게 없으면 같은 객체라 다시 그리지 않음
  useEffect(() => {
    if (quotesReady) setPortfolio((p) => accrueAutoPay(p));
  }, [quotesReady, portfolio]);
  useEffect(() => {
    if (!quotesReady) return;
    const t = setInterval(() => setPortfolio((p) => accrueAutoPay(p)), 60 * 60 * 1000); // 열어 둔 채 날짜가 바뀔 때
    return () => clearInterval(t);
  }, [quotesReady]);

  const saveSnapshot = useCallback(
    (month: string) => {
      setPortfolio((p) => {
        const snap = currentSnapshot(p, fx.rate, month);
        const history = [...p.history.filter((h) => h.month !== month), snap].sort((a, b) => a.month.localeCompare(b.month));
        return { ...p, history, investing: { ...p.investing, usdkrw: Math.round(fx.rate) }, updatedAt: new Date().toISOString().slice(0, 10) };
      });
    },
    [fx.rate]
  );

  const value = useMemo(
    () => ({ user, demo, portfolio, hydrated, fx, update, replace, reset, saveSnapshot, quoteStatus, settled, refreshQuotes, sync, conflict, resolveConflict, syncNow }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [user, demo, portfolio, hydrated, fx.rate, fx.live, update, replace, reset, saveSnapshot, quoteStatus, settled, refreshQuotes, sync, conflict, resolveConflict, syncNow]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function usePortfolio() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("usePortfolio must be used inside PortfolioProvider");
  return ctx;
}
