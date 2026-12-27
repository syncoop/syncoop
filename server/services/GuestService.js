import { id } from '../db/connection.js';
import * as guests from '../db/guests.js';
import crypto from 'node:crypto';

export default class GuestService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  create(guest) {
    this.logger.info('Creating new guest');
    return guests.create({ ...guest, invitcode: crypto.randomBytes(48).toString('base64') });
  }

  update(guestid, guest) {
    delete guest._id;
    this.logger.info('Updating guest #' + guestid);
    return guests.update(id(guestid.toString()), guest);
  }

  getByIds(guestids) {
    return guests.getByIds(guestids);
  }

  getById(guestid) {
    return guests.getById(id(guestid.toString()));
  }
}
