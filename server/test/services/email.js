import net from 'node:net';
import { expect } from 'chai';

/** Minimal SMTP server keeping the received emails in memory. */
function createSmtpServer() {
  const sockets = new Set();
  const messages = [];
  const commands = [];
  const server = net.createServer((socket) => {
    let buffer = '';
    let message;
    sockets.add(socket);
    socket.setEncoding('utf8');
    socket.on('error', () => {});
    socket.write('220 test\r\n');
    socket.on('data', (data) => {
      buffer += data;
      let end;
      while ((end = buffer.indexOf('\r\n')) >= 0) {
        const line = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        if (message !== undefined) {
          if (line === '.') {
            messages.push(message);
            message = undefined;
            socket.write('250 queued\r\n');
          } else {
            message += line + '\n';
          }
          continue;
        }
        commands.push(line);
        if (/^DATA/i.test(line)) {
          message = '';
          socket.write('354 go\r\n');
        } else if (/^STARTTLS/i.test(line)) {
          socket.write('502 not available\r\n');
        } else if (/^QUIT/i.test(line)) {
          socket.end('221 bye\r\n');
        } else {
          socket.write('250 ok\r\n');
        }
      }
    });
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve({
      messages,
      commands,
      port: server.address().port,
      close: () => new Promise((done) => {
        sockets.forEach((socket) => socket.destroy());
        server.close(done);
      })
    }));
  });
}

// Decode the quoted-printable encoding used by the emails
const decode = (text) => Buffer.from(text.replace(/=\n/g, '').replace(/=([0-9A-F]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16))), 'latin1').toString();

