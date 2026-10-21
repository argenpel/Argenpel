import { afterEach, describe, expect, it, vi } from "vitest";

import { POST } from "@/app/api/contact/route";
import { contactDelivery } from "@/lib/contact-delivery";

const inquiry = {
  name: "Ana - Empresa",
  email: "ana@example.com",
  phone: "",
  message: "Quisiera consultar por bobinas industriales.",
  website: "",
};

function request(
  input: unknown = inquiry,
  origin = "https://www.argenpel.com.ar",
) {
  return new Request("https://www.argenpel.com.ar/api/contact", {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: origin },
    body: JSON.stringify(input),
  });
}

afterEach(() => vi.restoreAllMocks());

describe("POST /api/contact", () => {
  it("reports unavailable without acknowledging or storing a real delivery", async () => {
    const response = await POST(request());

    expect(response.status).toBe(503);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toMatchObject({ status: "error" });
  });

  it("fixes the recipient and reply address on the server, ignoring supplied routing", async () => {
    const send = vi
      .spyOn(contactDelivery, "send")
      .mockResolvedValue({ status: "sent" });
    const response = await POST(
      request({
        ...inquiry,
        to: "other@example.com",
        replyTo: "other@example.com",
      }),
    );

    expect(send).toHaveBeenCalledExactlyOnceWith({
      to: "ofertas@argen-pel.com.ar",
      replyTo: inquiry.email,
      inquiry: {
        name: inquiry.name,
        email: inquiry.email,
        phone: "",
        message: inquiry.message,
      },
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "sent" });
  });

  it("validates required fields server-side before attempting delivery", async () => {
    const send = vi.spyOn(contactDelivery, "send");
    const response = await POST(
      request({ ...inquiry, email: "invalid", message: " " }),
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      status: "error",
      fields: { email: expect.any(String), message: expect.any(String) },
    });
    expect(send).not.toHaveBeenCalled();
  });

  it("rejects cross-origin requests and honeypot submissions before delivery", async () => {
    const send = vi.spyOn(contactDelivery, "send");

    expect((await POST(request(inquiry, "https://other.example"))).status).toBe(
      403,
    );
    expect(
      (await POST(request({ ...inquiry, website: "https://spam.example" })))
        .status,
    ).toBe(400);
    expect(send).not.toHaveBeenCalled();
  });

  it("uses the public host and protocol behind the Next.js reverse proxy", async () => {
    const init = {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Host: "www.argenpel.com.ar",
        "X-Forwarded-Proto": "https",
        Origin: "https://www.argenpel.com.ar",
      },
      body: JSON.stringify(inquiry),
    };

    expect(
      (await POST(new Request("http://localhost:3000/api/contact", init)))
        .status,
    ).toBe(503);
    init.headers.Origin = "https://other.example";
    expect(
      (await POST(new Request("http://localhost:3000/api/contact", init)))
        .status,
    ).toBe(403);
  });

  it("rejects unsupported content types and invalid JSON", async () => {
    const unsupported = new Request("https://www.argenpel.com.ar/api/contact", {
      method: "POST",
      body: "name=Ana",
    });
    const malformed = new Request("https://www.argenpel.com.ar/api/contact", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{",
    });

    expect((await POST(unsupported)).status).toBe(415);
    expect((await POST(malformed)).status).toBe(400);
  });

  it("bounds streamed bodies even without Content-Length", async () => {
    const send = vi.spyOn(contactDelivery, "send");
    const init: RequestInit & { duplex: "half" } = {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      duplex: "half",
      body: new ReadableStream({
        start(controller) {
          controller.enqueue(new Uint8Array(20_000));
          controller.enqueue(new Uint8Array(20_000));
          controller.close();
        },
      }),
    };
    const response = await POST(
      new Request("https://www.argenpel.com.ar/api/contact", init),
    );

    expect(response.status).toBe(413);
    expect(send).not.toHaveBeenCalled();
  });

  it("reports delivery errors without exposing provider errors or claiming success", async () => {
    vi.spyOn(contactDelivery, "send").mockRejectedValue(
      new Error("private provider detail"),
    );
    const response = await POST(request());

    expect(response.status).toBe(502);
    const body = await response.text();
    expect(body).not.toContain("private provider detail");
    expect(JSON.parse(body).status).toBe("error");
  });
});
