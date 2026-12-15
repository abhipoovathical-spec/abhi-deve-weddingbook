import { Router } from 'express';
import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import { db } from '../db/database.js';
import { requireAuth, requireWeddingAccess } from '../middleware/auth.js';
import { hydrateWeddingDetails } from '../services/supabaseSync.js';

const router = Router();

async function getWeddingInfo(weddingId: string) {
  await hydrateWeddingDetails(weddingId);
  return db.prepare('SELECT * FROM weddings WHERE id = ?').get(weddingId) as
    | {
        id: string;
        wedding_code: string;
        slug: string;
        bride_name: string;
        groom_name: string;
        wedding_date: string;
        venue: string;
        city: string;
      }
    | undefined;
}

function formatINR(value: number | null | undefined): string {
  if (!value) return 'Rs. 0';
  return `Rs. ${Number(value).toLocaleString('en-IN')}`;
}

// 1. Complete Guest List (Excel)
router.get('/:weddingId/guests.xlsx', requireAuth, requireWeddingAccess('viewer'), async (req, res) => {
  const wedding = await getWeddingInfo(String(req.params.weddingId));
  if (!wedding) {
    res.status(404).json({ error: 'Wedding not found' });
    return;
  }

  const rows = db
    .prepare(
      `SELECT g.full_name, g.address, g.mobile, gf.gift_type, gf.gift_name,
              COALESCE(p.amount, gf.estimated_value, 0) AS value_inr,
              COALESCE(p.status, gf.status) AS status,
              p.razorpay_payment_id, p.transaction_ref, g.created_at
       FROM guests g
       JOIN gifts gf ON gf.guest_id = g.id
       LEFT JOIN payments p ON p.gift_id = gf.id
       WHERE g.wedding_id = ?
       ORDER BY g.created_at DESC`
    )
    .all(wedding.id) as Array<Record<string, unknown>>;

  const wb = new ExcelJS.Workbook();
  wb.creator = 'Wedding Book';
  const sheet = wb.addWorksheet('Complete Guest List');

  sheet.mergeCells('A1:I1');
  sheet.getCell('A1').value = `WEDDING BOOK — ${wedding.groom_name} & ${wedding.bride_name} (${wedding.wedding_code})`;
  sheet.getCell('A1').font = { bold: true, size: 14, color: { argb: 'FF702D3A' } };

  sheet.mergeCells('A2:I2');
  sheet.getCell('A2').value = `${wedding.wedding_date} | ${wedding.venue}, ${wedding.city}`;
  sheet.getCell('A2').font = { italic: true, size: 10, color: { argb: 'FF5D5555' } };

  sheet.addRow([]);
  const headerRow = sheet.addRow([
    'Guest Name',
    'Address',
    'Mobile',
    'Gift Type',
    'Gift Details',
    'Amount / Est. Value (INR)',
    'Status',
    'Payment / Reference ID',
    'Recorded Date',
  ]);
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF702D3A' } };
  });

  for (const r of rows) {
    sheet.addRow([
      String(r.full_name || ''),
      String(r.address || '-'),
      String(r.mobile || '-'),
      String(r.gift_type || '').toUpperCase(),
      String(r.gift_name || (r.gift_type === 'monetary' ? 'UPI Contribution' : '-')),
      Number(r.value_inr || 0),
      String(r.status || '').toUpperCase(),
      String(r.transaction_ref || r.razorpay_payment_id || '-'),
      String(r.created_at || '').slice(0, 10),
    ]);
  }

  sheet.columns.forEach((col) => {
    col.width = 22;
  });

  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
  res.setHeader('Content-Disposition', `attachment; filename="guest-list-${wedding.slug}.xlsx"`);
  await wb.xlsx.write(res);
  res.end();
});

