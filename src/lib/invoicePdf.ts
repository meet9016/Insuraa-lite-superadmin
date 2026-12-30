/**
 * Client-side PDF invoice generator for Insuraa Super Admin payments list.
 * Matches the layout of mini-insurra-payment-frontend/src/utils/invoicePdf.js,
 * enriched with client/tenant name, plan & interval, and payment source.
 */
import { jsPDF } from 'jspdf';
import { PlatformPaymentItem } from '@/types';
import { formatDateTime } from '@/lib/utils';

function formatCurrencyForPdf(amountInPaise: number, currency = 'INR'): string {
  const value = Number(amountInPaise || 0) / 100;
  const code = String(currency || 'INR').toUpperCase();
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
  return `${code} ${formatted}`;
}

function formatMethodLabel(payment: PlatformPaymentItem): string {
  const raw = String(payment.method || payment.source || '').trim().toLowerCase();
  if (!raw || raw === 'n/a') return 'N/A';
  if (raw === 'upi') return 'UPI';
  if (raw === 'emi') return 'EMI';
  if (raw === 'netbanking') return 'Netbanking';
  if (raw === 'manual') return 'Manual / Offline';
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

function buildInvoiceNumber(payment: PlatformPaymentItem): string {
  const rawId = String(payment.id || '').replace(/^pay_/i, '');
  const suffix = rawId ? rawId.slice(-8).toUpperCase() : String(Date.now()).slice(-8);
  return `INV-${suffix}`;
}

function getStatusColors(status: string): {
  label: string;
  bg: [number, number, number];
  text: [number, number, number];
  border: [number, number, number];
} {
  switch (String(status || '').toLowerCase()) {
    case 'captured':
    case 'paid':
      return { label: 'PAID', bg: [236, 253, 245], text: [5, 150, 105], border: [167, 243, 208] };
    case 'authorized':
      return { label: 'AUTHORIZED', bg: [224, 242, 254], text: [3, 105, 161], border: [186, 230, 253] };
    case 'refunded':
      return { label: 'REFUNDED', bg: [255, 251, 235], text: [180, 83, 9], border: [253, 230, 138] };
    case 'failed':
      return { label: 'FAILED', bg: [254, 242, 242], text: [220, 38, 38], border: [254, 202, 202] };
    default:
      return {
        label: String(status || 'RECORDED').toUpperCase(),
        bg: [241, 245, 249],
        text: [71, 85, 105],
        border: [226, 232, 240],
      };
  }
}

export function canDownloadInvoice(payment?: PlatformPaymentItem | null): boolean {
  if (!payment?.id) return false;
  return String(payment.status || '').toLowerCase() !== 'failed';
}

function buildDescription(payment: PlatformPaymentItem): string {
  const intervalLabel =
    payment.interval === 'year'
      ? 'Yearly'
      : payment.interval === 'month'
        ? 'Monthly'
        : payment.interval === 'addon'
          ? 'One-time add-on'
          : payment.interval || '';
  if (payment.planName) {
    return `${payment.planName} Plan${intervalLabel ? ` (${intervalLabel})` : ''}`;
  }
  return String(payment.description || 'Insuraa Subscription Payment').trim();
}

function renderInvoicePage(
  doc: jsPDF,
  payment: PlatformPaymentItem,
  generatedAtText: string,
  pageInfo?: { index: number; total: number }
) {
  const pageWidth = 210;
  const margin = 18;
  const contentWidth = pageWidth - margin * 2;

  const primary: [number, number, number] = [29, 78, 216]; // #1d4ed8
  const dark: [number, number, number] = [15, 23, 42]; // #0f172a
  const muted: [number, number, number] = [100, 116, 139]; // #64748b
  const border: [number, number, number] = [226, 232, 240]; // #e2e8f0
  const softBg: [number, number, number] = [248, 250, 252]; // #f8fafc

  const invoiceNo = buildInvoiceNumber(payment);
  const currency = payment.currency || 'INR';
  const amountText = formatCurrencyForPdf(payment.amountInPaise, currency);
  const statusStyle = getStatusColors(payment.status);
  const dateText = formatDateTime(payment.dateIso);
  const description = buildDescription(payment);
  const billedName = payment.tenantName || payment.customerName || payment.customerEmail || 'Insuraa Customer';
  const billedSubLine =
    payment.tenantName && payment.customerName
      ? payment.customerName
      : payment.customerEmail && payment.customerEmail !== billedName
        ? payment.customerEmail
        : '';
  const contactEmail = payment.customerEmail && payment.customerEmail !== billedName ? payment.customerEmail : '';

  // Top accent bar
  doc.setFillColor(...primary);
  doc.rect(0, 0, pageWidth, 6, 'F');

  // Brand block (left)
  doc.setFillColor(...primary);
  doc.roundedRect(margin, 18, 12, 12, 2.5, 2.5, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('IN', margin + 6, 25.8, { align: 'center' });

  doc.setTextColor(...dark);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('Insuraa', margin + 16, 24.5);

  doc.setTextColor(...muted);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text('Payment Receipt & Invoice', margin + 16, 29.5);

  // Invoice heading & status pill (right)
  doc.setTextColor(...dark);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.text('INVOICE', pageWidth - margin, 25, { align: 'right' });

  doc.setFillColor(...statusStyle.bg);
  doc.setDrawColor(...statusStyle.border);
  doc.setLineWidth(0.3);
  doc.roundedRect(pageWidth - margin - 28, 29, 28, 7, 3.5, 3.5, 'FD');
  doc.setTextColor(...statusStyle.text);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text(statusStyle.label, pageWidth - margin - 14, 33.6, { align: 'center' });

  // Divider
  doc.setDrawColor(...border);
  doc.setLineWidth(0.4);
  doc.line(margin, 44, pageWidth - margin, 44);

  // Two-column metadata cards
  const colGap = 10;
  const colWidth = (contentWidth - colGap) / 2;
  const cardHeight = contactEmail && billedSubLine && billedSubLine !== contactEmail ? 40 : 34;

  // Left card: Billed To
  doc.setFillColor(...softBg);
  doc.setDrawColor(...border);
  doc.roundedRect(margin, 52, colWidth, cardHeight, 2.5, 2.5, 'FD');

  doc.setTextColor(...muted);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('BILLED TO', margin + 5, 59);

  doc.setTextColor(...dark);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text(billedName, margin + 5, 66.5, { maxWidth: colWidth - 10 });

  doc.setTextColor(...muted);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  let billY = 73;
  if (billedSubLine) {
    doc.text(billedSubLine, margin + 5, billY, { maxWidth: colWidth - 10 });
    billY += 5.8;
  }
  if (contactEmail && contactEmail !== billedSubLine) {
    doc.text(contactEmail, margin + 5, billY, { maxWidth: colWidth - 10 });
    billY += 5.8;
  }
  doc.text(`Phone: ${payment.customerPhone || 'N/A'}`, margin + 5, billY, { maxWidth: colWidth - 10 });

  // Right card: Invoice Details
  const rightX = margin + colWidth + colGap;
  doc.setFillColor(...softBg);
  doc.setDrawColor(...border);
  doc.roundedRect(rightX, 52, colWidth, cardHeight, 2.5, 2.5, 'FD');

  doc.setTextColor(...muted);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('INVOICE DETAILS', rightX + 5, 59);

  const metaRows: [string, string][] = [
    ['Invoice No.', invoiceNo],
    ['Date', dateText],
    ['Method', formatMethodLabel(payment)],
  ];
  let metaY = 66.5;
  for (const [label, val] of metaRows) {
    doc.setTextColor(...muted);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.text(label, rightX + 5, metaY);

    doc.setTextColor(...dark);
    doc.setFont('helvetica', 'bold');
    doc.text(val, rightX + colWidth - 5, metaY, {
      align: 'right',
      maxWidth: colWidth - 28,
    });
    metaY += 6.8;
  }

  // Transaction reference strip
  const refTop = 52 + cardHeight + 8;
  doc.setFillColor(239, 246, 255);
  doc.setDrawColor(191, 219, 254);
  doc.roundedRect(margin, refTop, contentWidth, 20, 2.5, 2.5, 'FD');

  doc.setTextColor(...muted);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('PAYMENT ID', margin + 5, refTop + 7);
  doc.text('ORDER ID', margin + contentWidth / 2 + 2, refTop + 7);

  doc.setTextColor(...dark);
  doc.setFont('courier', 'bold');
  doc.setFontSize(9.5);
  doc.text(String(payment.id), margin + 5, refTop + 14);
  doc.text(String(payment.orderId || 'N/A'), margin + contentWidth / 2 + 2, refTop + 14);

  // Line items table header
  const tableTop = refTop + 32;
  doc.setFillColor(...dark);
  doc.roundedRect(margin, tableTop, contentWidth, 10, 1.5, 1.5, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('DESCRIPTION', margin + 5, tableTop + 6.5);
  doc.text('QTY', margin + contentWidth - 55, tableTop + 6.5, { align: 'right' });
  doc.text('AMOUNT', margin + contentWidth - 5, tableTop + 6.5, { align: 'right' });

  // Line item row
  const wrappedDesc = doc.splitTextToSize(description, contentWidth - 72) as string[];
  const rowHeight = Math.max(18, wrappedDesc.length * 5.2 + 10);
  const rowTop = tableTop + 10;

  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(...border);
  doc.rect(margin, rowTop, contentWidth, rowHeight, 'FD');

  doc.setTextColor(...dark);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(wrappedDesc, margin + 5, rowTop + 7.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text('1', margin + contentWidth - 55, rowTop + 7.5, { align: 'right' });

  doc.setFont('helvetica', 'bold');
  doc.text(amountText, margin + contentWidth - 5, rowTop + 7.5, { align: 'right' });

  // Summary block (right aligned)
  const summaryTop = rowTop + rowHeight + 8;
  const summaryWidth = 78;
  const summaryX = pageWidth - margin - summaryWidth;

  doc.setTextColor(...muted);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text('Subtotal', summaryX, summaryTop);
  doc.setTextColor(...dark);
  doc.text(amountText, pageWidth - margin, summaryTop, { align: 'right' });

  doc.setDrawColor(...border);
  doc.line(summaryX, summaryTop + 4, pageWidth - margin, summaryTop + 4);

  doc.setFillColor(...softBg);
  doc.setDrawColor(...border);
  doc.roundedRect(summaryX - 3, summaryTop + 7, summaryWidth + 3, 12, 2, 2, 'FD');

  doc.setTextColor(...dark);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Total Paid', summaryX, summaryTop + 14.7);
  doc.setTextColor(...primary);
  doc.text(amountText, pageWidth - margin - 2, summaryTop + 14.7, { align: 'right' });

  // Footer note
  const sourceText = payment.source === 'razorpay' ? 'via Razorpay' : '(Manual Payment Record)';
  const footerY = 268;
  doc.setDrawColor(...border);
  doc.line(margin, footerY - 8, pageWidth - margin, footerY - 8);

  doc.setTextColor(...muted);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(
    `This is a computer-generated payment invoice issued by Insuraa ${sourceText}.`,
    pageWidth / 2,
    footerY,
    { align: 'center' }
  );
  const footerMeta = pageInfo
    ? `Reference: ${payment.id}  |  Generated on ${generatedAtText}  |  Invoice ${pageInfo.index} of ${pageInfo.total}`
    : `Reference: ${payment.id}  |  Generated on ${generatedAtText}`;
  doc.text(footerMeta, pageWidth / 2, footerY + 5, { align: 'center' });
}

export function downloadPaymentInvoice(payment: PlatformPaymentItem): void {
  if (!canDownloadInvoice(payment)) return;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const generatedAtText = formatDateTime(new Date());
  renderInvoicePage(doc, payment, generatedAtText);

  const safeFileId = String(payment.id).replace(/[^a-zA-Z0-9_-]/g, '');
  doc.save(`Insuraa-Invoice-${safeFileId}.pdf`);
}

export function downloadAllInvoicesPdf(payments: PlatformPaymentItem[]): number {
  const eligible = payments.filter(canDownloadInvoice);
  if (eligible.length === 0) return 0;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const generatedAtText = formatDateTime(new Date());

  eligible.forEach((payment, idx) => {
    if (idx > 0) doc.addPage();
    renderInvoicePage(doc, payment, generatedAtText, {
      index: idx + 1,
      total: eligible.length,
    });
  });

  const dateStamp = new Date().toISOString().slice(0, 10);
  doc.save(`Insuraa-Invoices-${dateStamp}.pdf`);
  return eligible.length;
}
