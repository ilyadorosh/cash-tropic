"use client";

const KEY = "adminCode";

export function hasAdminCode() {
  return Boolean(sessionStorage.getItem(KEY));
}

/** Asks for the admin code and remembers it for this browser tab. */
export function askAdminCode() {
  const code = window.prompt("Admin code:")?.trim();
  if (code) sessionStorage.setItem(KEY, code);
  return Boolean(code);
}

export async function adminFetch(url: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  const code = sessionStorage.getItem(KEY);
  // Header values must be plain bytes; anything else cannot be the code.
  if (code && /^[\x20-\x7e]+$/.test(code)) headers.set("x-admin-code", code);
  const res = await fetch(url, { ...init, headers });
  if (res.status === 401) sessionStorage.removeItem(KEY);
  return res;
}
