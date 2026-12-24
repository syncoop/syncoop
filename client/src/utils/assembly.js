/** The other items are only discussed, withdrawn, or already ended by a second vote. */
export function isVotable (item) {
  return item.majority !== 'none' && item.state === 'opened' && !item.ended
}

/** A confirmed vote cannot change anymore. */
export function isConfirmed (participant, item) {
  return !!participant.confirmed?.includes(item._id)
}

/** The law ignores a vote for a resolution amended during the assembly, when it was given by correspondence. */
export function isIgnored (participant, item) {
  return !!item.amended && !!participant.correspondence && participant.votes?.[item._id] === 'voted'
}

export function getName (person) {
  return person?.contact ? person.contact.firstname + ' ' + person.contact.lastname : ''
}

/** Numbers of the agenda items according to their levels: 1, 1.1, 1.2, 2... A second vote has the number of its item. */
export function getSections (agenda) {
  const counters = []
  return (agenda || []).map(({ level, secondof }) => {
    if (secondof) {
      return counters.join('.')
    }
    counters.length = level + 1
    for (let i = 0; i <= level; ++i) {
      counters[i] = counters[i] || 0
    }
    counters[level]++
    return counters.join('.')
  })
}
