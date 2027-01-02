import { Container } from 'typedi';
import AuthenticationService from './services/AuthenticationService.js'
import ModuleService from './services/ModuleService.js';
import OAuthService from './services/OAuthService.js';
import AssistantService from './services/AssistantService.js';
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
import AssemblyPaperService from './services/AssemblyPaperService.js'
import AccountingService from './services/AccountingService.js'
import ExpenseService from './services/ExpenseService.js'
import ClosingService from './services/ClosingService.js'
import FundingService from './services/FundingService.js'
import EstateSaleService from './services/EstateSaleService.js'
import BalancePrivacyService from './services/BalancePrivacyService.js'
import CashBookService from './services/CashBookService.js'
import BudgetService from './services/BudgetService.js'
import FundraisingService from './services/FundraisingService.js'
import TaskService from './services/TaskService.js'
import ShareKeyService from './services/ShareKeyService.js'
import SCIService from './services/SCIService.js'
import SCIOperationService from './services/SCIOperationService.js'
import GainService from './services/GainService.js';
import RentalKindService from './services/RentalKindService.js';
import FurnishedService from './services/FurnishedService.js'
import SeasonalService from './services/SeasonalService.js'
import CalendarServerService from './services/CalendarServerService.js'
import CalendarSyncService from './services/CalendarSyncService.js'
import VaultService from './services/VaultService.js'
import DriveService from './services/DriveService.js'
import MeterImportService from './services/MeterImportService.js'
import SCIResultService from './services/SCIResultService.js'
import RentIndexService from './services/RentIndexService.js';
import RentalService from './services/RentalService.js'
import PrivacyService from './services/PrivacyService.js'
import HealthService from './services/HealthService.js'
import CondominiumImportService from './services/CondominiumImportService.js'
import SCIOpeningService from './services/SCIOpeningService.js'
import OwnerAccountService from './services/OwnerAccountService.js'
import LeaseLetterService from './services/LeaseLetterService.js'
import SCIForecastService from './services/SCIForecastService.js'
import SCIReportService from './services/SCIReportService.js'
import StatementsService from './services/StatementsService.js'
import BankService from './services/BankService.js'
import SepaService from './services/SepaService.js'
import PasskeyService from './services/PasskeyService.js';
import PaymentService from './services/PaymentService.js'
import PictureService from './services/PictureService.js';
import PlanService from './services/PlanService.js'
import EInvoiceService from './services/EInvoiceService.js'
import InvoiceService from './services/InvoiceService.js'
import RegisterService from './services/RegisterService.js'
import DeliveryService from './services/DeliveryService.js'
import PdfSignService from './services/PdfSignService.js'
import SignatureService from './services/SignatureService.js'
import SmsService from './services/SmsService.js'
import AttendanceSheetService from './services/AttendanceSheetService.js'
import MailService from './services/MailService.js'
import LegalRateService from './services/LegalRateService.js'
import LateFeeService from './services/LateFeeService.js';
import LateService from './services/LateService.js';
import WorksPlanService from './services/WorksPlanService.js'
import LetterService from './services/LetterService.js'
import SupplierService from './services/SupplierService.js'
import MatterService from './services/MatterService.js'
import ObligationService from './services/ObligationService.js'
import LogbookService from './services/LogbookService.js'
import MeterService from './services/MeterService.js'
import MeterLinkService from './services/MeterLinkService.js';
import LifeService from './services/LifeService.js'
import GuideService from './services/GuideService.js'
import TrackService from './services/TrackService.js'
import config from './config.js';
import logger from './logger.js';


Container.set('logger', logger);
Container.set('module', new ModuleService(Container));
Container.set('passkey', new PasskeyService(Container));
Container.set('authentication', new AuthenticationService(Container));
Container.set('oauth', new OAuthService(Container));
Container.set('assistant', new AssistantService(Container));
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
Container.set('assemblypaper', new AssemblyPaperService(Container));
Container.set('accounting', new AccountingService(Container));
Container.set('closing', new ClosingService(Container));
Container.set('funding', new FundingService(Container));
Container.set('estatesale', new EstateSaleService(Container));
Container.set('cashbook', new CashBookService(Container));
Container.set('balanceprivacy', new BalancePrivacyService(Container));
Container.set('expense', new ExpenseService(Container));
Container.set('budget', new BudgetService(Container));
Container.set('fundraising', new FundraisingService(Container));
Container.set('task', new TaskService(Container));
Container.set('sharekey', new ShareKeyService(Container));
Container.set('sci', new SCIService(Container));
Container.set('scioperation', new SCIOperationService(Container));
Container.set('sciresult', new SCIResultService(Container));
Container.set('sciforecast', new SCIForecastService(Container));
Container.set('statements', new StatementsService(Container));
Container.set('furnished', new FurnishedService(Container));
Container.set('rentalkind', new RentalKindService(Container));
Container.set('gain', new GainService(Container));
Container.set('seasonal', new SeasonalService(Container));
Container.set('rental', new RentalService(Container));
Container.set('privacy', new PrivacyService(Container));
Container.set('health', new HealthService(Container));
Container.set('condominiumimport', new CondominiumImportService(Container));
Container.set('sciopening', new SCIOpeningService(Container));
Container.set('owneraccount', new OwnerAccountService(Container));
Container.set('leaseletter', new LeaseLetterService(Container));
Container.set('scireport', new SCIReportService(Container));
Container.set('bank', new BankService(Container));
Container.set('sepa', new SepaService(Container));
Container.set('payment', new PaymentService(Container));
Container.set('picture', new PictureService(Container));
Container.set('plan', new PlanService(Container));
Container.set('einvoice', new EInvoiceService(Container));
Container.set('invoice', new InvoiceService(Container));
Container.set('register', new RegisterService(Container));
Container.set('delivery', new DeliveryService(Container));
Container.set('mail', new MailService(Container));
Container.set('pdfsign', new PdfSignService(Container));
Container.set('signature', new SignatureService(Container));
Container.set('sms', new SmsService(Container));
Container.set('attendancesheet', new AttendanceSheetService(Container));
Container.set('late', new LateService(Container));
Container.set('legalrate', new LegalRateService(Container));
Container.set('rentindex', new RentIndexService(Container));
Container.set('latefee', new LateFeeService(Container));
Container.set('worksplan', new WorksPlanService(Container));
Container.set('letter', new LetterService(Container));
Container.set('supplier', new SupplierService(Container));
Container.set('matter', new MatterService(Container));
Container.set('obligation', new ObligationService(Container));
Container.set('logbook', new LogbookService(Container));
Container.set('meter', new MeterService(Container));
Container.set('meterlink', new MeterLinkService(Container));
Container.set('meterimport', new MeterImportService(Container));
Container.set('vault', new VaultService(Container));
Container.set('drive', new DriveService(Container));
Container.set('calendarsync', new CalendarSyncService(Container));
Container.set('addressbookserver', new CalendarServerService(Container, true));
Container.set('calendarserver', new CalendarServerService(Container));
Container.set('life', new LifeService(Container));
Container.set('guide', new GuideService(Container));
Container.set('track', new TrackService(Container));
if (config.email.enabled) {
  Container.set('externalcontact', new EmailExternalContactService(Container));
} else {
  Container.set('externalcontact', new AutoExternalContactService(Container));
}

export default Container
