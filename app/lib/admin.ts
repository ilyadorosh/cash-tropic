import { NextRequest } from "next/server";

/** True when the caller sent the ADMIN_CODE. With no code set, nobody is. */
export function isAdmin(req: NextRequest): boolean {
  const code = process.env.ADMIN_CODE;
  return Boolean(code) && req.headers.get("x-admin-code") === code;
}
