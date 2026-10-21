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

## Delivery is intentionally disconnected

`src/lib/contact-delivery.ts` currently returns `unavailable`. Valid requests
receive HTTP 503 with an explicit message that the inquiry was not sent. No
emails are sent, inquiries stored, or personal data logged by this code.
The existing email link remains available as a fallback.

When the company confirms the sending service:

1. Connect its server-side API in `contactDelivery.send`. Keep credentials out of
   the client bundle and repository.
2. Keep the recipient fixed to `companyLinks.email.address`
   (`ofertas@argen-pel.com.ar`) and use the validated visitor email as Reply-To.
   Use an authenticated company address as From.
3. Return `sent` only after the provider acknowledges the submission. Verify real
   inbox delivery and replies separately; an API acknowledgement is not inbox
   delivery evidence.
4. Configure provider abuse controls or a shared rate limiter before public
   activation. The current honeypot and browser concurrency guard are not a
   distributed rate limit or cross-request idempotency guarantee.
5. Test real delivery, rejection, timeout and duplicate handling in a preview.
   Review provider retention and resolve public-launch settings before publishing.

## Local verification

Run `npm test`, `npm run typecheck`, `npm run lint` and `npm run build` using
Node 24. Validate desktop and mobile rendering, keyboard navigation, inline
errors, and the expected unavailable response. Success and provider-error
tests use mocks; they do not send mail.
