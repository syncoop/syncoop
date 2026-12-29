/** Whether somebody still owns a lot. The date of the end can be in the future. */
export const isCurrentOwner = ({ toDate }, now = new Date()) => !toDate || new Date(toDate) > now;

/** Everybody behind an owner of a lot. In joint ownership, the owner is the common representative, before the other ones. */
export const getPeople = (owner) => (owner ? [owner, ...(owner.joint || [])] : []);

export const currentOwner = (estate, date = new Date()) =>
  estate.owners?.findLast(item => (!item.fromDate || new Date(item.fromDate) <= date) && isCurrentOwner(item, date));

/** A joint holding belongs to its full set of people, regardless of their order. */
export function holdingKey(estate, date = new Date()) {
  return ownerKey(currentOwner(estate, date));
}

export function ownerKey(owner) {
  return getPeople(owner).map(({ user, guest }) => user ? 'user:' + user : 'guest:' + guest).sort().join('|');
}
