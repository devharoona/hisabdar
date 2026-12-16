process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-key-not-for-production".repeat(2);
const test = require("node:test"),
  assert = require("node:assert/strict");
const { render, date, money } = require("../mail/templates");
const { resend, address, configured } = require("../mail/delivery");
const fixture = {
  business: '<script>evil()</script> & "Co"',
  name: "Alice <b> & Bob",
  amount: 123456.78,
  date: "2026-01-03",
  dueDate: "2026-01-15",
  start: "2026-01-01",
  end: "2026-01-31",
  sales: 999,
  received: 400,
  balance: 599,
  cash: 390,
  cost: 10,
  ticket: "a".repeat(64),
  code: "010203",
};
for (const kind of [
  "welcome",
  "verification",
  "reset",
  "reminder",
  "received",
  "transaction",
  "statement",
  "report",
  "security",
]) {
  test(kind + " renders safe HTML, preheader and plain text", () => {
    const m = render(kind, fixture);
    assert.ok(
      m.subject && m.text.length > 60 && m.html.includes('role="presentation"'),
    );
    assert.match(m.html, /display:none;max-height:0/);
    assert.doesNotMatch(m.html, /<script>|Alice <b>|undefined|NaN/);
    assert.ok(m.html.includes("@media") && m.html.includes("mail-mark.png"));
    if (["verification", "reset"].includes(kind)) {
      assert.ok(m.text.includes("010203"));
      assert.ok(!m.subject.includes("010203"));
    }
    if (kind === "statement") {
      assert.match(m.html, /Alice &lt;b&gt; &amp; Bob/);
      assert.match(m.html, /&lt;script&gt;/);
    }
  });
}
test("currency and IST dates", () => {
  assert.equal(money(123456.78), "₹1,23,456.78");
  assert.match(date("2026-01-31T21:12:00Z"), /1 Feb 2026/);
});
test("missing data, invalid destinations and unsafe links fail closed", () => {
  for (const kind of [
    "reset",
    "verification",
    "received",
    "report",
    "security",
    "other",
  ])
    assert.throws(() => render(kind));
  assert.throws(() =>
    render("reminder", { ...fixture, ticket: "https://bad.invalid" }),
  );
  assert.ok(render("welcome").text.includes("Your business"));
  for (const addr of [
    "not an address",
    "a@a.com,b@b.com",
    "a@a.com\r\nBcc:b@b.com",
    null,
  ])
    assert.equal(address(addr), false);
  assert.ok(configured());
});
test("retry only transient errors with the same idempotency key", async () => {
  const calls = [],
    delays = [];
  await resend(
    { text: "test" },
    "key",
    async (url, options) => {
      calls.push(options);
      if (calls.length === 1) throw Error("network");
      return new Response(null, {
        status: calls.length === 2 ? 429 : 200,
        headers: { "retry-after": "1" },
      });
    },
    async (n) => delays.push(n),
  );
  assert.equal(calls.length, 3);
  assert.equal(delays[1], 1000);
  assert.ok(
    calls.every(
      (c) => c.headers["Idempotency-Key"] === "key" && c.body === calls[0].body,
    ),
  );
});
test("provider errors do not leak details or retry indefinitely", async () => {
  for (const status of [400, 401, 403, 500, 503]) {
    let n = 0;
    await assert.rejects(
      resend(
        {},
        "x",
        async () => {
          n++;
          return new Response("private financial data", { status });
        },
        async () => {},
      ),
      { message: "Email delivery is temporarily unavailable." },
    );
    assert.equal(n, status >= 500 ? 3 : 1);
  }
});
test("do not retry before a long Retry-After", async () => {
  let n = 0;
  await assert.rejects(
    resend(
      {},
      "x",
      async () => {
        n++;
        return new Response(null, {
          status: 429,
          headers: { "retry-after": "90" },
        });
      },
      async () => {},
    ),
  );
  assert.equal(n, 1);
});

test('sender failures are classified without disclosing provider text', async () => {
  const response = () => Response.json({message:'The private.example domain is not verified'}, {status:403});
  await assert.rejects(resend({},'test',response), error => {
    assert.equal(error.diagnostic,'403:unverified-domain');
    assert.ok(!JSON.stringify(error).includes('private.example'));
    return true;
  });
});
