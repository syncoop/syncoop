import { expect } from 'chai';
import { ObjectId } from 'mongodb';
import { api, createCondominium, createUser } from '../helpers.js';
import { render } from '../../services/email/render.js';

describe('Notification preferences', () => {
  it('inherits legacy choices and applies topic overrides to the inbox and email', async () => {
    const { default: container } = await import('../../container.js');
    const { token, _id } = await createUser();
    const save = notifications => api('POST', '/user/profile', { token, body: { notifications } });
    const profile = async () => (await api('GET', '/user/profile', { token })).data.notifications;
    const muted = { enabled: false, email: false };
    const inbox = { enabled: true, email: false };
    const both = { enabled: true, email: true };
    expect((await save({ document: muted, other: inbox })).status).to.equal(200);
    const before = await profile();
    expect(before.signature).to.eql(muted);
    expect(before.call).to.eql(muted);
    expect(before.bank).to.eql(inbox);
    expect((await save({ ...before, signature: both, rent: muted })).status).to.equal(200);
    await save({ bank: both });
    expect((await profile()).rent).to.eql(muted);
    const mail = container.get('externalcontact');
    const original = mail.sendToUser;
    const sent = [];
    mail.sendToUser = (user, model, event) => sent.push(event.title);
    try {
      const push = (title, send = true) => container.get('notification').pushNotificationToUser({
        title, description: title + '_descr', category: 'other', user: new ObjectId(_id)
      }, send);
      await push('notif.signature_signed');
      await push('notif.laterent');
      await push('notif.aidurgent');
      await push('notif.bankended', false);
      expect(sent).to.eql(['notif.signature_signed']);
      const received = (await api('GET', '/notification/user', { token })).data.map(n => n.title);
      expect(received).to.include.members(['notif.signature_signed', 'notif.aidurgent', 'notif.bankended']);
      expect(received).not.to.include('notif.laterent');
    } finally {
      mail.sendToUser = original;
    }
  });
});

describe('Co-owner notification copies', () => {
  it('requires active ownership and confirmation, sends only information and supports opt-out', async () => {
    const { default: container } = await import('../../container.js');
    const c = await createCondominium();
    const owner = await createUser();
    const path = c.base + '/copies';
    const token = owner.token;
    const invite = email => api('POST', path, { token, body: { email } });
    const answer = link => {
      const [action, key] = link.split('#')[1].split('/');
      return api('POST', '/copies', { body: { action, key } });
    };
    const mail = container.get('externalcontact');
    const events = [];
    const originals = { canSend: mail.canSend, send: mail.send };
    mail.canSend = () => true;
    mail.send = (to, model, data) => {
      if (model === 'copy') events.push({ to, ...data, text: render(model, { locale: 'fr', website: 'https://example.org', ...data }).text });
      return Promise.resolve(true);
    };
    try {
      expect((await api('POST', '/copies', { body: { action: 'accept', key: '0'.repeat(64) } })).data.ok).to.equal(false);
      const email = 'family@example.com';
      expect((await api('GET', path, { token: c.admin.token })).status).to.equal(403);
      await api('POST', c.base + '/estate/' + c.estates[0]._id + '/owner', { token: c.admin.token, body: { type: 'user', user: { email: owner.email } } });
      expect((await invite(owner.email)).status).to.equal(400);
      const invited = await invite(email);
      expect(invited.status, JSON.stringify(invited.data)).to.equal(200);
      expect(invited.data[0]).to.have.keys('_id', 'email', 'expires');
      const other = await createUser();
      await api('POST', c.base + '/estate/' + c.estates[1]._id + '/owner', { token: c.admin.token, body: { type: 'user', user: { email: other.email } } });
      expect((await api('GET', path, { token: other.token })).data).to.eql([]);
      expect((await api('DELETE', path + '/' + invited.data[0]._id, { token: other.token })).data).to.eql([]);
      expect((await invite(email.toUpperCase())).status).to.equal(400);
      const push = (title, send = true) => container.get('notification').pushNotificationToUser({
        user: new ObjectId(owner._id), condo: new ObjectId(c.condo._id), category: 'document', title, description: title + '_descr', label: 'Call 42', route: '/private-token'
      }, send);
      await push('notif.newdoc');
      expect(events).to.have.length(1);
      expect((await answer(events[0].link)).data.ok).to.equal(true);
      expect((await answer(events[0].link)).data.ok).to.equal(false);
      await push('notif.newdoc', false);
      await push('notif.bankended');
      await push('notif.newdoc');
      expect(events).to.have.length(2);
      expect(events[1].text).to.include('Call 42').and.not.include('private-token');
      await push('notif.newmsg');
      expect(events[2].text).not.to.include('Call 42');
      expect((await answer(events[1].link)).data.ok).to.equal(true);
      await push('notif.newdoc');
      expect(events).to.have.length(3);
      const added = await invite(email);
      expect((await api('DELETE', path + '/' + added.data[0]._id, { token })).data).to.eql([]);
      expect((await answer(events[3].link)).data.ok).to.equal(false);
    } finally {
      Object.assign(mail, originals);
    }
  });
});
