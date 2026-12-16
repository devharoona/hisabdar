# Hisabdar transactional email

## Production release

1. Verify the sending domain in Resend, including the DNS records shown for that domain. Use a sending-only key scoped to that domain. Set RESEND_API_KEY and EMAIL_FROM (for example Hisabdar <accounts@example.com>) only in Vercel Production. Keep JWT_SECRET stable, secret and at least 32 characters. Use a production MONGO_URI with permission to create the MailEvent collection and TTL index. Neither mail variable belongs in Vite.
2. Verify the canonical HTTPS origin in backend/mail/templates.js and the public PNG path. The current origin is https://hisabdar.vercel.app. Do not build email links from request headers.
3. Run the checks below. Release through the connected GitHub main branch and check the Vercel alias, /api/health and /mail-mark.png. Vercel must expose VERCEL=1 and VERCEL_ENV=production. A new deployment picks up changed environment variables. MAIL_SIMULATE=true disables external delivery. Development, preview and tests always simulate. Do not point preview at production data.
4. Use a controlled internal mailbox for the first manual production check. Sign in, open Settings, send a verification code and verify. Check Resend delivery events and the welcome email. Check Forgot password, reset and the change alert. Confirm a previous session loses access. Do not use customer accounts for smoke tests.
5. Configure Vercel Firewall limits on /api/mail/* and /api/auth/* and monitor provider rejections, bounce and complaint events in Resend. If misconfigured, remove the sender key and redeploy to fail closed. Avoid recording request bodies, URL tickets, credentials, recipient addresses or financial values in telemetry.

## Delivery and access

| Trigger | Recipient and behavior |
| --- | --- |
| Settings → Send verification code | Account email. Verify within ten minutes. Five guesses and a one-minute resend cooldown. |
| Successful verification | Welcome email. Existing users keep access to the ledger without verification. |
| Forgot password and successful reset | Code to the account email, then a security notification. A delivery failure does not reveal whether the account exists. |
| Customer → Email reminder | Saved contact email. Positive current balance only. |
| Customer statement or invoice or receipt preview | Explicit confirmation sends an account summary, sale confirmation or payment receipt to the saved address. |
| Settings → Email last month's report | Verified owner, previous complete IST calendar month. On demand only. |

Customer links use an opaque seven-day reference. A recipient must register or sign in with the same address, verify in Settings and reopen the link. The server checks the current contact address and originating business on each read. The link shows a restricted current summary, not access to the business ledger. Email bodies contain the financial summary, so double-check the address. No payment links, tracking scripts, scheduled campaigns or PDF attachments are added.

MongoDB enforces fixed hourly limits of 30 business send requests, eight customer sends per recipient, five verification requests per account and five recovery requests per address. Retries and duplicates may consume quota. A customer event is deduplicated per owner, recipient, document, message type and Indian calendar day. A monthly report is deduplicated per reporting month. Accepted messages do not imply inbox delivery. Resend sees a stable idempotency key for each exact retry. Transient network errors, timeouts, 429s and selected server errors get at most three attempts within the request. Long Retry-After delays and permanent failures stop retries. There is no background queue or automatic replay of failed notifications. Security and welcome delivery failures never undo the password or verification change.

## Local verification

Run from the repository root with Node 22.18 or newer.

```sh
npm ci --prefix backend
npm ci --prefix frontend
npm test --prefix backend
node --test frontend/ledger.test.mjs
npm run build --prefix frontend
```

The optional integration suite needs Chrome, playwright-core installed in the backend test environment (npm install --prefix backend --no-save --package-lock=false playwright-core), and MAIL_TEST_MONGO_URI pointing to a disposable Atlas cluster or replica set. Run node backend/test/mail.integration.cjs from the repo root. It creates and drops a random hqa_ database, uses synthetic records and tests in-memory email delivery. Its test account credentials and OTPs are never printed. The simulator stores at most 50 messages in backend/mail/delivery.js inbox in process memory. No public mailbox endpoint exists.

For service details see [Resend email API](https://resend.com/docs/api-reference/emails/send-email) and [idempotency keys](https://resend.com/docs/dashboard/emails/idempotency-keys).
