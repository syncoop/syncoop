import { h } from 'vue'
import { profile, demo, demoHome, exampleBase } from '../demo'
import { publicContent } from '../public-content'
import { createRouter, createMemoryHistory, createWebHistory } from 'vue-router'
import MainLayout from '../views/Layout/MainLayout.vue'
import CondoLayout from '../views/Layout/CondoLayout.vue'
import HOALayout from '../views/Layout/HOALayout.vue'
import Home from '../views/Home.vue'
import Login from '../views/User/Login.vue'
import { useAuthStore } from '../store/auth'
import { useUIStore } from '../store/ui'
import i18n from '../plugins/i18n'
import { useCondoStore } from '../store/condo'

/** The layout only shows the page once the type is known. */
const byType = (...views) => async () => {
  const [condominium, sci] = (await Promise.all(views.map(load => load()))).map(({ default: view }) => view)
  return { render: () => h(useCondoStore().isSCI ? sci : condominium) }
}

// Only the first pages are downloaded with the application: the other ones when they are opened
const routes = [
  {
    path: '/',
    component: MainLayout,
    redirect: '/home',
    children: [
      {
        path: 'fr/:article(.*)*',
        component: () => import('../views/PublicContent.vue'),
        meta: { breadCrumb: 'home.explore' }
      },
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
        component: () => import('../views/User/LostPassword.vue')
      },
      {
        path: 'resetpassword/:email/:code',
        name: 'ResetPassword',
        meta: { breadCrumb: 'user.security.changepassword' },
        component: () => import('../views/User/ResetPassword.vue')
      },
      {
        path: 'register',
        name: 'Register',
        meta: { breadCrumb: 'menu.register' },
        component: () => import('../views/User/Register.vue')
      },
      {
        path: 'confirm/:username/:code',
        name: 'Confirm',
        meta: { breadCrumb: 'user.confirm.title' },
        component: () => import('../views/User/Confirm.vue')
      },
      {
        path: 'confirmemail/:code',
        name: 'Confirm Email',
        meta: { breadCrumb: 'user.newemail.title' },
        component: () => import('../views/User/Confirm.vue')
      },
      {
        path: 'bank/callback',
        name: 'Bank Callback',
        meta: { breadCrumb: 'bank.connect', requiresAuth: true },
        component: () => import('../views/BankCallback.vue')
      },
      {
        path: 'meters/callback',
        name: 'Meter Callback',
        meta: { breadCrumb: 'meter.link', requiresAuth: true },
        component: () => import('../views/MeterCallback.vue')
      },
      {
        path: 'drive/callback',
        name: 'Drive Callback',
        meta: { breadCrumb: 'drive.title', requiresAuth: true },
        component: () => import('../views/DriveCallback.vue')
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
        path: 'sign/:token',
        name: 'Sign',
        meta: { breadCrumb: 'sign.title' },
        component: () => import('../views/Sign.vue')
      },
      {
        path: 'copies',
        name: 'Email copies',
        meta: { breadCrumb: 'copies.title' },
        component: () => import('../views/CopyInvitation.vue')
      },
      {
        path: 'dossierfacile-return',
        component: () => import('../views/DossierFacileReturn.vue')
      },
      {
        path: 'social-return',
        component: () => import('../views/SocialReturn.vue')
      },
      {
        path: 'apply/:token',
        name: 'Rental application',
        component: () => import('../views/PublicApplication.vue')
      },
      {
        path: 'visit/:token',
        name: 'Public viewing',
        component: () => import('../views/PublicViewing.vue')
      },
      {
        path: 'delivery/:token',
        name: 'Digital Delivery',
        meta: { breadCrumb: 'mail.tracked' },
        component: () => import('../views/Delivery.vue')
      },
      {
        path: 'tarifs',
        name: 'Pricing',
        meta: { breadCrumb: 'plan.pricing' },
        component: () => import('../views/Pricing.vue')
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
        component: () => import('../views/User/Authorize.vue')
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
        path: 'license',
        name: 'License',
        meta: { breadCrumb: 'menu.license' },
        component: () => import('../views/License.vue')
      },
      {
        path: ':path(.*)*',
        name: 'Not Found',
        component: () => import('../views/NotFound.vue')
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
        component: () => import('../views/User/Dashboard.vue')
      },
      {
        path: 'support',
        name: 'User Support',
        meta: { breadCrumb: 'ops.support' },
        component: () => import('../views/Tickets.vue')
      },
      {
        path: 'profile',
        name: 'User Profile',
        meta: { breadCrumb: 'user.profile.title' },
        component: () => import('../views/User/Profile.vue')
      },
      {
        path: 'data',
        name: 'User Data',
        meta: { breadCrumb: 'privacy.title' },
        component: () => import('../views/User/PersonalData.vue')
      },
      {
        path: 'security',
        name: 'User Security',
        meta: { breadCrumb: 'user.security.title' },
        component: () => import('../views/User/Security.vue')
      },
      {
        path: 'drive',
        name: 'User Drive',
        meta: { breadCrumb: 'drive.title' },
        component: () => import('../views/User/Drive.vue')
      },
      {
        path: 'calendar',
        name: 'User Calendar',
        meta: { breadCrumb: 'agenda.title' },
        component: () => import('../views/User/Calendar.vue')
      },
      {
        path: 'create/hoa',
        name: 'HOA Create',
        meta: { breadCrumb: 'hoa.new.title' },
        component: () => import('../views/HOA/Create.vue')
      },
      {
        path: 'create/condominium',
        name: 'Personal Condominium Create',
        meta: { breadCrumb: 'condo.new.title' },
        component: () => import('../views/Condominium/Create.vue')
      },
      {
        path: 'create/sci',
        name: 'SCI Create',
        meta: { breadCrumb: 'sci.new.title' },
        component: () => import('../views/sci/Create.vue')
      },
      {
        path: 'create/owner',
        name: 'Owner Create',
        meta: { breadCrumb: 'sci.owner.new.title', owner: true },
        component: () => import('../views/sci/Create.vue')
      },
      {
        path: 'notifications',
        name: 'User Notifications',
        meta: { breadCrumb: 'menu.notifications' },
        component: () => import('../views/User/Notifications.vue')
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
        beforeEnter: to => to.query.mandate
          ? { name: 'HOA Office', params: to.params, query: { ...to.query, section: 'mandate' } }
          : true,
        meta: { breadCrumb: 'menu.dashboard' },
        component: () => import('../views/HOA/Dashboard.vue')
      },
      {
        path: 'office',
        name: 'HOA Office',
        meta: { breadCrumb: 'office.office' },
        props: route => ({ hoa: route.params.hoaid }),
        component: () => import('../views/HOA/Office.vue')
      },
      {
        path: 'create',
        name: 'Condominium Create',
        meta: { breadCrumb: 'condo.new.title' },
        component: () => import('../views/Condominium/Create.vue')
      },
      {
        path: 'create-sci',
        name: 'Organisation SCI Create',
        meta: { breadCrumb: 'sci.new.title', managedTitle: 'office.companyTitle' },
        component: () => import('../views/sci/Create.vue')
      },
      {
        path: 'create-owner',
        name: 'Organisation Owner Create',
        meta: { breadCrumb: 'sci.owner.new.title', managedTitle: 'office.landlordTitle', owner: true },
        component: () => import('../views/sci/Create.vue')
      },
      {
        path: 'settings',
        name: 'HOA Settings',
        meta: { breadCrumb: 'menu.settings' },
        component: () => import('../views/HOA/Settings.vue')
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
        component: byType(() => import('../views/Condominium/Dashboard.vue'), () => import('../views/sci/Dashboard.vue'))
      },
      {
        path: 'details',
        name: 'Condo Details',
        meta: { breadCrumb: 'menu.condodetails' },
        component: byType(() => import('../views/Condominium/Details.vue'), () => import('../views/sci/Company.vue'))
      },
      {
        path: 'building/:buildingid',
        name: 'SCI Building',
        meta: { breadCrumb: 'sci.building.title' },
        component: () => import('../views/sci/Building.vue')
      },
      {
        path: 'rentals',
        name: 'SCI Rentals',
        meta: { breadCrumb: 'sci.rentals' },
        component: () => import('../views/sci/Rentals.vue')
      },
      {
        path: 'lease/:leaseid',
        name: 'SCI Lease',
        meta: { breadCrumb: 'sci.lease' },
        component: () => import('../views/sci/Lease.vue')
      },
      {
        path: 'seasonal',
        name: 'SCI Seasonal',
        meta: { breadCrumb: 'sci.seasonal.title' },
        component: () => import('../views/sci/Seasonal.vue')
      },
      {
        path: 'operations',
        name: 'SCI Operations',
        meta: { breadCrumb: 'sci.operations' },
        component: () => import('../views/sci/Operations.vue')
      },
      {
        path: 'result',
        name: 'SCI Result',
        meta: { breadCrumb: 'sci.result' },
        component: () => import('../views/sci/Result.vue')
      },
      {
        path: 'deadlines',
        name: 'SCI Deadlines',
        meta: { breadCrumb: 'sci.deadlines.title' },
        component: () => import('../views/sci/Deadlines.vue')
      },
      {
        path: 'bank',
        name: 'Bank',
        meta: { breadCrumb: 'bank.title' },
        component: () => import('../views/Condominium/Bank.vue')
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
        component: () => import('../views/Condominium/Mail.vue')
      },
      {
        path: 'debits',
        name: 'Direct Debits',
        meta: { breadCrumb: 'debits.title' },
        component: () => import('../views/Condominium/Debits.vue')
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
        path: 'obligations',
        name: 'Building Obligations',
        meta: { breadCrumb: 'ob.title' },
        component: () => import('../views/management/Obligations.vue')
      },
      {
        path: 'logbook',
        name: 'Maintenance Log',
        meta: { breadCrumb: 'logbook.title' },
        component: () => import('../views/management/Logbook.vue')
      },
      {
        path: 'visits',
        name: 'Building Visits',
        meta: { breadCrumb: 'office.visit' },
        component: () => import('../views/management/Visits.vue')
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
        component: () => import('../views/Condominium/CreateEstateset.vue')
      },
      {
        path: 'estateset/:estatesetid',
        name: 'Estate Set',
        meta: { breadCrumb: 'estateset.title' },
        component: () => import('../views/Condominium/Estateset.vue')
      },
      {
        path: 'estate/create',
        name: 'Create Estate',
        meta: { breadCrumb: 'estate.create' },
        component: () => import('../views/Condominium/CreateEstate.vue')
      },
      {
        path: 'estate/:estateid',
        name: 'Estate',
        meta: { breadCrumb: 'estate.title' },
        component: () => import('../views/Condominium/Estate.vue')
      },
      {
        path: 'estate/:estateid/owner',
        name: 'Change Estate Owner',
        meta: { breadCrumb: 'estate.changeowner' },
        component: () => import('../views/Condominium/ChangeEstateOwner.vue')
      },
      {
        path: 'document',
        name: 'Condo Documents',
        meta: { breadCrumb: 'docs.title' },
        component: () => import('../views/Condominium/Documents.vue')
      },
      {
        path: 'document/:docid',
        name: 'Condo Document',
        meta: { breadCrumb: 'docs.document' },
        component: () => import('../views/Condominium/Document.vue')
      },
      {
        path: 'notification',
        name: 'Condo Notifications',
        meta: { breadCrumb: 'menu.notifications' },
        component: () => import('../views/Condominium/Notifications.vue')
      },
      {
        path: 'owner/user/:userid',
        name: 'User Estate Owner',
        meta: { breadCrumb: 'estate.owner' },
        component: () => import('../views/Condominium/Owner.vue')
      },
      {
        path: 'owner/guest/:guestid',
        name: 'Guest Estate Owner',
        meta: { breadCrumb: 'estate.owner' },
        component: () => import('../views/Condominium/Owner.vue')
      },
      {
        path: 'message/:thread',
        name: 'Condo Message Thread',
        meta: { breadCrumb: 'message.text' },
        component: () => import('../views/Condominium/MessageThread.vue')
      },
      {
        path: 'message',
        name: 'Condo Message',
        meta: { breadCrumb: 'menu.messages' },
        component: () => import('../views/Condominium/Messages.vue')
      },
      {
        path: 'meeting',
        name: 'Condo Meeting',
        meta: { breadCrumb: 'menu.meetings' },
        component: () => import('../views/Condominium/Meetings.vue')
      },
      {
        path: 'meeting/create/:type',
        name: 'Create Assembly',
        meta: { breadCrumb: 'meeting.assembly.new' },
        component: () => import('../views/Condominium/CreateAssembly.vue')
      },
      {
        path: 'meeting/:assemblyid',
        name: 'Assembly',
        meta: { breadCrumb: 'meeting.assembly.title' },
        component: () => import('../views/Condominium/Assembly.vue')
      },
      {
        path: 'meeting/:assemblyid/participant/:code/vote',
        name: 'Assembly Vote',
        meta: { breadCrumb: 'meeting.assembly.vote' },
        component: () => import('../views/Condominium/AssemblyVote.vue')
      },
      {
        path: 'worksfund',
        name: 'Works Fund',
        meta: { breadCrumb: 'worksplan.fund.title' },
        component: () => import('../views/Condominium/WorksFund.vue')
      },
      {
        path: 'expenses',
        name: 'Expenses',
        meta: { breadCrumb: 'menu.expenses' },
        component: () => import('../views/Condominium/Expenses.vue')
      },
      {
        path: 'expense/create',
        name: 'Create Expense',
        meta: { breadCrumb: 'expense.create', requiresWrite: true },
        component: () => import('../views/Condominium/CreateExpense.vue')
      },
      {
        path: 'expense/:expenseid',
        name: 'Expense',
        meta: { breadCrumb: 'expense.title', requiresWrite: true },
        component: () => import('../views/Condominium/Expense.vue')
      },
      {
        path: 'budget/create',
        name: 'Create Budget',
        meta: { breadCrumb: 'budget.create' },
        component: () => import('../views/Condominium/CreateBudget.vue')
      },
      {
        path: 'budget/:budgetid',
        name: 'Budget',
        meta: { breadCrumb: 'budget.title' },
        component: () => import('../views/Condominium/Budget.vue')
      },
      {
        path: 'fundraisings',
        name: 'Fundraisings',
        meta: { breadCrumb: 'menu.fundraising' },
        component: () => import('../views/Condominium/Fundraisings.vue')
      },
      {
        path: 'fundraising/create',
        name: 'Create Fundraising',
        meta: { breadCrumb: 'fundraising.create' },
        component: () => import('../views/Condominium/CreateFundraising.vue')
      },
      {
        path: 'fundraising/:fundraisingid',
        name: 'Fundraising',
        meta: { breadCrumb: 'fundraising.title' },
        component: () => import('../views/Condominium/Fundraising.vue')
      },
      {
        path: 'accounting',
        name: 'Accounting',
        meta: { breadCrumb: 'menu.accounting' },
        component: () => import('../views/Condominium/Accounting.vue')
      },
      {
        path: 'accounting/cashbook/:exerciseid?',
        name: 'Cash Book',
        meta: { breadCrumb: 'cashbook.title' },
        component: () => import('../views/Condominium/CashBook.vue')
      },
      {
        path: 'accounting/exercise/create',
        name: 'Create Accounting Exercise',
        meta: { breadCrumb: 'accounting.exercise.new.title' },
        component: () => import('../views/Condominium/CreateAccountingExercise.vue')
      },
      {
        path: 'accounting/exercise/:exerciseid',
        name: 'Accounting Exercise',
        meta: { breadCrumb: 'accounting.exercise.title' },
        component: () => import('../views/Condominium/Accounting.vue')
      },
      {
        path: 'accounting/exercise/:exerciseid/edit',
        name: 'Accounting Exercise Edit',
        meta: { breadCrumb: 'accounting.exercise.title' },
        component: () => import('../views/Condominium/AccountingExercise.vue')
      },
      {
        path: 'accounting/exercise/:exerciseid/statements',
        name: 'Accounting Statements',
        meta: { breadCrumb: 'books.statements' },
        component: () => import('../views/Condominium/AccountingStatements.vue')
      },
      {
        path: 'accounting/exercise/:exerciseid/entry/create',
        name: 'Create Accounting Entry',
        meta: { breadCrumb: 'accounting.create' },
        component: () => import('../views/Condominium/CreateAccountingEntry.vue')
      },
      {
        path: 'accounting/exercise/:exerciseid/entry/:entryid',
        name: 'Accounting Exercise Entry',
        meta: { breadCrumb: 'accounting.entry.title' },
        component: () => import('../views/Condominium/AccountingEntry.vue')
      },
      {
        path: 'accounting/exercise/:exerciseid/account/:accountid',
        name: 'Account History',
        meta: { breadCrumb: 'accounting.account' },
        component: () => import('../views/Condominium/AccountingHistory.vue')
      },
      {
        path: 'accounting/exercise/:exerciseid/accountnumber/:numberid',
        name: 'Accounting Number History',
        meta: { breadCrumb: 'accounting.number' },
        component: () => import('../views/Condominium/AccountingHistory.vue')
      },
      {
        path: 'task',
        name: 'Condo Tasks',
        meta: { breadCrumb: 'menu.tasks' },
        component: () => import('../views/Condominium/Tasks.vue')
      }
    ],
    meta: {
      breadCrumb: 'condo.title',
      requiresAuth: true
    }
  },
  {
    path: '/pdf/condominium/:condoid',
    component: () => import('../views/Layout/CondoPDFLayout.vue'),
    name: 'CondominiumPDF',
    children: [
      {
        path: 'fundraising/:fundraisingid/:estateid',
        name: 'Fundraising Call',
        component: () => import('../views/Condominium/pdf/FundraisingCall.vue')
      },
      {
        path: 'accounting/exercise/:exerciseid/ledger',
        name: 'Exercise Ledger',
        component: () => import('../views/Condominium/pdf/AccountingExerciseLedger.vue')
      },
      {
        path: 'accounting/exercise/:exerciseid/balance',
        name: 'Exercise Balance',
        component: () => import('../views/Condominium/pdf/AccountingExerciseBalance.vue')
      },
      {
        path: 'accounting/exercise/:exerciseid/statements',
        name: 'Accounting Statements PDF',
        component: () => import('../views/Condominium/pdf/AccountingStatements.vue')
      },
      {
        path: 'accounting/exercise/:exerciseid/cashbook',
        name: 'Cash Book PDF',
        component: () => import('../views/Condominium/pdf/CashBook.vue')
      },
      {
        path: 'sale/:saleid',
        name: 'Estate Sale',
        component: () => import('../views/Condominium/pdf/EstateSale.vue')
      },
      {
        path: 'meeting/:assemblyid/minutes',
        name: 'Assembly Minutes',
        component: () => import('../views/Condominium/pdf/AssemblyMinutes.vue')
      },
      {
        path: 'meeting/:assemblyid/convocation',
        name: 'Assembly Convocation',
        component: () => import('../views/Condominium/pdf/AssemblyConvocation.vue')
      },
      {
        path: 'meeting/:assemblyid/attendance',
        name: 'Assembly Attendance Sheet',
        component: () => import('../views/Condominium/pdf/AssemblyAttendanceSheet.vue')
      },
      {
        path: 'receipt/:callid',
        name: 'Rent Receipt',
        component: () => import('../views/Condominium/pdf/RentReceipt.vue')
      },
      {
        path: 'letter/:letterid',
        name: 'Lease Letter',
        component: () => import('../views/Condominium/pdf/LeaseLetter.vue')
      },
      {
        path: 'income/:year',
        name: 'Income Summary',
        component: () => import('../views/Condominium/pdf/IncomeSummary.vue')
      }
    ],
    meta: {
      requiresAuth: true
    }
  },
  {
    path: '/admin',
    component: () => import('../views/Layout/AdminLayout.vue'),
    name: 'Administration',
    redirect: '/admin/dashboard',
    children: [
      {
        path: 'dashboard',
        name: 'Admin Dashboard',
        meta: { breadCrumb: 'menu.dashboard' },
        component: () => import('../views/Admin/Dashboard.vue')
      },
      {
        path: 'organisations',
        name: 'Admin Organisations',
        meta: { breadCrumb: 'hoa.title' },
        component: () => import('../views/Admin/Organisations.vue')
      },
      {
        path: 'audit',
        name: 'Admin Audit',
        meta: { breadCrumb: 'auditLog.title' },
        component: () => import('../components/AuditLog.vue')
      },
      {
        path: 'monitor',
        name: 'Admin Monitor',
        meta: { breadCrumb: 'ops.monitor' },
        component: () => import('../views/Admin/Monitor.vue')
      },
      {
        path: 'backups',
        name: 'Admin Backups',
        meta: { breadCrumb: 'ops.backups' },
        component: () => import('../views/Admin/Backups.vue')
      },
      {
        path: 'usage',
        name: 'Admin Usage',
        meta: { breadCrumb: 'ops.usage' },
        component: () => import('../views/Admin/Usage.vue')
      },
      {
        path: 'support',
        name: 'Admin Support',
        meta: { breadCrumb: 'ops.support' },
        component: () => import('../views/Tickets.vue'),
        props: { operator: true }
      },
      {
        path: 'users',
        name: 'Manage Users',
        meta: { breadCrumb: 'admin.users' },
        component: () => import('../views/Admin/Users.vue')
      },
      {
        path: 'user/:userid',
        name: 'Edit User',
        meta: { breadCrumb: 'user.title' },
        component: () => import('../views/User/Profile.vue'),
        props: {
          isAdminMode: true
        }
      },
      {
        path: 'accountingnumbers',
        name: 'Manage Accounting Numbers',
        meta: { breadCrumb: 'admin.accounting_numbers' },
        component: () => import('../views/Admin/AccountingNumbers.vue')
      },
      {
        path: 'accountingnumber/create',
        name: 'Create Accounting Number',
        meta: { breadCrumb: 'accounting.number' },
        component: () => import('../views/Admin/CreateAccountingNumber.vue')
      },
      {
        path: 'accountingnumber/:numberid',
        name: 'Edit Accounting Number',
        meta: { breadCrumb: 'accounting.number' },
        component: () => import('../views/Admin/AccountingNumber.vue')
      },
      {
        path: 'plan',
        name: 'Manage Plan',
        meta: { breadCrumb: 'ops.subscriptions' },
        component: () => import('../views/Admin/Plan.vue')
      },
      {
        path: 'legalrates',
        name: 'Manage Legal Rates',
        meta: { breadCrumb: 'legalrate.title' },
        component: () => import('../views/Admin/LegalRates.vue')
      },
      {
        path: 'modules',
        name: 'Manage Modules',
        meta: { breadCrumb: 'module.title' },
        component: () => import('../views/Admin/Modules.vue')
      },
      {
        path: 'expensecategories',
        name: 'Manage Expense Categories',
        meta: { breadCrumb: 'admin.expensecategories' },
        component: () => import('../views/Admin/ExpenseCategories.vue')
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
  history: profile ? createMemoryHistory() : createWebHistory(import.meta.env.BASE_URL),
  routes
})

router.beforeEach((to, from) => {
  if (publicContent && !to.path.startsWith('/fr/')) {
    if (!to.fullPath.startsWith('//')) location.assign(to.fullPath)
    return false
  }
  if (profile) {
    if (['/', '/home', '/user/dashboard', '/login', '/register', '/legal', '/privacy', '/terms', '/license', '/about', '/processing'].includes(to.path)) {
      location.assign(to.path === '/user/dashboard' ? demoHome : to.fullPath)
      return false
    }
    if (!demo.pages.some(view => to.path === exampleBase() + view)) {
      useUIStore().showError(new Error('Cette page ne fait pas partie de la visite en lecture seule.'))
      return false
    }
  }
  if (to.path !== from.path) {
    useUIStore().openPage()
  }
  const { status } = useAuthStore()
  if ((to.meta.requiresAuth && !status.loggedIn) || (to.meta.requiresAdmin && !status.isAdmin)) {
    return { path: '/login', query: status.loggedIn ? {} : { redirect: to.fullPath } }
  }
})

router.afterEach(() => useUIStore().pageOpened())

// Such as a page whose code cannot be downloaded: the click must not stay without answer
router.onError(error => {
  const ui = useUIStore()
  ui.pageOpened()
  ui.showError(error, i18n.global.t('error.dataloading'))
})

export default router
