import AuthenticationService from './services/AuthenticationService'
import UserService from './services/UserService';
import GuestService from './services/GuestService';
import AutoExternalContactService from './services/AutoExternalContactService';
import EmailExternalContactService from './services/EmailExternalContactService';
import HOAService from './services/HOAService'
import CondominiumService from './services/CondominiumService'
import EstatesetService from './services/EstatesetService'
import EstateService from './services/EstateService'
import DocumentService from './services/DocumentService'
import NotificationService from './services/NotificationService'
import MessageService from './services/MessageService'
import AssemblyService from './services/AssemblyService'
import AccountingService from './services/AccountingService'
import ExpenseService from './services/ExpenseService'
import BudgetService from './services/BudgetService'
import FundraisingService from './services/FundraisingService'
import TrackService from './services/TrackService'

const Cabin = require('cabin');
const logger = new Cabin();

const config = require('./config.js');
const Container = require("typedi").Container;

Container.set('logger', logger);
Container.set('authentication', new AuthenticationService(Container));
Container.set('user', new UserService(Container));
Container.set('guest', new GuestService(Container));
Container.set('hoa', new HOAService(Container));
Container.set('condominium', new CondominiumService(Container));
Container.set('estateset', new EstatesetService(Container));
Container.set('estate', new EstateService(Container));
Container.set('document', new DocumentService(Container));
Container.set('notification', new NotificationService(Container));
Container.set('message', new MessageService(Container));
Container.set('assembly', new AssemblyService(Container));
Container.set('accounting', new AccountingService(Container));
Container.set('expense', new ExpenseService(Container));
Container.set('budget', new BudgetService(Container));
Container.set('fundraising', new FundraisingService(Container));
Container.set('track', new TrackService(Container));
if (config.email.enabled) {
  Container.set('externalcontact', new EmailExternalContactService(Container));
} else {
  Container.set('externalcontact', new AutoExternalContactService(Container));
}

module.exports = Container