// 2a. Monetary Contribution Report (Excel)
router.get('/:weddingId/monetary.xlsx', requireAuth, requireWeddingAccess('viewer'), async (req, res) => {
  const wedding = await getWeddingInfo(String(req.params.weddingId));
  if (!wedding) {
    res.status(404).json({ error: 'Wedding not found' });
    return;
  }

  const rows = db
    .prepare(
      `SELECT g.full_name, g.mobile, g.address, p.amount, p.razorpay_payment_id,
              p.transaction_ref, p.status, p.provider_mode, p.verified_at, p.created_at
       FROM payments p
       JOIN guests g ON g.id = p.guest_id
       WHERE p.wedding_id = ?
       ORDER BY p.created_at DESC`
    )
    .all(wedding.id) as Array<Record<string, unknown>>;

  const wb = new ExcelJS.Workbook();
  const sheet = wb.addWorksheet('Monetary Contributions');
  sheet.addRow([`Monetary Contribution Report — ${wedding.groom_name} & ${wedding.bride_name}`]).font = {
    bold: true,
    size: 13,
  };
  sheet.addRow([]);

  const hdr = sheet.addRow([
    'Guest Name',
    'Mobile',
    'Address',
    'Amount (INR)',
    'Payment ID',
    'Transaction Reference',
    'Status',
    'Mode',
    'Date',
  ]);
  hdr.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF702D3A' } };
  });

  let verifiedSum = 0;
  for (const r of rows) {
    if (r.status === 'verified') verifiedSum += Number(r.amount || 0);
    sheet.addRow([
      String(r.full_name || ''),
      String(r.mobile || '-'),
      String(r.address || '-'),
      Number(r.amount || 0),
      String(r.razorpay_payment_id || '-'),
      String(r.transaction_ref || '-'),
      String(r.status || '').toUpperCase(),
      String(r.provider_mode || ''),
      String(r.verified_at || r.created_at || '').slice(0, 10),
    ]);
  }
  sheet.addRow([]);
  const totalRow = sheet.addRow(['Confirmed Verified Total (INR)', '', '', verifiedSum]);
  totalRow.font = { bold: true };
  sheet.columns.forEach((c) => (c.width = 22));

  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
  res.setHeader('Content-Disposition', `attachment; filename="monetary-report-${wedding.slug}.xlsx"`);
  await wb.xlsx.write(res);
  res.end();
});

function renderPdfHeader(
  doc: PDFKit.PDFDocument,
  title: string,
  wedding: NonNullable<Awaited<ReturnType<typeof getWeddingInfo>>>
) {
  doc.rect(0, 0, doc.page.width, 105).fill('#702D3A');
  doc.fillColor('#DFC48C').font('Helvetica-Bold').fontSize(10).text('WEDDING BOOK  •  DIGITAL KEEPSAKE', 45, 24, {
    characterSpacing: 2,
  });
  doc.fillColor('#FFFFFF').font('Times-Bold').fontSize(24).text(title, 45, 42);
  doc.fillColor('#FAF7F0').font('Helvetica').fontSize(10).text(
    `${wedding.groom_name} & ${wedding.bride_name}  •  ${wedding.wedding_code}  •  ${wedding.wedding_date}  •  ${wedding.venue}, ${wedding.city}`,
    45,
    76
  );
  doc.fillColor('#292525');
  doc.y = 128;
}

