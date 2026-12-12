exports.normalizePhone = (value) => value
  .replace(/[\u0660-\u0669\u06f0-\u06f9\u0966-\u096f\u0ae6-\u0aef]/g, (digit) => {
    const code = digit.codePointAt(0);
    const base = code >= 0x0ae6 ? 0x0ae6 : code >= 0x0966 ? 0x0966 : code >= 0x06f0 ? 0x06f0 : 0x0660;
    return String(code - base);
  })
  .replace(/\D/g, '');

exports.phonePatternFor = (digits) => {
  const digitPattern = digits.split('').map((digit) => {
    const value = Number(digit);
    const variants = [
      String(value),
      ...[0x0660, 0x06f0, 0x0966, 0x0ae6].map((base) => String.fromCharCode(base + value))
    ].join('');
    return `[${variants}]`;
  }).join('\\D*');
  return new RegExp(`^\\D*${digitPattern}\\D*$`);
};

exports.whatsAppRecipientFor = (value) => {
  const digits = exports.normalizePhone(value);
  return digits.length === 10 ? `91${digits}` : digits;
};
