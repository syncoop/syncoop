import { h } from 'vue'
import { createRouter, createWebHistory } from 'vue-router'
import MainLayout from '../views/Layout/MainLayout.vue'
import CondoLayout from '../views/Layout/CondoLayout.vue'
import CondoPDFLayout from '../views/Layout/CondoPDFLayout.vue'
import HOALayout from '../views/Layout/HOALayout.vue'
import Home from '../views/Home.vue'
import Register from '../views/User/Register.vue'
import UserConfirm from '../views/User/Confirm.vue'
import Login from '../views/User/Login.vue'
import LostPassword from '../views/User/LostPassword.vue'
import ResetPassword from '../views/User/ResetPassword.vue'
import UserDashboard from '../views/User/Dashboard.vue'
import UserProfile from '../views/User/Profile.vue'
import UserPersonalData from '../views/User/PersonalData.vue'
import UserAuthorize from '../views/User/Authorize.vue'
import UserSecurity from '../views/User/Security.vue'
import HOACreate from '../views/HOA/Create.vue'
import HOADashboard from '../views/HOA/Dashboard.vue'
import HOASettings from '../views/HOA/Settings.vue'
import CondoCreate from '../views/Condominium/Create.vue'
import CondoDashboard from '../views/Condominium/Dashboard.vue'
import CondoDetails from '../views/Condominium/Details.vue'
import Estateset from '../views/Condominium/Estateset.vue'
import CreateEstateset from '../views/Condominium/CreateEstateset.vue'
import Estate from '../views/Condominium/Estate.vue'
import CreateEstate from '../views/Condominium/CreateEstate.vue'
import ChangeEstateOwner from '../views/Condominium/ChangeEstateOwner.vue'
import CondoDocuments from '../views/Condominium/Documents.vue'
import CondoDocument from '../views/Condominium/Document.vue'
import UserNotifications from '../views/User/Notifications.vue'
import CondoNotifications from '../views/Condominium/Notifications.vue'
import EstateOwner from '../views/Condominium/Owner.vue'
import CondoMessages from '../views/Condominium/Messages.vue'
import MessageThread from '../views/Condominium/MessageThread.vue'
import CondoMeetings from '../views/Condominium/Meetings.vue'
import CreateAssembly from '../views/Condominium/CreateAssembly.vue'
import Assembly from '../views/Condominium/Assembly.vue'
import AssemblyVote from '../views/Condominium/AssemblyVote.vue'
import Expenses from '../views/Condominium/Expenses.vue'
import CreateExpense from '../views/Condominium/CreateExpense.vue'
import Expense from '../views/Condominium/Expense.vue'
import CreateBudget from '../views/Condominium/CreateBudget.vue'
import Budget from '../views/Condominium/Budget.vue'
import Accounting from '../views/Condominium/Accounting.vue'
import Fundraisings from '../views/Condominium/Fundraisings.vue'
import CreateFundraising from '../views/Condominium/CreateFundraising.vue'
import Fundraising from '../views/Condominium/Fundraising.vue'
import FundraisingCallPDF from '../views/Condominium/pdf/FundraisingCall.vue'
import AccountingExercise from '../views/Condominium/AccountingExercise.vue'
import CreateAccountingExercise from '../views/Condominium/CreateAccountingExercise.vue'
import CreateAccountingEntry from '../views/Condominium/CreateAccountingEntry.vue'
import AccountingEntry from '../views/Condominium/AccountingEntry.vue'
import AccountingHistory from '../views/Condominium/AccountingHistory.vue'
import AssemblyAttendanceSheetPDF from '../views/Condominium/pdf/AssemblyAttendanceSheet.vue'
import AssemblyConvocationPDF from '../views/Condominium/pdf/AssemblyConvocation.vue'
import AssemblyMinutesPDF from '../views/Condominium/pdf/AssemblyMinutes.vue'
import AccountingExerciseLedgerPDF from '../views/Condominium/pdf/AccountingExerciseLedger.vue'
import CashBook from '../views/Condominium/CashBook.vue'
import CashBookPDF from '../views/Condominium/pdf/CashBook.vue'
import EstateSalePDF from '../views/Condominium/pdf/EstateSale.vue'
import AccountingStatements from '../views/Condominium/AccountingStatements.vue'
import AccountingStatementsPDF from '../views/Condominium/pdf/AccountingStatements.vue'
import AccountingExerciseBalancePDF from '../views/Condominium/pdf/AccountingExerciseBalance.vue'
import CondoTasks from '../views/Condominium/Tasks.vue'
import AdminDashboard from '../views/Admin/Dashboard.vue'
import AdminUsers from '../views/Admin/Users.vue'
import AdminAccountingNumbers from '../views/Admin/AccountingNumbers.vue'
import CreateAccountingNumber from '../views/Admin/CreateAccountingNumber.vue'
import AccountingNumber from '../views/Admin/AccountingNumber.vue'
import AdminExpenseCategories from '../views/Admin/ExpenseCategories.vue'
import BankPage from '../views/Condominium/Bank.vue'
import MailPage from '../views/Condominium/Mail.vue'
import DebitsPage from '../views/Condominium/Debits.vue'
import BankCallback from '../views/BankCallback.vue'
import SCIDeadlines from '../views/sci/Deadlines.vue'
import LeaseLetterPDF from '../views/Condominium/pdf/LeaseLetter.vue'
import SCIDashboard from '../views/sci/Dashboard.vue'
import SCICompany from '../views/sci/Company.vue'
import SCIRentals from '../views/sci/Rentals.vue'
import SCILease from '../views/sci/Lease.vue'
import SCISeasonal from '../views/sci/Seasonal.vue'
import SCIOperations from '../views/sci/Operations.vue'
import SCIResult from '../views/sci/Result.vue'
import SCICreate from '../views/sci/Create.vue'
import RentReceiptPDF from '../views/Condominium/pdf/RentReceipt.vue'
import IncomeSummaryPDF from '../views/Condominium/pdf/IncomeSummary.vue'
import { useAuthStore } from '../store/auth'
import { useCondoStore } from '../store/condo'

