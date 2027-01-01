import { network } from '../social.js';

const page = network('facebook', 'Facebook', 'graph.facebook.com', 3000);
export default {
  ...page, data: [...page.data, 'photoUrl'],
  async publish(credentials, { text, photo }) {
    if (!photo) return page.request(credentials, credentials.account + '/feed', { message: text });
    const result = await page.request(credentials, credentials.account + '/photos', { url: photo, caption: text });
    return { id: result.post_id || result.id };
  },
  async remove(credentials, remote) {
    if (!/^[0-9]+(_[0-9]+)?$/.test(remote)) return false;
    return (await page.request(credentials, remote, null, 'DELETE')).success === true;
  }
};
