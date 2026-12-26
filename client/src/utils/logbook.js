import CondominiumService from '@/services/CondominiumService'
import { getToday } from './sci'

/** Lines of the maintenance log, for its page and the one of the works plan. Used with the mixin `management`. */
export default {
  methods: {
    async editEntry (item, types, values) {
      try {
        const [{ suppliers }, documents] = await Promise.all([this.call('get', '/suppliers'), CondominiumService.getDocuments(this.condoid)])
        const field = (key, options = {}) => ({ key, label: this.$t('logbook.' + key), ...options })
        this.editForm({
          title: this.$t(item ? 'form.edit' : 'logbook.add'), item, path: '/logbook', values,
          fields: [
            field('type', { type: 'select', items: this.getItems(types, 'logbook.sections.'), required: true }), { key: 'title', label: this.$t('manage.label'), required: true, hint: this.$t('logbook.title_help') },
            field('date', { type: 'date', required: true }), field('until', { type: 'date', hint: this.$t('logbook.until_help') }), this.placeField(), { key: 'supplier', label: this.$t('supplier.one'), type: 'select', items: suppliers.map(({ _id, name }) => ({ value: _id, label: name })) },
            field('company'), field('cost', { type: 'money' }), field('reference'), { key: 'document', label: this.$t('contract.document'), type: 'select', items: documents.filter(({ uploaded }) => uploaded).map(({ _id, name }) => ({ value: _id, label: name })) },
            { key: 'note', label: this.$t('supplier.note'), type: 'textarea' }
          ]
        })
      } catch (error) {
        this.showError(error)
      }
    },
    complete (item) {
      this.openForm({
        title: this.$t('logbook.complete'), fields: [{ key: 'date', label: this.$t('sci.date'), type: 'date', required: true }, { key: 'cost', label: this.$t('logbook.cost'), type: 'money' }],
        values: { date: getToday(), cost: item.cost }, save: values => this.call('put', '/logbook/' + item._id + '/complete', values)
      })
    },
    async openDocument (path) {
      const created = await this.run(() => this.call('post', path))
      if (created) {
        this.$router.push(this.link + 'document/' + created.document)
      }
    }
  }
}
