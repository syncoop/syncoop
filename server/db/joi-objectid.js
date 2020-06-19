const Assert = require('@hapi/hoek/lib/assert');
const monk = require('monk');

module.exports = (joi) => ({
  type: 'objectId',
  messages: {
    'objectId.invalid': 'needs to be a valid ObjectId'
  },
  rules: {
    mongoid: {
      method() {
        return this.$_addRule('mongoid');
      },
      validate(value, helpers) {
        try {
          monk.id(value);
        } catch {
          if ((typeof value).toString() !== 'ObjectID') {
            return helpers.error('objectId.invalid');
          }
        }
      }
    }
  }
});
