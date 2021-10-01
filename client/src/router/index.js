import Vue from 'vue'
import VueRouter from 'vue-router'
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
import AccountingExerciseLedgerPDF from '../views/Condominium/pdf/AccountingExerciseLedger.vue'
import AccountingExerciseBalancePDF from '../views/Condominium/pdf/AccountingExerciseBalance.vue'
import CondoTasks from '../views/Condominium/Tasks.vue'
import AdminDashboard from '../views/Admin/Dashboard.vue'
import AdminUsers from '../views/Admin/Users.vue'
import AdminAccountingNumbers from '../views/Admin/AccountingNumbers.vue'
import CreateAccountingNumber from '../views/Admin/CreateAccountingNumber.vue'
import AccountingNumber from '../views/Admin/AccountingNumber.vue'
import AdminExpenseCategories from '../views/Admin/ExpenseCategories.vue'
import store from '../store'

Vue.use(VueRouter)

const routes = [
  {
    path: '/',
    component: MainLayout,
    redirect: '/home',
    children: [
      {
        path: 'home',
        name: 'Home',
        component: Home
      },
      {
        path: 'login',
        name: 'Login',
        component: Login
      },
      {
        path: 'lostpassword',
        name: 'LostPassword',
        component: LostPassword
      },
      {
        path: 'resetpassword/:email/:code',
        name: 'ResetPassword',
        component: ResetPassword
      },
      {
        path: 'register',
        name: 'Register',
        component: Register
      },
      {
        path: 'confirm/:username/:code',
        name: 'Confirm',
        component: UserConfirm
      },
      {
        path: 'about',
        name: 'About',
        // route level code-splitting
        // this generates a separate chunk (about.[hash].js) for this route
        // which is lazy-loaded when the route is visited.
        component: () => import(/* webpackChunkName: "legal" */ '../views/About.vue')
      },
      {
        path: 'privacy',
        name: 'Privacy',
        component: () => import(/* webpackChunkName: "legal" */ '../views/Privacy.vue')
      },
      {
        path: 'terms',
        name: 'Terms',
        component: () => import(/* webpackChunkName: "legal" */ '../views/Terms.vue')
      },
      {
        path: 'trademark',
        name: 'Trademark',
        component: () => import(/* webpackChunkName: "legal" */ '../views/Trademark.vue')
      },
      {
        path: 'license',
        name: 'License',
        component: () => import(/* webpackChunkName: "legal" */ '../views/License.vue')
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
        component: UserDashboard
      },
      {
        path: 'profile',
        name: 'User Profile',
        component: UserProfile
      },
      {
        path: 'security',
        name: 'User Security',
        component: UserSecurity
      },
      {
        path: 'create/hoa',
        name: 'HOA Create',
        component: HOACreate
      },
      {
        path: 'notifications',
        name: 'User Notifications',
        component: UserNotifications
      }
    ],
    meta: {
      requiresAuth: true
    }
  },
  {
    path: '/hoa/:hoaid',
    component: HOALayout,
    name: 'HOA',
    redirect: '/hoa/:hoaid/dashboard',
    children: [
      {
        path: 'dashboard',
        name: 'HOA Dashboard',
        component: HOADashboard
      },
      {
        path: 'create',
        name: 'Condominium Create',
        component: CondoCreate
      },
      {
        path: 'settings',
        name: 'HOA Settings',
        component: HOASettings
      }
    ],
    meta: {
      requiresAuth: true
    }
  },
  {
    path: '/condominium/:condoid',
    component: CondoLayout,
    name: 'Condominium',
    redirect: '/condominium/:condoid/dashboard',
    children: [
      {
        path: 'dashboard',
        name: 'Condo Dashboard',
        component: CondoDashboard
      },
      {
        path: 'details',
        name: 'Condo Details',
        component: CondoDetails
      },
      {
        path: 'estateset/create',
        name: 'Create Estate Set',
        component: CreateEstateset
      },
      {
        path: 'estateset/:estatesetid',
        name: 'Estate Set',
        component: Estateset
      },
      {
        path: 'estate/create',
        name: 'Create Estate',
        component: CreateEstate
      },
      {
        path: 'estate/:estateid',
        name: 'Estate',
        component: Estate
      },
      {
        path: 'estate/:estateid/owner',
        name: 'Change Estate Owner',
        component: ChangeEstateOwner
      },
      {
        path: 'document',
        name: 'Condo Documents',
        component: CondoDocuments
      },
      {
        path: 'document/:docid',
        name: 'Condo Document',
        component: CondoDocument
      },
      {
        path: 'notification',
        name: 'Condo Notifications',
        component: CondoNotifications
      },
      {
        path: 'owner/user/:userid',
        name: 'User Estate Owner',
        component: EstateOwner
      },
      {
        path: 'owner/guest/:guestid',
        name: 'Guest Estate Owner',
        component: EstateOwner
      },
      {
        path: 'message/:thread',
        name: 'Condo Message Thread',
        component: MessageThread
      },
      {
        path: 'message',
        name: 'Condo Message',
        component: CondoMessages
      },
      {
        path: 'meeting',
        name: 'Condo Meeting',
        component: CondoMeetings
      },
      {
        path: 'meeting/create/:type',
        name: 'Create Assembly',
        component: CreateAssembly
      },
      {
        path: 'meeting/:assemblyid',
        name: 'Assembly',
        component: Assembly
      },
      {
        path: 'meeting/:assemblyid/participant/:code/vote',
        name: 'Assembly Vote',
        component: AssemblyVote
      },
      {
        path: 'expenses',
        name: 'Expenses',
        component: Expenses
      },
      {
        path: 'expense/create',
        name: 'Create Expense',
        component: CreateExpense
      },
      {
        path: 'expense/:expenseid',
        name: 'Expense',
        component: Expense
      },
      {
        path: 'budget/create',
        name: 'Create Budget',
        component: CreateBudget
      },
      {
        path: 'budget/:budgetid',
        name: 'Budget',
        component: Budget
      },
      {
        path: 'fundraisings',
        name: 'Fundraisings',
        component: Fundraisings
      },
      {
        path: 'fundraising/create',
        name: 'Create Fundraising',
        component: CreateFundraising
      },
      {
        path: 'fundraising/:fundraisingid',
        name: 'Fundraising',
        component: Fundraising
      },
      {
        path: 'accounting',
        name: 'Accounting',
        component: Accounting
      },
      {
        path: 'accounting/exercise/create',
        name: 'Create Accounting Exercise',
        component: CreateAccountingExercise
      },
      {
        path: 'accounting/exercise/:exerciseid',
        name: 'Accounting Exercise',
        component: Accounting
      },
      {
        path: 'accounting/exercise/:exerciseid/edit',
        name: 'Accounting Exercise Edit',
        component: AccountingExercise
      },
      {
        path: 'accounting/exercise/:exerciseid/entry/create',
        name: 'Create Accounting Entry',
        component: CreateAccountingEntry
      },
      {
        path: 'accounting/exercise/:exerciseid/entry/:entryid',
        name: 'Accounting Exercise Entry',
        component: AccountingEntry
      },
      {
        path: 'accounting/exercise/:exerciseid/account/:accountid',
        name: 'Account History',
        component: AccountingHistory
      },
      {
        path: 'accounting/exercise/:exerciseid/accountnumber/:numberid',
        name: 'Accounting Number History',
        component: AccountingHistory
      },
      {
        path: 'task',
        name: 'Condo Tasks',
        component: CondoTasks
      }
    ],
    meta: {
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
        component: AdminDashboard
      },
      {
        path: 'users',
        name: 'Manage Users',
        component: AdminUsers
      },
      {
        path: 'user/:userid',
        name: 'Edit User',
        component: UserProfile,
        props: {
          isAdminMode: true
        }
      },
      {
        path: 'accountingnumbers',
        name: 'Manage Accounting Numbers',
        component: AdminAccountingNumbers
      },
      {
        path: 'accountingnumber/create',
        name: 'Create Accounting Number',
        component: CreateAccountingNumber
      },
      {
        path: 'accountingnumber/:numberid',
        name: 'Edit Accounting Number',
        component: AccountingNumber
      },
      {
        path: 'expensecategories',
        name: 'Manage Expense Categories',
        component: AdminExpenseCategories
      }
    ],
    meta: {
      requiresAuth: true,
      requiresAdmin: true
    }
  }
]

const router = new VueRouter({
  mode: 'history',
  base: process.env.BASE_URL,
  routes
})

router.beforeEach((to, from, next) => {
  let target
  if (to.matched.some(record => record.meta.requiresAuth)) {
    if (!store.state.auth.status.loggedIn) {
      target = '/login'
    }
  }
  if (to.matched.some(record => record.meta.requiresAdmin)) {
    if (!store.state.auth.status.isAdmin) {
      target = '/login'
    }
  }

  next(target)
})

export default router
