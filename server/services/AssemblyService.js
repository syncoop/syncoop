const monk = require('monk');
const bcrypt = require('bcrypt');
const assemblies = require('../db/assemblies');

export default class AssemblyService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  getAll(condoid, type = undefined, limit = 50) {
    return assemblies.getAllByCondo(monk.id(condoid.toString()), type, limit);
  }

  create(condoid, assembly, createfrom = undefined) {
    assembly.created = new Date();
    assembly.condo = monk.id(condoid);
    if (assembly.date) {
      assembly.date = new Date(assembly.date);
    }
    assembly.state = 'draft';
    assembly.exercice = new Date().getFullYear(); // TODO: replace this by comptability fiscal exercice?
    return this.container.get('condominium').getCurrentOwners(condoid).then((owners) => {
      assembly.participants = [];
      owners.forEach((owner) => {
        assembly.participants.push({
          owner: owner.owner,
          estate: owner.estate,
          code: bcrypt.genSaltSync(10),
          votes: []
        });
      });
      assembly.agenda = [];
      if (createfrom) {
        if (createfrom === 'previous') {
          const previous = this.getAll(condoid, assembly.type, 1);
          if (previous && previous.length > 0) {
            previous[0].agenda.forEach((item) => {
              assembly.agenda.push({
                level: item.level,
                label: item.label,
                description: item.description,
                majority: item.majority,
                state: 'opened',
                votes: []
              });
            });
          } else {
            throw new Error("No previous assembly found.");
          }
        } else { // blank
          // TODO: populate default list of agenda items based on local regulation (using HOA country?)
        }
      }
      this.logger.info('Creating new assembly for condominium #' + condoid, assembly);
      return assemblies.create(assembly);
    });
  }

  createAgendaItem(condoid, assemblyid, agendaitem) {
    condoid = monk.id(condoid);
    assemblyid = monk.id(assemblyid);

    this.logger.info('Creating new agenda item for assembly #' + assemblyid, agendaitem);
    return assemblies.createAgendaItem(condoid, assemblyid, agendaitem).then((_id) => {
      return { _id: _id };
    });
  }

  update(condoid, assemblyid, assembly) {
    delete assembly._id;
    delete assembly.condo;
    delete assembly.refs;
    delete assembly.participants;
    delete assembly.agenda;
    delete assembly.state;
    delete assembly.created;
    delete assembly.exercice;
    this.logger.info('Updating assembly #' + assemblyid, assembly);
    return assemblies.update(monk.id(condoid.toString()), monk.id(assemblyid.toString()), assembly);
  }

  updateState(condoid, assemblyid, state) {
    this.logger.info('Updating assembly #' + assemblyid + ' state to `' + state + '`');
    return assemblies.updateState(monk.id(condoid.toString()), monk.id(assemblyid.toString()), state);
  }

  updateAgendaItem(condoid, assemblyid, agendaitemid, agendaitem) {
    condoid = monk.id(condoid);
    assemblyid = monk.id(assemblyid);
    agendaitemid = monk.id(agendaitemid);

    delete agendaitem._id;

    this.logger.info('Updating agenda item #' + agendaitemid + ' on assembly #' + assemblyid, agendaitem);
    return assemblies.updateAgendaItem(condoid, assemblyid, agendaitemid, agendaitem);
  }

  getById(condoid, assemblyid, withRefs = false) {
    return assemblies.getById(monk.id(condoid.toString()), monk.id(assemblyid.toString())).then(async (assembly) => {
      if (assembly && withRefs) {
        await this.getAssemblyExtendedInfo(assembly);
      }
      return assembly;
    });
  }

  updateParticipantAttendance(condoid, assemblyid, code, attendance) {
    condoid = monk.id(condoid.toString());
    assemblyid = monk.id(assemblyid.toString());
    this.logger.info('Updating participant attendance for assembly #' + assemblyid + ' and participant code `' + code + '`');
    if (attendance.type === 'user') {
      return this.container.get('user').getByUsernameOrEmail(attendance.user.email).then((user) => {
        if (user) {
          return assemblies.updateParticipantProcuration(condoid, assemblyid, code, user._id);
        } else {
          this.logger.warn('Cannot found user `' + attendance.user.email + '`');
        }
      });
    } else if (attendance.type === 'guest') {
      return this.container.get('guest').create(attendance.guest).then((guest) => {
        if (guest) {
          return assemblies.updateParticipantProcuration(condoid, assemblyid, code, guest._id);
        } else {
          this.logger.warn('Cannot create guest', attendance.guest);
        }
      });
    } else {
      return assemblies.updateParticipantAttend(condoid, assemblyid, code, true);
    }
  }

  updateParticipantAgendaItemVote(condoid, assemblyid, code, agendaitemid, vote) {
    this.logger.info('Updating participant vote for assembly #' + assemblyid + ', agenda item #' + agendaitemid + ' and participant code `' + code + '`');
    condoid = monk.id(condoid.toString());
    assemblyid = monk.id(assemblyid.toString());
    agendaitemid = monk.id(agendaitemid.toString());
    return assemblies.updateParticipantAgendaItemVote(condoid, assemblyid, code, agendaitemid, vote);
  }

  updateParticipantVote(condoid, assemblyid, code, voted) {
    this.logger.info('Updating participant vote global state for assembly #' + assemblyid + ' and participant code `' + code + '`');
    condoid = monk.id(condoid.toString());
    assemblyid = monk.id(assemblyid.toString());
    return assemblies.updateParticipantVote(condoid, assemblyid, code, voted);
  }

  remove(condoid, assemblyid) {
    this.logger.info('Removing assembly #' + assemblyid);
    return assemblies.removeById(monk.id(condoid.toString()), monk.id(assemblyid.toString()));
  }

  removeAgendaItem(condoid, assemblyid, agendaitemid) {
    this.logger.info('Removing agenda item #' + agendaitemid + ' on assembly #' + assemblyid);
    return assemblies.removeAgendaItem(monk.id(condoid.toString()), monk.id(assemblyid.toString()), monk.id(agendaitemid.toString()));
  }

  getByParticipant(condoid, assemblyid, code, withRefs) {
    return assemblies.getByParticipant(monk.id(condoid.toString()), monk.id(assemblyid.toString()), code).then(async (assembly) => {
      if (assembly && withRefs) {
        await this.getAssemblyExtendedInfo(assembly, code);
      }
      return assembly;
    });
  }

  async getAssemblyExtendedInfo (assembly, code = undefined) {
    // TODO: use MongoDb aggregate/lookup instead...
    assembly.refs = {};
    if (assembly.participants && assembly.participants.length > 0) {
      for (let i = 0; i < assembly.participants.length; ++i) {
        let estateowner = assembly.participants[i];
        estateowner.refs = {};
        if (estateowner.owner) {
          estateowner.refs.owner = await this.container.get('user').getById(estateowner.owner);
          if (estateowner.refs.owner === null) {
            estateowner.refs.owner = await this.container.get('guest').getById(estateowner.owner);
          }
        }
        if (estateowner.procuration) {
          estateowner.refs.procuration = await this.container.get('user').getById(estateowner.procuration);
          if (estateowner.refs.procuration === null) {
            estateowner.refs.procuration = await this.container.get('guest').getById(estateowner.procuration);
          }
        }
        if (code !== undefined && estateowner.code === code) {
          assembly.refs.participant = i;
        }
      }
    }
  }
}
