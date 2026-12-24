import { sendError } from '../errors.js';

export default function (app, container) {
  const authService = container.get('authentication');
  const condominiums = container.get('condominium');
  const assemblies = container.get('assembly');

  const track = function (req, assembly, action) {
    container.get('track').create({
      user: req.user._id,
      condo: req.params.condoid,
      action: action,
      objecttype: 'assembly',
      objectid: assembly
    });
  }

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
        if (!participant || !(allowed || await isManager(req))) {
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
      res.json(list.map((assembly) => assemblies.prepareForUser(assembly, req.user._id, manager)));
    }).catch((error) => sendError(res, error));
  });

  app.post('/condominium/:condoid/meeting/assembly', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    assemblies.create(req.params.condoid, req.body, req.query.createfrom).then((assembly) => {
      res.json(assembly);
      track(req, assembly._id, 'created');
    }).catch((error) => sendError(res, error));
  });

  app.get('/condominium/:condoid/meeting/assembly/:assemblyid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    assemblies.getById(req.params.condoid, req.params.assemblyid, req.query.withRefs).then(async (assembly) => {
      if (assembly == null) return res.sendStatus(404);
      res.json(assemblies.prepareForUser(assembly, req.user._id, await isManager(req)));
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
      res.json(assemblies.prepareForUser(assembly, req.user._id, await isManager(req)));
    }).catch((error) => sendError(res, error));
  });

  app.post('/condominium/:condoid/meeting/assembly/:assemblyid/participant/:code/attendance', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), checkParticipant('attendance'), (req, res) => {
    assemblies.updateParticipantAttendance(req.assembly, req.participant, req.body).then((attendance) => {
      res.json(attendance);
      track(req, req.params.assemblyid, 'attendance');
    }).catch((error) => sendError(res, error));
  });

  app.post('/condominium/:condoid/meeting/assembly/:assemblyid/participant/:code/vote/:agendaitemid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), checkParticipant('vote'), (req, res) => {
    assemblies.updateParticipantAgendaItemVote(req.assembly, req.participant, req.params.agendaitemid, req.body?.vote).then((voted) => {
      res.json(voted);
      track(req, req.params.assemblyid, 'voted');
    }).catch((error) => sendError(res, error));
  });

  // Confirm all the votes
  app.post('/condominium/:condoid/meeting/assembly/:assemblyid/participant/:code/vote', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), checkParticipant('vote'), (req, res) => {
    assemblies.confirmParticipantVotes(req.assembly, req.participant).then((voted) => {
      res.json(voted);
      track(req, req.params.assemblyid, 'voteconfirmed');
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
}
