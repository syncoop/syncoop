import Vue from 'vue'
import VueRouter from 'vue-router'
import HomeLayout from '../views/Layout/HomeLayout.vue'
import UserLayout from '../views/Layout/UserLayout.vue'
import HOALayout from '../views/Layout/HOALayout.vue'
import Home from '../views/Home.vue'
import Register from '../views/User/Register.vue'
import Login from '../views/User/Login.vue'
import UserDashboard from '../views/User/Dashboard.vue'
import UserProfile from '../views/User/Profile.vue'
import UserSecurity from '../views/User/Security.vue'
import HOACreate from '../views/HOA/Create.vue'
import HOADetails from '../views/HOA/Details.vue'
import HOADashboard from '../views/HOA/Dashboard.vue'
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
    component: HOALayout,
    redirect: '/hoa/:hoaid/dashboard',
    children: [
      {
        path: 'dashboard',
        name: 'HOA Dashboard',
        component: HOADashboard
      },
      {
        path: 'details',
        name: 'HOA Details',
        component: HOADetails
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
