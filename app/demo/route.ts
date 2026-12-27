import { NextResponse, type NextRequest } from "next/server";
import { DEMO_COOKIE, DEMO_MAX_AGE, cookieOptions } from "@/lib/session";

// 로그인 없이 가짜 데이터로 둘러보기
export function GET(request: NextRequest) {
  const res = NextResponse.redirect(new URL("/", request.url));
  res.cookies.set(DEMO_COOKIE, "1", cookieOptions(DEMO_MAX_AGE));
  return res;
}