describe('Emails', () => {
  const bob = { username: 'bob', confirmcode: 'a/b', contact: { firstname: 'Bob', email: 'bob@test.com' } };
  let container;
  let EmailService;
  before(async () => {
    container = (await import('../../container.js')).default;
    EmailService = (await import('../../services/EmailExternalContactService.js')).default;
  });

  describe('Without SMTP server', () => {
    it('Should render the registration email without sending it', async () => {
      const email = await container.get('externalcontact').sendRegisterConfirmation(bob);
      expect(email.envelope.to).to.deep.equal(['bob@test.com']);
      expect(email.originalMessage.subject).to.equal('Welcome to Syncoop');
      expect(email.originalMessage.html).to.include('/confirm/bob/a%2Fb');
      expect(email.originalMessage.text).to.include('/confirm/bob/a%2Fb');
      expect(await container.get('externalcontact').check()).to.equal(false);
    });

    it('Should use the language of the user, even for simultaneous emails', async () => {
      const languages = ['fr', 'en', 'fr', undefined, 'de', 'fr'];
      const emails = await Promise.all(languages.map((language) => container.get('externalcontact').sendRegisterConfirmation({ ...bob, language })));
      const [en, fr] = ['Welcome to Syncoop', 'Bienvenue sur Syncoop'];
      expect(emails.map((email) => email.originalMessage.subject)).to.deep.equal([fr, en, fr, en, en, fr]);
      expect(emails[0].originalMessage.html).to.include('Bonjour Bob').and.to.include('Confirmer mon compte');
    });

    it('Should translate the notifications and link to the website', async () => {
      const notif = { label: 'Rules', route: '/condominium/1/document/2' };
      const { default: config } = await import('../../config.js');
      for (const [title, subject] of [['notif.newdoc', 'New document available'], ['notif.newmsg', 'New message']]) {
        const email = await container.get('externalcontact').sendToUser(bob, 'notification', { ...notif, title, description: title + '_descr' });
        expect(email.originalMessage.subject).to.include(subject);
        expect(email.originalMessage.html).to.include('href="' + config.websiteRoot + '/condominium/1/document/2"').and.to.not.include('notif.');
      }
    });

    it('Should show the texts of the users as they are, without interpreting them', async () => {
      const email = await container.get('externalcontact').sendToUser({ ...bob, language: 'fr' }, 'notification', {
        title: 'notif.newmsg', description: 'notif.newmsg_descr', label: 'L\'eau & <b>le "gaz"</b>', condoname: 'Tom & Co', route: '/x'
      });
      const { subject, html, text } = email.originalMessage;
      expect(subject).to.equal('Nouveau message: L\'eau & <b>le "gaz"</b>');
      expect(html).to.include('&lt;b&gt;').and.to.include('Tom &amp; Co').and.to.include('/user/profile');
      expect(text).to.include('L\'eau & <b>le "gaz"</b>').and.to.include('Tom & Co');
    });
  });

  describe('With an SMTP server', () => {
    let smtp;
    beforeEach(async () => {
      smtp = await createSmtpServer();
    });
    afterEach(() => smtp.close());

    it('Should send the emails', async () => {
      const service = new EmailService(container, { from: 'me@test.com', smtp: { host: '127.0.0.1', port: smtp.port, secure: false } });
      expect(await service.check()).to.equal(true);
      // The emails still being sent are not lost when closing
      service.sendLostPassword({ ...bob, language: 'fr' });
      service.sendPasswordChanged(bob);
      await service.close();
      expect(smtp.messages).to.have.length(2);
      const message = decode(smtp.messages.find((m) => m.includes('resetpassword')));
      expect(message).to.include('From: me@test.com').and.to.include('To: bob@test.com').and.to.include('Bonjour Bob');
      expect(message).to.include('/resetpassword/bob%40test.com/a%2Fb');
      // The logo is in the email itself
      expect(message).to.include('src="cid:logo@syncoop"').and.to.match(/^Content-ID: <logo@syncoop>$/mi).and.to.include('Content-Type: image/png');
    });

    it('Should not fail nor send the password in clear when the server is not usable', async () => {
      const service = new EmailService(container, {
        from: 'me@test.com',
        smtp: { host: '127.0.0.1', port: smtp.port, secure: false, requireTLS: true, auth: { user: 'me', pass: 'long-secret-1' } }
      });
      expect(await service.check()).to.equal(false);
      expect(await service.sendPasswordChanged(bob)).to.equal(undefined);
      await service.close();
      expect(smtp.messages).to.have.length(0);
      expect(smtp.commands.join()).to.not.match(/AUTH/i);
    });
  });

  it('Should give up when the SMTP server does not answer', async () => {
    const sockets = [];
    const server = net.createServer((socket) => sockets.push(socket.on('error', () => {})));
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const service = new EmailService(container, { from: 'me@test.com', smtp: { host: '127.0.0.1', port: server.address().port, greetingTimeout: 200 } });
    expect(await service.check()).to.equal(false);
    service.sendPasswordChanged(bob);
    await service.close();
    sockets.forEach((socket) => socket.destroy());
    await new Promise((resolve) => server.close(resolve));
  });

  describe('Settings', () => {
    let getSmtpSettings;
    before(async () => {
      ({ getSmtpSettings } = await import('../../config.js'));
    });

    it('Should be optional', () => {
      expect(getSmtpSettings({})).to.equal(undefined);
      expect(getSmtpSettings({ SMTP_HOST: '' })).to.equal(undefined);
    });

    it('Should use an encrypted connection to authenticate', () => {
      expect(getSmtpSettings({ SMTP_HOST: 'h' })).to.deep.equal({ host: 'h', port: 587, secure: false });
      expect(getSmtpSettings({ SMTP_HOST: 'h', SMTP_PORT: '465', SMTP_USER: 'u', SMTP_PASSWORD: 'p#1' }))
        .to.deep.equal({ host: 'h', port: 465, secure: true, requireTLS: true, auth: { user: 'u', pass: 'p#1' } });
      expect(getSmtpSettings({ SMTP_HOST: 'h', SMTP_USER: 'u', SMTP_PASSWORD: 'p' })).to.include({ port: 587, secure: false, requireTLS: true });
    });
  });
});
