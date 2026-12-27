import { NextResponse, type NextRequest } from "next/server";
import { DEMO_COOKIE, SESSION_COOKIE, readSession } from "@/lib/session";

// Next 16의 proxy(구 middleware): Google로 로그인하지 않으면 모든 화면을 /login으로 보냄
// 데모 둘러보기 중이면 화면과 시세 API는 열어 주되, 드라이브 API는 막음
export async function proxy(request: NextRequest) {
  if (await readSession(request.cookies.get(SESSION_COOKIE)?.value)) return NextResponse.next();
  if (request.cookies.get(DEMO_COOKIE)?.value === "1" && !request.nextUrl.pathname.startsWith("/api/drive")) return NextResponse.next();

  if (request.nextUrl.pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const url = request.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  if (request.nextUrl.pathname !== "/") url.searchParams.set("next", request.nextUrl.pathname);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!login|logout|demo|auth/|_next/static|_next/image|favicon.ico|icon.svg).*)"],
};
