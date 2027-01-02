<template>
  <div class="w-100">
    <h3 class="text-headline-large mb-5">{{ $t('module.title') }}</h3>
    <p class="mb-2">{{ $t('module.help') }}</p>
    <p class="mb-6">{{ $t('module.off_help') }} {{ $t('module.private_help') }}</p>
    <v-card v-for="kind in kinds" :key="kind" class="mb-6">
      <v-card-title class="text-wrap">{{ $t('module.kinds.' + kind) }}</v-card-title>
      <v-card-subtitle v-if="modules.filter(item => item.kind === kind && item.active && item.single).length > 1" class="text-wrap">{{ $t('module.single') }}</v-card-subtitle>
      <v-list>
        <v-list-item v-for="module in modules.filter(item => item.categories.includes(kind))" :key="module.id" class="module-entry py-4">
          <v-list-item-title class="text-wrap font-weight-medium">{{ module.name }}
            <v-chip size="small" class="ml-2" :color="module.active ? 'success' : (module.on ? 'warning' : undefined)">{{ $t('module.states.' + module.state) }}</v-chip>
            <v-chip v-if="module.private" size="small" class="ml-2" variant="outlined">{{ $t('module.private') }}</v-chip>
          </v-list-item-title>
          <p v-if="module.description" class="text-body-medium mt-1">{{ getText(module.description, $i18n.locale) }}</p>
          <dl v-if="module.domains.length" class="module-data text-body-small mt-3">
            <dt>{{ $t('module.sentData') }}</dt>
            <dd>{{ getData(module) }}</dd>
            <dt>{{ $t('module.recipient') }}</dt>
            <dd><span v-if="module.company">{{ module.company }} · </span>{{ module.domains.join(', ') }}</dd>
          </dl>
          <p v-if="module.account" class="d-flex align-start ga-2 mt-2 text-body-small text-medium-emphasis">
            <v-icon size="16" icon="mdi-information-outline" aria-hidden="true" />
            {{ $t('module.account') }}
          </p>
          <p v-if="module.broken" class="text-body-medium text-error">{{ $t('module.broken') }}</p>
          <p v-if="module.used" class="text-body-medium">{{ $t('module.used', { date: $datetime(module.used) }) }}</p>
          <p v-if="module.problem" class="text-body-medium text-error">{{ $t('module.problem', { date: $datetime(module.problem.date), reason: getProblem(module.problem.code) }) }}</p>
          <template v-slot:append>
            <v-btn v-if="module.configurable" variant="text" :disabled="sending" @click="configure(module)">{{ $t('module.configure') }}</v-btn>
            <v-btn v-if="module.saved" variant="text" :disabled="sending" @click="reset(module)">{{ $t('module.reset') }}</v-btn>
            <v-switch v-if="module.allowed && !module.fixed" :model-value="module.on" color="primary" hide-details :disabled="sending" :aria-label="module.name" @update:model-value="change(module, $event)"></v-switch>
          </template>
        </v-list-item>
      </v-list>
      <v-card-actions v-if="kind === 'picture' && modules.some(item => item.kind === kind && item.active)">
        <v-btn color="primary" variant="text" prepend-icon="mdi-magnify" :disabled="sending || searching" @click="searchPictures">{{ $t('module.pictures_search') }}</v-btn>
        <span class="text-body-medium">{{ $t(searching ? 'module.pictures_started' : 'module.pictures_help') }}</span>
      </v-card-actions>
    </v-card>
    <Applications all :key="String(modules.find(item => item.kind === 'assistant')?.active)" class="mb-6" />
    <ProofDialog ref="proof" />
  </div>
</template>

<script>
import Applications from '@/components/Applications.vue'
import ProofDialog from '@/components/ProofDialog.vue'
import ConnectorService from '@/services/ConnectorService'
import UIService from '@/services/UIService'
import UserService from '@/services/UserService'
import { getText } from '@/utils/module'

