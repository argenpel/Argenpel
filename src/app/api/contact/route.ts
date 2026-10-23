import { companyLinks } from "@/data/company";
import { validateContactInquiry, type ContactResponse } from "@/lib/contact";
import { contactDelivery } from "@/lib/contact-delivery";

const maxBodyBytes = 32 * 1024;
const requestKeyPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function reply(
  body: ContactResponse,
  status: number,
  headers?: Record<string, string>,
) {
  return Response.json(body, {
    status,
    headers: { ...headers, "Cache-Control": "no-store" },
  });
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  // Next.js may construct an internal URL behind its reverse proxy.
  const requestUrl = new URL(request.url);
  const host = request.headers.get("host") ?? requestUrl.host;
  const protocol = request.headers.get("x-forwarded-proto");
  const scheme =
    protocol === "http" || protocol === "https"
      ? `${protocol}:`
      : requestUrl.protocol;
  const publicOrigin = new URL(`${scheme}//${host}`).origin;

  if (origin && origin !== publicOrigin) {
    return reply({ status: "error", message: "Solicitud no permitida." }, 403);
  }

  if (
    request.headers.get("content-type")?.split(";")[0].trim() !==
    "application/json"
  ) {
    return reply(
      { status: "error", message: "Formato de consulta inválido." },
      415,
    );
  }

  let input: unknown;

  try {
    // Bound the actual stream, including requests without Content-Length.
    const reader = request.body?.getReader();
    if (!reader) throw new Error("Missing body");

    const decoder = new TextDecoder();
    let bytes = 0;
    let text = "";

    try {
      while (true) {
        const chunk = await reader.read();
        if (chunk.done) break;
        bytes += chunk.value.byteLength;

        if (bytes > maxBodyBytes) {
          await reader.cancel();
          return reply(
            { status: "error", message: "La consulta es demasiado larga." },
            413,
          );
        }

        text += decoder.decode(chunk.value, { stream: true });
      }

      text += decoder.decode();
    } finally {
      reader.releaseLock();
    }

    input = JSON.parse(text);
  } catch {
    return reply(
      { status: "error", message: "No pudimos leer la consulta." },
      400,
    );
  }

  if (
    input &&
    typeof input === "object" &&
    "website" in input &&
    input.website !== ""
  ) {
    return reply(
      { status: "error", message: "No pudimos procesar la consulta." },
      400,
    );
  }

  const result = validateContactInquiry(input);

  if (!result.ok) {
    return reply(
      {
        status: "error",
        message: "Revisá los campos indicados.",
        fields: result.fields,
      },
      400,
    );
  }

  const idempotencyKey = request.headers.get("idempotency-key");

  if (!idempotencyKey || !requestKeyPattern.test(idempotencyKey)) {
    return reply(
      {
        status: "error",
        message:
          "No pudimos identificar la consulta. Actualizá la página y volvé a intentarlo.",
      },
      400,
    );
  }

  try {
    const delivery = await contactDelivery.send({
      to: companyLinks.email.address,
      replyTo: result.data.email,
      inquiry: result.data,
      idempotencyKey: idempotencyKey.toLowerCase(),
    });

    if (delivery.status === "sent") return reply({ status: "sent" }, 200);

    if (delivery.status === "rate_limited") {
      return reply(
        {
          status: "error",
          message:
            "El servicio de envío alcanzó su límite temporal. Esperá unos minutos y volvé a intentarlo, o escribinos por email.",
        },
        429,
        { "Retry-After": "60" },
      );
    }

    return reply(
      {
        status: "error",
        message:
          "El envío del formulario todavía no está disponible. Tu consulta no fue enviada.",
      },
      503,
    );
  } catch {
    return reply(
      {
        status: "error",
        message:
          "No pudimos confirmar el envío. Tus datos siguen en el formulario para que puedas volver a intentarlo.",
      },
      502,
    );
  }
}