/** The layout only shows the page once the type is known. */
const byType = (condominium, sci) => ({
  render: () => h(useCondoStore().isSCI ? sci : condominium)
})

const routes = [
  {
    path: '/',
    component: MainLayout,
    redirect: '/home',
    children: [
      {
        path: 'home',
        name: 'Home',
        meta: { breadCrumb: 'menu.home' },
        component: Home
      },
      {
        path: 'login',
        name: 'Login',
        meta: { breadCrumb: 'menu.login' },
        component: Login
      },
      {
        path: 'lostpassword',
        name: 'LostPassword',
        meta: { breadCrumb: 'user.security.lostpassword' },
        component: LostPassword
      },
      {
        path: 'resetpassword/:email/:code',
        name: 'ResetPassword',
        meta: { breadCrumb: 'user.security.changepassword' },
        component: ResetPassword
      },
      {
        path: 'register',
        name: 'Register',
        meta: { breadCrumb: 'menu.register' },
        component: Register
      },
      {
        path: 'confirm/:username/:code',
        name: 'Confirm',
        meta: { breadCrumb: 'user.confirm.title' },
        component: UserConfirm
      },
      {
        path: 'confirmemail/:code',
        name: 'Confirm Email',
        meta: { breadCrumb: 'user.newemail.title' },
        component: UserConfirm
      },
      {
        path: 'bank/callback',
        name: 'Bank Callback',
        meta: { breadCrumb: 'bank.connect', requiresAuth: true },
        component: BankCallback
      },
      {
        path: 'vote/:token',
        name: 'Representative Vote',
        meta: { breadCrumb: 'meeting.assembly.vote' },
        component: () => import('../views/RepresentativeVote.vue')
      },
      {
        path: 'pay/:token',
        name: 'Online Payment',
        meta: { breadCrumb: 'online.title' },
        component: () => import('../views/Pay.vue')
      },
      {
        path: 'delivery/:token',
        name: 'Digital Delivery',
        meta: { breadCrumb: 'mail.tracked' },
        component: () => import('../views/Delivery.vue')
      },
      {
        path: 'about',
        name: 'About',
        meta: { breadCrumb: 'menu.about' },
        component: () => import('../views/About.vue')
      },
      {
        path: 'authorize',
        name: 'Authorize',
        meta: { breadCrumb: 'assistant.authorize', requiresAuth: true },
        component: UserAuthorize
      },
      {
        path: 'help',
        name: 'Help',
        meta: { breadCrumb: 'menu.help' },
        component: () => import('../views/Help.vue')
      },
      {
        path: 'privacy',
        name: 'Privacy',
        meta: { breadCrumb: 'menu.privacy' },
        component: () => import('../views/Privacy.vue')
      },
      {
        path: 'legal',
        name: 'Legal Notice',
        meta: { breadCrumb: 'menu.legalnotice' },
        component: () => import('../views/LegalNotice.vue')
      },
      {
        path: 'processing',
        name: 'Data Processing',
        meta: { breadCrumb: 'menu.processing' },
        component: () => import('../views/Processing.vue')
      },
      {
        path: 'terms',
        name: 'Terms',
        meta: { breadCrumb: 'menu.terms' },
        component: () => import('../views/Terms.vue')
      },
      {
        path: 'trademark',
        name: 'Trademark',
        meta: { breadCrumb: 'menu.trademark' },
        component: () => import('../views/Trademark.vue')
      },
      {
        path: 'license',
        name: 'License',
        meta: { breadCrumb: 'menu.license' },
        component: () => import('../views/License.vue')
      }
    ]
  },
  {
    path: '/user',
    component: MainLayout,
    name: 'User',
    redirect: '/user/dashboard',
    children: [
      {
        path: 'dashboard',
        name: 'User Dashboard',
        meta: { breadCrumb: 'menu.dashboard' },
        component: UserDashboard
      },
      {
        path: 'profile',
        name: 'User Profile',
        meta: { breadCrumb: 'user.profile.title' },
        component: UserProfile
      },
      {
        path: 'data',
        name: 'User Data',
        meta: { breadCrumb: 'privacy.title' },
        component: UserPersonalData
      },
      {
        path: 'security',
        name: 'User Security',
        meta: { breadCrumb: 'user.security.title' },
        component: UserSecurity
      },
      {
        path: 'create/hoa',
        name: 'HOA Create',
        meta: { breadCrumb: 'hoa.new.title' },
        component: HOACreate
      },
      {
        path: 'create/sci',
        name: 'SCI Create',
        meta: { breadCrumb: 'sci.new.title' },
        component: SCICreate
      },
      {
        path: 'create/owner',
        name: 'Owner Create',
        meta: { breadCrumb: 'sci.owner.new.title', owner: true },
        component: SCICreate
      },
      {
        path: 'notifications',
        name: 'User Notifications',
        meta: { breadCrumb: 'menu.notifications' },
        component: UserNotifications
      }
    ],
    meta: {
      breadCrumb: 'user.account',
      requiresAuth: true
    }
  },
  {
    path: '/hoa/:hoaid',
    component: HOALayout,
    name: 'HOA',
    redirect: to => '/hoa/' + to.params.hoaid + '/dashboard',
    children: [
      {
        path: 'dashboard',
        name: 'HOA Dashboard',
        meta: { breadCrumb: 'menu.dashboard' },
        component: HOADashboard
      },
      {
        path: 'create',
        name: 'Condominium Create',
        meta: { breadCrumb: 'condo.new.title' },
        component: CondoCreate
      },
      {
        path: 'create-sci',
        name: 'Organisation SCI Create',
        meta: { breadCrumb: 'sci.new.title' },
        component: SCICreate
      },
      {
        path: 'create-owner',
        name: 'Organisation Owner Create',
        meta: { breadCrumb: 'sci.owner.new.title', owner: true },
        component: SCICreate
      },
      {
        path: 'settings',
        name: 'HOA Settings',
        meta: { breadCrumb: 'menu.settings' },
        component: HOASettings
      },
      {
        path: 'plan',
        name: 'HOA Plan',
        meta: { breadCrumb: 'plan.title_pro' },
        component: () => import('../views/Condominium/Plan.vue')
      }
    ],
    meta: {
      breadCrumb: 'hoa.title',
      requiresAuth: true
    }
  },
  {
    path: '/condominium/:condoid',
    component: CondoLayout,
    name: 'Condominium',
    redirect: to => '/condominium/' + to.params.condoid + '/dashboard',
    children: [
      {
        path: 'dashboard',
        name: 'Condo Dashboard',
        meta: { breadCrumb: 'menu.dashboard' },
        component: byType(CondoDashboard, SCIDashboard)
      },
      {
        path: 'details',
        name: 'Condo Details',
        meta: { breadCrumb: 'menu.condodetails' },
        component: byType(CondoDetails, SCICompany)
      },
      {
        path: 'rentals',
        name: 'SCI Rentals',
        meta: { breadCrumb: 'sci.rentals' },
        component: SCIRentals
      },
      {
        path: 'lease/:leaseid',
        name: 'SCI Lease',
        meta: { breadCrumb: 'sci.lease' },
        component: SCILease
      },
      {
        path: 'seasonal',
        name: 'SCI Seasonal',
        meta: { breadCrumb: 'sci.seasonal.title' },
        component: SCISeasonal
      },
      {
        path: 'operations',
        name: 'SCI Operations',
        meta: { breadCrumb: 'sci.operations' },
        component: SCIOperations
      },
      {
        path: 'result',
        name: 'SCI Result',
        meta: { breadCrumb: 'sci.result' },
        component: SCIResult
      },
      {
        path: 'deadlines',
        name: 'SCI Deadlines',
        meta: { breadCrumb: 'sci.deadlines.title' },
        component: SCIDeadlines
      },
      {
        path: 'bank',
        name: 'Bank',
        meta: { breadCrumb: 'bank.title' },
        component: BankPage
      },
      {
        path: 'payments',
        name: 'Online Payments',
        meta: { breadCrumb: 'online.title' },
        component: () => import('../views/Condominium/Payments.vue')
      },
      {
        path: 'plan',
        name: 'Plan',
        meta: { breadCrumb: 'plan.title' },
        component: () => import('../views/Condominium/Plan.vue')
      },
      {
        path: 'einvoices',
        name: 'Electronic Invoices',
        meta: { breadCrumb: 'einvoice.title' },
        component: () => import('../views/Condominium/EInvoices.vue')
      },
      {
        path: 'mail',
        name: 'Letters',
        meta: { breadCrumb: 'mail.title' },
        component: MailPage
      },
      {
        path: 'debits',
        name: 'Direct Debits',
        meta: { breadCrumb: 'debits.title' },
        component: DebitsPage
      },
      {
        path: 'late',
        name: 'Late Payments',
        meta: { breadCrumb: 'late.title' },
        component: () => import('../views/management/Late.vue')
      },
      {
        path: 'matters',
        name: 'Matters',
        meta: { breadCrumb: 'matter.title' },
        component: () => import('../views/management/Matters.vue')
      },
      {
        path: 'matter/:matterid',
        name: 'Matter',
        meta: { breadCrumb: 'matter.one' },
        component: () => import('../views/management/Matter.vue')
      },
      {
        path: 'suppliers',
        name: 'Suppliers',
        meta: { breadCrumb: 'supplier.title' },
        component: () => import('../views/management/Suppliers.vue')
      },
      {
        path: 'logbook',
        name: 'Maintenance Log',
        meta: { breadCrumb: 'logbook.title' },
        component: () => import('../views/management/Logbook.vue')
      },
      {
        path: 'worksplan',
        name: 'Works Plan',
        meta: { breadCrumb: 'worksplan.title' },
        component: () => import('../views/management/WorksPlan.vue')
      },
      {
        path: 'meters',
        name: 'Meters',
        meta: { breadCrumb: 'meter.title' },
        component: () => import('../views/management/Meters.vue')
      },
      {
        path: 'calendar',
        name: 'Calendar',
        meta: { breadCrumb: 'calendar.title' },
        component: () => import('../views/management/Calendar.vue')
      },
      {
        path: 'poll',
        name: 'Polls',
        meta: { breadCrumb: 'poll.title' },
        component: () => import('../views/management/Polls.vue')
      },
      {
        path: 'letters',
        name: 'Write Letters',
        meta: { breadCrumb: 'letter.title' },
        component: () => import('../views/management/Letters.vue')
      },
      {
        path: 'estateset/create',
        name: 'Create Estate Set',
        meta: { breadCrumb: 'estateset.new.title' },
        component: CreateEstateset
      },
      {
        path: 'estateset/:estatesetid',
        name: 'Estate Set',
        meta: { breadCrumb: 'estateset.title' },
        component: Estateset
      },
      {
        path: 'estate/create',
        name: 'Create Estate',
        meta: { breadCrumb: 'estate.create' },
        component: CreateEstate
      },
      {
        path: 'estate/:estateid',
        name: 'Estate',
        meta: { breadCrumb: 'estate.title' },
        component: Estate
      },
      {
        path: 'estate/:estateid/owner',
        name: 'Change Estate Owner',
        meta: { breadCrumb: 'estate.changeowner' },
        component: ChangeEstateOwner
      },
      {
        path: 'document',
        name: 'Condo Documents',
        meta: { breadCrumb: 'docs.title' },
        component: CondoDocuments
      },
      {
        path: 'document/:docid',
        name: 'Condo Document',
        meta: { breadCrumb: 'docs.document' },
        component: CondoDocument
      },
      {
        path: 'notification',
        name: 'Condo Notifications',
        meta: { breadCrumb: 'menu.notifications' },
        component: CondoNotifications
      },
      {
        path: 'owner/user/:userid',
        name: 'User Estate Owner',
        meta: { breadCrumb: 'estate.owner' },
        component: EstateOwner
      },
      {
        path: 'owner/guest/:guestid',
        name: 'Guest Estate Owner',
        meta: { breadCrumb: 'estate.owner' },
        component: EstateOwner
      },
      {
        path: 'message/:thread',
        name: 'Condo Message Thread',
        meta: { breadCrumb: 'message.text' },
        component: MessageThread
      },
      {
        path: 'message',
        name: 'Condo Message',
        meta: { breadCrumb: 'menu.messages' },
        component: CondoMessages
      },
      {
        path: 'meeting',
        name: 'Condo Meeting',
        meta: { breadCrumb: 'menu.meetings' },
        component: CondoMeetings
      },
      {
        path: 'meeting/create/:type',
        name: 'Create Assembly',
        meta: { breadCrumb: 'meeting.assembly.new' },
        component: CreateAssembly
      },
      {
        path: 'meeting/:assemblyid',
        name: 'Assembly',
        meta: { breadCrumb: 'meeting.assembly.title' },
        component: Assembly
      },
      {
        path: 'meeting/:assemblyid/participant/:code/vote',
        name: 'Assembly Vote',
        meta: { breadCrumb: 'meeting.assembly.vote' },
        component: AssemblyVote
      },
      {
        path: 'expenses',
        name: 'Expenses',
        meta: { breadCrumb: 'menu.expenses' },
        component: Expenses
      },
      {
        path: 'expense/create',
        name: 'Create Expense',
        meta: { breadCrumb: 'expense.create' },
        component: CreateExpense
      },
      {
        path: 'expense/:expenseid',
        name: 'Expense',
        meta: { breadCrumb: 'expense.title' },
        component: Expense
      },
      {
        path: 'budget/create',
        name: 'Create Budget',
        meta: { breadCrumb: 'budget.create' },
        component: CreateBudget
      },
      {
        path: 'budget/:budgetid',
        name: 'Budget',
        meta: { breadCrumb: 'budget.title' },
        component: Budget
      },
      {
        path: 'fundraisings',
        name: 'Fundraisings',
        meta: { breadCrumb: 'menu.fundraising' },
        component: Fundraisings
      },
      {
        path: 'fundraising/create',
        name: 'Create Fundraising',
        meta: { breadCrumb: 'fundraising.create' },
        component: CreateFundraising
      },
      {
        path: 'fundraising/:fundraisingid',
        name: 'Fundraising',
        meta: { breadCrumb: 'fundraising.title' },
        component: Fundraising
      },
      {
        path: 'accounting',
        name: 'Accounting',
        meta: { breadCrumb: 'menu.accounting' },
        component: Accounting
      },
      {
        path: 'accounting/cashbook/:exerciseid?',
        name: 'Cash Book',
        meta: { breadCrumb: 'cashbook.title' },
        component: CashBook
      },
      {
        path: 'accounting/exercise/create',
        name: 'Create Accounting Exercise',
        meta: { breadCrumb: 'accounting.exercise.new.title' },
        component: CreateAccountingExercise
      },
      {
        path: 'accounting/exercise/:exerciseid',
        name: 'Accounting Exercise',
        meta: { breadCrumb: 'accounting.exercise.title' },
        component: Accounting
      },
      {
        path: 'accounting/exercise/:exerciseid/edit',
        name: 'Accounting Exercise Edit',
        meta: { breadCrumb: 'accounting.exercise.title' },
        component: AccountingExercise
      },
      {
        path: 'accounting/exercise/:exerciseid/statements',
        name: 'Accounting Statements',
        meta: { breadCrumb: 'books.statements' },
        component: AccountingStatements
      },
      {
        path: 'accounting/exercise/:exerciseid/entry/create',
        name: 'Create Accounting Entry',
        meta: { breadCrumb: 'accounting.create' },
        component: CreateAccountingEntry
      },
      {
        path: 'accounting/exercise/:exerciseid/entry/:entryid',
        name: 'Accounting Exercise Entry',
        meta: { breadCrumb: 'accounting.entry.title' },
        component: AccountingEntry
      },
      {
        path: 'accounting/exercise/:exerciseid/account/:accountid',
        name: 'Account History',
        meta: { breadCrumb: 'accounting.account' },
        component: AccountingHistory
      },
      {
        path: 'accounting/exercise/:exerciseid/accountnumber/:numberid',
        name: 'Accounting Number History',
        meta: { breadCrumb: 'accounting.number' },
        component: AccountingHistory
      },
      {
        path: 'task',
        name: 'Condo Tasks',
        meta: { breadCrumb: 'menu.tasks' },
        component: CondoTasks
      }
    ],
    meta: {
      breadCrumb: 'condo.title',
      requiresAuth: true
    }
  },
  {
    path: '/pdf/condominium/:condoid',
    component: CondoPDFLayout,
    name: 'CondominiumPDF',
    children: [
      {
        path: 'fundraising/:fundraisingid/:estateid',
        name: 'Fundraising Call',
        component: FundraisingCallPDF
      },
      {
        path: 'accounting/exercise/:exerciseid/ledger',
        name: 'Exercise Ledger',
        component: AccountingExerciseLedgerPDF
      },
      {
        path: 'accounting/exercise/:exerciseid/balance',
        name: 'Exercise Balance',
        component: AccountingExerciseBalancePDF
      },
      {
        path: 'accounting/exercise/:exerciseid/statements',
        name: 'Accounting Statements PDF',
        component: AccountingStatementsPDF
      },
      {
        path: 'accounting/exercise/:exerciseid/cashbook',
        name: 'Cash Book PDF',
        component: CashBookPDF
      },
      {
        path: 'sale/:saleid',
        name: 'Estate Sale',
        component: EstateSalePDF
      },
      {
        path: 'meeting/:assemblyid/minutes',
        name: 'Assembly Minutes',
        component: AssemblyMinutesPDF
      },
      {
        path: 'meeting/:assemblyid/convocation',
        name: 'Assembly Convocation',
        component: AssemblyConvocationPDF
      },
      {
        path: 'meeting/:assemblyid/attendance',
        name: 'Assembly Attendance Sheet',
        component: AssemblyAttendanceSheetPDF
      },
      {
        path: 'receipt/:callid',
        name: 'Rent Receipt',
        component: RentReceiptPDF
      },
      {
        path: 'letter/:letterid',
        name: 'Lease Letter',
        component: LeaseLetterPDF
      },
      {
        path: 'income/:year',
        name: 'Income Summary',
        component: IncomeSummaryPDF
      }
    ],
    meta: {
      requiresAuth: true
    }
  },
  {
    path: '/admin',
    component: MainLayout,
    name: 'Administration',
    redirect: '/admin/dashboard',
    children: [
      {
        path: 'dashboard',
        name: 'Admin Dashboard',
        meta: { breadCrumb: 'menu.dashboard' },
        component: AdminDashboard
      },
      {
        path: 'users',
        name: 'Manage Users',
        meta: { breadCrumb: 'admin.users' },
        component: AdminUsers
      },
      {
        path: 'user/:userid',
        name: 'Edit User',
        meta: { breadCrumb: 'user.title' },
        component: UserProfile,
        props: {
          isAdminMode: true
        }
      },
      {
        path: 'accountingnumbers',
        name: 'Manage Accounting Numbers',
        meta: { breadCrumb: 'admin.accounting_numbers' },
        component: AdminAccountingNumbers
      },
      {
        path: 'accountingnumber/create',
        name: 'Create Accounting Number',
        meta: { breadCrumb: 'accounting.number' },
        component: CreateAccountingNumber
      },
      {
        path: 'accountingnumber/:numberid',
        name: 'Edit Accounting Number',
        meta: { breadCrumb: 'accounting.number' },
        component: AccountingNumber
      },
      {
        path: 'plan',
        name: 'Manage Plan',
        meta: { breadCrumb: 'plan.title' },
        component: () => import('../views/Admin/Plan.vue')
      },
      {
        path: 'legalrates',
        name: 'Manage Legal Rates',
        meta: { breadCrumb: 'legalrate.title' },
        component: () => import('../views/Admin/LegalRates.vue')
      },
      {
        path: 'expensecategories',
        name: 'Manage Expense Categories',
        meta: { breadCrumb: 'admin.expensecategories' },
        component: AdminExpenseCategories
      }
    ],
    meta: {
      breadCrumb: 'admin.title',
      requiresAuth: true,
      requiresAdmin: true
    }
  }
]

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes
})

router.beforeEach((to) => {
  const { status } = useAuthStore()
  if ((to.meta.requiresAuth && !status.loggedIn) || (to.meta.requiresAdmin && !status.isAdmin)) {
    return { path: '/login', query: to.path === '/authorize' ? { redirect: to.fullPath } : {} }
  }
})

export default router
