/** Dark enough for a white text. The server knows the same names. */
export const LOOK_COLOURS = {
  blue: 'blue-darken-3', teal: 'teal-darken-3', green: 'green-darken-3', orange: 'orange-darken-4', red: 'red-darken-3', pink: 'pink-darken-3', purple: 'purple-darken-2', brown: 'brown-darken-1', grey: 'blue-grey-darken-2'
}
export const LOOK_ICONS = ['mdi-account-group', 'mdi-home-city', 'mdi-domain', 'mdi-home', 'mdi-sofa', 'mdi-key-variant', 'mdi-briefcase', 'mdi-beach', 'mdi-image-filter-hdr', 'mdi-tree', 'mdi-star', 'mdi-heart']

/** Of the first two words, without the small ones. */
export function getInitials (name) {
  const words = String(name || '').split(/[^\p{L}\p{N}]+/u).filter(Boolean)
  const long = words.filter(word => word.length > 2)
  return (long.length > 1 ? long : words).slice(0, 2).map(word => word[0].toUpperCase()).join('') || '?'
}
