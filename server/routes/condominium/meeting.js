import { candidates, printedContract } from '../../services/syndic/contract.js';
import { estimateShares } from '../../services/assemblyestimates.js';
import GovernanceService, { governance } from '../../services/GovernanceService.js';
import { listTemplates, saveTemplate, deleteTemplate, addTemplate } from '../../services/ResolutionLibrary.js';
import AssemblyPreparationService from '../../services/AssemblyPreparationService.js';
import { subscribe } from '../../services/AssemblyLiveService.js';
import { sendError } from '../errors.js';
import { createLimiter } from '../limits.js';
import { createRouter } from './route.js';

export default function (app, container) {
  const authService = container.get('authentication');
  const condominiums = container.get('condominium');
  const assemblies = container.get('assembly');

  // Each one sends an email to an address chosen by a co-owner
  const getParticipantKey = (req) => ['representative', req.params.assemblyid, String(req.participant.owner)];
  const limits = {
    link: createLimiter({ minutes: 60, limit: 5, key: getParticipantKey, shared: true }),
    representative: createLimiter({ minutes: 60, limit: 10, key: getParticipantKey, shared: true })
  };
  const limitRepresentative = (req, res, next) => (['user', 'guest'].includes(req.body?.type) ? limits.representative(req, res, next) : next());

  const track = function (req, assembly, action) {
    container.get('track').create({
      user: req.user._id,
      condo: req.params.condoid,
      action: action,
      objecttype: 'assembly',
      objectid: assembly
    });
  }

  // The agenda is not ready yet
  const canSee = ({ permissions }, { state }) => state !== 'draft' || permissions.includes('write') || permissions.includes('audit');

  const isManager = async function (req) {
    return (await condominiums.getCondoPermissionsForUser(req.condo, req.user._id)).includes('write');
  }

  /**
   * The participant of the given code, for a manager or for the users concerned by this participant.
   * With a procuration, only the representative can vote. Only the owner can change their procuration.
   */
  const checkParticipant = function (action = 'read') {
    return async (req, res, next) => {
      try {
        const { condoid, assemblyid, code } = req.params;
        const assembly = await assemblies.getByParticipant(condoid, assemblyid, code);
        const participant = assembly?.participants.find((participant) => participant.code === code);
        const isOwner = participant?.owner.toString() === req.user._id.toString();
        const isVoter = participant && assemblies.canVoteFor(participant, req.user._id);
        const allowed = { read: isOwner || isVoter, attendance: isOwner, vote: isVoter }[action];
        req.manager = await isManager(req);
        if (!participant || !(allowed || req.manager)) {
          return res.sendStatus(404);
        }
        req.assembly = assembly;
        req.participant = participant;
        next();
      } catch (error) {
        sendError(res, error);
      }
    };
  }

  app.get('/condominium/:condoid/meeting/assemblies', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    assemblies.getAll(req.params.condoid).then(async (list) => {
      const manager = await isManager(req);
      res.json(list.filter((assembly) => canSee(req, assembly)).map((assembly) => assemblies.prepareForUser(assembly, req.user._id, manager)));
    }).catch((error) => sendError(res, error));
  });

  app.get('/condominium/:condoid/meeting/templates', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    assemblies.getTemplates(req.params.condoid).then((list) => res.json(list)).catch((error) => sendError(res, error));
  });

  app.post('/condominium/:condoid/meeting/assembly', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    assemblies.create(req.params.condoid, req.body, req.query.createfrom).then((assembly) => {
      res.json(assembly);
      track(req, assembly._id, 'created');
    }).catch((error) => sendError(res, error));
  });

  app.get('/condominium/:condoid/meeting/assembly/:assemblyid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    assemblies.getById(req.params.condoid, req.params.assemblyid, req.query.withRefs === 'true').then(async (assembly) => {
      if (assembly == null || !canSee(req, assembly)) return res.sendStatus(404);
      const manager = await isManager(req);
      if (!manager) await estimateShares(container, assembly, req.user._id, req.params.code);
      res.json(assemblies.prepareForUser(assembly, req.user._id, manager));
    }).catch((error) => sendError(res, error));
  });

  app.post('/condominium/:condoid/meeting/assembly/:assemblyid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    assemblies.update(req.params.condoid, req.params.assemblyid, req.body).then((assembly) => {
      res.json(assembly);
      track(req, req.params.assemblyid, 'updated');
    }).catch((error) => sendError(res, error));
  });

  app.put('/condominium/:condoid/meeting/assembly/:assemblyid/state', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    assemblies.updateState(req.params.condoid, req.params.assemblyid, req.body?.state).then((assembly) => {
      if (assembly == null) return res.sendStatus(404);
      res.json(assembly);
      track(req, req.params.assemblyid, 'updated');
    }).catch((error) => sendError(res, error));
  });

  app.delete('/condominium/:condoid/meeting/assembly/:assemblyid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    assemblies.remove(req.params.condoid, req.params.assemblyid).then((removal) => {
      res.json(removal);
      track(req, req.params.assemblyid, 'deleted');
    }).catch((error) => sendError(res, error));
  });

  app.get('/condominium/:condoid/meeting/assembly/:assemblyid/participant/:code', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), checkParticipant(), (req, res) => {
    assemblies.getByParticipant(req.params.condoid, req.params.assemblyid, req.params.code, req.query.withRefs).then(async (assembly) => {
      if (assembly == null) return res.sendStatus(404);
      const manager = await isManager(req);
      if (!manager) await estimateShares(container, assembly, req.user._id, req.params.code);
      res.json(assemblies.prepareForUser(assembly, req.user._id, manager));
    }).catch((error) => sendError(res, error));
  });

  app.post('/condominium/:condoid/meeting/assembly/:assemblyid/participant/:code/attendance', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'participate'), checkParticipant('attendance'), limitRepresentative, (req, res) => {
    assemblies.updateParticipantAttendance(req.assembly, req.participant, req.body, req.manager).then((attendance) => {
      res.json(attendance);
      track(req, req.params.assemblyid, 'attendance');
    }).catch((error) => sendError(res, error));
  });

  app.post('/condominium/:condoid/meeting/assembly/:assemblyid/participant/:code/vote/:agendaitemid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'participate'), checkParticipant('vote'), (req, res) => {
    assemblies.updateParticipantAgendaItemVote(req.assembly, req.participant, req.params.agendaitemid, req.body?.vote).then((voted) => {
      res.json(voted);
      track(req, req.params.assemblyid, 'voted');
    }).catch((error) => sendError(res, error));
  });

  // Confirm all the votes
  app.post('/condominium/:condoid/meeting/assembly/:assemblyid/participant/:code/vote', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'participate'), checkParticipant('vote'), (req, res) => {
    assemblies.confirmParticipantVotes(req.assembly, req.participant).then((voted) => {
      res.json(voted);
      track(req, req.params.assemblyid, 'voteconfirmed');
    }).catch((error) => sendError(res, error));
  });

  // Not under the condominium, which a representative cannot open
  app.get('/meeting/assembly/:assemblyid/link', authService.authenticateAccessToken, (req, res) => {
    Promise.resolve().then(() => assemblies.getOwnLinkToken(req.params.assemblyid, req.user._id)).then((link) => (link ? res.json(link) : res.sendStatus(404))).catch((error) => sendError(res, error));
  });

  // The representatives who are not members have a link instead of a session
  const checkLink = async function (req, res, next) {
    try {
      req.link = await assemblies.getByLink(req.get('Vote-Token'));
      if (req.params.code) {
        req.participant = req.link.participants.find(({ code }) => code === req.params.code);
        if (!req.participant) {
          return res.sendStatus(404);
        }
      }
      next();
    } catch (error) {
      sendError(res, error);
    }
  }

  const live = '/condominium/:condoid/meeting/assembly/:assemblyid/live';
  const permission = right => (req, res, next) => condominiums.checkCondoPermissions(req, res, next, right);
  const preparation = new AssemblyPreparationService(container);
  const draft = '/condominium/:condoid/meeting/assembly/:assemblyid/preparation';
  app.get(draft, authService.authenticateAccessToken, permission('write'), async (req, res) => {
    try {
      res.json(await preparation.options(await preparation.load(req.params.condoid, req.params.assemblyid)));
    } catch (error) {
      sendError(res, error);
    }
  });
  app.post(draft, authService.authenticateAccessToken, permission('write'), async (req, res) => {
    try {
      const assembly = await preparation.load(req.params.condoid, req.params.assemblyid);
      const result = await preparation.apply(assembly, req.body || {});
      if (result.ok) track(req, assembly._id, 'updated');
      res.json(result);
    } catch (error) {
      sendError(res, error);
    }
  });

  app.get(live + '/events', authService.authenticateAccessToken, permission('read'), async (req, res) => {
    try {
      const assembly = await assemblies.getById(req.params.condoid, req.params.assemblyid);
      if (!assembly || !['published', 'opened'].includes(assembly.state)) return res.sendStatus(404);
      subscribe(assembly, res, await isManager(req));
    } catch (error) {
      sendError(res, error);
    }
  });
  app.get('/vote/live/events', checkLink, (req, res) => {
    if (!['published', 'opened'].includes(req.link.assembly.state)) return res.sendStatus(404);
    subscribe(req.link.assembly, res);
  });
  app.post(live, authService.authenticateAccessToken, permission('write'), (req, res) => {
    assemblies.control(req.params.condoid, req.params.assemblyid, req.user._id, req.body || {}).then(() => {
      res.json({ ok: true });
      track(req, req.params.assemblyid, 'updated');
    }).catch(error => sendError(res, error));
  });

  const trackLink = function (req, action) {
    const { condo, _id } = req.link.assembly;
    container.get('track').create({ condo, action, objecttype: 'assembly', objectid: _id });
  }

  app.get('/vote/papers/:docid', checkLink, async (req, res) => {
    try {
      const { assembly, participants } = req.link;
      const condo = await condominiums.getById(assembly.condo);
      const file = await service.download(condo, assembly._id, req.params.docid, { user: participants[0].procuration });
      if (!file) return res.sendStatus(404);
      res.set('Cache-Control', 'no-store').attachment('document.' + file.filetype).send(file.content);
    } catch (error) { sendError(res, error); }
  });

  app.get('/vote', checkLink, (req, res) => {
    assemblies.prepareForLink(req.link).then((ballot) => res.json(ballot)).catch((error) => sendError(res, error));
  });

  app.post('/vote/sheet', checkLink, (req, res) => {
    const { assembly, participants } = req.link;
    container.get('attendancesheet').sign(assembly, participants[0].procuration, req.body?.image, { method: 'link', ip: req.ip }).then((result) => {
      res.json(result);
      trackLink(req, 'sheetsigned');
    }).catch((error) => sendError(res, error));
  });

  app.post('/vote/:code/item/:agendaitemid', checkLink, (req, res) => {
    assemblies.updateParticipantAgendaItemVote(req.link.assembly, req.participant, req.params.agendaitemid, req.body?.vote).then((voted) => {
      res.json(voted);
      trackLink(req, 'voted');
    }).catch((error) => sendError(res, error));
  });

  app.post('/vote/:code', checkLink, (req, res) => {
    assemblies.confirmParticipantVotes(req.link.assembly, req.participant).then((voted) => {
      res.json(voted);
      trackLink(req, 'voteconfirmed');
    }).catch((error) => sendError(res, error));
  });

  app.post('/condominium/:condoid/meeting/assembly/:assemblyid/participant/:code/link', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'participate'), checkParticipant('attendance'), limits.link, (req, res) => {
    assemblies.resendLink(req.assembly, req.participant).then((result) => {
      res.json(result);
      track(req, req.params.assemblyid, 'linksent');
    }).catch((error) => sendError(res, error));
  });

  const sms = createRouter(app, container, 'meeting/assembly/:itemid/sms', 'assembly');
  sms('get', '', (condo, { itemid }) => assemblies.getSmsReminder(condo, itemid));
  sms('post', '', (condo, { itemid }) => assemblies.remindBySms(condo, itemid), { action: 'reminded' });

  app.post('/condominium/:condoid/meeting/assembly/:assemblyid/participant/:code/movement', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), checkParticipant('vote'), (req, res) => {
    assemblies.addMovement(req.assembly, req.participant, req.body ?? {}).then((result) => {
      res.json(result);
      track(req, req.params.assemblyid, 'updated');
    }).catch((error) => sendError(res, error));
  });

  app.post('/condominium/:condoid/meeting/assembly/:assemblyid/convocation', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    assemblies.generateConvocation(req.params.condoid, req.params.assemblyid, req.body).then((result) => {
      if (result == null) return res.sendStatus(404);
      res.json(result);
      track(req, req.params.assemblyid, 'convocation');
    }).catch((error) => sendError(res, error));
  });

  app.post('/condominium/:condoid/meeting/assembly/:assemblyid/attendancesheet', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    assemblies.generateAttendanceSheet(req.params.condoid, req.params.assemblyid).then((result) => {
      if (result == null) return res.sendStatus(404);
      res.json(result);
      track(req, req.params.assemblyid, 'attendancesheet');
    }).catch((error) => sendError(res, error));
  });

  app.post('/condominium/:condoid/meeting/assembly/:assemblyid/minutes', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    assemblies.generateMinutes(req.params.condoid, req.params.assemblyid, req.body).then((result) => {
      if (result == null) return res.sendStatus(404);
      res.json(result);
      track(req, req.params.assemblyid, 'minutes');
    }).catch((error) => sendError(res, error));
  });

  app.post('/condominium/:condoid/meeting/assembly/:assemblyid/agenda/:agendaitemid/secondvote', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    assemblies.startSecondVote(req.params.condoid, req.params.assemblyid, req.params.agendaitemid).then((assembly) => {
      if (assembly == null) return res.sendStatus(404);
      res.json(assemblies.prepareForUser(assembly, req.user._id, true));
      track(req, req.params.assemblyid, 'secondvote');
    }).catch((error) => sendError(res, error));
  });

  app.put('/condominium/:condoid/meeting/assembly/:assemblyid/agenda/:agendaitemid/votes', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    assemblies.updateAgendaItemVotes(req.params.condoid, req.params.assemblyid, req.params.agendaitemid, req.body?.votes).then((assembly) => {
      if (assembly == null) return res.sendStatus(404);
      res.json(assemblies.prepareForUser(assembly, req.user._id, true));
      track(req, req.params.assemblyid, 'voted');
    }).catch((error) => sendError(res, error));
  });

  app.post('/condominium/:condoid/meeting/assembly/:assemblyid/agenda/create', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    assemblies.createAgendaItem(req.params.condoid, req.params.assemblyid, req.body).then((agendaitemid) => {
      res.json(agendaitemid);
      track(req, req.params.assemblyid, 'updated');
    }).catch((error) => sendError(res, error));
  });

  app.put('/condominium/:condoid/meeting/assembly/:assemblyid/agenda/:agendaitemid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    assemblies.updateAgendaItem(req.params.condoid, req.params.assemblyid, req.params.agendaitemid, req.body).then((agendaitem) => {
      if (agendaitem == null) return res.sendStatus(404);
      res.json(agendaitem);
      track(req, req.params.assemblyid, 'updated');
    }).catch((error) => sendError(res, error));
  });

  app.delete('/condominium/:condoid/meeting/assembly/:assemblyid/agenda/:agendaitemid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    assemblies.removeAgendaItem(req.params.condoid, req.params.assemblyid, req.params.agendaitemid).then((removal) => {
      res.json(removal);
      track(req, req.params.assemblyid, 'updated');
    }).catch((error) => sendError(res, error));
  });

  // A member signs the attendance sheet for themselves, on their own device
  app.post('/condominium/:condoid/meeting/assembly/:assemblyid/sheet/own', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'participate'), (req, res) => {
    assemblies.getById(req.params.condoid, req.params.assemblyid).then(async (assembly) => {
      if (assembly == null || !canSee(req, assembly)) return res.sendStatus(404);
      res.json(await container.get('attendancesheet').sign(assembly, req.user._id, req.body?.image, { method: 'session', ip: req.ip }));
      track(req, req.params.assemblyid, 'sheetsigned');
    }).catch((error) => sendError(res, error));
  });

  const sheets = createRouter(app, container, 'meeting/assembly', 'assembly');
  const sheet = container.get('attendancesheet');
  sheets('get', '/:itemid/names', (condo, { itemid }) => assemblies.getBureauNames(condo._id, itemid));
  sheets('get', '/:itemid/sheet', (condo, { itemid, query }) => sheet.getState(condo, itemid, query.images === 'true'));
  sheets('put', '/:itemid/sheet', (condo, { itemid, body }) => sheet.setMode(condo, itemid, body), { action: 'updated' });
  sheets('post', '/:itemid/sheet/sign', (condo, { itemid, body, user }) => sheet.signOnDevice(condo, itemid, user, body), { action: 'sheetsigned' });
  sheets('post', '/:itemid/sheet/finish', (condo, { itemid, body, user }) => sheet.finish(condo, itemid, user, body), { action: 'attendancesheet' });
  sheets('delete', '/:itemid/sheet/:person', (condo, { itemid, person }) => sheet.removeSignature(condo, itemid, person), { action: 'updated' });

  const management = createRouter(app, container, 'meeting', 'assembly');
  const decisions = new GovernanceService(container);
  management('get', '/governance', condo => governance(condo._id));
  management('get', '/governance/owners', condo => decisions.owners(condo));
  management('get', '/governance/elections', condo => decisions.elections(condo));
  management('put', '/governance/:itemid/reviewer', (condo, { itemid, body }) => decisions.linkCouncil(condo, itemid, body.user), { action: 'updated' });
  management('post', '/governance', (condo, { body, reader }) => decisions.record(condo, reader.user, body), { action: 'created' });
  management('get', '/assembly/:itemid/decisions', (condo, { itemid }) => decisions.decisions(condo, itemid));
  management('post', '/assembly/:itemid/decisions', (condo, { itemid, reader, body }) => decisions.apply(condo, itemid, reader.user, body.choices), { action: 'updated' });
  management('get', '/library', condo => listTemplates(condo));
  management('post', '/library', (condo, { body }) => saveTemplate(condo, body), { action: 'created' });
  management('put', '/library/:itemid', (condo, { body, itemid }) => saveTemplate(condo, body, itemid), { action: 'updated' });
  management('delete', '/library/:itemid', (condo, { itemid }) => deleteTemplate(condo, itemid), { action: 'deleted' });
  management('post', '/assembly/:itemid/library/:template', (condo, { itemid, template }) => addTemplate(container, condo, itemid, template), { action: 'updated' });

  const papers = createRouter(app, container, 'meeting/assembly', 'assembly');
  papers('get', '/:itemid/contracts', async (condo, { itemid }) => {
    const projects = await candidates(await assemblies.getById(condo._id, itemid));
    return projects.map(({ _id, name }) => ({ _id, name }));
  });
  papers('get', '/:itemid/contract', async (condo, { itemid }) => printedContract(await assemblies.getById(condo._id, itemid)));
  const service = container.get('assemblypaper');
  papers('get', '/:itemid/papers', (condo, { itemid, reader }) => service.getAll(condo, itemid, reader), { everybody: true });
  papers('put', '/:itemid/papers', (condo, { itemid, body }) => service.save(condo, itemid, body), { action: 'updated' });
  papers('get', '/:itemid/papers/:docid', (condo, { itemid, docid, reader }) => service.download(condo, itemid, docid, reader), { everybody: true });
}
