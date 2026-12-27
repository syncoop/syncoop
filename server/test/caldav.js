import { createServer } from 'node:http';

/** A small CalDAV server with one account, `jane`, which answers as Nextcloud. */
export async function startCalendar(password) {
  const server = { password, calendars: new Map([['personal', 'Personal']]), files: new Map(), calls: [], status: undefined };
  const HOME = '/remote.php/dav/calendars/jane/';
  const PRINCIPAL = '/remote.php/dav/principals/users/jane/';
  const answer = (...items) => '<?xml version="1.0"?><d:multistatus xmlns:d="DAV:" xmlns:cal="urn:ietf:params:xml:ns:caldav">' +
    items.map(([href, prop]) => '<d:response><d:href>' + href + '</d:href><d:propstat><d:prop>' + prop + '</d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>').join('') + '</d:multistatus>';
  const web = createServer((req, res) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk)).on('end', () => {
      const body = Buffer.concat(chunks).toString();
      const send = (status, content = '', headers = {}) => res.writeHead(status, headers).end(content);
      server.calls.push(req.method + ' ' + req.url);
      if (req.url === '/.well-known/caldav') return send(301, '', { Location: '/remote.php/dav/' });
      if (!req.url.startsWith('/remote.php/dav/')) return send(405);
      if (req.headers.authorization !== 'Basic ' + Buffer.from('jane:' + server.password).toString('base64')) return send(401);
      if (server.status) return send(server.status);
      if (req.method === 'PROPFIND') {
        if (body.includes('current-user-principal')) return send(207, answer([req.url, '<d:current-user-principal><d:href>' + PRINCIPAL + '</d:href></d:current-user-principal>']));
        if (req.url === PRINCIPAL) return send(207, answer([req.url, '<cal:calendar-home-set><d:href>' + HOME + '</d:href></cal:calendar-home-set>']));
        return send(207, answer([HOME, '<d:resourcetype><d:collection/></d:resourcetype>'], ...[...server.calendars].map(([key, name]) => [
          HOME + key + '/', '<d:resourcetype><d:collection/><cal:calendar/></d:resourcetype><d:displayname>' + name + '</d:displayname><cal:supported-calendar-component-set><cal:comp name="VEVENT"/></cal:supported-calendar-component-set>'
        ])));
      }
      const [key, name] = req.url.slice(HOME.length).split('/');
      if (req.method === 'MKCALENDAR') {
        server.calendars.set(key, /<d:displayname>(.*)<\/d:displayname>/.exec(body)[1]);
        return send(201);
      }
      if (!server.calendars.has(key)) return send(409);
      if (req.method === 'PUT') {
        server.files.set(key + '/' + name, body);
        return send(201);
      }
      return send(server.files.delete(key + '/' + name) ? 204 : 404);
    });
  });
  await new Promise((resolve) => web.listen(0, '127.0.0.1', resolve));
  return Object.assign(server, { url: 'http://127.0.0.1:' + web.address().port, stop: () => new Promise((resolve) => web.close(resolve)) });
}
