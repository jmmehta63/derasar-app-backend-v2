const fs = require('fs/promises');
const path = require('path');
const puppeteer = require('puppeteer');
const Member = require('../models/Member.model');
const whatsappService = require('./whatsapp.service');

const templatePath = path.join(__dirname, '..', 'templates', 'invoice-template.html');
const logoPath = path.join(__dirname, '..', 'templates', 'assets', 'invoice-logo.webp');
const qrCodePath = path.join(__dirname, '..', 'templates', 'assets', 'invoice-qrcode.jpg');
let browserPromise;
let templatePromise;

const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
})[character]);

const toGujaratiDigits = (value) =>
  String(value ?? '').replace(/[0-9]/g, (digit) =>
    String.fromCharCode(0x0ae6 + Number(digit))
  );

const formatNumber = (value) =>
  toGujaratiDigits(
    new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(Number(value) || 0)
  );

const formatDate = (value) => {
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? toGujaratiDigits(date.toLocaleDateString('gu-IN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    }))
    : '-';
};

const phoneNumber = (value) => {
  const phone = String(value ?? '')
    .replace(/[૦-૯]/g, (digit) => String(Number(digit.codePointAt(0)) - 0x0ae6))
    .replace(/\D/g, '');
  if (phone.length === 10) return `91${phone}`;
  if (phone.length === 11 && phone.startsWith('0')) return `91${phone.slice(1)}`;
  return phone.length >= 11 ? phone : '';
};

const loadTemplate = async () => {
  if (!templatePromise) {
    templatePromise = Promise.all([
      fs.readFile(templatePath, 'utf8'),
      fs.readFile(logoPath),
      fs.readFile(qrCodePath)
    ]).then(([template, logo, qrCode]) =>
      template
        .replaceAll('src="assets/icon.webp"', `src="data:image/webp;base64,${logo.toString('base64')}"`)
        .replace('src="assets/pdf/qrcode.jpg"', `src="data:image/jpeg;base64,${qrCode.toString('base64')}"`)
        .replace(/@font-face\s*\{[^}]*\}/, '')
    ).catch((error) => {
      templatePromise = undefined;
      throw error;
    });
  }
  return templatePromise;
};

const populateTemplate = (template, transaction, member) => {
  const memberName = transaction.memberType === 'non-member'
    ? transaction.nonMemberName || '-'
    : member?.name && transaction.familyMemberName
      ? `${member.name} (${transaction.familyMemberName})`
      : member?.name || transaction.familyMemberName || '-';
  const items = transaction.categoryItems?.length
    ? transaction.categoryItems
    : [{
      category: transaction.category,
      subCategory: transaction.subCategory,
      criteria: transaction.manRate !== undefined ? 'man' : 'rupees',
      numberOfMan: transaction.man,
      pricePerMan: transaction.manRate,
      amount: transaction.totalAmount
    }];
  const hasManItem = items.some((item) => item.criteria === 'man');
  const rows = items.map((item, index) => {
    const category = [item.category, item.subCategory].filter(Boolean).join(' - ') || '-';
    const quantityAndRate = hasManItem
      ? `<td>${item.criteria === 'man' ? formatNumber(item.numberOfMan) : '-'}</td><td>${item.criteria === 'man' ? formatNumber(item.pricePerMan) : '-'}</td>`
      : '';
    return `<tr><td>${formatNumber(index + 1)}</td><td>${escapeHtml(toGujaratiDigits(category))}</td>${quantityAndRate}<td>${formatNumber(item.amount)}/-</td></tr>`;
  }).join('');
  const headers = hasManItem
    ? '<th>ક્રમ</th><th>વિગત</th><th>કુલ મણ</th><th>મણ નો ભાવ (₹)</th><th>રકમ (₹)</th>'
    : '<th>ક્રમ</th><th>વિગત</th><th>રકમ (₹)</th>';
  const totalLabelSpan = hasManItem ? 4 : 2;
  const table = `<table><thead><tr>${headers}</tr></thead><tbody>${rows}</tbody><tfoot><tr><td colspan="${totalLabelSpan}" style="text-align:right;font-weight:bold">કુલ રકમ:</td><td>${formatNumber(transaction.totalAmount)}/-</td></tr></tfoot></table>`;
  const manRate = items.find((item) => item.criteria === 'man')?.pricePerMan;
  const notes = manRate === undefined
    ? ''
    : `<p><strong>નોંધ: </strong>એક મણનો ભાવ રૂ. ${formatNumber(manRate)} છે.</p>`;
  const otherDetails = transaction.otherDetails?.trim()
    ? `<p><strong>વધારાની માહિતી: </strong>${escapeHtml(toGujaratiDigits(transaction.otherDetails.trim()))}</p>`
    : '';
  const paidDate = transaction.paidDate
    ? `<p><strong>ચૂકવણી તારીખ: </strong>${escapeHtml(formatDate(transaction.paidDate))}</p>`
    : '';
  const address = transaction.memberType === 'member' ? member?.address || '-' : '-';
  const phone = transaction.memberType === 'member'
    ? member?.phone || '-'
    : transaction.nonMemberPhone || '-';
  const values = {
    MEMBER_NAME: escapeHtml(toGujaratiDigits(memberName)),
    ADDRESS: escapeHtml(toGujaratiDigits(address)),
    PHONE: escapeHtml(toGujaratiDigits(phone)),
    INVOICE_NUMBER: escapeHtml(transaction.transactionNumber),
    INVOICE_DATE: escapeHtml(formatDate(transaction.transactionDate)),
    PAID_DATE: paidDate,
    TABLE: table,
    OTHER_INFO: otherDetails,
    NOTES: notes,
    WATER_MARK: escapeHtml(transaction.status)
  };
  return template.replace(/\{\{([A-Z_]+)\}\}/g, (_placeholder, key) => values[key] ?? '');
};

const getBrowser = async () => {
  if (!browserPromise) {
    browserPromise = puppeteer.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox']
    }).then((browser) => {
      browser.once('disconnected', () => {
        browserPromise = undefined;
      });
      return browser;
    }).catch((error) => {
      browserPromise = undefined;
      throw error;
    });
  }
  return browserPromise;
};

