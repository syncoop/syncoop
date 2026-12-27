/** Whether somebody still owns a lot. The date of the end can be in the future. */
export const isCurrentOwner = ({ toDate }, now = new Date()) => !toDate || new Date(toDate) > now;
