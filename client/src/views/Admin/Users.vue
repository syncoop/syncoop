<template>
  <v-row align="center" class="list px-3 mx-auto">
    <v-col cols="12" sm="8">
      <v-text-field v-model="searchUser" :label="$t('user.search')"></v-text-field>
    </v-col>

    <v-col cols="12" sm="4">
      <v-btn size="small" @click="options.page = 1; retrieveUsers()">
        {{ $t('form.search') }}
      </v-btn>
    </v-col>

    <v-col cols="12" sm="12">
      <v-card class="mx-auto" rounded="0">
        <v-card-title>{{ $t('admin.users') }}</v-card-title>

        <v-data-table-server :headers="headers" :items="users" v-model:page="options.page" v-model:items-per-page="options.itemsPerPage" :items-length="totalDocs" :loading="loading">
          <template v-slot:item.fullname="{ item }">
            <label>{{ item.contact.firstname }} {{ item.contact.lastname }}</label>
          </template>
          <template v-slot:item.email="{ item }">
            <label>{{ item.contact.email }}</label>
          </template>
          <template v-slot:item.v-state="{ item }">
            <label>{{ $t('user.state_' + item.state) }}</label>
          </template>
          <template v-slot:item.lastSignIn="{ item }">
            <time v-if="item.lastSignIn" :datetime="item.lastSignIn" class="text-no-wrap">{{ new Date(item.lastSignIn).toLocaleString($i18n.locale, { dateStyle: 'medium', timeStyle: 'short' }) }}</time>
            <span v-else>—</span>
          </template>
          <template v-slot:item.actions="{ item }">
            <v-btn color="primary" @click="$router.push('/admin/user/' + item._id)" icon variant="text">
              <v-icon class="mr-2">mdi-book-open</v-icon>
            </v-btn>
          </template>
          <template v-slot:no-data>
            <label>{{ $t('form.nodata') }}</label>
          </template>
        </v-data-table-server>

      </v-card>
    </v-col>
  </v-row>
</template>
<script>
import UserService from '../../services/UserService'
import UIService from '@/services/UIService'

export default {
  name: 'AdminUsers',
  data: () => ({
    searchUser: '',
    options: {
      page: 1,
      itemsPerPage: 10
    },
    totalDocs: 0,
    loading: false,
    users: [],
    headers: []
  }),
  mounted: function () {
    this.headers = [{
      title: this.$t('user.fullname'),
      key: 'fullname',
      sortable: false
    }, {
      title: this.$t('user.email'),
      key: 'email',
      sortable: false
    }, {
      title: this.$t('user.state'),
      key: 'v-state',
      sortable: false
    }, {
      title: this.$t('user.lastSignIn'),
      key: 'lastSignIn',
      sortable: false
    }, {
      title: this.$t('form.actions'),
      key: 'actions',
      sortable: false
    }]
    this.retrieveUsers()
  },
  watch: {
    'options.page': function () {
      this.retrieveUsers()
    },
    'options.itemsPerPage': function () {
      this.retrieveUsers()
    }
  },
  methods: {
    retrieveUsers () {
      UserService.getUsers(this.options.page, this.options.itemsPerPage, this.searchUser).then(
        (users) => {
          this.totalDocs = users.totalDocs
          this.users = users.docs
        },
        UIService.showRestError
      )
    }
  }
}
</script>
