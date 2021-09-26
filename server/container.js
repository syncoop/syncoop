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

Container.set('authentication', new AuthenticationService(Container, logger));
Container.set('user', new UserService(Container, logger));
Container.set('guest', new GuestService(Container, logger));
Container.set('hoa', new HOAService(Container, logger));
Container.set('condominium', new CondominiumService(Container, logger));
Container.set('estateset', new EstatesetService(Container, logger));
Container.set('estate', new EstateService(Container, logger));
Container.set('document', new DocumentService(Container, logger));
Container.set('notification', new NotificationService(Container, logger));
Container.set('message', new MessageService(Container, logger));
Container.set('assembly', new AssemblyService(Container, logger));
Container.set('accounting', new AccountingService(Container, logger));
Container.set('expense', new ExpenseService(Container, logger));
Container.set('budget', new BudgetService(Container, logger));
Container.set('fundraising', new FundraisingService(Container, logger));
Container.set('track', new TrackService(Container, logger));
if (config.email.enabled) {
  Container.set('externalcontact', new EmailExternalContactService(Container, logger));
} else {
  Container.set('externalcontact', new AutoExternalContactService(Container, logger));
}

module.exports = Container
