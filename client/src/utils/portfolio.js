/** Group only explicit memberships within one structure. Keep the original order and links. */
export function groupProperties (items, buildings, makeCard) {
  const groups = new Map(buildings.map(building => [building._id, { building, members: [] }]))
  for (const item of items) groups.get(item.building)?.members.push(item)
  return items.flatMap(item => {
    const group = groups.get(item.building)
    if (!group || group.members.length < 2) return [item]
    if (group.members[0] !== item) return []
    return [{ ...makeCard(group.building), members: group.members }]
  })
}
