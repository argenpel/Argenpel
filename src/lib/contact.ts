export const contactLimits = {
  name: 120,
  email: 254,
  phone: 40,
  message: 4000,
} as const;

export type ContactField = keyof typeof contactLimits;
export type ContactInquiry = Record<ContactField, string>;
export type ContactErrors = Partial<Record<ContactField, string>>;

export type ContactResponse =
  | { status: "sent" }
  | { status: "error"; message: string; fields?: ContactErrors };

export function validateContactInquiry(
  input: unknown,
): { ok: true; data: ContactInquiry } | { ok: false; fields: ContactErrors } {
  const source =
    input && typeof input === "object" && !Array.isArray(input)
      ? (input as Record<string, unknown>)
      : {};
  const data: ContactInquiry = { name: "", email: "", phone: "", message: "" };
  const fields: ContactErrors = {};

  for (const field of Object.keys(contactLimits) as ContactField[]) {
    const value = source[field];

    if (field === "phone" && value === undefined) continue;

    if (typeof value !== "string") {
      fields[field] = "Ingresá un valor válido.";
      continue;
    }

    data[field] = value.trim();

    if (value.length > contactLimits[field]) {
      fields[field] = `Usá hasta ${contactLimits[field]} caracteres.`;
    } else if (field !== "phone" && !data[field]) {
      fields[field] = "Completá este campo.";
    } else if (field !== "message" && /[\r\n\u0000]/.test(data[field])) {
      fields[field] = "Ingresá el valor en una sola línea.";
    }
  }

  if (
    data.email &&
    !fields.email &&
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)
  ) {
    fields.email = "Ingresá un email válido.";
  }

  if (
    data.phone &&
    !fields.phone &&
    (!/^[+\d\s()./-]+$/.test(data.phone) ||
      data.phone.replace(/\D/g, "").length < 6)
  ) {
    fields.phone = "Ingresá un teléfono válido o dejá el campo vacío.";
  }

  return Object.keys(fields).length
    ? { ok: false, fields }
    : { ok: true, data };
}
