import { unstable_getResponseFromNextConfig } from "next/experimental/testing/server";
import { describe, expect, it } from "vitest";

import nextConfig from "../../next.config";

describe("portfolio frame policy", () => {
  it.each([
    "/",
    "/empresa",
    "/contacto",
    "/productos/higienico",
    "/productos/toalla-intercalada",
    "/productos/toalla-en-rollo",
    "/productos/bobina-industrial",
  ])("allows only VALMA and VNT to embed %s", async (path) => {
    const response = await unstable_getResponseFromNextConfig({
      url: `https://argen-pel.com.ar${path}`,
      nextConfig,
    });

    expect(response.headers.get("Content-Security-Policy")).toBe(
      "frame-ancestors https://valmagraphic.com https://vntagencia.com",
    );
    expect(response.headers.has("X-Frame-Options")).toBe(false);
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(response.headers.get("Referrer-Policy")).toBe(
      "strict-origin-when-cross-origin",
    );
    expect(response.headers.get("Permissions-Policy")).toBe(
      "camera=(), microphone=(), geolocation=()",
    );
  });

  it.each([
    "/api/contact",
    "/contacto/extra",
    "/empresa-extra",
    "/productos/higienico/extra",
    "/productos/desconocido",
    "/admin",
  ])("keeps frame protection on %s", async (path) => {
    const response = await unstable_getResponseFromNextConfig({
      url: `https://argen-pel.com.ar${path}`,
      nextConfig,
    });

    expect(response.headers.get("Content-Security-Policy")).toBe(
      "frame-ancestors 'none'",
    );
    expect(response.headers.get("X-Frame-Options")).toBe("DENY");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
  });
});
