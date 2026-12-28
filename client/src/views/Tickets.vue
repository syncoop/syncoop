<template>
  <section class="w-100">
    <div class="d-flex flex-wrap align-center ga-3 mb-4">
      <h3 class="text-headline-large">{{ t('ops.support') }}</h3>
      <v-spacer />
      <v-btn :disabled="busy" variant="text" @click="reload">{{ t('auditLog.refresh') }}</v-btn>
      <v-btn v-if="!operator" color="primary" :disabled="busy" @click="select(null)">{{ t('ops.create') }}</v-btn>
    </div>
    <v-alert v-if="error" type="error">{{ error }}</v-alert>
    <v-row>
      <v-col cols="12" md="5">
        <v-text-field v-model="search" :label="t('form.search')" clearable density="compact" hide-details />
        <v-checkbox v-model="closed" :label="t('ops.includeClosed')" hide-details />
        <v-list max-height="550">
          <v-list-item v-for="row in filtered" :key="row._id" :active="row._id === ticket?._id" :title="row.subject"
            :subtitle="date(row.updated) + ' · ' + t(row.closed ? 'ops.closed' : 'ops.open')" :disabled="busy" @click="select(row)" />
          <v-list-item v-if="!filtered.length && !busy" :title="t('ops.empty')" />
        </v-list>
      </v-col>
      <v-col cols="12" md="7">
        <v-card v-if="ticket || !operator" :loading="busy">
          <v-card-text>
            <template v-if="ticket">
              <h4 class="text-title-large text-break">{{ ticket.subject }}</h4>
              <p class="mb-3">#{{ ticket._id }} <span v-if="operator"> · {{ t('auditLog.actor') }} {{ ticket.user }}</span></p>
              <v-sheet v-for="(message, index) in ticket.messages" :key="index" class="pa-3 mb-3 rounded" :color="message.operator ? 'surface-variant' : 'surface-light'">
                <strong>{{ t(message.operator ? 'ops.support' : 'ops.customer') }}</strong> · {{ date(message.date) }}
                <div class="text-break" style="white-space: pre-wrap">{{ message.text || t(message.closed ? 'ops.closed' : 'ops.reopened') }}</div>
              </v-sheet>
              <v-btn class="mb-4" variant="outlined" :disabled="busy" @click="send({ closed: !ticket.closed })">{{ t(ticket.closed ? 'ops.reopen' : 'ops.resolve') }}</v-btn>
            </template>
            <form v-if="!ticket?.closed" @submit.prevent="send({ text, subject })">
              <v-text-field v-if="!ticket" v-model="subject" required maxlength="140" :label="t('ops.subject')" />
              <v-textarea v-model="text" required maxlength="4000" counter :label="t('ops.message')" :hint="t('ops.private')" persistent-hint />
              <v-btn type="submit" class="mt-4" color="primary" :loading="busy" :disabled="!text.trim() || (!ticket && !subject.trim())">{{ t('ops.send') }}</v-btn>
            </form>
          </v-card-text>
        </v-card>
        <p v-else>{{ t('ops.select') }}</p>
      </v-col>
    </v-row>
  </section>
</template>
<script setup>
import { computed, onMounted, ref } from 'vue'
import { useOperations, date } from '@/services/operations'

const props = defineProps({ operator: Boolean })
const { t, request, run, error, busy } = useOperations(props.operator ? '/operations/tickets' : '/support/tickets')
const list = ref([])
const ticket = ref(null)
const search = ref('')
const closed = ref(false)
const subject = ref('')
const text = ref('')
const filtered = computed(() => list.value.filter(row => (closed.value || !row.closed) &&
  [row.subject, row._id, row.user].join(' ').toLowerCase().includes(search.value?.toLowerCase() || '')))
function reload () {
  run(async () => {
    list.value = await request('')
    if (ticket.value) ticket.value = await request('/' + ticket.value._id)
  })
}
onMounted(reload)
function select (row) {
  run(async () => {
    ticket.value = row ? await request('/' + row._id) : null
    subject.value = text.value = ''
  })
}
function send (body) {
  run(async () => {
    ticket.value = await request(ticket.value ? '/' + ticket.value._id : '', 'post', body)
    subject.value = text.value = ''
    list.value = await request('')
  })
}
</script>
