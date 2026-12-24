import { id } from '../db/connection.js';
import * as tracks from '../db/tracks.js';

export default class TrackService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  getAll(hoaid, condoid, limit = 50) {
    return tracks.getAll(hoaid ? id(hoaid.toString()) : undefined, (condoid) ? id(condoid.toString()) : undefined, limit);
  }

  create(track) {
    this.logger.info('Creating new track', track);
    track.created = new Date();
    if (track.user) {
      track.user = id(track.user.toString());
    }
    if (track.hoa) {
      track.hoa = id(track.hoa.toString());
    }
    if (track.condo) {
      track.condo = id(track.condo.toString());
    }
    if (track.objectid) {
      track.objectid = id(track.objectid.toString());
    }
    return tracks.create(track);
  }

  getById(trackid) {
    return tracks.getById(id(trackid.toString()));
  }

  remove(trackid) {
    this.logger.info('Removing track #' + trackid);
    return tracks.removeById(id(trackid.toString()));
  }
}
