export function reminderUrl(
  phone: string | undefined,
  name: string,
  balance: number,
) {
  const raw = phone?.trim().replace(/[\s().-]/g, "") ?? "";
  if (!/^(?:\+|00)?[0-9]+$/.test(raw)) return null;
  const digits = raw.replace(/^(?:\+|00)/, "");
  const number = /^0?[6-9]\d{9}$/.test(raw) ? "91" + raw.slice(-10) : digits;
  if (
    !/^[1-9]\d{7,14}$/.test(number) ||
    (number.startsWith("91") && !/^91[6-9]\d{9}$/.test(number)) ||
    (number === raw && raw.length <= 10) ||
    !Number.isFinite(balance) ||
    balance < 0.005
  )
    return null;

  const message = `Hello ${name}, your pending balance with us is ₹${balance.toFixed(2)}. Please pay at your earliest convenience. Thank you.`;
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}
