import config from '../../config.js';
import { RuleError } from '../../services/errors.js';
import { getSettings } from '../settings.js';

const getList = (origins) => (origins || '').split(/[\s,]+/).filter(Boolean);

/** Server for the AI assistants (Model Context Protocol). Nothing is sent from here: each user connects their own assistant, which then asks. */
export default {
  id: 'mcp',
  kind: 'assistant',
  name: 'Model Context Protocol',
  website: 'https://modelcontextprotocol.io',
  description: {
    en: 'Each user can connect an AI assistant to their own account, in "Security", and chooses what it can do. What it reads goes to the provider of this assistant. The website needs HTTPS.',
    fr: 'Chaque utilisateur peut connecter un assistant IA à son propre compte, dans « Sécurité », et choisit ce qu\'il peut faire. Ce que l\'assistant lit part chez son fournisseur. Le site doit être en HTTPS.'
  },
  data: [],
  domains: () => [],
  settings: [{ key: 'origins', optional: true }],
  isPossible: ({ mcp }) => !!mcp,
  isDefault: ({ mcp }) => !!mcp?.enabled,
  fromServer: ({ mcp }) => ({ origins: mcp?.origins }),
  checkSettings({ origins }) {
    const wrong = getList(origins).find((origin) => !URL.canParse(origin) || new URL(origin).origin !== origin);
    if (wrong) {
      throw Object.assign(new RuleError('module_field', 'This is not the address of a website.'), { details: { field: 'origins' } });
    }
  },
  /** A page of another website must not use the server from the browser of a user. */
  accepts: (origin) => !origin || [config.mcp.origin, ...getList(getSettings('mcp').origins)].includes(origin)
};
