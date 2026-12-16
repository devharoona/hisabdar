# Hisabdar · Ledger design system

The workspace uses light gold for the action that changes the current record. Cream surfaces, fine rules and right-aligned numerals keep dense financial views readable. The mark combines two ledger columns with the crossbar of an H. The sign-in landscape uses original SVG paths, contour lines and a gold sun.

## Tokens

| Role | Light | Dark |
| --- | --- | --- |
| Canvas | #FAF8F1 | #191A17 |
| Paper | #FFFEF9 | #22241F |
| Sidebar | #F4F0E4 | #1D1E1A |
| Primary | #F2D488 | #F2D488 |
| Action ink | #342709 | #342709 |
| Body | #252921 | #F9F4E8 |
| Secondary | #68685E | #B8B6A9 |
| Positive | #236049 | #8BD9B6 |
| Attention | #765419 | #EFCE80 |
| Negative | #AE3930 | #FFA497 |

Newsreader 500 titles scale from 34 to 46 px. Geist Variable handles tabular INR amounts and controls. Body 14 px, supporting labels 12–13 px, section titles 17–22 px. Use 4 px spacing increments, 16 px grid gaps, 9 px control corners and 16 px panels. Gold buttons use dark text in both themes.

## Components and motion

The icon registry in frontend/components/ui.tsx maps navigation, transactions and utilities to Lucide SVG, 18 px with 1.75 px strokes. Reuse Brand, Dialog, Empty, IconButton, Tabs and Amount. Text labels or accessible names accompany icons. Use primary, bordered, link and danger buttons. Native inputs, dropdowns, progress, dates, checkboxes and modal dialogs preserve keyboard behavior. Records owns table sorting, filters, selection and per-row actions. Use badges with status text.

CSS transitions last 170–220 ms. Spring page entry moves 4 px. Values interpolate over 300 ms. Respect reduced motion. The skeleton is reserved for data loading, and failed requests have a retry path.

## Responsive layout

Desktop uses a 222 px rail. Below 1120 px charts stack and metrics use two columns. At 850 px or below, swap the rail for a bottom bar with central entry action, convert data rows into cards and dock dialogs above the safe area. Print only the selected document.

## Accounting

Date scopes use the device calendar. Receivables and payables are positive contact balances across all dates. Customer credit is separate. The collection score is 100 × (sales − outstanding) / sales, with no score before sales. It describes collection coverage only. Receipts without invoice IDs reduce the contact balance but never automatically settle an invoice. Review older paid records without links before applying a receipt. Supplier bills count in costs, payouts in cash out. Do not also record the same supplier bill as an expense. No tax calculation or inventory valuation is implied.
