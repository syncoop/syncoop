import { expect } from 'chai';
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { render, toText } from '../../services/email/render.js';

describe('Content of the emails', () => {
  const locals = {
    user: { contact: { firstname: 'Zoé <b>' } }, link: 'https://a.example/x?a=1&b=2', website: 'https://a.example', logo: 'logo@syncoop', code: '123456', change: 'passkeyadded', kind: 'invitation', sender: 'S', key: 'expense', condoname: 'C', label: 'Label',
    lines: [{ label: 'Rent', date: '01/01/2027', amount: '10 €' }], total: '10 €', owners: ['A'], date: 'd', place: 'p', period: 'p', deadline: 'd', before: true
  };

  it('Should write each one in both languages', () => {
    const models = readdirSync(path.resolve(import.meta.dirname, '../../emails'), { withFileTypes: true }).filter((entry) => entry.isDirectory()).map(({ name }) => name);
    for (const model of models) {
      for (const locale of ['en', 'fr']) {
        const { subject, html, text } = render(model, { ...locals, locale, ...(model === 'copy' && { invite: false, title: 'notif.newmsg' }) });
        expect(subject, model).to.match(/^\S.*\S$/);
        expect(html, model).to.include('Zoé &lt;b&gt;').and.to.include('cid:logo@syncoop');
        expect(text, model).to.include('Zoé <b>,').and.not.to.match(/<\/|&amp;|cid:|\n{3}/);
      }
    }
    expect(render('confirmregister', { ...locals, locale: 'fr' }).text).to.include('Confirmer mon compte [https://a.example/x?a=1&b=2]');
  });

  it('renders invitations and notification copies without a recipient name', () => {
    for (const locale of ['en', 'fr']) {
      const fields = { ...locals, locale, user: { contact: { firstname: '' } } };
      const invite = render('copy', { ...fields, invite: true, ownerName: 'Camille' });
      const notice = render('copy', { ...fields, invite: false, title: 'notif.newmsg', label: '' });
      expect(invite.subject).to.match(/^Invitation/);
      expect(invite.text).to.include('Camille');
      expect(notice.subject).to.match(/message/i);
      expect(notice.text).to.include(locale === 'fr' ? 'Me désinscrire' : 'Unsubscribe');
    }
  });

  it('Should not read an entity twice', () => {
    expect(toText('<p>&amp;lt;b&amp;gt;</p><p>1<br>2</p>')).to.equal('&lt;b&gt;\n\n1\n2');
  });
});
