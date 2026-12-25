import ConnectorService from '@/services/ConnectorService'
import sci from './sci'

/** `insurance.until` is the field `until` of the object `insurance`. */
const read = (item, key) => key.split('.').reduce((value, part) => value?.[part], item)
const write = (values) => {
  const result = {}
  for (const [key, value] of Object.entries(values)) {
    const [name, part] = key.split('.')
    if (part) {
      result[name] = { ...result[name], [part]: value }
    } else {
      result[name] = value
    }
  }
  return result
}

/** Shared by the pages of the daily management, the same ones for a condominium and an SCI. They contain `<FormDialog ref="dialog" />`. */
export default {
  mixins: [sci],
  data: () => ({
    places: []
  }),
  computed: {
    placeItems () {
      return this.places.map(({ _id }) => ({ value: _id, label: this.getPlace(_id) }))
    },
    link () {
      return '/condominium/' + this.condoid + '/'
    }
  },
  methods: {
    call (method, path, data, params) {
      return ConnectorService.call(this.condoid, method, path, data, params)
    },
    async loadPlaces () {
      this.places = await this.call('get', '/places')
    },
    getPlace (target) {
      const place = this.places.find(({ _id }) => _id === target)
      return place ? (place.label || this.$t('estate.title') + ' #' + place.num) : ''
    },
    placeField (options = {}) {
      return { key: 'target', label: this.$t(this.condoStore.isSCI ? 'manage.property' : 'manage.estate'), type: 'select', items: this.placeItems, ...options }
    },
    getItems (values, prefix) {
      return values.map(value => ({ value, label: this.$t(prefix + value) }))
    },
    /** Create an object with its form, or change it when it is given. `values` are the first ones of a new object. */
    editForm ({ item, path, fields, values = {}, ...options }) {
      const start = Object.fromEntries(fields.filter(({ type }) => type !== 'title').map(({ key, type }) => {
        const value = read(item || values, key) ?? (type === 'address' ? { country: 'FR' } : undefined)
        return [key, type === 'date' && value ? value.slice(0, 10) : value]
      }))
      this.openForm({
        fields, values: start, ...options,
        save: data => this.call(item ? 'put' : 'post', item ? path + '/' + item._id : path, write(data))
      })
    },
    askAction (title, text, action) {
      this.openForm({ title, text, confirm: true, save: action })
    },
    askDelete (name, path, saved = undefined) {
      this.openForm({ title: this.$t('form.delete.title'), text: this.$t('sci.removal', { name }), confirm: true, save: () => this.call('delete', path), ...(saved && { saved }) })
    }
  }
}