// 2b. Monetary Contribution Report (PDF)
router.get('/:weddingId/monetary.pdf', requireAuth, requireWeddingAccess('viewer'), async (req, res) => {
  const wedding = await getWeddingInfo(String(req.params.weddingId));
  if (!wedding) {
    res.status(404).json({ error: 'Wedding not found' });
    return;
  }

  const rows = db
    .prepare(
      `SELECT g.full_name, p.amount, p.razorpay_payment_id, p.transaction_ref, p.status, p.verified_at, p.created_at
       FROM payments p JOIN guests g ON g.id = p.guest_id
       WHERE p.wedding_id = ? ORDER BY p.created_at DESC`
    )
    .all(wedding.id) as Array<Record<string, unknown>>;

  const doc = new PDFDocument({ size: 'A4', margin: 45 });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="monetary-report-${wedding.slug}.pdf"`);
  doc.pipe(res);

  renderPdfHeader(doc, 'Monetary Contribution Report', wedding);

  let verifiedTotal = 0;
  for (const r of rows) {
    if (r.status === 'verified') verifiedTotal += Number(r.amount || 0);
  }

  doc.roundedRect(45, doc.y, doc.page.width - 90, 44, 8).fillAndStroke('#FAF7F0', '#C6A15B');
  doc.fillColor('#702D3A').font('Helvetica-Bold').fontSize(13).text(
    `Total Verified Contributions: ${formatINR(verifiedTotal)}  (${rows.filter((r) => r.status === 'verified').length} verified payments)`,
    60,
    doc.y + 14
  );
  doc.y += 62;

  for (const r of rows) {
    if (doc.y > 740) doc.addPage();
    doc.fillColor('#292525').font('Helvetica-Bold').fontSize(11).text(
      `${r.full_name}  —  ${formatINR(Number(r.amount || 0))}  [${String(r.status).toUpperCase()}]`,
      45
    );
    doc.fillColor('#5D5555').font('Helvetica').fontSize(9.5).text(
      `Payment ID: ${r.razorpay_payment_id || '-'}   |   Ref: ${r.transaction_ref || '-'}   |   Date: ${String(r.verified_at || r.created_at || '').slice(0, 10)}`,
      45
    );
    doc.moveTo(45, doc.y + 5).lineTo(doc.page.width - 45, doc.y + 5).strokeColor('#EDE6D6').stroke();
    doc.y += 12;
  }

  doc.end();
});

// 3. Physical Gift Report (PDF)
router.get('/:weddingId/physical.pdf', requireAuth, requireWeddingAccess('viewer'), async (req, res) => {
  const wedding = await getWeddingInfo(String(req.params.weddingId));
  if (!wedding) {
    res.status(404).json({ error: 'Wedding not found' });
    return;
  }

  const rows = db
    .prepare(
      `SELECT g.full_name, g.address, gf.gift_name, gf.gift_description, gf.estimated_value, gf.created_at
       FROM gifts gf JOIN guests g ON g.id = gf.guest_id
       WHERE gf.wedding_id = ? AND gf.gift_type = 'physical'
       ORDER BY gf.created_at DESC`
    )
    .all(wedding.id) as Array<Record<string, unknown>>;

  const doc = new PDFDocument({ size: 'A4', margin: 45 });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="physical-gifts-${wedding.slug}.pdf"`);
  doc.pipe(res);

  renderPdfHeader(doc, 'Physical Gift Register', wedding);

  for (const r of rows) {
    if (doc.y > 720) doc.addPage();
    doc.fillColor('#702D3A').font('Times-Bold').fontSize(13).text(String(r.gift_name || 'Gift'), 45);
    doc.fillColor('#292525').font('Helvetica-Bold').fontSize(10).text(
      `From: ${r.full_name}  (${r.address || 'Address not provided'})`,
      45
    );
    if (r.gift_description) {
      doc.fillColor('#5D5555').font('Helvetica').fontSize(9.5).text(String(r.gift_description), 45);
    }
    doc.fillColor('#5D5555').font('Helvetica').fontSize(9).text(
      `Estimated Value: ${r.estimated_value ? formatINR(Number(r.estimated_value)) : 'Not specified'}  |  Recorded: ${String(r.created_at || '').slice(0, 10)}`,
      45
    );
    doc.moveTo(45, doc.y + 6).lineTo(doc.page.width - 45, doc.y + 6).strokeColor('#EDE6D6').stroke();
    doc.y += 14;
  }

  doc.end();
});

