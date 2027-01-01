import db from '../db/connection.js';
import { automateMonth } from './agency.js';
import { subscribed } from './subscriptions.js';
import { getToday } from './scirules.js';

export async function processAgencies(container) {
  const active = await db.get('agencysettings').find({ 'settings.activities': 'management', 'settings.automation.0': { $exists: true } });
  const date = getToday();
  const previous = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 0));
  const failures = [];
  for (const { _id } of active) {
    try {
      const hoa = await db.get('hoas').findOne({ _id, profile: 'professional' });
      if (!hoa || !await subscribed(_id, true)) continue;
      const entities = await container.get('hoa').getAllCondominiums(_id);
      const ctx = { hoa, owner: true, write: true, actor: hoa.owner, entities, container };
      for (const day of [previous, date]) await automateMonth(ctx, null, { month: day.toISOString().slice(0, 7) });
    } catch (error) {
      failures.push(error);
    }
  }
  if (failures.length) throw new AggregateError(failures, 'Agency processing failed for ' + failures.length + ' organisations.');
}
