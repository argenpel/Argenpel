"use client";

import { useRef, useState, useSyncExternalStore, type FormEvent } from "react";

import { companyLinks } from "@/data/company";
import {
  contactLimits,
  validateContactInquiry,
  type ContactErrors,
  type ContactField,
  type ContactResponse,
} from "@/lib/contact";
import { cn } from "@/lib/utils";

const fieldClassName =
  "contact-field min-h-12 w-full rounded-md border-0 border-b-2 border-brand bg-surface px-3 text-base text-ink outline-none transition-colors focus:border-brand-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-dark focus-visible:outline-solid";

function subscribeToFrame() {
  return () => {};
}

function isInPortfolioFrame() {
  return window.self !== window.top;
}

function standaloneOnServer() {
  return false;
}

function FieldError({
  field,
  message,
}: {
  field: ContactField;
  message?: string;
}) {
  return message ? (
    <span
      className="text-sm font-normal text-red-800"
      id={`contact-${field}-error`}
    >
      {message}
    </span>
  ) : null;
}

export function ContactForm() {
  const readOnly = useSyncExternalStore(
    subscribeToFrame,
    isInPortfolioFrame,
    standaloneOnServer,
  );
  const [errors, setErrors] = useState<ContactErrors>({});
  const [feedback, setFeedback] = useState<{
    kind: "idle" | "sending" | "success" | "error";
    message: string;
  }>({
    kind: "idle",
    message: "",
  });
  const submitting = useRef(false);
  const retrySubmission = useRef<{ body: string; key: string } | null>(null);
  const pending = feedback.kind === "sending";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isInPortfolioFrame() || submitting.current) return;

    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    const validation = validateContactInquiry(values);

    if (!validation.ok) {
      setErrors(validation.fields);
      setFeedback({ kind: "error", message: "Revisá los campos indicados." });
      const field = Object.keys(validation.fields)[0];
      const control = form.elements.namedItem(field);
      if (control instanceof HTMLElement) control.focus();
      return;
    }

    submitting.current = true;
    setErrors({});
    setFeedback({ kind: "sending", message: "Enviando tu consulta…" });
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15_000);

    try {
      const body = JSON.stringify({
        ...validation.data,
        website: values.website,
      });

      // Retry the same inquiry with the same key after an uncertain response.
      if (retrySubmission.current?.body !== body) {
        retrySubmission.current = { body, key: crypto.randomUUID() };
      }

      const response = await fetch("/api/contact", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": retrySubmission.current.key,
        },
        body,
        signal: controller.signal,
      });

      // Firewall rate limits can return a non-JSON response before the API runs.
      if (response.status === 429) {
        setFeedback({
          kind: "error",
          message:
            "El envío alcanzó un límite temporal. Esperá unos minutos y volvé a intentarlo, o escribinos por email. Tus datos siguen en el formulario.",
        });
        return;
      }

      const result: ContactResponse = await response.json();

      if (response.ok && result.status === "sent") {
        form.reset();
        retrySubmission.current = null;
        setFeedback({
          kind: "success",
          message: "Tu consulta fue enviada. Te responderemos a la brevedad.",
        });
      } else {
        setErrors(result.status === "error" ? (result.fields ?? {}) : {});
        setFeedback({
          kind: "error",
          message:
            result.status === "error"
              ? result.message
              : "No pudimos confirmar el envío. Tus datos siguen en el formulario.",
        });
      }
    } catch {
      setFeedback({
        kind: "error",
        message:
          "No pudimos confirmar el envío. Tus datos siguen en el formulario.",
      });
    } finally {
      clearTimeout(timeout);
      submitting.current = false;
    }
  }

  function errorAttributes(field: ContactField) {
    return {
      "aria-invalid": Boolean(errors[field]),
      "aria-describedby": errors[field] ? `contact-${field}-error` : undefined,
    };
  }

  const fields = (
    <>
      <h2
        className="min-h-[90px] max-w-[535px] text-xl leading-[30px] font-semibold lg:min-h-0 lg:w-[calc(100%+14px)] lg:text-2xl lg:leading-[31px]"
        id="contact-form-heading"
      >
        {readOnly
          ? "Contacto · Vista de solo lectura"
          : "Contanos qué necesitás y te responderemos a la brevedad."}
      </h2>

      <fieldset
        className="mt-[26px] grid min-w-0 gap-[25px] lg:mt-4 lg:gap-[14px]"
        disabled={readOnly || pending}
      >
        <label className="grid gap-[7px] text-sm leading-5 font-medium lg:gap-1 lg:text-base lg:font-semibold lg:tracking-[0.012em]">
          Nombre y empresa
          <input
            {...errorAttributes("name")}
            autoComplete="name"
            className={cn(fieldClassName, "lg:min-h-[44px]")}
            maxLength={contactLimits.name}
            name="name"
            required
            type="text"
          />
          <FieldError field="name" message={errors.name} />
        </label>
        <label className="grid gap-[7px] text-sm leading-5 font-medium lg:gap-[3px] lg:text-base lg:font-semibold lg:tracking-[0.012em]">
          Email
          <input
            {...errorAttributes("email")}
            autoComplete="email"
            className={cn(fieldClassName, "lg:min-h-[43px]")}
            maxLength={contactLimits.email}
            name="email"
            required
            type="email"
          />
          <FieldError field="email" message={errors.email} />
        </label>
        <label className="grid gap-[7px] text-sm leading-5 font-medium lg:gap-1 lg:text-base lg:font-semibold lg:tracking-[0.012em]">
          Teléfono (opcional)
          <input
            {...errorAttributes("phone")}
            autoComplete="tel"
            className={cn(fieldClassName, "lg:min-h-[43px]")}
            maxLength={contactLimits.phone}
            name="phone"
            type="tel"
          />
          <FieldError field="phone" message={errors.phone} />
        </label>
        <label className="grid gap-[7px] text-sm leading-5 font-medium lg:gap-[3px] lg:text-base lg:font-semibold lg:tracking-[0.012em]">
          Mensaje / comentario
          <textarea
            {...errorAttributes("message")}
            className={cn(
              fieldClassName,
              "min-h-[107px] resize-y py-3 lg:min-h-[84px]",
            )}
            maxLength={contactLimits.message}
            name="message"
            required
          />
          <FieldError field="message" message={errors.message} />
        </label>
        <div aria-hidden="true" className="hidden">
          <label htmlFor="contact-website">Sitio web</label>
          <input
            autoComplete="off"
            id="contact-website"
            name="website"
            tabIndex={-1}
            type="text"
          />
        </div>
      </fieldset>
    </>
  );

  if (readOnly) {
    return (
      <section
        aria-labelledby="contact-form-heading"
        className="mx-auto w-full max-w-[665px] min-w-0 px-6 pt-[34px] pb-[45px] lg:mx-0 lg:min-h-[575px] lg:bg-border/35 lg:pt-[39px] lg:pr-[79px] lg:pb-[38px] lg:pl-[65px]"
        data-readonly-contact
      >
        {fields}
        <p className="mt-4 text-sm leading-5 text-ink">
          Los campos no se pueden completar en el visor.
        </p>
        <a
          className="mt-3 inline-flex min-h-12 items-center rounded-full bg-brand px-7 text-sm font-medium text-surface focus-visible:outline-2 focus-visible:outline-offset-2"
          href="https://argen-pel.com.ar/contacto"
          target="_blank"
          rel="noopener noreferrer"
        >
          Abrir contacto en Argen Pel <span aria-hidden="true">&nbsp;↗</span>
        </a>
      </section>
    );
  }

  return (
    <form
      action="/api/contact"
      data-site-contact
      aria-busy={pending}
      aria-labelledby="contact-form-heading"
      className="mx-auto w-full max-w-[665px] min-w-0 px-6 pt-[34px] pb-[45px] lg:mx-0 lg:min-h-[575px] lg:bg-border/35 lg:pt-[39px] lg:pr-[79px] lg:pb-[38px] lg:pl-[65px]"
      noValidate
      method="post"
      onSubmit={handleSubmit}
    >
      {fields}
      <button
        className="mt-[30px] inline-flex min-h-12 w-full items-center justify-center rounded-full bg-brand px-7 text-sm leading-5 font-medium text-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-dark focus-visible:outline-solid disabled:cursor-wait disabled:opacity-70 lg:mt-[22px] lg:ml-auto lg:flex lg:w-[207px] lg:px-6 lg:text-base lg:font-semibold lg:tracking-[0.012em] lg:whitespace-nowrap"
        disabled={pending}
        type="submit"
      >
        {pending ? "ENVIANDO…" : "ENVIAR CONSULTA"}
      </button>

      <div aria-atomic="true" aria-live="polite">
        {feedback.message ? (
          <p
            className={cn(
              "mt-4 text-sm leading-5",
              feedback.kind === "error" ? "text-red-800" : "text-ink",
            )}
          >
            {feedback.message}
          </p>
        ) : null}
      </div>
      <p className="mt-3 text-sm leading-5 text-ink">
        También podés escribirnos a{" "}
        <a
          className="break-words underline underline-offset-2"
          href={companyLinks.email.url}
        >
          {companyLinks.email.address}
        </a>
        .
      </p>
    </form>
  );
}
