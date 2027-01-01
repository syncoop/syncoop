import { requestOutside } from '../outside.js';
import { createHttp, refuse } from '../http.js';
import { network } from '../social.js';

const linkedin = network('linkedin', 'LinkedIn', 'api.linkedin.com', 3000);
const uploads = createHttp({ id: linkedin.id, domains: ['www.linkedin.com'] });

async function upload(credentials, owner, photo) {
  const { status, body } = await requestOutside(photo, { binary: true, timeout: 15000 });
  if (status !== 200 || !(body[0] === 255 && body[1] === 216 || body.subarray(0, 8).toString('hex') === '89504e470d0a1a0a')) {
    throw refuse('JPEG or PNG required');
  }
  const { value } = await linkedin.request(credentials, 'images?action=initializeUpload', { initializeUploadRequest: { owner } });
  if (!value?.image || new URL(value.uploadUrl).hostname !== 'www.linkedin.com') throw refuse('Invalid LinkedIn upload');
  const response = await uploads.request(value.uploadUrl, { method: 'PUT', body, headers: { Authorization: 'Bearer ' + credentials.token } });
  if (!response.ok) throw refuse(response.status);
  return value.image;
}

export default {
  ...linkedin, data: [...linkedin.data, 'photoUrl'],
  async publish(credentials, { text, photo }) {
    const author = 'urn:li:organization:' + credentials.account;
    const image = photo && await upload(credentials, author, photo);
    return linkedin.request(credentials, 'posts', {
      author, ...(image && { content: { media: { id: image } } }),
      commentary: text.replace(/[\\|{}@\[\]()<>#*~_]/g, '\\$&'),
      visibility: 'PUBLIC', distribution: { feedDistribution: 'MAIN_FEED', targetEntities: [], thirdPartyDistributionChannels: [] },
      lifecycleState: 'PUBLISHED', isReshareDisabledByAuthor: false
    });
  },
  async remove(credentials, remote) {
    if (!/^urn:li:(share|ugcPost):[0-9]+$/.test(remote)) return false;
    return (await linkedin.request(credentials, 'posts/' + encodeURIComponent(remote), null, 'DELETE')).success === true;
  }
};
