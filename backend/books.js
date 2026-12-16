const { randomUUID, createHash } = require("node:crypto");
const mongoose = require("mongoose");
const { Customer, Supplier, Invoice, Entry, Payment } = require("./models");
const {
  assertValid: check,
  sanitizeCustomer,
  sanitizeInvoice,
  sanitizePayment,
} = require("./validation");
const cents = (v) => Math.round(v * 100);
const entry = (body) => {
  const { supplierId, kind, date, amount, notes } = body || {};
  check(["Bill", "Payout"].includes(kind), "Choose a bill or payout");
  sanitizePayment({ customerId: supplierId, date, amount, notes });
  return { supplierId, kind, date, amount, notes: notes || "" };
};
module.exports = function books(app, publicRecord) {
  for (const [name, Model, clean] of [
    ["suppliers", Supplier, sanitizeCustomer],
    ["entries", Entry, entry],
    ["invoices", Invoice, sanitizeInvoice],
    ["payments", Payment, sanitizePayment],
    ["customers", Customer, sanitizeCustomer],
  ]) {
    const base = "/api/" + name;
    if (Model === Supplier || Model === Entry)
      app.get(base, async (req, res, next) => {
        try {
          res.json(
            (
              await Model.find({ userId: req.userId }).sort({ createdAt: -1 })
            ).map(publicRecord),
          );
        } catch (e) {
          next(e);
        }
      });
    for (const method of ["post", "put", "delete"]) {
      app[method](
        base + (method === "post" ? "" : "/:id"),
        async (req, res, next) => {
          const userId = req.userId,
            creating = method === "post",
            removing = method === "delete",
            id = creating
              ? (Model === Payment || Model === Entry) &&
                typeof req.body?.requestId === "string" &&
                /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(
                  req.body.requestId,
                )
                ? createHash("sha256")
                    .update([userId, name, req.body.requestId].join(":"))
                    .digest("hex")
                    .slice(0, 32)
                : randomUUID()
              : req.params.id;
          try {
            const result = await mongoose.connection.transaction(
              async (session) => {
                const find = (model, filter) =>
                  model.findOne({ ...filter, userId }).session(session);
                if (
                  creating &&
                  (Model === Payment || Model === Entry) &&
                  (await find(Model, { id }))
                )
                  throw Object.assign(
                    Error("Entry already recorded. Refresh before continuing."),
                    { statusCode: 409 },
                  );
                const old = creating ? null : await find(Model, { id });
                if (!creating && !old)
                  throw Object.assign(Error("Record not found"), {
                    statusCode: 404,
                  });
                if (removing) {
                  if (Model === Customer)
                    check(
                      !(await find(Invoice, { customerId: id })) &&
                        !(await find(Payment, { customerId: id })),
                      "Keep this customer while ledger entries exist.",
                    );
                  if (Model === Supplier)
                    check(
                      !(await find(Entry, { supplierId: id })),
                      "Keep this supplier while entries exist.",
                    );
                  if (Model === Invoice)
                    check(
                      !(await find(Payment, { invoiceId: id })),
                      "Unlink payments before deleting this invoice.",
                    );
                  await Model.deleteOne({ userId, id }, { session });
                }
                const changes = removing
                  ? {}
                  : clean(req.body, { partial: !creating });
                const row = old || new Model({ userId, id });
                const prior = old?.invoiceId;
                if (!removing) {
                  if (old && changes.customerId)
                    check(
                      changes.customerId === old.customerId,
                      "Cannot move between customers",
                    );
                  if (old && changes.supplierId)
                    check(
                      changes.supplierId === old.supplierId,
                      "Cannot move between suppliers",
                    );
                  row.set(changes);
                  if (
                    Model === Invoice ||
                    Model === Payment ||
                    Model === Entry
                  ) {
                    const supplier = Model === Entry;
                    const parent = await (
                      supplier ? Supplier : Customer
                    ).updateOne(
                      {
                        id: supplier ? row.supplierId : row.customerId,
                        userId,
                      },
                      { $inc: { __v: 1 } },
                      { session, timestamps: false },
                    );
                    check(parent.matchedCount === 1, "Contact not found");
                  }
                  if (Model === Invoice) {
                    check(
                      row.dueDate >= row.date,
                      "Due date must follow or match invoice date",
                    );
                    const linked = await Payment.find({
                      userId,
                      invoiceId: id,
                    }).session(session);
                    const received = linked.reduce(
                      (a, p) => a + cents(p.amount),
                      0,
                    );
                    check(
                      received <= cents(row.totalAmount),
                      "Total cannot be less than linked payments",
                    );
                    if (linked.length)
                      row.status =
                        received === cents(row.totalAmount)
                          ? "Paid"
                          : "Pending";
                    else row.status = "Pending";
                  }
                  await row.save({ session });
                }
                if (Model === Payment) {
                  for (const invoiceId of new Set(
                    [prior, row.invoiceId].filter(Boolean),
                  )) {
                    const inv = await find(Invoice, {
                      id: invoiceId,
                      customerId: row.customerId,
                    });
                    check(inv, "Invoice not found for this customer");
                    const linked = await Payment.find({
                      userId,
                      invoiceId,
                    }).session(session);
                    const total = linked.reduce(
                      (a, p) => a + cents(p.amount),
                      0,
                    );
                    check(
                      total <= cents(inv.totalAmount),
                      "Payment exceeds the open invoice amount. Refresh the ledger.",
                    );
                    await Invoice.updateOne(
                      { userId, id: invoiceId },
                      {
                        $set: {
                          status:
                            total === cents(inv.totalAmount)
                              ? "Paid"
                              : "Pending",
                        },
                        $inc: { __v: 1 },
                      },
                      { session },
                    );
                  }
                }
                return publicRecord(row);
              },
            );
            if (removing) return res.status(204).end();
            res.status(creating ? 201 : 200).json(result);
          } catch (e) {
            next(e);
          }
        },
      );
    }
  }
};
