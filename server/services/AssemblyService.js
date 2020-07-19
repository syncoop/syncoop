const monk = require('monk');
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
          owner: owner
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

  getById(condoid, assemblyid, withRefs) {
    return assemblies.getById(monk.id(condoid.toString()), monk.id(assemblyid.toString()), withRefs);
  }

  remove(condoid, assemblyid) {
    return assemblies.removeById(monk.id(condoid.toString()), monk.id(assemblyid.toString()));
  }
}
