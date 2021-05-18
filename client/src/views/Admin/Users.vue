<template>
  <v-row align="center" class="list px-3 mx-auto">
    <v-col cols="12" sm="8">
      <v-text-field v-model="searchUser" :label="$t('user.search')"></v-text-field>
    </v-col>

    <v-col cols="12" sm="4">
      <v-btn small @click="page = 1; retrieveUsers();">
        {{ $t('form.search') }}
      </v-btn>
    </v-col>

    <v-col cols="12" sm="12">
      <v-card class="mx-auto" tile>
        <v-card-title>{{ $t('admin.users') }}</v-card-title>

        <v-data-table :headers="headers" :items="users" :options.sync="options" :server-items-length="totalDocs" :loading="loading">
          <template v-slot:item.fullname="{ item }">
            <label>{{ item.contact.firstname }} {{ item.contact.lastname }}</label>
          </template>
          <template v-slot:item.email="{ item }">
            <label>{{ item.contact.email }}</label>
          </template>
          <template v-slot:item.v-state="{ item }">
            <label>{{ $t('user.state_' + item.state) }}</label>
          </template>
          <template v-slot:item.actions="{ item }">
            <v-btn color="primary" @click="$router.push('/admin/user/' + item._id)" icon>
              <v-icon class="mr-2">mdi-book-open</v-icon>
            </v-btn>
          </template>
          <template v-slot:no-data>
            <label>{{ $t('form.nodata') }}</label>
          </template>
        </v-data-table>

      </v-card>
    </v-col>

    <v-snackbar v-model="showError">{{ latestError }}</v-snackbar>
  </v-row>
</template>
<script>
import UserService from '../../services/UserService'

export default {
  name: 'AdminUsers',
  data: () => ({
    searchUser: '',
    options: {
      page: 1,
      itemsPerPage: 10
    },
    totalDocs: 0,
    showError: false,
    latestError: null,
    loading: false,
    users: [],
    headers: []
  }),
  mounted: function () {
    this.headers = [{
      text: this.$t('user.fullname'),
      value: 'fullname',
      sortable: false
    }, {
      text: this.$t('user.email'),
      value: 'email',
      sortable: false
    }, {
      text: this.$t('user.state'),
      value: 'v-state',
      sortable: false
    }, {
      text: this.$t('form.actions'),
      value: 'actions',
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
        error => {
          this.showError = true
          this.latestError = error
        }
      )
    },
    handlePageChange (value) {
      this.currentPage = value
      this.retrieveUsers()
    },
    handlePageSizeChange (size) {
      this.pageSize = size
      this.currentPage = 1
      this.retrieveUsers()
    }
  }
}
</script>
