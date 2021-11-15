module.exports = function(app, container) {
  const authService = container.get('authentication');
  const condominiums = container.get('condominium');
  const estates = container.get('estate');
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

  app.get('/condominium/:condoid/meeting/assemblies', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    assemblies.getAll(req.params.condoid).then(async (assemblies) => {
      res.json(assemblies);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.post('/condominium/:condoid/meeting/assembly', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    assemblies.create(req.params.condoid, req.body).then((assembly) => {
      res.json(assembly);
      track(req, assembly._id, 'created');
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.get('/condominium/:condoid/meeting/assembly/:assemblyid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    assemblies.getById(req.params.condoid, req.params.assemblyid, req.query.withRefs).then(async (assembly) => {
      if (assembly == null) return res.sendStatus(404);
      res.json(assembly);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.post('/condominium/:condoid/meeting/assembly/:assemblyid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    assemblies.update(req.params.condoid, req.params.assemblyid, req.body).then((assembly) => {
      res.json(assembly);
      track(req, req.params.assemblyid, 'updated');
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.put('/condominium/:condoid/meeting/assembly/:assemblyid/state', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    assemblies.updateState(req.params.condoid, req.params.assemblyid, req.body.state).then((assembly) => {
      res.json(assembly);
      track(req, req.params.assemblyid, 'updated');
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.delete('/condominium/:condoid/meeting/assembly/:assemblyid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    assemblies.remove(req.params.condoid, req.params.assemblyid).then((removal) => {
      res.json(removal);
      track(req, req.params.assemblyid, 'deleted');
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.get('/condominium/:condoid/meeting/assembly/:assemblyid/participant/:code', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    assemblies.getByParticipant(req.params.condoid, req.params.assemblyid, req.params.code, req.query.withRefs).then(async (assembly) => {
      if (assembly == null) return res.sendStatus(404);
      res.json(assembly);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.post('/condominium/:condoid/meeting/assembly/:assemblyid/participant/:code/attendance', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    assemblies.updateParticipantAttendance(req.params.condoid, req.params.assemblyid, req.params.code, req.body).then(async (attendance) => {
      if (!attendance) return res.sendStatus(403);
      res.json(attendance);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.post('/condominium/:condoid/meeting/assembly/:assemblyid/participant/:code/vote/:agendaitemid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    assemblies.updateParticipantAgendaItemVote(req.params.condoid, req.params.assemblyid, req.params.code, req.params.agendaitemid, req.body.vote).then(async (voted) => {
      if (!voted) return res.sendStatus(403);
      res.json(voted);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.post('/condominium/:condoid/meeting/assembly/:assemblyid/participant/:code/vote', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'read'), (req, res) => {
    assemblies.updateParticipantVote(req.params.condoid, req.params.assemblyid, req.params.code, req.body.vote).then(async (voted) => {
      if (!voted) return res.sendStatus(403);
      res.json(voted);
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.post('/condominium/:condoid/meeting/assembly/:assemblyid/agenda/create', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    assemblies.createAgendaItem(req.params.condoid, req.params.assemblyid, req.body).then((agendaitemid) => {
      res.json(agendaitemid);
      track(req, req.params.assemblyid, 'updated');
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.put('/condominium/:condoid/meeting/assembly/:assemblyid/agenda/:agendaitemid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    assemblies.updateAgendaItem(req.params.condoid, req.params.assemblyid, req.params.agendaitemid, req.body).then((agendaitem) => {
      res.json(agendaitem);
      track(req, req.params.assemblyid, 'updated');
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });

  app.delete('/condominium/:condoid/meeting/assembly/:assemblyid/agenda/:agendaitemid', authService.authenticateAccessToken, (req, res, next) => condominiums.checkCondoPermissions(req, res, next, 'write'), (req, res) => {
    assemblies.removeAgendaItem(req.params.condoid, req.params.assemblyid, req.params.agendaitemid, req.body).then((removal) => {
      res.json(removal);
      track(req, req.params.assemblyid, 'updated');
    }).catch((error) => {
      console.log(error);
      res.status(500);
      res.json(error);
    });
  });
}
