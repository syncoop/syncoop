import exercisesRoutes from './exercises.js';
import numbersRoutes from './numbers.js';
import accountsRoutes from './accounts.js';
import entriesRoutes from './entries.js';

export default function (app, container) {
  exercisesRoutes(app, container);
  numbersRoutes(app, container);
  accountsRoutes(app, container);
  entriesRoutes(app, container);
}
