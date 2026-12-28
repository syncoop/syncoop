import { id } from '../db/connection.js';
import { Connectors } from './connectors.js';

export default class PdfSignService {
  constructor(container) {
    this.container = container;
    this.connectors = new Connectors('pdfsign', container);
  }

  async options(condo, manager) {
    const modules = await this.container.get('module').getActive('pdfsign');
    if (!modules.length) return [];
    const accounts = manager && condo.hoa ? await this.connectors.getUsable(id(String(condo.hoa))) : [];
    return modules.map(module => {
      const account = accounts.find(item => item.provider === module.id);
      return { provider: module.id, name: module.name, portal: module.portal?.(), sign: !!account, test: account?.test };
    }).filter(item => item.sign || item.portal);
  }

  async sign(condo, docid, provider, test) {
    if (!condo.hoa) return null;
    const module = await this.container.get('module').check('pdfsign', provider);
    const credentials = await this.connectors.getCredentials(id(String(condo.hoa)), provider);
    if (credentials.test !== test) return null;
    const documents = this.container.get('document');
    const doc = await documents.getById(condo._id, docid, { manager: true });
    if (!doc || doc.filetype !== 'pdf' || doc.signed) return null;
    const file = await documents.readFile(condo._id, doc._id, 'pdf');
    if (file.subarray(0, 5).toString() !== '%PDF-') return null;
    return module.sign(credentials, file);
  }
}
