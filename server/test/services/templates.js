import { expect } from 'chai';
import { readTemplate, render } from '../../services/templates.js';
import { models } from '../../services/letter/models.js';

describe('Markdown templates', () => {
  it('substitutes once and preserves zero, punctuation and literal input', () => {
    expect(render('{{a}} / {{a}} / {{b}}', { a: 0, b: '$& {{a}}' })).to.equal('0 / 0 / $& {{a}}');
    expect(render('{{budget.total|montant}}', {}, (key, hint) => key + ':' + hint)).to.equal('budget.total:montant');
  });

  it('rejects unknown variables, invalid markers and paths outside the catalogue', () => {
    for (const token of ['{{x}}', '{{constructor}}', '{{bad key}}', '{{x|hint}}', '{{', '}}']) {
      expect(() => render(token, {})).to.throw('Invalid template variable');
    }
    expect(() => readTemplate('../outside')).to.throw('Invalid template name');
  });

  it('keeps the language, subject, editable placeholders and blank lines of letters', () => {
    expect(models.en.map(row => row.key)).to.eql(models.fr.map(row => row.key));
    expect(models.fr.find(row => row.key === 'access').subject).to.equal('Accès à {lieu}');
    expect(models.en[0]).to.eql({ key: 'free', subject: '', text: 'Dear {name},\n\n\n\nYours sincerely,' });
  });

  it('keeps legal metadata out of the contract text', () => {
    const { content, version } = readTemplate('syndic/fr/contrat');
    expect(version).to.match(/^FR-\d{4}-\d{2}-\d{2}$/);
    expect(content).to.match(/^# CONTRAT TYPE DE SYNDIC/);
    expect(content).not.to.include('version:');
  });
});