/** Connections with the outside services: who receives what, their settings, and a switch. */
export default {
  name: 'AdminModules',
  components: {
    Applications,
    ProofDialog
  },
  data: () => ({
    modules: [],
    sending: false,
    searching: false
  }),
  computed: {
    kinds () {
      return [...new Set(this.modules.flatMap(({ categories }) => categories))]
    }
  },
  mounted: async function () {
    try {
      this.modules = await ConnectorService.callModules('get')
    } catch (error) {
      UIService.showRestError(error)
    }
  },
  methods: {
    getText,
    getLabel (module, { key, label }) {
      return module.private && label ? getText(label, this.$i18n.locale) : this.$t(this.$te('module.settings.' + module.id + '.' + key) ? 'module.settings.' + module.id + '.' + key : (this.$te('module.settings.' + key) ? 'module.settings.' + key : key))
    },
    getHint ({ help, secret, filled, boundTo }) {
      return [getText(help, this.$i18n.locale), secret && filled && this.$t(boundTo ? 'module.keep_bound' : 'module.keep')].filter(Boolean).join(' ') || undefined
    },
    /** The proof of who it is has its own fields: these ones have a prefix. */
    async configure (module) {
      await this.ask({
        title: module.name, text: this.$te('module.setup.' + module.id) ? this.$t('module.setup.' + module.id, { redirect: module.redirect }) : undefined,
        values: Object.fromEntries(module.settings.filter(({ secret }) => !secret).map(({ key, value }) => ['set_' + key, value])),
        fields: module.settings.map(setting => ({
          key: 'set_' + setting.key, label: this.getLabel(module, setting), type: setting.type === 'url' ? 'text' : (setting.secret && setting.type === 'text' ? 'password' : setting.type), step: 1,
          required: !setting.optional && !(setting.secret && setting.filled), hint: this.getHint(setting)
        })),
        save: (proof, values) => ConnectorService.callModules('put', '/' + module.id + '/settings', { proof, values: Object.fromEntries(Object.entries(values).map(([key, value]) => [key.slice(4), value ?? undefined])) })
      }, module)
    },
    reset (module) {
      return this.ask({ title: module.name, text: this.$t('module.reset_help'), save: proof => ConnectorService.callModules('post', '/' + module.id + '/settings/reset', { proof }) })
    },
    async ask (options, module = undefined) {
      try {
        const security = await UserService.call('get', 'security')
        this.$refs.proof.open({
          ...options, security,
          saved: async list => {
            this.modules = list
            // Who fills in the settings wants to use it
            if (module && !module.fixed && !list.find(({ id }) => id === module.id).on) {
              await this.change(module, true)
            }
          }
        })
      } catch (error) {
        UIService.showRestError(error)
      }
    },
    getData ({ data }) {
      return data.length > 0 ? data.map(key => this.$t('module.data.' + key)).join(', ') : this.$t('module.nothing')
    },
    getProblem (code) {
      return code.startsWith('http_') ? this.$t('module.problems.http', { status: code.slice(5) }) : this.$t('module.problems.' + (this.$te('module.problems.' + code) ? code : 'other'))
    },
    async searchPictures () {
      this.searching = true
      try {
        await ConnectorService.callModules('post', '/pictures/search')
      } catch (error) {
        this.searching = false
        UIService.showRestError(error)
      }
    },
    async change (module, active) {
      const { id, configurable } = module
      if (active && configurable && module.settings.some(({ key, optional, secret, filled, value }) => !optional && (secret ? !filled : (value ?? '') === ''))) {
        // The switch goes back until the settings are there
        this.modules = this.modules.map(item => ({ ...item }))
        return this.configure(module)
      }
      this.sending = true
      try {
        this.modules = await ConnectorService.callModules('put', '/' + id, { active })
      } catch (error) {
        UIService.showRestError(error)
        // The switch goes back to what is saved
        this.modules = this.modules.map(module => ({ ...module }))
      } finally {
        this.sending = false
      }
    }
  }
}
</script>

<style scoped>
.module-entry + .module-entry {
  border-top: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}
.module-data {
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  gap: 4px 16px;
  padding-inline-start: 12px;
  border-inline-start: 2px solid rgba(var(--v-theme-primary), .4);
  overflow-wrap: anywhere;
}
.module-data dt {
  font-weight: 600;
}
.module-data dd {
  margin: 0;
}
@media (max-width: 760px) {
  .module-entry {
    display: block;
    overflow-wrap: anywhere;
  }
  .module-entry :deep(.v-list-item__append) {
    flex-wrap: wrap;
    justify-content: flex-end;
    margin-top: 8px;
  }
  .module-entry :deep(.v-btn) {
    max-width: 100%;
    height: auto;
    min-height: 36px;
    white-space: normal;
  }
  .module-entry :deep(.v-switch) {
    flex: 0 0 auto;
  }
}
</style>