// 4. Complete Wedding Gift Book (Printable Keepsake PDF)
router.get('/:weddingId/wedding-gift-book.pdf', requireAuth, requireWeddingAccess('viewer'), async (req, res) => {
  const wedding = await getWeddingInfo(String(req.params.weddingId));
  if (!wedding) {
    res.status(404).json({ error: 'Wedding not found' });
    return;
  }

  const monetaryRows = db
    .prepare(
      `SELECT g.full_name, g.address, p.amount, p.razorpay_payment_id, p.transaction_ref, p.status, p.created_at
       FROM payments p JOIN guests g ON g.id = p.guest_id
       WHERE p.wedding_id = ? AND p.status = 'verified'
       ORDER BY p.created_at DESC`
    )
    .all(wedding.id) as Array<Record<string, unknown>>;

  const physicalRows = db
    .prepare(
      `SELECT g.full_name, g.address, gf.gift_name, gf.gift_description, gf.estimated_value, gf.created_at
       FROM gifts gf JOIN guests g ON g.id = gf.guest_id
       WHERE gf.wedding_id = ? AND gf.gift_type = 'physical'
       ORDER BY gf.created_at DESC`
    )
    .all(wedding.id) as Array<Record<string, unknown>>;

  const totalMonetary = monetaryRows.reduce((sum, r) => sum + Number(r.amount || 0), 0);

  const doc = new PDFDocument({ size: 'A4', margin: 45 });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="wedding-gift-book-${wedding.slug}.pdf"`);
  doc.pipe(res);

  // Cover Page
  doc.rect(0, 0, doc.page.width, doc.page.height).fill('#FAF7F0');
  doc.lineWidth(2.5).strokeColor('#C6A15B').rect(28, 28, doc.page.width - 56, doc.page.height - 56).stroke();
  doc.fillColor('#702D3A').font('Helvetica-Bold').fontSize(12).text('WEDDING BOOK', 0, 140, {
    align: 'center',
    characterSpacing: 4,
  });
  doc.fillColor('#292525').font('Times-Bold').fontSize(40).text(
    `${wedding.groom_name} & ${wedding.bride_name}`,
    50,
    200,
    { align: 'center' }
  );
  doc.fillColor('#C6A15B').font('Times-Italic').fontSize(18).text(
    '"Every Gift Has a Story. Every Memory Deserves a Place."',
    50,
    275,
    { align: 'center' }
  );
  doc.fillColor('#5D5555').font('Helvetica').fontSize(12).text(
    `Wedding Date: ${wedding.wedding_date}\nVenue: ${wedding.venue}, ${wedding.city}\nWedding ID: ${wedding.wedding_code}`,
    50,
    340,
    { align: 'center', lineGap: 6 }
  );

  doc.roundedRect(95, 455, doc.page.width - 190, 120, 12).fillAndStroke('#FFFFFF', '#C6A15B');
  doc.fillColor('#702D3A').font('Helvetica-Bold').fontSize(13).text('Celebration Summary', 110, 478, {
    width: doc.page.width - 220,
    align: 'center',
  });
  doc.fillColor('#292525').font('Helvetica').fontSize(11).text(
    `Verified Monetary Contributions: ${formatINR(totalMonetary)} (${monetaryRows.length} guests)\nPhysical Gifts Registered: ${physicalRows.length} gifts`,
    110,
    510,
    { width: doc.page.width - 220, align: 'center', lineGap: 8 }
  );

  // Monetary Section
  doc.addPage();
  renderPdfHeader(doc, 'Verified Monetary Blessings', wedding);
  for (const r of monetaryRows) {
    if (doc.y > 740) doc.addPage();
    doc.fillColor('#292525').font('Helvetica-Bold').fontSize(11).text(
      `${r.full_name} — ${formatINR(Number(r.amount || 0))}`,
      45
    );
    doc.fillColor('#5D5555').font('Helvetica').fontSize(9.5).text(
      `Address: ${r.address || '-'}  |  Payment: ${r.razorpay_payment_id || '-'}  |  Ref: ${r.transaction_ref || '-'}`,
      45
    );
    doc.moveTo(45, doc.y + 5).lineTo(doc.page.width - 45, doc.y + 5).strokeColor('#EDE6D6').stroke();
    doc.y += 12;
  }

  // Physical Section
  doc.addPage();
  renderPdfHeader(doc, 'Physical Gifts & Keepsakes', wedding);
  for (const r of physicalRows) {
    if (doc.y > 720) doc.addPage();
    doc.fillColor('#702D3A').font('Times-Bold').fontSize(12.5).text(String(r.gift_name || 'Gift'), 45);
    doc.fillColor('#292525').font('Helvetica').fontSize(10).text(
      `Gifted by: ${r.full_name} (${r.address || '-'})`,
      45
    );
    if (r.gift_description) {
      doc.fillColor('#5D5555').font('Helvetica').fontSize(9.5).text(String(r.gift_description), 45);
    }
    doc.moveTo(45, doc.y + 5).lineTo(doc.page.width - 45, doc.y + 5).strokeColor('#EDE6D6').stroke();
    doc.y += 12;
  }

  doc.end();
});

export default router;
