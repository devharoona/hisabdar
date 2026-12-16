const { createHmac, randomUUID } = require("node:crypto");
const mongoose = require("mongoose");
const { getJwtSecret } = require("../auth");
const { render } = require("./templates");
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const inbox = [];
// Only Vercel Production may use the network transport.
const simulation = () =>
  process.env.NODE_ENV === "test" ||
  process.env.VERCEL_ENV !== "production" ||
  process.env.VERCEL !== "1" ||
  process.env.MAIL_SIMULATE === "true";
const configured = () =>
  simulation() ||
  Boolean(process.env.EMAIL_FROM?.trim() && process.env.RESEND_API_KEY?.trim());
const key = (value) =>
  createHmac("sha256", getJwtSecret())
    .update("mail:" + value)
    .digest("hex");
const address = (v) =>
  typeof v === "string" &&
  v.length <= 254 &&
  /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/.test(v);
const failure = (statusCode = 503) =>
  Object.assign(
    Error(
      statusCode === 429
        ? "Email limit reached. Please try later."
        : "Email delivery is temporarily unavailable.",
    ),
    { statusCode },
  );
const record = new mongoose.Schema({
  _id: String,
  expires: { type: Date, expires: 0 },
  count: Number,
  status: String,
  lease: String,
  until: Date,
  owner: mongoose.Schema.Types.ObjectId,
  kind: String,
  ref: String,
  recipient: String,
});
const Mail = mongoose.model("MailEvent", record);
async function limit(scope, max, ms) {
  const now = Date.now();
  const count = await Mail.findOneAndUpdate(
    { _id: key("quota:" + scope + ":" + Math.floor(now / ms)) },
    { $inc: { count: 1 }, $setOnInsert: { expires: new Date(now + 2 * ms) } },
    { upsert: true, returnDocument: "after" },
  );
  if (count.count > max) throw failure(429);
}
async function resend(payload, id, send = fetch, pause = sleep) {
  for (let attempt = 0; attempt < 3; attempt++) {
    let response;
    try {
      response = await send("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + process.env.RESEND_API_KEY,
          "Content-Type": "application/json",
          "Idempotency-Key": id,
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(3500),
        redirect: "error",
      });
    } catch {
      /* Transport errors may occur after acceptance. Reuse the exact request key. */
    }
    if (response?.ok) return;
    if (response && ![408, 429, 500, 502, 503, 504].includes(response.status))
      break;
    if (attempt === 2) break;
    const retry = response?.headers?.get("retry-after");
    const delay = retry
      ? Number(retry) * 1000
      : 350 * 2 ** attempt + Math.random() * 150;
    if (!Number.isFinite(delay) || delay < 0 || delay > 2000) break;
    await pause(delay);
  }
  throw failure();
}
async function deliver(kind, to, data, event, link) {
  if (!configured() || !address(to)) throw failure();
  const id = key(JSON.stringify([simulation(), kind, to, event]));
  const ticket = link ? key("link:" + id) : undefined;
  const message = render(kind, { ...data, ticket });
  const lease = randomUUID(),
    now = Date.now();
  const expires = new Date(
    now + (link ? 7 : kind === "report" ? 35 : 2) * 86400000,
  );
  const claim = {
    lease,
    expires,
    until: new Date(now + 30000),
    status: "sending",
    kind,
    ...(link ? { owner: link.owner, ref: link.ref, recipient: key(to) } : {}),
  };
  try {
    await Mail.findOneAndUpdate(
      {
        _id: id,
        $or: [
          { status: "failed" },
          { status: "sending", until: { $lt: new Date(now) } },
        ],
      },
      { $set: claim },
      { upsert: true },
    );
  } catch (e) {
    if (e.code !== 11000) throw e;
    if (await Mail.exists({ _id: id, status: "accepted" }))
      return { duplicate: true };
    throw failure(429);
  }
  try {
    const payload = {
      ...message,
      from: simulation()
        ? "Hisabdar <simulated@example.invalid>"
        : process.env.EMAIL_FROM,
      to: [to],
    };
    if (ticket)
      await Mail.updateOne(
        { _id: ticket },
        {
          $set: {
            kind,
            expires,
            owner: link.owner,
            ref: link.ref,
            recipient: key(to),
            status: "link",
          },
        },
        { upsert: true },
      );
    if (simulation()) {
      if (inbox.length >= 50) inbox.shift();
      inbox.push(payload);
    } else await resend(payload, key(id + JSON.stringify(payload)));
    await Mail.updateOne({ _id: id, lease }, { $set: { status: "accepted" } });
    return { duplicate: false, simulated: simulation() };
  } catch (e) {
    await Mail.updateOne({ _id: id, lease }, { $set: { status: "failed" } });
    console.error("Mail delivery failed", kind);
    throw failure();
  }
}
module.exports = {
  Mail,
  deliver,
  limit,
  key,
  configured,
  address,
  resend,
  inbox,
};
