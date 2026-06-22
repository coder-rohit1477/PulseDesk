import { auth } from "@/lib/auth"
import { NextResponse } from "next/server"

export default auth((req) => {
  const { pathname } = req.nextUrl
  const token = req.auth

  // Public routes - no auth needed
  const publicPaths = ["/", "/login", "/signup", "/kb"]
  if (publicPaths.some((p) => pathname === p || pathname.startsWith("/kb/"))) {
    return NextResponse.next()
  }

  // No session - redirect to login
  if (!token) {
    return NextResponse.redirect(new URL("/login", req.url))
  }

  const role = token.user?.role

  // Customer can only access /portal
  if (role === "customer") {
    if (!pathname.startsWith("/portal")) {
      return NextResponse.redirect(new URL("/portal", req.url))
    }
    return NextResponse.next()
  }

  // Agent cannot access /settings or /analytics
  if (role === "agent") {
    if (pathname.startsWith("/settings") || pathname.startsWith("/analytics")) {
      return NextResponse.redirect(new URL("/dashboard", req.url))
    }
    return NextResponse.next()
  }

  // Admin has full access
  return NextResponse.next()
})

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/tickets/:path*",
    "/kb-admin/:path*",
    "/analytics/:path*",
    "/settings/:path*",
    "/portal/:path*",
  ],
}
