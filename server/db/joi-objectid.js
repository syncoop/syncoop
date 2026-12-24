import { ObjectId } from 'mongodb';

export default (joi) => ({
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
        if (value instanceof ObjectId || (typeof value === 'string' && /^[0-9a-f]{24}$/i.test(value))) {
          return value;
        }
        return helpers.error('objectId.invalid');
      }
    }
  }
});
