import { id } from '../db/connection.js';
import * as tasks from '../db/tasks.js';
import { hasVoted } from './AssemblyService.js';
import { isCurrentOwner } from './owners.js';

export default class TaskService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  getAll(condoid) {
    return tasks.getAll(id(condoid.toString()));
  }

  sanitizeInput({ label, note, duedate, done }) {
    return { label, note: note || '', duedate: duedate ? new Date(duedate) : null, done: done === true };
  }

  create(condoid, task) {
    this.logger.info('Creating new task for condominium #' + condoid);
    return tasks.create({ ...this.sanitizeInput(task), condo: id(condoid.toString()), created: new Date() });
  }

  update(condoid, taskid, task) {
    this.logger.info('Updating task #' + taskid);
    return tasks.update(id(condoid.toString()), id(taskid.toString()), this.sanitizeInput(task));
  }

  remove(condoid, taskid) {
    this.logger.info('Removing task #' + taskid);
    return tasks.removeById(id(condoid.toString()), id(taskid.toString()));
  }

  /**
   * What the user can do now, found from the data of the condominium: these ones disappear by themselves once done.
   * The values are the ones to display, the client has the texts and the pages by type.
   */
  async getSuggestions(condo, userid, isManager) {
    const assemblies = await this.container.get('assembly').getAll(condo._id);
    const suggestions = [...this.getVoteSuggestions(assemblies, userid), ...await this.container.get('life').getSuggestions(condo, userid)];
    if (!isManager) {
      return suggestions;
    }
    const shared = [];
    for (const name of ['matter', 'late', 'guide', 'supplier', 'logbook']) {
      shared.push(...await this.container.get(name).getSuggestions(condo));
    }
    return this.container.get('obligation').merge(condo, [...suggestions, ...await this.getManagerSuggestions(condo, assemblies), ...shared]);
  }

  /** Something important is left, even without any suggestion: a first step, or a late payment which was already reminded. */
  async isWaiting(condo) {
    return !await this.container.get('guide').isReady(condo) || this.container.get('late').hasLate(condo);
  }

  getVoteSuggestions(assemblies, userid) {
    const assembly = this.container.get('assembly');
    return assemblies.flatMap((item) => item.participants
      .filter((participant) => assembly.canVoteFor(participant, userid))
      .map((participant) => {
        const { _id, label, date, state } = item;
        const values = { label, date, target: _id, code: participant.code };
        if (state === 'opened' && !hasVoted(item, participant)) {
          return { type: 'vote', ...values };
        }
        if (state === 'published' && !participant.attend && !participant.procuration) {
          return { type: 'attendance', ...values };
        }
        return undefined;
      })
      .filter(Boolean));
  }

  async getManagerSuggestions(condo, assemblies) {
    if (condo.type === 'sci') {
      return [...await this.container.get('sci').getSuggestions(condo), ...this.getAssemblySuggestions(assemblies)];
    }
    const now = new Date();
    const suggestions = [];
    const addCount = (type, count, values = {}) => {
      if (count > 0) {
        suggestions.push({ type, count, ...values });
      }
    };

    const estates = await this.container.get('condominium').getAllEstates(condo._id);
    addCount('estate_shares', estates.filter((estate) => !(Number(estate.fraction) > 0)).length);
    addCount('estate_owner', estates.filter((estate) => !(estate.owners || []).some((owner) => isCurrentOwner(owner, now))).length);

    addCount('estate_mandate', estates.filter((estate) => (estate.owners || []).some((owner) => isCurrentOwner(owner, now) && owner.joint && !owner.mandated)).length);

    const accounting = this.container.get('accounting');
    const exercise = await accounting.getCurrentExercise(condo._id);
    if (!exercise) {
      suggestions.push({ type: 'exercise_open' });
    } else {
      // The last day is included
      if (new Date(exercise.todate).getTime() + 24 * 3600 * 1000 <= now.getTime()) {
        suggestions.push({ type: 'exercise_close', label: exercise.label, date: exercise.todate, target: exercise._id });
      }
      const payments = await accounting.getAllEntriesOnExercise(condo._id, exercise._id, undefined, undefined, now, 'draft', 'payment');
      addCount('payment', payments.length, { target: exercise._id });
    }

    // The assembly has six months to decide (law of July 10th, 1965, article 14-3)
    const [closed] = (await accounting.getAllExercises(condo._id, ['closed'])).sort((a, b) => b.todate - a.todate);
    if (closed && !closed.approval) {
      suggestions.push({ type: 'exercise_approve', label: closed.label, date: closed.todate, target: closed._id });
    }

    suggestions.push(...await this.container.get('bank').getSuggestions(condo), ...await this.container.get('einvoice').getSuggestions(condo));

    const fundraisings = await this.container.get('fundraising').getAll(condo._id);
    fundraisings.filter(({ state }) => state === 'draft').forEach(({ _id, label }) => {
      suggestions.push({ type: 'fundraising_publish', label, target: _id });
    });

    return [...suggestions, ...await this.container.get('estatesale').getSuggestions(condo), ...this.getAssemblySuggestions(assemblies)];
  }

  getAssemblySuggestions(assemblies) {
    const now = new Date();
    const suggestions = [];
    assemblies.filter(({ state, minutes }) => state === 'closed' && !minutes).forEach(({ _id, label, date }) => {
      suggestions.push({ type: 'assembly_minutes', label, date, target: _id });
    });
    const types = { draft: 'assembly_publish', published: 'assembly_open', opened: 'assembly_close' };
    assemblies
      .filter(({ state, date }) => types[state] && (state === 'draft' || new Date(date) <= now))
      .forEach(({ _id, label, state, date }) => suggestions.push({ type: types[state], label, date, target: _id }));
    return suggestions;
  }
}
