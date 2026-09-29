import type { NextRequest } from "next/server"
import { updateSession } from "@/lib/supabase/proxy"

export async function proxy(request: NextRequest) {
  return updateSession(request)
}

export const config = {
  matcher: [
    "/agency/:path*",
    "/gestion/:path*",
    "/api/gestion/:path*",
  ],
}