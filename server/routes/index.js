import AuthenticationService from '../services/AuthenticationService'
import UserService from '../services/UserService';
import GuestService from '../services/GuestService';
import AutoConfirmationService from '../services/AutoConfirmationService';
import EmailConfirmationService from '../services/EmailConfirmationService';
import EmailService from '../services/EmailService';
import HOAService from '../services/HOAService'
import CondominiumService from '../services/CondominiumService'
import EstatesetService from '../services/EstatesetService'
import EstateService from '../services/EstateService'
import DocumentService from '../services/DocumentService'
import NotificationService from '../services/NotificationService'

const config = require('../config.js');
const Container = require("typedi").Container;

Container.set('authentication', new AuthenticationService(Container));
Container.set('user', new UserService(Container));
Container.set('guest', new GuestService(Container));
Container.set('hoa', new HOAService(Container));
Container.set('condominium', new CondominiumService(Container));
Container.set('estateset', new EstatesetService(Container));
Container.set('estate', new EstateService(Container));
Container.set('document', new DocumentService(Container));
Container.set('notification', new NotificationService(Container));
if (config.email.enabled) {
  Container.set('email', new EmailService(Container));
  Container.set('confirmation', new EmailConfirmationService(Container));
} else {
  Container.set('confirmation', new AutoConfirmationService(Container));
}

module.exports = function(app) {
  app.get('/', (req, res) => {
    res.json({
        message: 'Syncoop Server'
    });
  });

  require('./user')(app, Container);
  require('./hoa')(app, Container);
  require('./condominium')(app, Container);
  require('./notification')(app, Container);
}
