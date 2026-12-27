# Changes of an existing database

One file for each change, applied once and in order when the server starts: `0001-short-name.js`, then `0002-...`. `npm run migration -- add short-name` creates the next one.

**Before the first release, this folder stays empty.** The tags of git tell it: a release is a tag such as `v1.0.0` (`v1.0.0-rc.1` is not one). Until then, change the models directly: there is no data to keep.

After a release:

- A change of `db/` which makes the saved data wrong needs a migration: a renamed or removed field, a new required one, another meaning, a new unique index. A new optional field does not.
- A migration which was released never changes, is never removed, and the new ones have a higher number. `npm test` checks it with the tags.
- Do not use the models nor the services: they will change, and the migration must keep doing the same thing. Only use `db.get('collection')`.

```js
export default {
  async up({ db, logger }) {
    await db.get('users').updateAll({ phone: { $exists: true } }, { $rename: { phone: 'mobile' } });
  }
};
```

It runs in a transaction: everything is changed, or nothing. For a very large change (more than about a minute), or one which renames a collection or removes an index, add `large: true`. There is then no transaction, `native` gives the database of the driver, and it has to work when it starts again after it was stopped in the middle.

An empty database gets no migration: it is already in the last format.
