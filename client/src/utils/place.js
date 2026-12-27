const KEY = 'key:'

/** A key of a building is shown with the name of the building. */
export const getKeyLabel = (t, { label, building }) => building ? t('sci.building.all', { name: label }) : label
/** Properties, then the keys which divide between several of them, in one list. */
export const getPlaceItems = (t, properties, keys) => [...properties.map(({ _id, label }) => ({ value: _id, label })), ...keys.map(key => ({ value: KEY + key._id, label: getKeyLabel(t, key) }))]
export const getPlace = ({ property, key } = {}) => key ? KEY + key : property
export const readPlace = place => place?.startsWith(KEY) ? { key: place.slice(KEY.length) } : { property: place }
