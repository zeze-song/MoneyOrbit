import { NextResponse, type NextRequest } from "next/server";
import { DEMO_COOKIE, SESSION_COOKIE } from "@/lib/session";

export function GET(request: NextRequest) {
  // 데모 종료는 인사 없이 로그인 화면으로
  const demo = request.cookies.get(DEMO_COOKIE)?.value === "1" && !request.cookies.get(SESSION_COOKIE);
  const res = NextResponse.redirect(new URL(demo ? "/login" : "/login?bye=1", request.url));
  res.cookies.delete(SESSION_COOKIE);
  res.cookies.delete(DEMO_COOKIE);
  return res;
}
