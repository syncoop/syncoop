import { InvalidRequestError } from '../../services/errors.js';
import { createRouter, receiveFile } from './route.js';

/** Pictures of the buildings of a condominium, or of the properties of an SCI. Every member can see them. */
export default function (app, container) {
  const pictures = container.get('picture');
  const route = createRouter(app, container, 'picture', 'picture');

  route('get', '', (condo) => pictures.getAll(condo), { everybody: true });
  route('get', '/:itemid', (condo, { itemid }) => pictures.getContent(condo, itemid), { everybody: true });
  route('put', '/:itemid', (condo, { itemid, file }) => {
    if (!file) {
      throw new InvalidRequestError('A file is required.');
    }
    return pictures.upload(condo, itemid, file.buffer);
  }, { upload: receiveFile });
  route('post', '/:itemid/search', (condo, { itemid }) => pictures.search(condo, itemid));
  route('delete', '/:itemid', (condo, { itemid }) => pictures.remove(condo, itemid));
}
