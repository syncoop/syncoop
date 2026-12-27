/** Whether somebody still owns a lot. The date of the end can be in the future. */
export const isCurrentOwner = ({ toDate }, now = new Date()) => !toDate || new Date(toDate) > now;

/** Everybody behind an owner of a lot. In joint ownership, the owner is the common representative, before the other ones. */
export const getPeople = (owner) => (owner ? [owner, ...(owner.joint || [])] : []);
