import Vue from 'vue'
import VueRouter from 'vue-router'
import HomeLayout from '../views/Layout/HomeLayout.vue'
import UserLayout from '../views/Layout/UserLayout.vue'
import CondoLayout from '../views/Layout/CondoLayout.vue'
import Home from '../views/Home.vue'
import Register from '../views/User/Register.vue'
import Login from '../views/User/Login.vue'
import UserDashboard from '../views/User/Dashboard.vue'
import UserProfile from '../views/User/Profile.vue'
import UserSecurity from '../views/User/Security.vue'
import HOACreate from '../views/HOA/Create.vue'
import HOADashboard from '../views/HOA/Dashboard.vue'
import CondoCreate from '../views/Condominium/Create.vue'
import CondoDashboard from '../views/Condominium/Dashboard.vue'
import CondoDetails from '../views/Condominium/Details.vue'
import Estateset from '../views/Condominium/Estateset.vue'
import Estate from '../views/Condominium/Estate.vue'
import CondoDocuments from '../views/Condominium/Documents.vue'
import store from '../store'

Vue.use(VueRouter)

const routes = [
  {
    path: '/',
    component: HomeLayout,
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
        path: 'register',
        name: 'Register',
        component: Register
      },
      {
        path: 'about',
        name: 'About',
        // route level code-splitting
        // this generates a separate chunk (about.[hash].js) for this route
        // which is lazy-loaded when the route is visited.
        component: () => import(/* webpackChunkName: "about" */ '../views/About.vue')
      }
    ]
  },
  {
    path: '/user',
    component: UserLayout,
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
      }
    ],
    meta: {
      requiresAuth: true
    }
  },
  {
    path: '/hoa/:hoaid',
    component: UserLayout,
    redirect: '/hoa/:hoaid/dashboard',
    children: [
      {
        path: 'dashboard',
        name: 'HOA',
        component: HOADashboard
      },
      {
        path: 'create',
        name: 'Condominium Create',
        component: CondoCreate
      }
    ],
    meta: {
      requiresAuth: true
    }
  },
  {
    path: '/condominium/:condoid',
    component: CondoLayout,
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
        path: 'estateset/:estatesetid',
        name: 'Estate Set',
        component: Estateset
      },
      {
        path: 'estate/:estateid',
        name: 'Estate',
        component: Estate
      },
      {
        path: 'documents',
        name: 'Condo Documents',
        component: CondoDocuments
      }
    ],
    meta: {
      requiresAuth: true
    }
  }
]

const router = new VueRouter({
  mode: 'history',
  base: process.env.BASE_URL,
  routes
})

router.beforeEach((to, from, next) => {
  if (to.matched.some(record => record.meta.requiresAuth)) {
    if (store.state.auth.status.loggedIn) {
      next()
      return
    }
    next('/login')
  } else {
    next()
  }
})

export default router
