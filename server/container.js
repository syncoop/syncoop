import { Container } from 'typedi';
import AuthenticationService from './services/AuthenticationService.js'
import UserService from './services/UserService.js';
import GuestService from './services/GuestService.js';
import AutoExternalContactService from './services/AutoExternalContactService.js';
import EmailExternalContactService from './services/EmailExternalContactService.js';
import HOAService from './services/HOAService.js'
import CondominiumService from './services/CondominiumService.js'
import EstatesetService from './services/EstatesetService.js'
import EstateService from './services/EstateService.js'
import DocumentService from './services/DocumentService.js'
import NotificationService from './services/NotificationService.js'
import MessageService from './services/MessageService.js'
import AssemblyService from './services/AssemblyService.js'
import AccountingService from './services/AccountingService.js'
import ExpenseService from './services/ExpenseService.js'
import BudgetService from './services/BudgetService.js'
import FundraisingService from './services/FundraisingService.js'
import TaskService from './services/TaskService.js'
import ShareKeyService from './services/ShareKeyService.js'
import SCIService from './services/SCIService.js'
import SCIOperationService from './services/SCIOperationService.js'
import SCIResultService from './services/SCIResultService.js'
import RentalService from './services/RentalService.js'
import TrackService from './services/TrackService.js'
import config from './config.js';
import logger from './logger.js';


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
Container.set('task', new TaskService(Container));
Container.set('sharekey', new ShareKeyService(Container));
Container.set('sci', new SCIService(Container));
Container.set('scioperation', new SCIOperationService(Container));
Container.set('sciresult', new SCIResultService(Container));
Container.set('rental', new RentalService(Container));
Container.set('track', new TrackService(Container));
if (config.email.enabled) {
  Container.set('externalcontact', new EmailExternalContactService(Container));
} else {
  Container.set('externalcontact', new AutoExternalContactService(Container));
}

export default Container
