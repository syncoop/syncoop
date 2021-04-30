const monk = require('monk');
const bcrypt = require('bcrypt');
const assemblies = require('../db/assemblies');

export default class AssemblyService {
  constructor(container) {
    this.container = container;
  }

  getAll(condoid, type = undefined, limit = 50) {
    return assemblies.getAllByCondo(monk.id(condoid.toString()), type, limit);
  }

  create(condoid, assembly, createfrom = undefined) {
    assembly.created = new Date();
    assembly.condo = monk.id(condoid);
    if (assembly.date) {
      assembly.date = Date.parse(assembly.date);
    }
    assembly.state = 'draft';
    assembly.exercice = new Date().getFullYear(); // TODO: replace this by comptability fiscal exercice?
    return this.container.get('condominium').getCurrentOwners(condoid).then((owners) => {
      assembly.participants = [];
      owners.forEach((owner) => {
        assembly.participants.push({
          owner: owner.owner,
          estate: owner.estate,
          code: bcrypt.genSaltSync(10)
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
                state: 'open',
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
      return assemblies.create(assembly);
    });
  }

  update(condoid, assemblyid, assembly) {
    condoid = monk.id(condoid.toString());
    assembly.condo = condoid;
    delete assembly._id;
    delete assembly.refs;
    delete assembly.participants;
    delete assembly.agenda;
    return assemblies.update(condoid, monk.id(assemblyid.toString()), assembly);
  }

  getById(condoid, assemblyid, withRefs = false) {
    return assemblies.getById(monk.id(condoid.toString()), monk.id(assemblyid.toString())).then(async (assembly) => {
      if (assembly && withRefs) {
        await this.getAssemblyExtendedInfo(assembly);
      }
      return assembly;
    });
  }

  remove(condoid, assemblyid) {
    return assemblies.removeById(monk.id(condoid.toString()), monk.id(assemblyid.toString()));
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
          if (code !== undefined && estateowner.code === code) {
            assembly.refs.participant = estateowner.refs.owner;
          }
        }
        if (estateowner.procuration) {
          estateowner.refs.procuration = await this.container.get('user').getById(estateowner.procuration);
          if (estateowner.refs.procuration === null) {
            estateowner.refs.procuration = await this.container.get('guest').getById(estateowner.procuration);
          }
        }
      }
    }
  }
}
