import { PDFDocument, rgb, StandardFonts } from '@cantoo/pdf-lib';
import { toLines } from './signature/page.js';
import { MIME } from './files.js';
import { InvalidRequestError } from './errors.js';

export async function officePdf(render) {
  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const blue = rgb(0.06, 0.26, 0.43);
  let page, y;
  const write = (value, size = 11, heading = false) => {
    const font = heading ? bold : regular;
    for (const line of toLines(font, value, size, 493)) {
      if (!page || y < 60) {
        page = pdf.addPage([595, 842]);
        page.drawRectangle({ x: 50, y: 792, width: 495, height: 3, color: blue });
        page.drawText('Syncoop   /   ' + pdf.getPageCount(), { x: 50, y: 26, size: 9, font: regular, color: blue });
        y = 755;
      }
      page.drawText(line, { x: 50, y, font, size, color: heading ? blue : rgb(0.12, 0.15, 0.18) });
      y -= size * 1.45;
    }
    y -= 6;
  };
  await render(write, pdf, () => { page = undefined; });
  return Buffer.from(await pdf.save());
}

export async function officeReport(ctx, condo, row) {
  return officePdf((write, pdf) => renderReport(ctx, condo, row, write, pdf));
}

async function renderReport(ctx, condo, row, write, pdf) {
  const fr = ctx.hoa.language !== 'en';
  const tr = (a, b) => fr ? a : b;
  const money = n => Number(n).toFixed(2) + ' EUR';
  write(ctx.hoa.name + '   /   ' + condo.name, 12, true);
  write(row.title, 20, true);
  write(row.date);
  if (row.kind === 'visit') {
    // This version may be published. Never include private notes or attachments.
    write(tr('Rapport de visite', 'Inspection report'), 14, true);
    for (const check of row.checks || []) {
      write((check.ok ? 'OK' : tr('À suivre', 'Follow up')) + '   /   ' + check.label, 12, true);
      if (check.comment) write(check.comment);
    }
    if (row.follow) write(tr('Prochaine action', 'Next action') + '   /   ' + row.follow);
  } else {
    write(tr('Contentieux · confidentiel', 'Dispute · confidential'), 14, true);
    const stages = { open: 'Ouvert', notice: 'Mise en demeure', court: 'Procédure', agreement: 'Accord', closed: 'Clôturé' };
    const documents = ctx.container.get('document');
    const events = row.history || [];
    for (const { at, actor, data } of events) {
      const member = ctx.members.find(m => String(m._id) === String(actor));
      write(at.toISOString().slice(0, 10) + '   /   ' + (member?.contact.lastname || '') + '   /   ' + (fr ? stages[data.stage] : data.stage), 12, true);
      if (data.contact) write(data.contact);
      if (data.notes) write(data.notes);
      if (data.follow) write(tr('Prochaine action', 'Next action') + '   /   ' + data.follow);
      write(tr('Principal', 'Principal') + '   ' + money(data.amount) + '   /   ' + tr('Frais', 'Costs') + '   ' + money(data.costs));
      let balance = data.amount + data.costs;
      for (const item of data.payments || []) {
        write(item.date + '   /   ' + money(item.amount) + '   /   ' + (item.paid ? tr('Réglé', 'Paid') : tr('À régler', 'Due')));
        if (item.paid) balance -= item.amount;
      }
      write(tr('Solde', 'Balance') + '   ' + money(balance));
    }
    let bytes = 0;
    for (const [index, file] of (row.files || []).entries()) {
      const content = await documents.readFile(row.condo, file._id, file.filetype);
      bytes += content.length;
      if (bytes > 50 * 1024 * 1024) throw new InvalidRequestError('Attachments exceed 50 MB.');
      const name = (index + 1) + '-' + file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      await pdf.attach(content, name, { mimeType: MIME[file.filetype] });
      write(tr('Pièce jointe', 'Attachment') + '   /   ' + name);
    }
  }
}
