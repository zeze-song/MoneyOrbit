import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import AppShell from "@/components/AppShell";
import { DEMO_COOKIE, SESSION_COOKIE, readSession, toUser } from "@/lib/session";
import { DEMO_USER } from "@/lib/demo";

export default async function DashLayout({ children }: { children: React.ReactNode }) {
  // proxy가 먼저 막지만, 사용자 정보(드라이브 계정)를 화면에 넘기려고 한 번 더 읽음
  const jar = await cookies();
  const session = await readSession(jar.get(SESSION_COOKIE)?.value);
  if (session) return <AppShell user={toUser(session)}>{children}</AppShell>;
  if (jar.get(DEMO_COOKIE)?.value === "1") return <AppShell user={DEMO_USER} demo>{children}</AppShell>;
  redirect("/login");
}
