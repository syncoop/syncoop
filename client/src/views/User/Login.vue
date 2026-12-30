<template>
  <div class="small-page">
    <v-alert v-if="registration" class="mb-4" :type="registration === 'failed' ? 'warning' : 'success'" closable>
      {{ $t('user.registration.' + registration) }}
    </v-alert>
    <LoginForm />
  </div>
</template>

<script>
import { useAuthStore } from '@/store/auth'
import LoginForm from '@/components/form/LoginForm.vue'

export default {
  name: 'Login',
  data () {
    const auth = useAuthStore()
    const registration = auth.registration
    auth.registration = null
    return { registration }
  },
  components: {
    LoginForm
  }
}
</script>
