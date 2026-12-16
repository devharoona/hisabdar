const origin = "https://hisabdar.vercel.app";
const currency = new Intl.NumberFormat("en-IN", {
  currency: "INR",
  style: "currency",
});
const dateFormat = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Kolkata",
});
const esc = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
function clean(value, fallback = "") {
  return typeof value === "string"
    ? value
        .replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, " ")
        .trim()
        .slice(0, 150) || fallback
    : fallback;
}
function money(n) {
  if (!Number.isFinite(n)) throw Error("Missing amount");
  return currency.format(n);
}
function date(v) {
  if (!v || isNaN(Date.parse(v))) throw Error("Missing date");
  return dateFormat.format(new Date(v));
}
function layout({
  subject,
  preview,
  title,
  body,
  rows = [],
  code,
  action,
  href,
  note,
}) {
  const table =
    'role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"';
  const font = "font-family:Geist,Arial,Helvetica,sans-serif;";
  const detail = rows
    .map(
      ([label, value]) =>
        '<tr><td style="padding:12px 6px;border-bottom:1px solid #e4dfd1;color:#68685e;font-size:14px">' +
        esc(label) +
        '</td><td align="right" style="padding:12px 6px;border-bottom:1px solid #e4dfd1;font-size:15px;font-weight:bold;overflow-wrap:anywhere">' +
        esc(value) +
        "</td></tr>",
    )
    .join("");
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(subject)}</title>
 <style>@media(max-width:480px){.pad{padding:20px!important}.outer{padding:10px!important}h1{font-size:29px!important}}</style></head>
 <body style="margin:0;background:#faf8f1;color:#252921;${font}"><div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(preview)}</div>
 <table ${table} bgcolor="#faf8f1"><tr><td class="outer" align="center" style="padding:32px 12px">
 <!--[if mso]><table role="presentation" width="580"><tr><td><![endif]-->
 <table ${table} bgcolor="#fffef9" style="width:100%;max-width:580px;table-layout:fixed;border:1px solid #e4dfd1;border-top:5px solid #f2d488;border-radius:16px;${font}">
 <tr><td class="pad" style="padding:26px 34px;border-bottom:1px solid #e4dfd1;font-size:23px;font-weight:bold;letter-spacing:-1px"><img alt="" src="${origin}/mail-mark.png" width="36" height="36" style="vertical-align:middle;border:0"> &nbsp;Hisabdar</td></tr>
 <tr><td class="pad" style="padding:32px 34px;overflow-wrap:anywhere;word-break:break-word">
 <h1 style="font:normal 34px/1.15 Newsreader,Georgia,serif;letter-spacing:-1px;margin:0 0 16px">${esc(title)}</h1>
 <p style="margin:0 0 20px;color:#45483f;font-size:16px;line-height:1.6">${esc(body)}</p>
 ${code ? '<div style="background:#f8eaca;border-radius:10px;text-align:center;font-size:30px;letter-spacing:5px;font-weight:bold;padding:20px 0">' + esc(code) + "</div>" : ""}
 ${detail ? "<table " + table + ' style="table-layout:fixed">' + detail + "</table>" : ""}
 ${href ? '<table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:24px"><tr><td bgcolor="#f2d488" style="border-radius:9px;padding:14px 22px"><a style="font-size:15px;color:#312916;text-decoration:none;font-weight:bold" href="' + esc(href) + '">' + esc(action) + "</a></td></tr></table>" : ""}
 <p style="margin:22px 0 0;font-size:14px;line-height:1.6;color:#68685e">${esc(note)}</p></td></tr>
 <tr><td class="pad" style="padding:22px 34px;background:#f4f0e4;color:#5c5d53;font-size:12px;line-height:1.6">Hisabdar &nbsp; / &nbsp; Business accounting<br>Never share your password or one-time code with anyone.</td></tr></table>
 <!--[if mso]></td></tr></table><![endif]--></td></tr></table></body></html>`;
  const text = [
    title,
    body,
    code,
    ...rows.map(([k, v]) => k + ": " + v),
    href && action + " — " + href,
    note,
    "Hisabdar · Never share your password or one-time code.",
  ]
    .filter(Boolean)
    .join("\n\n");
  return { subject, html, text };
}
function render(kind, d = {}) {
  const business = clean(d.business, "Your business"),
    person = clean(d.name, "there");
  const customer = [
    "reminder",
    "received",
    "statement",
    "transaction",
  ].includes(kind);
  if (customer && !/^[a-f0-9]{64}$/.test(d.ticket || ""))
    throw Error("Missing account reference");
  const account = {
    action: "View secure details",
    href: origin + "/#mail/" + d.ticket,
    note: "To view details within 7 days, sign in or register with this address and verify it in Settings. For corrections, contact the business directly.",
  };
  if (["verification", "reset"].includes(kind)) {
    if (typeof d.code !== "string" || !/^\d{6}$/.test(d.code))
      throw Error("Missing code");
    const reset = kind === "reset";
    return layout({
      subject: reset
        ? "Reset your Hisabdar password"
        : "Verify your Hisabdar email",
      title: reset ? "Reset your password" : "Verify your email",
      preview: "Your one-time code expires in 10 minutes.",
      body: reset
        ? "Enter this code on the password reset screen. It expires in 10 minutes."
        : "Enter this code in Hisabdar Settings within 10 minutes to confirm your email address.",
      code: d.code,
      note: "If you did not request this code, you can ignore this email.",
    });
  }
  switch (kind) {
    case "welcome":
      return layout({
        subject: "Welcome to Hisabdar",
        title: "Your books are ready",
        preview: "Start with a customer, then record your first sale.",
        body:
          "Your email is verified for " +
          business +
          ". Add a customer to start a ledger, create an invoice or record a payment.",
        action: "Open my books",
        href: origin + "/#customers",
        note: "You can download a backup at any time in Settings.",
      });
    case "security":
      return layout({
        subject: "Your Hisabdar password changed",
        title: "Password changed",
        preview: "Your earlier sessions have been signed out.",
        body:
          "Your password changed on " +
          date(d.date) +
          ". All previous sessions have been revoked.",
        href: origin,
        action: "Go to Hisabdar",
        note: "If this was not you, secure your email account and use Forgot password immediately.",
      });
    case "reminder":
      return layout({
        ...account,
        subject: "Payment reminder from Hisabdar",
        title: "Payment reminder",
        preview: "Review the outstanding balance on your account.",
        body:
          "Hello " +
          person +
          ", " +
          business +
          " has requested payment of the balance below. Please check it against your records.",
        rows: [
          ["Amount due", money(d.balance)],
          ["As of", date(d.date)],
        ],
        note:
          account.note +
          " If you have already paid, please check with the business before paying again.",
      });
    case "received":
      return layout({
        ...account,
        subject: "Payment receipt from Hisabdar",
        title: "Payment received",
        preview: "A payment has been recorded on your account.",
        body: business + " recorded your payment. Thank you, " + person + ".",
        rows: [
          ["Amount received", money(d.amount)],
          ["Payment date", date(d.date)],
          ["Receipt", clean(d.ref, "On account")],
        ],
      });
    case "transaction":
      return layout({
        ...account,
        subject: "Invoice confirmation from Hisabdar",
        title: "Sale recorded",
        preview: "Review your invoice and due date.",
        body:
          business +
          " recorded an invoice for " +
          person +
          ". This is a sale confirmation, not proof of payment.",
        rows: [
          ["Invoice", clean(d.ref, "—")],
          ["Total", money(d.amount)],
          ["Invoice date", date(d.date)],
          ["Due date", date(d.dueDate)],
        ],
      });
    case "statement":
      return layout({
        ...account,
        subject: "Your Hisabdar account statement",
        title: "Account statement",
        preview: "Review your sales, receipts and closing balance.",
        body: business + " · " + person + " · Through " + date(d.date),
        rows: [
          ["Total sales", money(d.sales)],
          ["Payments received", money(d.received)],
          [
            d.balance < 0 ? "Credit" : "Balance due",
            money(Math.abs(d.balance)),
          ],
        ],
      });
    case "report":
      return layout({
        subject: "Your monthly Hisabdar report",
        title: "Monthly business report",
        preview: "Your sales, collections, costs and cash flow for the month.",
        body: business + " · " + date(d.start) + " – " + date(d.end),
        rows: [
          ["Invoiced sales", money(d.sales)],
          ["Collections", money(d.received)],
          ["Expenses and bills", money(d.cost)],
          ["Profit / loss", money(d.sales - d.cost)],
          ["Net cash flow", money(d.cash)],
        ],
        href: origin + "/#reports",
        action: "View reports",
        note: "Profit includes supplier bills. Cash flow uses actual payouts and direct expenses.",
      });
    default:
      throw Error("Unsupported template");
  }
}
module.exports = { render, money, date };
