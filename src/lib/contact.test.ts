import { describe, expect, it } from "vitest";

import { contactLimits, validateContactInquiry } from "@/lib/contact";

const inquiry = {
  name: "Ana - Empresa",
  email: "ana@example.com",
  phone: "",
  message: "Quisiera consultar por bobinas industriales.",
};

describe("contact inquiry validation", () => {
  it("normalizes whitespace and accepts an omitted optional phone", () => {
    expect(
      validateContactInquiry({
        ...inquiry,
        name: " Ana - Empresa ",
        phone: undefined,
      }),
    ).toEqual({
      ok: true,
      data: inquiry,
    });
  });

  it.each([null, [], "consulta", { name: 42 }, { ...inquiry, message: {} }])(
    "rejects malformed input without throwing: %j",
    (input) => {
      expect(validateContactInquiry(input).ok).toBe(false);
    },
  );

  it.each(["name", "email", "message"] as const)(
    "requires %s beyond whitespace",
    (field) => {
      expect(
        validateContactInquiry({ ...inquiry, [field]: "   " }),
      ).toMatchObject({
        ok: false,
        fields: { [field]: "Completá este campo." },
      });
    },
  );

  it.each([
    "ana@",
    "ana@@example.com",
    "ana@example",
    "ana@example.com\r\nBcc: other@example.com",
  ])("rejects invalid email or header injection: %s", (email) => {
    expect(validateContactInquiry({ ...inquiry, email }).ok).toBe(false);
  });

  it("accepts a local phone and multiline Unicode messages", () => {
    expect(
      validateContactInquiry({
        ...inquiry,
        phone: "+54 (11) 1234-5678",
        message: "¡Hola!\nNecesitamos información.",
      }).ok,
    ).toBe(true);
    expect(
      validateContactInquiry({ ...inquiry, phone: "llamar mañana" }).ok,
    ).toBe(false);
  });

  it.each(Object.keys(contactLimits) as (keyof typeof contactLimits)[])(
    "rejects %s exceeding its limit",
    (field) => {
      expect(
        validateContactInquiry({
          ...inquiry,
          [field]: "a".repeat(contactLimits[field] + 1),
        }).ok,
      ).toBe(false);
    },
  );
});
