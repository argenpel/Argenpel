import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { contactDelivery } from "@/lib/contact-delivery";

const apiKey = "re_test_only_not_a_real_key";
const message = {
  to: "ofertas@argen-pel.com.ar",
  replyTo: "ana@example.com",
  inquiry: {
    name: "Ana - Empresa",
    email: "ana@example.com",
    phone: "+54 (11) 1234-5678",
    message: "¡Hola!\nQuisiera información sobre <bobinas>.",
  },
  idempotencyKey: "77ed51b9-a2fd-4b54-9a5a-0d69b7a7bde2",
};
const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("RESEND_API_KEY", apiKey);
  vi.stubEnv("RESEND_EMAIL_DOMAIN", "argen-pel.com.ar");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Resend contact delivery", () => {
  it.each<[string, string | undefined]>([
    ["RESEND_API_KEY", undefined],
    ["RESEND_API_KEY", ""],
    ["RESEND_API_KEY", "   "],
    ["RESEND_API_KEY", "re_key\r\nBcc: injected"],
    ["RESEND_EMAIL_DOMAIN", undefined],
    ["RESEND_EMAIL_DOMAIN", ""],
    ["RESEND_EMAIL_DOMAIN", "argenpel.com.ar"],
    ["RESEND_EMAIL_DOMAIN", "www.argen-pel.com.ar"],
    ["RESEND_EMAIL_DOMAIN", "argen-pel.com.ar\r\nBcc: injected"],
  ])(
    "does not send with unavailable configuration: %s = %s",
    async (key, value) => {
      vi.stubEnv(key, value);

      await expect(contactDelivery.send(message)).resolves.toEqual({
        status: "unavailable",
      });
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it("sends a fixed sender and subject with plain text and the visitor as reply-to", async () => {
    fetchMock.mockResolvedValue(Response.json({ id: "accepted-email-id" }));

    await expect(contactDelivery.send(message)).resolves.toEqual({
      status: "sent",
    });

    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
      "https://api.resend.com/emails",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "Idempotency-Key": `argenpel-contact/${message.idempotencyKey}`,
        },
        body: JSON.stringify({
          from: "Argenpel Web <web@argen-pel.com.ar>",
          to: ["ofertas@argen-pel.com.ar"],
          reply_to: "ana@example.com",
          subject: "Nueva consulta desde la web de Argenpel",
          text: [
            "Nombre / Empresa: Ana - Empresa",
            "Email: ana@example.com",
            "Teléfono: +54 (11) 1234-5678",
            "",
            "Mensaje:",
            "¡Hola!\nQuisiera información sobre <bobinas>.",
          ].join("\n"),
        }),
        signal: expect.any(AbortSignal),
        cache: "no-store",
      },
    );
    expect(fetchMock.mock.calls[0][1]?.body).not.toContain(apiKey);
  });

  it("omits the phone line when optional phone is empty", async () => {
    fetchMock.mockResolvedValue(Response.json({ id: "accepted-email-id" }));

    await contactDelivery.send({
      ...message,
      inquiry: { ...message.inquiry, phone: "" },
    });

    const body = JSON.parse(fetchMock.mock.calls[0][1]?.body as string);
    expect(body.text).not.toContain("Teléfono:");
    expect(body.text).toContain("Email: ana@example.com\n\nMensaje:");
  });

  it("keeps the provider payload and idempotency header stable for a retry", async () => {
    fetchMock.mockImplementation(async () =>
      Response.json({ id: "same-accepted-email-id" }),
    );

    await contactDelivery.send(message);
    await contactDelivery.send(message);

    const first = fetchMock.mock.calls[0][1];
    const second = fetchMock.mock.calls[1][1];
    expect(second?.headers).toEqual(first?.headers);
    expect(second?.body).toEqual(first?.body);
  });

  it("reads environment configuration when sending rather than at module import", async () => {
    vi.stubEnv("RESEND_API_KEY", undefined);
    await expect(contactDelivery.send(message)).resolves.toEqual({
      status: "unavailable",
    });

    vi.stubEnv("RESEND_API_KEY", apiKey);
    fetchMock.mockResolvedValue(Response.json({ id: "accepted-email-id" }));

    await expect(contactDelivery.send(message)).resolves.toEqual({
      status: "sent",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([401, 403, 409, 422, 500])(
    "sanitizes provider HTTP %s without retrying",
    async (status) => {
      fetchMock.mockResolvedValue(
        Response.json(
          { message: `private provider detail ${apiKey}` },
          { status },
        ),
      );

      await expect(contactDelivery.send(message)).rejects.toThrow(
        /^Contact delivery failed\.$/,
      );
      expect(fetchMock).toHaveBeenCalledTimes(1);
    },
  );

  it.each([null, [], {}, { id: 42 }, { id: "" }, { id: "   " }])(
    "rejects an HTTP success without a valid provider acknowledgement: %j",
    async (result) => {
      fetchMock.mockResolvedValue(Response.json(result));

      await expect(contactDelivery.send(message)).rejects.toThrow(
        /^Contact delivery failed\.$/,
      );
      expect(fetchMock).toHaveBeenCalledTimes(1);
    },
  );

  it("rejects malformed provider JSON without leaking its contents", async () => {
    fetchMock.mockResolvedValue(new Response(`not json: ${apiKey}`));

    await expect(contactDelivery.send(message)).rejects.toThrow(
      /^Contact delivery failed\.$/,
    );
  });

  it("returns rate limited even when the 429 response is not JSON", async () => {
    fetchMock.mockResolvedValue(
      new Response("Too many requests", { status: 429 }),
    );

    await expect(contactDelivery.send(message)).resolves.toEqual({
      status: "rate_limited",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("sanitizes network errors without retrying", async () => {
    fetchMock.mockRejectedValue(new Error(`Network failure: ${apiKey}`));

    await expect(contactDelivery.send(message)).rejects.toThrow(
      /^Contact delivery failed\.$/,
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("uses an eight-second abort signal and sanitizes a timeout", async () => {
    const controller = new AbortController();
    const timeoutMock = vi
      .spyOn(AbortSignal, "timeout")
      .mockReturnValue(controller.signal);
    fetchMock.mockImplementation(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () =>
            reject(new DOMException(`Timeout: ${apiKey}`, "TimeoutError")),
          );
        }),
    );

    const result = expect(contactDelivery.send(message)).rejects.toThrow(
      /^Contact delivery failed\.$/,
    );
    controller.abort();

    await result;
    expect(timeoutMock).toHaveBeenCalledExactlyOnceWith(8000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