const createReceiptPdf = async (transaction, member) => {
  const template = await loadTemplate();
  const html = populateTemplate(template, transaction, member);
  const browser = await getBrowser();
  const page = await browser.newPage();
  try {
    await page.setContent(html, { waitUntil: 'load' });
    await page.evaluate(() => Promise.all(
      Array.from(document.images, (image) => image.decode())
    ));
    return Buffer.from(await page.pdf({ format: 'A4', printBackground: true }));
  } finally {
    await page.close();
  }
};

exports.sendPendingReceipt = async (transaction) => {
  const memberId = transaction.memberId ? String(transaction.memberId) : '';
  const member = transaction.memberType === 'member' && memberId
    ? await Member.findById(memberId).lean()
    : null;
  const recipientPhone = transaction.memberType === 'non-member'
    ? transaction.nonMemberPhone
    : member?.phone;
  const receiverId = phoneNumber(recipientPhone);
  if (!receiverId) {
    throw new Error('The recurring transaction recipient does not have a valid mobile number.');
  }

  const memberName = transaction.memberType === 'non-member'
    ? transaction.nonMemberName?.trim() || '—'
    : member?.name || '—';
  const pdf = await createReceiptPdf(transaction, member);
  const filename = `${transaction.transactionNumber || 'invoice'}.pdf`;
  const messageText = `પ્રણામ ${memberName},\n\nકૃપા કરી તમારું ₹${transaction.totalAmount} નું દેરાસરનું બિલ સ્વીકારશો અને કોઈ પણ ભૂલ ચૂક માટે તરત જ ટ્રસ્ટીશ્રીનો સંપર્ક કરશો.\n\nઆભાર!\nશ્રી વાસુપૂજ્ય જૈન દેરાસર તથા ઉપાશ્રય, માંડવી`;

  return whatsappService.sendWhatsAppMessage({
    senderId: process.env.WHATSAPP_SENDER_ID,
    receiverId,
    messageText,
    authToken: process.env.WHATSAPP_AUTH_TOKEN,
    uploadFile: {
      buffer: pdf,
      originalname: filename,
      mimetype: 'application/pdf'
    }
  });
};
