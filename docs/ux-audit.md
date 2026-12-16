# Hisabdar UX audit · 16 December 2026

Baseline 33a2439. Evidence includes the production browser and API walkthroughs in this session, Chrome print tests with synthetic data, and source review of every page, the shared layout, storage, exports and API models. Mobile and accessibility findings are from code inspection. No Lighthouse score, screen-reader pass or physical-device test is claimed.

## Priority 1 · Preserve the books

| Location | Current behaviour and risk | Acceptance check |
| --- | --- | --- |
| Overview and Reports | Dashboard counts payments. Reports counts fully paid invoices and labels the result sales. A partial payment can disappear from reports. | A ₹1,000 invoice with ₹400 collected and ₹100 expense shows ₹1,000 billed, ₹400 collected, ₹300 net cash flow and ₹600 due in both views. Explain profit basis separately. |
| Outstanding | Account-wide subtraction offsets one customer's credit against another's debt. | A ₹200 credit and a ₹500 debt appear separately. Reminders use only the positive balance. |
| Customer ledger | Editing a sale replaces the entire items array with one entry. | Open the full item editor for multi-line sales. Preserve all untouched IDs, dates, descriptions and amounts. |
| Invoices and Jama | Mark paid creates a payment and then changes status in another request. Manual payments can be unallocated. A retry can double collect. | Show allocated, unallocated and remaining amounts. Make settlement idempotent, reconcile on failure and never guess where unallocated payments belong. |
| All entry forms | Dialogs close before asynchronous writes succeed. Numeric fields lack consistent paise steps. | Preserve input and focus after failure. Accept ₹0.01. Prevent duplicate submission. Confirm success only after the server responds. |
| Session and loading | Sync badge is unconditional. Logout leaves the previous data in component state. Slow loading can expose stale figures. | Reset immediately on session change, ignore old responses, distinguish loading, empty, failed and saved states. No demo records. |
| Deletion | Customer deletion retains financial history but removes its ledger entry point. Bulk invoice deletion can prompt once per row. | Keep historical access, explain dependencies before deletion, confirm a batch once and report individual failures. |

## Page and workflow inventory

| Surface | Friction | Redesign target |
| --- | --- | --- |
| Sign in and register | Mode switch is below the form. Labels lack programmatic association. Password rules emerge late. | Give each mode a clear heading, visible password requirements, autofill support, reveal control and announced errors. Preserve 12–128 character validation. |
| Navigation | Six screens share a drawer. Selection exists only in React state. Refresh loses context. | Stable routes, browser Back, current page indication, business identity, keyboard search, quick entry and reachable logout. |
| Dashboard | Four equal all-time totals hide priority. Expenses and sales occupy separate lists. | Period comparison, cash trend, overdue follow-up, dated activity and a clear first-entry path. Suppress meaningless percentages when there is no baseline. |
| Hisab Books | Name and phone search exists. Customer tiles grow indefinitely. Email search has no matching entry field. | Searchable contact list, due and credit filters, visible balance direction, edit details, retained local terms Udhar and Jama. |
| Ledger detail | Wide running-balance table and hover-only row actions. Same-day entries need stable ordering. | Mobile timeline, running balance, accessible edit and delete, sale and receipt actions, statement PDF and WhatsApp draft with recipient review. |
| Invoices | Customer prerequisite blocks creation. Incomplete draft lines can be dropped. No search or aging filter. | Inline customer creation, line editor, due-date defaults, total review, sticky sortable headings, visible selection scope, paid and overdue badges, PDF and settlement. |
| Expenses | All-time total and categories lack date context. Hover controls are hard to discover. | Period and category filters, amount sorting, visible row menu, repeat entry and confirmed deletion. |
| Reports | Two aggregate bars and a pie obscure movement over time. No equivalent chart data table. | Time-series comparison, cash and profit definitions, category drill-down, accessible values and matching dates across views. |
| Settings | Google Sheets label suggests integration. The action downloads CSV. JSON backup has no restore flow. | Name files and contents accurately, retain both downloads, separate appearance and account controls. Avoid implying restore or cloud sync. |
| Print and sharing | Separate invoice and statement templates work. WhatsApp opens an external draft. | Keep print-only separation. Test paid, pending, long documents and receipts. Verify drafts without sending. |
| Suppliers and receipts | Models cover customers, sales, incoming payments and expenses. There are no supplier bills or outgoing payments. | Generate receipts from persisted payments. Supplier balances require separate bills and payments, ownership checks, export coverage and explicit expense reconciliation. |

## Interaction and quality gates

- At 320, 390, 768 and 1440 px check long business names, large INR values, keyboard open, safe areas, landscape and 200% zoom. Replace scrolling transaction tables on phones with labelled cards. Keep actions visible without hover.
- Test keyboard-only operation, labelled controls, modal focus containment and return, Escape, live save/error announcements, meaningful icon names, status text alongside colour, reduced motion and contrast in both themes.
- Replace runtime Tailwind CDN and remote font dependency with compiled styles and local assets. Retain lazy reports, split heavy routes, measure production JS and run mobile Lighthouse against sign-in and a populated dashboard. Target 90+ and record actual scores.
- Recheck ownership with two isolated accounts, failure and retry, fractional amounts, partial payments, duplicate submissions, exports, PDFs, mobile navigation and session expiry before promotion. Keep fixtures outside live books.
