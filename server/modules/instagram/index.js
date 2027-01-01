import { setTimeout as wait } from 'node:timers/promises';
import { network } from '../social.js';
import { refuse } from '../http.js';

const instagram = network('instagram', 'Instagram', 'graph.facebook.com', 2200);
export default {
  ...instagram, image: true, data: [...instagram.data, 'photoUrl'],
  async publish(credentials, { text, photo }) {
    const { id } = await instagram.request(credentials, credentials.account + '/media', { image_url: photo, caption: text });
    if (!/^[0-9]+$/.test(id)) throw refuse('Invalid media container');
    for (let attempt = 0; attempt < 6; attempt++) {
      if (attempt) await wait(3000);
      const { status_code: state } = await instagram.request(credentials, id + '?fields=status_code');
      if (state === 'FINISHED') return instagram.request(credentials, credentials.account + '/media_publish', { creation_id: id });
      if (state !== 'IN_PROGRESS') break;
    }
    throw refuse('Instagram image not ready');
  }
};
