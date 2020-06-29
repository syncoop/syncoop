<template>
  <md-list-item>
    <md-avatar class="md-avatar-icon" v-if="message.refs">
      <md-ripple>{{ message.refs.fromuser.contact.firstname[0] }}{{ message.refs.fromuser.contact.lastname[0] }}</md-ripple>
    </md-avatar>

    <md-button class="md-icon-button" @click="messageFocus()">
      <md-icon :class="getIconClass()">message</md-icon>
    </md-button>
    <div class="md-list-item-text" @click="messageFocus()">
      <span><strong>{{ message.subject }}</strong></span>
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
      <p>{{ new Date(message.created).toLocaleString() }}</p>
      <div v-if="showText">{{ message.text }}</div>
    </div>

    <md-button class="md-icon-button md-list-action" @click="deldiag = true" v-if="$store.state.auth.user._id === message.fromuser">
      <md-icon class="md-primary">delete_sweep</md-icon>
    </md-button>
    <md-dialog-confirm
      :md-active.sync="deldiag"
      :md-title="$t('form.delete.title')"
      :md-content="$t('form.delete.description')"
      :md-confirm-text="$t('form.yes')"
      :md-cancel-text="$t('form.no')"
      @md-confirm="remove()" />
  </md-list-item>
</template>
<script>
import CondominiumService from '@/services/CondominiumService'

export default {
  name: 'Messages',
  props: ['message', 'showText'],
  data: () => ({
    deldiag: false
  }),
  methods: {
    getIconClass () {
      if (this.$store.state.auth.user._id === this.message.fromuser) {
        return 'reverse-icon'
      }
      return ''
    },
    remove () {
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
