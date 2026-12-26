<template>
  <v-list-item>
    <template v-slot:prepend>
      <v-avatar color="primary" size="56" v-if="message.refs">
        {{ message.refs.fromuser.contact.firstname[0] }}{{ message.refs.fromuser.contact.lastname[0] }}
      </v-avatar>
    </template>

      <v-list-item-title @click="messageFocus()">
        <v-icon :class="getIconClass()">mdi-message</v-icon>
        <span><strong>{{ message.subject }}</strong></span>
      </v-list-item-title>
      <v-list-item-subtitle @click="messageFocus()">
        <span v-if="message.refs">
          {{ $t('message.from') }} {{ message.refs.fromuser.contact.firstname }} {{ $t('message.to') }}
          <label v-if="message.foruser">{{ message.refs.foruser.contact.firstname }}</label>
          <label v-if="!message.foruser">{{ $t('condo.title') }}</label>
        </span>
        <span v-if="!message.refs">
          {{ $t('message.to') }}
          <label v-if="message.foruser">{{ $t('message.me') }}</label>
          <label v-if="!message.foruser">{{ $t('condo.title') }}</label>
        </span>
        <p>{{ $datetime(message.created) }}</p>
        <div v-if="showText">{{ message.text }}</div>
      </v-list-item-subtitle>

    <template v-slot:append>
      <v-btn @click="deldiag = true" v-if="authStore.user._id === message.fromuser" icon variant="text">
        <v-icon>mdi-delete-sweep</v-icon>
      </v-btn>
      <v-dialog v-model="deldiag" max-width="600">
        <v-card>
          <v-card-title>
            <span class="text-headline-small">{{ $t('form.delete.title') }}</span>
          </v-card-title>
          <v-card-text>
            <p v-html="$t('form.delete.description')"></p>
          </v-card-text>
          <v-card-actions>
            <v-spacer></v-spacer>
            <v-btn variant="text" @click="deldiag = false">
              {{ $t('form.no') }}
            </v-btn>
            <v-btn color="red" variant="text" @click="remove">
              {{ $t('form.yes') }}
            </v-btn>
          </v-card-actions>
        </v-card>
      </v-dialog>
    </template>
  </v-list-item>
</template>
<script>
import { mapStores } from 'pinia'
import { useAuthStore } from '@/store/auth'
import CondominiumService from '@/services/CondominiumService'

export default {
  name: 'Message',
  props: ['message', 'showText'],
  emits: ['messageRemoved'],
  data: () => ({
    deldiag: false
  }),
  computed: {
    ...mapStores(useAuthStore)
  },
  methods: {
    getIconClass () {
      if (this.authStore.user._id === this.message.fromuser) {
        return 'reverse-icon'
      }
      return ''
    },
    remove () {
      this.deldiag = false
      CondominiumService.deleteMessage(this.$route.params.condoid, this.message._id).then(
        (removal) => {
          this.$emit('messageRemoved', this.message)
        }
      )
    },
    messageFocus () {
      if (!this.showText) {
        this.$router.push('/condominium/' + this.$route.params.condoid + '/message/' + this.message.thread + '#' + this.message._id)
      }
    }
  }
}
</script>
