const { randomInt, createHmac, timingSafeEqual } = require("node:crypto");
const bcrypt = require("bcryptjs");
const { User } = require("./models");
const { getJwtSecret } = require("./auth");
const { assertValid } = require("./validation");

const minute = 60000;
const invalid = {
  error: "Invalid or expired code. Try again or request a new one.",
};
const accepted = {
  message: "If an account exists, a code will be sent to its email address.",
};
const digest = (email, code) =>
  createHmac("sha256", getJwtSecret())
    .update("hisabdar:recovery:" + email + ":" + code)
    .digest("hex");
function address(body) {
  const email =
    typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  assertValid(
    email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),
    "Enter a valid email address.",
  );
  return email;
}
async function sendCode(email, code) {
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    signal: AbortSignal.timeout(8000),
    headers: {
      Authorization: "Bearer " + process.env.RESEND_API_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM,
      to: [email],
      subject: "Reset your Hisabdar password",
      text:
        "Your Hisabdar password reset code is " +
        code +
        ". It expires in 10 minutes. Never share this code. If you did not request a password reset, ignore this email.",
    }),
  });
  if (!r.ok) throw Error("Mail service rejected request");
}
module.exports = function recovery(app, connectDb, limit) {
  app.post("/api/auth/forgot-password", limit, async (req, res) => {
    const email = address(req.body);
    if (
      !process.env.RESEND_API_KEY?.trim() ||
      !process.env.EMAIL_FROM?.trim()
    ) {
      return res
        .status(503)
        .json({
          error:
            "Password reset email is currently unavailable. Please contact the business app administrator.",
        });
    }
    await connectDb();
    const now = Date.now(),
      code = randomInt(1000000).toString().padStart(6, "0"),
      hash = digest(email, code);
    const user = await User.findOneAndUpdate(
      {
        email,
        $or: [
          { resetAfter: { $exists: false } },
          { resetAfter: { $lte: new Date(now) } },
        ],
      },
      {
        $set: {
          resetHash: hash,
          resetUntil: new Date(now + 10 * minute),
          resetAfter: new Date(now + minute),
          resetTries: 0,
        },
      },
      { projection: { _id: 1 } },
    );
    if (user) {
      try {
        await sendCode(email, code);
      } catch {
        await User.updateOne(
          { _id: user._id, resetHash: hash },
          { $unset: { resetHash: 1, resetUntil: 1, resetTries: 1 } },
        );
        console.error("Recovery email delivery failed");
      }
    }
    return res.status(202).json(accepted);
  });
  app.post("/api/auth/reset-password", limit, async (req, res) => {
    const email = address(req.body);
    const { code, password } = req.body;
    assertValid(
      typeof password === "string" &&
        password.length >= 12 &&
        password.length <= 128,
      "Password must be 12 to 128 characters",
    );
    if (typeof code !== "string" || !/^\d{6}$/.test(code))
      return res.status(400).json(invalid);
    await connectDb();
    // Reserve an attempt atomically before comparing, including simultaneous requests.
    const user = await User.findOneAndUpdate(
      { email, resetUntil: { $gt: new Date() }, resetTries: { $lt: 5 } },
      { $inc: { resetTries: 1 } },
      { projection: { _id: 1, resetHash: 1 } },
    ).select("+resetHash");
    if (
      !user?.resetHash ||
      !timingSafeEqual(
        Buffer.from(user.resetHash),
        Buffer.from(digest(email, code)),
      )
    )
      return res.status(400).json(invalid);
    const hashed = await bcrypt.hash(password, 12);
    const result = await User.updateOne(
      {
        _id: user._id,
        resetHash: user.resetHash,
        resetUntil: { $gt: new Date() },
      },
      {
        $set: { password: hashed },
        $inc: { sessionVersion: 1 },
        $unset: { resetHash: 1, resetUntil: 1, resetAfter: 1, resetTries: 1 },
      },
    );
    if (!result.modifiedCount) return res.status(400).json(invalid);
    return res.status(204).end();
  });
};
