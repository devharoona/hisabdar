process.env.NODE_ENV = "test";
process.env.VERCEL_ENV = "preview";
const assert = require("node:assert/strict"),
  { chromium } = require("playwright-core");
const u = new URL(process.env.MAIL_TEST_MONGO_URI);
assert.ok(["mongodb:", "mongodb+srv:"].includes(u.protocol));
u.pathname = "/hqa_" + crypto.randomUUID().replaceAll("-", "");
process.env.MONGO_URI = u.href;
process.env.JWT_SECRET = crypto.randomUUID();
const { app, connectDb } = require("../server"),
  m = require("mongoose");

let browser, base;
async function run() {
  await connectDb();
  assert.ok(m.connection.name.startsWith("hqa_"));
  const wrapper = require("express")();
  wrapper.use(require("express").static("frontend/dist"));
  wrapper.use(app);
  const http = wrapper.listen(0, "127.0.0.1");
  await new Promise((resolve) => http.once("listening", resolve));
  base = "http://127.0.0.1:" + http.address().port;
  assert.equal((await fetch(base + "/api/health")).status, 200);
  async function api(p, body, token, method = "POST", status = 201) {
    const r = await fetch(base + "/api/" + p, {
      method,
      body: JSON.stringify(body),
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token,
      },
    });
    const data = await r.json().catch(() => ({}));
    if (r.status !== status) throw Error(p + " " + r.status + " " + data.error);
    return data;
  }

  const { inbox, Mail, limit } = require("../mail/delivery");
  const email = "owner@example.invalid",
    recipient = "client@example.invalid",
    password = crypto.randomUUID();
  const create = async (email) =>
    (
      await api("auth/register", {
        email,
        password,
        businessName: "Market & Co",
      })
    ).token;
  const a = await create(email),
    b = await create(recipient);
  await api("mail/send", { kind: "report" }, a, "POST", 403);
  const verify = async (token) => {
    await api("mail/verify", {}, token, "POST", 202);
    const code = inbox.at(-1).text.match(/\d{6}/)[0];
    await api("mail/verify", { code }, token, "POST", 200);
    await api("mail/verify", { code }, token, "POST", 400);
  };
  await verify(a);
  await verify(b);
  const c = await api("customers", { name: "Maya Singh", email: recipient }, a),
    date = new Date().toISOString().slice(0,10);
  const i = await api(
    "invoices",
    {
      customerId: c.id,
      customerName: c.name,
      items: [{ description: "Sample", amount: 123456.78 }],
      date,
      dueDate: date,
    },
    a,
  );
  const p = await api(
    "payments",
    { customerId: c.id, invoiceId: i.id, amount: 1000, date },
    a,
  );
  const send = (kind, id, token = a, status = 202, to = recipient) =>
    api("mail/send", { kind, id, recipient: to }, token, "POST", status);
  await send("statement", c.id, b, 404);
  await send("statement", c.id, a, 400, "wrong@example.invalid");
  await send("reminder", c.id);
  const ticket = inbox.at(-1).text.split("#mail/")[1].slice(0, 64);
  assert.equal((await send("reminder", c.id)).duplicate, true);
  const link = "mail/document/" + ticket;
  await api(link, undefined, a, "GET", 404);
  const details = await api(link, undefined, b, "GET", 200);
  assert.equal(details.entries.at(-1)[1], "₹1,22,456.78");
  await Mail.updateOne({ _id: ticket }, { $set: { expires: new Date(1) } });
  await api(link, undefined, b, "GET", 404);
  await send("received", p.id);
  await send("transaction", i.id);
  await send("statement", c.id);
  await send("report");
  await api("auth/forgot-password", { email }, null, "POST", 202);
  const code = inbox.at(-1).text.match(/\d{6}/)[0];
  await api(
    "auth/reset-password",
    { email, code, password: crypto.randomUUID() },
    null,
    "POST",
    204,
  );
  await api("mail/status", undefined, a, "GET", 401);
  assert.equal(new Set(inbox.map((x) => x.subject)).size, 9);
  await limit("test", 1, 3600000);
  await assert.rejects(limit("test", 1, 3600000), { statusCode: 429 });
  console.log(
    "verification, ownership, recipient lock, deduplication, link expiry, rate limit, recovery and 9 messages passed",
  );
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const page = await browser.newPage();
  await page.route("**/*", (r) =>
    r.request().url().endsWith("/mail-mark.png")
      ? r.fulfill({ path: "frontend/public/mail-mark.png" })
      : r.abort(),
  );
  for (const width of [320, 390, 1024]) {
    await page.setViewportSize({ width, height: 870 });
    for (const msg of inbox) {
      await page.setContent(msg.html);
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        msg.subject,
      );
    }
  }
  console.log("all templates fit 320,390,1024");
  const ui = await browser.newPage({
    viewport: { width: 390, height: 840 },
    isMobile: true,
    hasTouch: true,
  });
  ui.setDefaultTimeout(12000);
  const uiEmail = "browser@example.invalid";
  await create(uiEmail);
  await ui.goto(base + "/#settings");
  const click = (name) => ui.getByRole("button", { name, exact: true }).click();
  await ui.getByLabel("Email address").fill(uiEmail);
  await ui.locator("[name=password]").fill(password);
  await click("Sign in");
  await click("Send verification code");
  await ui.getByLabel("Email verification code").waitFor();
  await ui
    .getByLabel("Email verification code")
    .fill(inbox.at(-1).text.match(/\d{6}/)[0]);
  await click("Verify email");
  await ui.getByText("Email verified", { exact: true }).waitFor();
  ui.on("dialog", (dialog) => dialog.accept());
  await click("Email last month’s report");
  await ui.getByText("Simulated email created.").waitFor();
  console.log("mobile verification and report controls passed");
}
run()
  .catch((e) => {
    console.error(
      "Simulated integration failed",
      e.name,
      e.stack.split("\n").find((l) => l.includes("integration.cjs")),
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    if (browser) await browser.close();
    if (
      m.connection.name === u.pathname.slice(1) &&
      /^hqa_[a-f0-9]{32}$/.test(m.connection.name)
    ) {
      await m.connection.dropDatabase();
      console.log("QA database removed");
    }
    await m.disconnect();
    process.exit(process.exitCode || 0);
  });
