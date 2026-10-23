# Contact form

The Contacto form submits JSON to `POST /api/contact`. Name/company, email and
message are required; phone is optional. Shared validation runs in the browser
and on the server, with limits of 120, 254, 4000 and 40 characters respectively.
The endpoint limits the actual request body to 32 KiB, rejects cross-origin
browser requests and checks a hidden honeypot field.

The browser prevents concurrent submissions, disables the controls during a
request and times out after 15 seconds without automatically retrying. Errors
preserve all entered values. Only a confirmed `sent` response clears the form
and displays the success message. No-JavaScript submissions use POST rather
than putting personal data in the URL.

## Resend delivery

`src/lib/contact-delivery.ts` sends plain-text mail through the Resend REST API
using the built-in server-side `fetch`, with an eight-second timeout and no
automatic retry. It requires the private environment variables `RESEND_API_KEY`
and `RESEND_EMAIL_DOMAIN`; the domain must be `argen-pel.com.ar`. Missing or
invalid configuration returns HTTP 503 without attempting delivery. Never add a
`NEXT_PUBLIC_` prefix to these variables or commit their secret values.

The Vercel Marketplace integration provides both variables to the connected
`argenpel` project for Production and Preview. Confirm their names in project
settings after connecting. These variables are managed by the integration; use
Vercel's `Rotate Integration Secrets` action to replace the managed key. New
deployments receive the updated values. Local tests mock the credentials and
provider; they do not need production secrets. For local real-delivery testing,
configure a separate development key in an ignored `.env.local` file.

The recipient is fixed on the server to `companyLinks.email.address`
(`ofertas@argen-pel.com.ar`). The From address is
`Argenpel Web <web@argen-pel.com.ar>` and Reply-To is the validated visitor email.
Resend authenticates the domain; this does not create a mailbox for `web`.
Replies go to the visitor through the company's existing mail service.

Only a successful provider response with an email ID produces HTTP 200 and
`status: "sent"`. This acknowledges submission to Resend, not inbox delivery.
Provider rate limits produce HTTP 429; other provider failures produce HTTP 502
without exposing private details. A firewall 429 can be non-JSON; the browser
still displays a retry message and keeps all values. This application does not
persist inquiries or log personal data. The email link remains a fallback.

## Duplicate handling

Each valid browser submission includes a UUID v4 in the `Idempotency-Key`
header. The server validates and canonicalizes it, then prefixes it with
`argenpel-contact/` for Resend. The browser retains the key for an unchanged
normalized inquiry after an error or timeout. Changing the inquiry or receiving
confirmed success creates a new key on the next submission.

The email body is deterministic, so a retry uses the same provider payload and
key. [Resend retains idempotency keys for 24 hours](https://resend.com/docs/dashboard/emails/idempotency-keys).
The browser keeps its pending submission only in memory: reloading the page or
using another tab creates a new key. Idempotency does not replace abuse controls.

## Firewall

The Vercel rule `contact-form-rate-limit` is configured outside this repository.
It matches both method `POST` and exact path `/api/contact`, using a fixed window
of 10 requests per 600 seconds per IP and the `Too Many Requests (429)` action.
Firewall counters are regional; this is not a strict global request limit.
No in-memory server counter is used.

On 2026-10-23, the rule was tested in Log mode and then activated with HTTP 429.
The final bounded test used empty JSON bodies: the first 10 requests reached the
unpublished API route and returned HTTP 404; request 11 was blocked with HTTP 429.
The home and Contacto pages still returned HTTP 200, including a Contacto request
after the block. No mail was sent and no application code was deployed for this
test. Real provider and inbox delivery checks remain pending DNS verification.

## DNS and activation

The web domains and company inbox remain separate from the Resend sender setup.
Humberto manages the existing authoritative DNS and mail hosting. Give him the
actual Resend sending records (DKIM and SPF/return-path) shown for the selected
region. Keep existing nameservers and company mail routing. Resend receiving
must stay disabled; do not replace the root MX records for the current inbox.

Before public activation:

1. Verify `argen-pel.com.ar` in Resend after Humberto adds its sending records.
   Inspect existing SPF records to avoid publishing duplicate SPF policies at
   the same DNS name. Keep the current mail hosting active.
2. Confirm the integration's private variables exist in the intended Vercel
   environments. Set `NEXT_PUBLIC_SITE_URL=https://argen-pel.com.ar` for
   Production when the domain is ready for public launch.
3. Confirm the tested Vercel Firewall rule remains enabled with the configuration
   described above before activating the form.
4. Verify real receipt at `ofertas@argen-pel.com.ar`, spam placement, and replying
   to the visitor. Test an unchanged retry after an uncertain response and check
   that the provider sends one email. Review provider retention settings.
5. Publish only with the user's authorization. Provisioning the integration or
   passing mocked checks does not establish deployment or real inbox delivery.

## Local verification

Run `npm test`, `npm run typecheck`, `npm run lint` and `npm run build` using
Node 24. Validate desktop and mobile rendering, keyboard navigation, inline
errors, unavailable responses, retry keys, and rate-limit feedback. Success and
provider-error tests use mocks; they do not send mail.
