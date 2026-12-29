<template>
  <v-card>
    <v-card-title>{{ $t('hoa.managers.title') }}</v-card-title>
    <v-card-text>
      <p>{{ $t('hoa.managers.description') }}</p>
      <v-list lines="two">
        <v-list-item v-for="manager in managers" :key="manager._id"
          :title="manager.contact.firstname + ' ' + manager.contact.lastname" :subtitle="manager.contact.email">
          <template v-slot:prepend>
            <v-icon color="primary">{{ manager.owner ? 'mdi-account-star' : 'mdi-account' }}</v-icon>
          </template>
          <template v-slot:append>
            <v-chip v-if="manager.owner" size="small">{{ $t('hoa.managers.owner') }}</v-chip>
            <v-select v-else-if="isOwner" :model-value="getRole(manager)" :items="roles" item-title="label" item-value="value" :aria-label="$t('hoa.managers.role')" density="compact" hide-details width="270"
              :disabled="sending" @update:model-value="setRole(manager, $event)"></v-select>
            <v-chip v-else size="small">{{ $t('hoa.managers.role_' + getRole(manager)) }}</v-chip>
            <v-btn v-if="isOwner && !manager.owner" @click="askRemoval(manager)" :disabled="sending" :title="$t('form.remove')" icon variant="text">
              <v-icon>mdi-delete</v-icon>
            </v-btn>
          </template>
        </v-list-item>
      </v-list>

      <v-form v-if="isOwner" ref="form" @submit.prevent="$validated($event, add)">
        <v-text-field v-model="email" :disabled="sending" :label="$t('user.email')" :hint="$t('hoa.managers.hint')" persistent-hint
          :rules="$rules('required|email', $t('user.email'))" validate-on="submit" required></v-text-field>
        <v-select v-model="role" class="mt-3" :items="roles" item-title="label" item-value="value" :label="$t('hoa.managers.role')" :disabled="sending"></v-select>
        <v-checkbox v-if="organisation?.profile === 'professional'" v-model="restricted" :label="$t('office.restricted')" />
        <v-btn class="mt-3" type="submit" :disabled="sending" color="primary" variant="text">{{ $t('form.add') }}</v-btn>
      </v-form>
    </v-card-text>

    <v-dialog v-model="removaldiag" max-width="600">
      <v-card>
        <v-card-title>{{ $t('form.delete.title') }}</v-card-title>
        <v-card-text>
          {{ $t('hoa.managers.removal', { name: removed?.contact.firstname + ' ' + removed?.contact.lastname }) }}
        </v-card-text>
        <v-card-actions>
          <v-spacer></v-spacer>
          <v-btn variant="text" @click="removaldiag = false">{{ $t('form.no') }}</v-btn>
          <v-btn color="red" variant="text" @click="remove">{{ $t('form.yes') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </v-card>
</template>
<script>
import { mapStores } from 'pinia'
import { useAuthStore } from '@/store/auth'
import HOAService from '@/services/HOAService'
import UIService from '@/services/UIService'

export default {
  name: 'HOAManagers',
  inject: { organisation: { default: null } },
  props: ['hoaid'],
  data: () => ({
    restricted: true,
    managers: [],
    email: null,
    role: 'manager',
    removed: null,
    removaldiag: false,
    sending: false
  }),
  computed: {
    ...mapStores(useAuthStore),
    roles () {
      return ['manager', 'accountant'].map(value => ({ value, label: this.$t('hoa.managers.role_' + value) }))
    },
    isOwner () {
      return this.managers.some(manager => manager.owner && manager._id === this.authStore.user?._id)
    }
  },
  mounted: function () {
    HOAService.getManagers(this.hoaid).then(
      (managers) => {
        this.managers = managers
      },
      error => UIService.showRestError(error, this.$t('error.dataloading'))
    )
  },
  methods: {
    async change (request) {
      this.sending = true
      try {
        this.managers = await request
        return true
      } catch (error) {
        UIService.showRestError(error, this.$t('error.form.update'))
        return false
      } finally {
        this.sending = false
      }
    },
    async add () {
      if (await this.change(HOAService.addManager(this.hoaid, this.email, this.role, this.restricted))) {
        this.$refs.form.reset()
        this.$nextTick(() => {
          this.role = 'manager'
        })
      }
    },
    getRole ({ accountant }) {
      return accountant ? 'accountant' : 'manager'
    },
    async setRole (manager, role) {
      if (!await this.change(HOAService.setManagerRole(this.hoaid, manager._id, role))) {
        // The choice goes back to what is saved
        this.managers = this.managers.map(item => ({ ...item }))
      }
    },
    askRemoval (manager) {
      this.removed = manager
      this.removaldiag = true
    },
    remove () {
      this.removaldiag = false
      return this.change(HOAService.removeManager(this.hoaid, this.removed._id))
    }
  }
}
</script>
