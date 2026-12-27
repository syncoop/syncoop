import { getTexts } from './texts.js';

/** Balance sheet and result of a year: the annexes of a condominium, or the accounts of an SCI. */
export default class StatementsService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  /** The reader is only given when the balances of the other owners are hidden. */
  async getStatements(condo, exerciseid, reader = undefined) {
    if (condo.type === 'sci') {
      const results = this.container.get('sciresult');
      const statements = await results.getStatements(condo, exerciseid);
      return statements && { ...statements, forecast: await results.getForecast(condo, statements.exercise) };
    }
    const statements = await this.container.get('closing').getStatements(condo, exerciseid);
    return statements && reader ? { ...statements, situation: reader.getSituation(statements.situation, statements.exercise) } : statements;
  }

  /** What the page of the document needs, or null for an unknown year. */
  async getParameters(condo, exerciseid) {
    const exercise = await this.container.get('accounting').getExercise(condo._id, exerciseid);
    return exercise && { exercise, parameters: { condoid: condo._id, exerciseid: exercise._id } };
  }

  /** The file only, as the given user can see the accounts: nothing is kept nor shared. */
  async print(condo, exerciseid, userid) {
    const { parameters } = await this.getParameters(condo, exerciseid) || {};
    return parameters ? this.container.get('document').printPage('statements', parameters, await this.container.get('user').getById(userid), '#statements') : null;
  }

  /** The document is added to the ones of the condominium or of the SCI, and its members are told. */
  async generateDocument(condo, exerciseid) {
    const { exercise, parameters } = await this.getParameters(condo, exerciseid) || {};
    if (!exercise) {
      return null;
    }
    const user = await this.container.get('fundraising').getManagerUser(condo);
    const texts = getTexts(user);
    const name = texts.statements + ' ' + exercise.label + (exercise.state === 'closed' ? '' : ' (' + texts.provisional + ')');
    return this.container.get('document').generateDocument(condo._id, 'statements', parameters, user, { name, category: 'general_assemblies' });
  }
}
