const { randomInt, randomUUID, timingSafeEqual } = require("node:crypto");
const {
  User,
  Customer,
  Invoice,
  Payment,
  Expense,
  Entry,
} = require("../models");
const {
  Mail,
  deliver,
  limit,
  key,
  address,
  configured,
} = require("./delivery");
const { money, date } = require("./templates");
const { assertValid: check } = require("../validation");
const day = 86400000;
const ist = () => new Date(Date.now() + 19800000).toISOString().slice(0, 10);
const cents = (rows, field = "amount") =>
  rows.reduce((n, r) => n + Math.round(100 * r[field]), 0);
const unavailable = () =>
  Object.assign(Error("Document unavailable."), { statusCode: 404 });
const verifyHash = (id, code) => key("verify:" + id + ":" + code);
async function details(owner, kind, ref) {
  const scope = { userId: owner };
  const item =
    kind === "received"
      ? await Payment.findOne({ ...scope, id: ref })
      : kind === "transaction"
        ? await Invoice.findOne({ ...scope, id: ref })
        : null;
  if (["received", "transaction"].includes(kind) && !item) throw unavailable();
  const customer = await Customer.findOne({
    ...scope,
    id: item?.customerId || ref,
  });
  if (!customer) throw unavailable();
  const to = customer.email?.trim().toLowerCase();
  check(address(to), "Add a valid customer email address first.");
  const data = { name: customer.name, date: ist() };
  if (item)
    Object.assign(data, {
      date: item.date,
      amount: item.totalAmount ?? item.amount,
      ref: "#" + item.id.slice(-8),
      dueDate: item.dueDate,
    });
  else {
    const filter = { ...scope, customerId: ref, date: { $lte: data.date } };
    const [sales, payments] = await Promise.all([
      Invoice.find(filter, "totalAmount").lean(),
      Payment.find(filter, "amount").lean(),
    ]);
    const a = cents(sales, "totalAmount"),
      b = cents(payments);
    Object.assign(data, {
      sales: a / 100,
      received: b / 100,
      balance: (a - b) / 100,
    });
  }
  return { data, to };
}
async function report(userId) {
  const current = ist().slice(0, 7) + "-01";
  const end = new Date(Date.parse(current) - day).toISOString().slice(0, 10),
    start = end.slice(0, 7) + "-01";
  const filter = { userId, date: { $gte: start, $lte: end } };
  const [sales, payments, expenses, entries] = await Promise.all([
    Invoice.find(filter, "totalAmount").lean(),
    Payment.find(filter, "amount").lean(),
    Expense.find(filter, "amount").lean(),
    Entry.find(filter, "amount kind").lean(),
  ]);
  const costs = cents(expenses),
    bills = cents(entries.filter((x) => x.kind === "Bill")),
    out = cents(entries.filter((x) => x.kind === "Payout"));
  return {
    start,
    end,
    sales: cents(sales, "totalAmount") / 100,
    received: cents(payments) / 100,
    cost: (costs + bills) / 100,
    cash: (cents(payments) - costs - out) / 100,
  };
}
module.exports = function mailRoutes(app) {
  app.get("/api/mail/status", async (req, res) => {
    const user = await User.findById(req.userId, "email verifiedAt");
    res.json({ verified: !!user.verifiedAt, email: user.email });
  });
  app.post("/api/mail/verify", async (req, res) => {
    const id = req.userId,
      code = req.body?.code;
    check(configured(), "Email service unavailable.");
    if (code === undefined) {
      await limit("verify:" + id, 5, 3600000);
      const otp = randomInt(1000000).toString().padStart(6, "0");
      const now = Date.now(),
        hash = verifyHash(id, otp);
      const user = await User.findOneAndUpdate(
        {
          _id: id,
          verifiedAt: null,
          $or: [{ verifyAfter: null }, { verifyAfter: { $lte: new Date() } }],
        },
        {
          $set: {
            verifyAfter: new Date(now + 60000),
            verifyUntil: new Date(now + 600000),
            verifyHash: hash,
            verifyTries: 0,
          },
        },
      );
      check(
        user,
        "Already verified or a code was requested in the last minute.",
      );
      try {
        await deliver("verification", user.email, { code: otp }, randomUUID());
      } catch (e) {
        await User.updateOne(
          { _id: id, verifyHash: hash },
          { $unset: { verifyHash: 1, verifyUntil: 1 } },
        );
        throw e;
      }
      return res.status(202).json({ sent: true });
    }
    check(
      typeof code === "string" && /^\d{6}$/.test(code),
      "Enter a six-digit code.",
    );
    const query = {
      _id: id,
      verifiedAt: null,
      verifyUntil: { $gt: new Date() },
    };
    const reserved = await User.findOneAndUpdate(
      { ...query, verifyTries: { $lt: 5 } },
      { $inc: { verifyTries: 1 } },
      { projection: { verifyHash: 1 } },
    ).select("+verifyHash");
    query.verifyUntil.$gt = new Date();
    const hash = verifyHash(id, code);
    check(
      reserved?.verifyHash &&
        timingSafeEqual(Buffer.from(reserved.verifyHash), Buffer.from(hash)),
      "Invalid or expired code.",
    );
    const user = await User.findOneAndUpdate(
      { ...query, verifyHash: hash },
      {
        $set: { verifiedAt: new Date() },
        $unset: {
          verifyHash: 1,
          verifyUntil: 1,
          verifyTries: 1,
          verifyAfter: 1,
        },
      },
    );
    check(user, "Invalid or expired code.");
    try {
      await deliver("welcome", user.email, { business: user.businessName }, id);
    } catch {
      console.error("Welcome notification failed");
    }
    res.json({ verified: true });
  });
  app.post("/api/mail/send", async (req, res) => {
    const { kind, id, recipient } = req.body || {};
    check(
      ["statement", "received", "transaction", "reminder", "report"].includes(
        kind,
      ),
      "Unsupported message.",
    );
    const user = await User.findById(
      req.userId,
      "email businessName verifiedAt",
    );
    if (!user.verifiedAt)
      return res
        .status(403)
        .json({ error: "Verify your email in Settings first." });
    await limit("owner:" + req.userId, 30, 3600000);
    let result;
    if (kind === "report") {
      const data = await report(req.userId);
      result = await deliver(
        kind,
        user.email,
        { ...data, business: user.businessName },
        [req.userId, data.start],
      );
    } else {
      check(
        typeof id === "string" && id.length > 0 && id.length <= 100,
        "Select a record.",
      );
      const { data, to } = await details(req.userId, kind, id);
      check(
        typeof recipient === "string" && to === recipient.trim().toLowerCase(),
        "Recipient changed. Refresh and check the address.",
      );
      if (kind === "reminder")
        check(data.balance > 0, "There is no outstanding balance.");
      await limit("recipient:" + key(to), 8, 3600000);
      result = await deliver(
        kind,
        to,
        { ...data, business: user.businessName },
        [req.userId, id, ist()],
        { owner: req.userId, ref: id },
      );
    }
    res.status(202).json(result);
  });
  app.get("/api/mail/document/:ticket", async (req, res) => {
    if (!/^[a-f0-9]{64}$/.test(req.params.ticket)) throw unavailable();
    const viewer = await User.findById(req.userId, "email verifiedAt");
    if (!viewer.verifiedAt)
      return res.status(403).json({
        error: "Verify your email in Settings, then open this link again.",
      });
    const link = await Mail.findOne({
      _id: req.params.ticket,
      status: "link",
      recipient: key(viewer.email),
      expires: { $gt: new Date() },
    });
    if (!link) throw unavailable();
    const { data, to } = await details(link.owner, link.kind, link.ref);
    if (to !== viewer.email) throw unavailable();
    const owner = await User.findById(link.owner, "businessName");
    if (!owner) throw unavailable();
    const entries = data.ref
      ? [
          ["Reference", data.ref],
          ["Date", date(data.date)],
          ["Amount", money(data.amount)],
          ...(data.dueDate ? [["Due date", date(data.dueDate)]] : []),
        ]
      : [
          ["As of", date(data.date)],
          ["Sales", money(data.sales)],
          ["Received", money(data.received)],
          ["Balance", money(data.balance)],
        ];
    res.json({
      title: {
        received: "Payment receipt",
        transaction: "Invoice",
        statement: "Account statement",
        reminder: "Current balance",
      }[link.kind],
      business: owner.businessName,
      entries,
    });
  });
};
