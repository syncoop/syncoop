<template>
  <v-list three-line>
    <div v-for="msg in messages" :key="msg._id">
      <Message :message="msg" @messageRemoved="messageRemoved($event)" :showText="showText" />
      <v-divider inset></v-divider>
    </div>
  </v-list>
</template>
<script>
import Message from './Message'

export default {
  name: 'Messages',
  props: ['messages', 'showText'],
  components: {
    Message
  },
  methods: {
    messageRemoved (msg) {
      const index = this.messages.indexOf(msg)
      if (index > -1) {
        this.messages.splice(index, 1)
      }
    }
  }
}
</script>
