import * as assemblies from '../db/assemblies.js';
import { id } from '../db/connection.js';
import { sheetsignatures } from '../db/signatures.js';
import { InvalidRequestError, RuleError } from './errors.js';
import { decrypt, encrypt } from './mail/secrets.js';
import { sealPDF } from './mail/seal.js';
import { readSignature } from './signature/image.js';
import { getTexts } from './texts.js';

const PRESIDENT = 'president';
const OPEN = ['published', 'opened', 'closed'];
const getFullName = (person) => [person?.contact?.firstname, person?.contact?.lastname].filter(Boolean).join(' ');
/** The person who comes: the representative instead of the co-owner. Nobody comes for a vote by correspondence. */
const getPerson = ({ owner, procuration, correspondence }) => (correspondence && !procuration ? undefined : String(procuration || owner));

/**
 * Attendance sheet signed on a screen instead of paper (article 14 of the decree of March 17th, 1967 allows it): each person signs when they arrive, on
 * the device of a manager or on their own one, then the chair of the assembly certifies it. It is one or the other: a sheet is never half on paper.
 */
export default class AttendanceSheetService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  async find(condo, assemblyid) {
    return assemblies.getById(condo._id, id(assemblyid.toString()));
  }

  checkOpen(assembly) {
    if (!assembly.sheet?.electronic || !OPEN.includes(assembly.state) || assembly.attendancesheet) {
      throw new RuleError('sheet_closed', 'This sheet cannot be signed on a screen now.');
    }
  }

  async setMode(condo, assemblyid, { electronic }) {
    const assembly = await this.find(condo, assemblyid);
    if (!assembly) {
      return null;
    }
    if (!OPEN.includes(assembly.state) || (electronic === true && assembly.attendancesheet)) {
      throw new RuleError('sheet_paper', 'A sheet already exists, or the assembly is not convened.');
    }
    if (electronic === true && assembly.sheet?.electronic) {
      return { matched: 1, modified: 0 };
    }
    if (electronic !== true && await sheetsignatures.count(condo._id, { assembly: assembly._id, key: { $ne: PRESIDENT } }) > 0) {
      throw new RuleError('sheet_signed', 'Somebody already signed on the screen.');
    }
    // Of a certification which failed
    await sheetsignatures.remove(condo._id, { assembly: assembly._id, key: PRESIDENT });
    return assemblies.setSheet(condo._id, assembly._id, electronic === true ? { electronic: true, signed: [] } : undefined);
  }

  /** Who is expected, for whom they come, and who signed. The drawings are only for the page of the document. */
  async getState(condo, assemblyid, withImages = false) {
    const assembly = await this.find(condo, assemblyid);
    if (!assembly) {
      return null;
    }
    const service = this.container.get('assembly');
    const known = new Map((await sheetsignatures.getAll(condo._id, { assembly: assembly._id })).map((item) => [item.key, item]));
    const toResult = (item) => item && { name: item.name, date: item.date, method: item.method, witness: item.witness, ...(withImages && { image: 'data:image/png;base64,' + decrypt(item.image) }) };
    const people = new Map();
    for (const participant of assembly.participants) {
      const key = getPerson(participant);
      if (!key) {
        continue;
      }
      const attends = !!(participant.attend || participant.procuration);
      const person = people.get(key) || { person: key, name: getFullName(await service.findPerson(condo._id, id(key))), attends: false, votes: 0, owners: [], ...(known.has(key) && { signature: toResult(known.get(key)) }) };
      person.attends ||= attends;
      person.votes = Math.round((person.votes + participant.weight) * 1000) / 1000;
      if (participant.procuration) {
        person.owners.push(getFullName(await service.findPerson(condo._id, participant.owner)));
      }
      people.set(key, person);
    }
    return { electronic: !!assembly.sheet?.electronic, state: assembly.state, label: assembly.label, date: assembly.date, document: assembly.attendancesheet, president: toResult(known.get(PRESIDENT)), people: [...people.values()].sort((a, b) => a.name.localeCompare(b.name)) };
  }

  async record(assembly, key, name, image, how) {
    const values = sheetsignatures.validate({
      condo: assembly.condo, assembly: assembly._id, key, ...(key !== PRESIDENT && { person: key }), name, image: encrypt((await readSignature(image)).toString('base64')), date: new Date(), ...how
    });
    await sheetsignatures.collection.update({ condo: assembly.condo, assembly: assembly._id, key }, { $set: values, $setOnInsert: { created: new Date() } }, { upsert: true });
  }

  /** `person` is who signs, with their own hand: for themselves, and for those they represent. */
  async sign(assembly, person, image, how) {
    this.checkOpen(assembly);
    const key = String(person);
    const participants = assembly.participants.filter((participant) => getPerson(participant) === key);
    if (participants.length === 0) {
      throw new InvalidRequestError('Unknown person.');
    }
    if (how.method !== 'device' && assembly.state !== 'opened') {
      throw new RuleError('sheet_later', 'The sheet can be signed once the assembly started.');
    }
    if (await sheetsignatures.count(assembly.condo, { assembly: assembly._id, key }) > 0) {
      throw new RuleError('sheet_already', 'This person already signed.');
    }
    await readSignature(image);
    // Who signs is there
    for (const participant of participants.filter(({ attend, procuration }) => !attend && !procuration)) {
      await this.container.get('assembly').updateParticipantAttendance(assembly, participant, { type: 'self' }, true);
    }
    await this.record(assembly, key, getFullName(await this.container.get('assembly').findPerson(assembly.condo, id(key))), image, how);
    await assemblies.addSheetPerson(assembly.condo, assembly._id, id(key));
    return { signed: true };
  }

  async signOnDevice(condo, assemblyid, user, { person, image }) {
    const assembly = await this.find(condo, assemblyid);
    if (!assembly) {
      return null;
    }
    return this.sign(assembly, person, image, { method: 'device', witness: await this.getUserName(user) });
  }

  async getUserName(user) {
    return getFullName(await this.container.get('user').getById(id(user._id.toString())));
  }

  /** Who signed did it for the people they represented then: they sign again after a new procuration. */
  async forget({ condo, _id, sheet, attendancesheet }, person) {
    if (sheet?.electronic && !attendancesheet) {
      await assemblies.removeSheetPerson(condo, _id, person);
      await sheetsignatures.remove(condo, { assembly: _id, key: String(person) });
    }
  }

  /** Somebody signed instead of another person. */
  async removeSignature(condo, assemblyid, person) {
    const assembly = await this.find(condo, assemblyid);
    if (!assembly) {
      return null;
    }
    this.checkOpen(assembly);
    await assemblies.removeSheetPerson(condo._id, assembly._id, id(person.toString()));
    return sheetsignatures.remove(condo._id, { assembly: assembly._id, key: String(person) });
  }

  /** Once the assembly is closed, nobody arrives anymore: the chair certifies the sheet, which becomes a sealed document. */
  async finish(condo, assemblyid, user, { name, image }) {
    const assembly = await this.find(condo, assemblyid);
    if (!assembly) {
      return null;
    }
    this.checkOpen(assembly);
    if (assembly.state !== 'closed') {
      throw new RuleError('sheet_opened', 'The sheet is certified once the assembly is closed.');
    }
    if (!String(name ?? '').trim()) {
      throw new RuleError('sheet_president', 'The name of the chair is missing.');
    }
    await this.record(assembly, PRESIDENT, String(name).trim().slice(0, 200), image, { method: 'device', witness: await this.getUserName(user) });
    const authority = await this.container.get('module').getFirst('timestamp');
    return this.container.get('assembly').generateAttendanceSheet(condo._id, assembly._id, async (docid, owner) => {
      const documents = this.container.get('document');
      const { content } = await sealPDF(await documents.readFile(condo._id, docid), getTexts(owner).attendancesheet, authority);
      await documents.replaceFile(condo._id, docid, content);
    });
  }
}
