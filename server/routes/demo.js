import { readFileSync } from 'node:fs';
import { agencyExample, agentExample } from '../demo-data/agence.js';

// Public synthetic data only. No account, business service, database query or session token.
export default function demoRoutes(app, enabled) {
  const examples = new Map();
  if (enabled) {
    for (const profile of ['copropriete', 'sci', 'location']) {
      const file = new URL('../demo-data/' + profile + '.json', import.meta.url);
      const { id, pages, data, categories, files = {} } = JSON.parse(readFileSync(file, 'utf8'));
      const prefix = '/condominium/' + id + '/';
      if (!data[prefix + 'properties?withRefs=true'] || [...Object.keys(data), ...Object.keys(files)].some(path => !path.startsWith(prefix))) {
        throw new Error('Invalid example ' + profile);
      }
      examples.set(profile, { id, pages, data, categories, files });
      if (profile === 'location') {
        for (const [name, create] of [['agence', agencyExample], ['mandataire', agentExample]]) {
          const agency = create(id, data[prefix + 'sci/properties']);
          examples.set(name, { ...examples.get(profile), agency, pages: agency.office.standalone ? ['dashboard'] : pages });
        }
      }
    }
  }
  app.get('/demo/:profile', (req, res) => {
    const example = examples.get(req.params.profile);
    if (!example) return res.sendStatus(404);
    res.set({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' });
    res.json({ ...example, duration: 7200 });
  });
  app.use('/demo', (req, res) => res.sendStatus(404));
}
