// The security headers of every response. The build writes them into dist/client/_headers for the shop's own files
// (Cloudflare serves those without running the Worker), and the Worker adds the same ones to its own answers.
//
// What a Godot web build needs of the policy: the page's inline blocks (the script that starts the engine, and the
// page's styles; the Worker makes a new nonce for each answer and writes it on each block), and 'wasm-unsafe-eval',
// because the engine is WebAssembly. The engine's own script makes no function from text, so the policy needs no
// 'unsafe-eval'; a game script that calls JavaScriptBridge.eval() does, and must not (the add-on never does). The
// build has no threads, so the page needs no cross-origin isolation (no COOP/COEP pair): a frame of another site, as
// Turnstile's, works as on any page.

import { mergeCsp, SHOP_CSP } from "@nano133/nanoterra/shop";

/** The game's own policy, for a page whose inline blocks carry `nonce`. The shop's needs (SHOP_CSP) are merged in; never replace this list with the package's. */
export function contentSecurityPolicy(nonce: string | null): string {
  const inline = nonce ? ` 'nonce-${nonce}'` : "";
  const game = [
    "default-src 'none'",
    `script-src 'self'${inline} 'wasm-unsafe-eval'`,
    `style-src 'self'${inline}`,
    // blob: for a game that makes a picture or a sound from its own bytes.
    "img-src 'self' data: blob:",
    "font-src 'self'",
    "connect-src 'self'",
    "media-src 'self' blob:",
    "base-uri 'none'",
    "form-action 'self'",
    // No other site may show the game in a frame.
    "frame-ancestors 'none'",
  ].join("; ");
  return mergeCsp(game, SHOP_CSP);
}

/**
 * The policy of the admin's page (/admin). It is not the game's page: no inline block, no blob and no WebAssembly. The kit's panel and its
 * sign-in need only this site's own script and stylesheet, and calls to this site; Turnstile comes with the shop's list, as on the game's page. The
 * Looks tab's pictures are drawn in the page (the kit's flat pictures), so no picture comes from a `data:` address.
 */
export function adminContentSecurityPolicy(): string {
  const page = [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self'",
    "img-src 'self'",
    "font-src 'self'",
    "connect-src 'self'",
    "base-uri 'none'",
    "form-action 'self'",
    // No other site may show the admin in a frame.
    "frame-ancestors 'none'",
  ].join("; ");
  return mergeCsp(page, SHOP_CSP);
}

export function securityHeaders(nonce: string | null = null): Record<string, string> {
  return {
    "Content-Security-Policy": contentSecurityPolicy(nonce),
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Cross-Origin-Opener-Policy": "same-origin",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Permissions-Policy": "accelerometer=(), camera=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), payment=(), usb=()",
    // Browsers ignore this header on plain http (local development), so it is safe everywhere.
    "Strict-Transport-Security": "max-age=31536000",
  };
}

/** The headers of the admin's page: the same list as every answer of the Worker, with the admin's own policy in place of the game's. */
export function adminPageHeaders(): Record<string, string> {
  return { ...securityHeaders(), "Content-Security-Policy": adminContentSecurityPolicy() };
}

/** The text of the static-assets _headers file: the shop's and the admin's scripts and stylesheets. */
export function headersFile(): string {
  const all = Object.entries(securityHeaders())
    .map(([k, v]) => `  ${k}: ${v}`)
    .join("\n");
  return [
    "# Made by the build from src/shared/security.ts. Change the headers there, not here.",
    "/*",
    all,
    "",
    "# shop.js and shop.css keep one name, so the browser asks each time if they changed. The other files have a hash in their name.",
    "/shop/*",
    "  Cache-Control: no-cache",
    "",
    "/shop/chunks/*",
    "  ! Cache-Control",
    "  Cache-Control: public, max-age=31536000, immutable",
    "",
    "# The admin's script and stylesheet (the page itself is the Worker's answer at /admin): the same rule as the shop's.",
    "/admin/*",
    "  Cache-Control: no-cache",
    "",
    "/admin/chunks/*",
    "  ! Cache-Control",
    "  Cache-Control: public, max-age=31536000, immutable",
    "",
    "# The listing's two pictures: Nanoterra shows them on its own pages, so another site may load them.",
    "/art/*",
    "  ! Cross-Origin-Resource-Policy",
    "  Cross-Origin-Resource-Policy: cross-origin",
    "",
  ].join("\n");
}
