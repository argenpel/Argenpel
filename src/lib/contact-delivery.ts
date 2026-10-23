import type { ContactInquiry } from "@/lib/contact";

type ContactDelivery = {
  send(message: {
    to: string;
    replyTo: string;
    inquiry: ContactInquiry;
    idempotencyKey: string;
  }): Promise<{ status: "sent" | "unavailable" | "rate_limited" }>;
};

export const contactDelivery: ContactDelivery = {
  async send(message) {
    const apiKey = process.env.RESEND_API_KEY?.trim();
    const domain = process.env.RESEND_EMAIL_DOMAIN;

    if (!apiKey || /\s/.test(apiKey) || domain !== "argen-pel.com.ar") {
      return { status: "unavailable" };
    }

    const { inquiry } = message;
    const lines = [
      `Nombre / Empresa: ${inquiry.name}`,
      `Email: ${inquiry.email}`,
    ];

    if (inquiry.phone) lines.push(`Teléfono: ${inquiry.phone}`);
    lines.push("", "Mensaje:", inquiry.message);

    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "Idempotency-Key": `argenpel-contact/${message.idempotencyKey}`,
        },
        body: JSON.stringify({
          from: "Argenpel Web <web@argen-pel.com.ar>",
          to: [message.to],
          reply_to: message.replyTo,
          subject: "Nueva consulta desde la web de Argenpel",
          text: lines.join("\n"),
        }),
        signal: AbortSignal.timeout(8000),
        cache: "no-store",
      });

      if (response.status === 429) return { status: "rate_limited" };
      if (!response.ok) throw new Error("Contact delivery failed.");

      const result: unknown = await response.json();

      if (
        !result ||
        typeof result !== "object" ||
        !("id" in result) ||
        typeof result.id !== "string" ||
        !result.id.trim()
      ) {
        throw new Error("Contact delivery failed.");
      }

      return { status: "sent" };
    } catch {
      throw new Error("Contact delivery failed.");
    }
  },
};
