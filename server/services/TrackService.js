const monk = require('monk');
const tracks = require('../db/tracks');

export default class TrackService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  getAll(hoaid, condoid, limit = 50) {
    return tracks.getAll(hoaid ? monk.id(hoaid.toString()) : undefined, (condoid) ? monk.id(condoid.toString()) : undefined, limit);
  }

  create(track) {
    this.logger.info('Creating new track', track);
    track.created = new Date();
    if (track.user) {
      track.user = monk.id(track.user.toString());
    }
    if (track.hoa) {
      track.hoa = monk.id(track.hoa.toString());
    }
    if (track.condo) {
      track.condo = monk.id(track.condo.toString());
    }
    if (track.objectid) {
      track.objectid = monk.id(track.objectid.toString());
    }
    return tracks.create(track);
  }

  getById(trackid) {
    return tracks.getById(monk.id(trackid.toString()));
  }

  remove(trackid) {
    this.logger.info('Removing track #' + trackid);
    return tracks.removeById(monk.id(trackid.toString()));
  }
}
