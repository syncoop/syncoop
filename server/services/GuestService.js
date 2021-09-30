const guests = require('../db/guests');
const crypto = require('crypto');

export default class GuestService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  create(guest) {
    return new Promise((resolve, err) => {
      crypto.randomBytes(48, (ex, buffer) => {
        if (ex) {
          err(ex);
        } else {
          guest.invitcode = buffer.toString('base64')
          resolve(guest);
        }
      });
    }).then(guests.create);
  }

  update(guestid, guest) {
    guest._id = guestid;
    return guests.update(guest);
  }

  getById(guestid) {
    return guests.getById(guestid);
  }
}
