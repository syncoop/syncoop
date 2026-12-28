/** Rules of the hidden game of the home page, without any display: the wall and the house against the taxes, the charges and the troubles. */
export const HEIGHT = 700
export const COLUMNS = 14
export const ROWS = 3
export const BRICK_HEIGHT = 20
export const WALL_TOP = HEIGHT - 170
export const HOUSE = { width: 60, height: 54, y: HEIGHT - 34 }

const LIVES = 3
const SHOT_SPEED = 620
const BONUS_CHANCE = 0.12
const FRIEND_CHANCE = 0.1
const PENALTY = 500 // For a friend who is hit
const TRIPLE_TIME = 8
const BREAK_TIME = 2.2 // Between two years

// `strength`: number of shots. `value`: euros saved
const KINDS = {
  tax: { strength: 1, speed: 62, value: 150 },
  charge: { strength: 1, speed: 46, value: 80 },
  trouble: { strength: 2, speed: 38, value: 200 },
  friend: { strength: 1, speed: 55, value: 100 }, // Not to be hit: worth something once home
  boss: { strength: 14, speed: 20, value: 2500 }
}

export const INVADERS = {
  tax: ['property_tax', 'cfe', 'csg', 'vat', 'form', 'stamp', 'waste', 'vacancy', 'surcharge'],
  charge: ['call', 'fees', 'copy', 'postage', 'elevator', 'cleaning', 'water', 'insurance', 'bulbs', 'hedge', 'badge', 'meters'],
  trouble: ['leak', 'boiler', 'intercom', 'gate', 'item27', 'pigeons', 'rats', 'late', 'fire', 'cellar', 'drill', 'wasps', 'outage', 'bins', 'keys'],
  friend: ['housing_aid', 'tenant', 'bank', 'caretaker', 'neighbour', 'plumber', 'treasurer'],
  boss: ['roof', 'facade', 'audit', 'standards', 'pipes', 'asbestos', 'foundation']
}
export const BONUSES = ['subsidy', 'volunteer', 'unanimity']

const pick = (list) => list[Math.floor(Math.random() * list.length)]
const clamp = (value, min, max) => Math.min(Math.max(value, min), max)

export class WallGame {
  /** `getWidth(kind, key)` is the width of the name of an invader or of a bonus. */
  constructor (width, getWidth) {
    this.getWidth = getWidth
    this.width = width
    this.x = width / 2
    this.direction = 0 // Of the keyboard
    this.firing = false
    this.score = 0
    this.lives = LIVES
    this.year = 0
    this.over = false
    this.wall = Array.from({ length: ROWS }, () => Array(COLUMNS).fill(true))
    this.invaders = []
    this.shots = []
    this.bonuses = []
    this.particles = []
    this.texts = []
    this.reload = 0
    this.triple = 0
    this.time = 0
    this.startYear()
  }

  startYear () {
    this.year++
    this.queue = Array.from({ length: 5 + this.year * 3 }, () => Math.random() < FRIEND_CHANCE ? 'friend' : pick(['tax', 'tax', 'charge', 'charge', 'charge', ...(this.year > 1 ? ['trouble', 'trouble'] : [])]))
    if (this.year % 3 === 0) {
      this.queue.push('boss')
    }
    this.wait = BREAK_TIME
    this.pause = BREAK_TIME // Its name is shown
  }

  resize (width) {
    const ratio = width / this.width
    this.width = width
    for (const item of [this, ...this.invaders, ...this.shots, ...this.bonuses]) {
      item.x *= ratio
    }
  }

  moveTo (x) {
    this.x = clamp(x, HOUSE.width / 2, this.width - HOUSE.width / 2)
  }

  addInvader (kind) {
    const key = pick(INVADERS[kind])
    const { strength, speed, value } = KINDS[kind]
    const width = this.getWidth(kind, key)
    const margin = width / 2 + 10
    this.invaders.push({
      kind, key, width, height: kind === 'boss' ? 56 : 30, x: margin + Math.random() * Math.max(0, this.width - 2 * margin), y: -30,
      speed: speed * (1 + this.year * 0.16), strength, max: strength, value, phase: Math.random() * 6, swing: 20 + Math.random() * 40
    })
  }

  explode (x, y, color, count = 12) {
    for (let i = 0; i < count; i++) {
      this.particles.push({ x, y, color, vx: (Math.random() - 0.5) * 320, vy: (Math.random() - 0.7) * 280, life: 0.7 })
    }
  }

  repair (count) {
    for (let row = ROWS - 1; row >= 0; row--) {
      for (let column = 0; column < COLUMNS && count > 0; column++) {
        if (!this.wall[row][column]) {
          this.wall[row][column] = true
          count--
        }
      }
    }
  }

  fire () {
    this.reload = 0.28
    for (const vx of this.triple > 0 ? [-130, 0, 130] : [0]) {
      this.shots.push({ x: this.x, y: HOUSE.y - HOUSE.height, vx, angle: 0 })
    }
  }

  /** The highest bricks under an invader stop it. */
  hitWall (invader) {
    const size = this.width / COLUMNS
    const first = clamp(Math.floor((invader.x - invader.width / 2) / size), 0, COLUMNS - 1)
    const last = clamp(Math.floor((invader.x + invader.width / 2 - 1) / size), 0, COLUMNS - 1)
    const row = this.wall.findIndex((bricks) => bricks.slice(first, last + 1).some(Boolean))
    if (row < 0 || invader.y + invader.height / 2 < WALL_TOP + row * BRICK_HEIGHT) {
      return
    }
    for (let column = first; column <= last; column++) {
      if (this.wall[row][column]) {
        this.wall[row][column] = false
        this.explode((column + 0.5) * size, WALL_TOP + (row + 0.5) * BRICK_HEIGHT, 'brick', 8)
      }
    }
    invader.strength -= invader.kind === 'boss' ? 2 : invader.strength
    invader.y -= 50
  }

  gain (value, { x, y }) {
    this.score = Math.max(0, this.score + value)
    this.texts.push({ x, y: Math.min(y, HEIGHT - 60), value, life: 1.1 })
  }

  hitInvader (invader) {
    invader.strength--
    invader.flash = 0.08
    if (invader.strength > 0) {
      return
    }
    const isFriend = invader.kind === 'friend'
    this.gain(isFriend ? -PENALTY : invader.value, invader)
    this.explode(invader.x, invader.y, invader.kind, invader.kind === 'boss' ? 60 : 14)
    if (invader.kind === 'boss' || (!isFriend && Math.random() < BONUS_CHANCE)) {
      const key = pick(BONUSES)
      this.bonuses.push({ key, x: invader.x, y: invader.y, width: this.getWidth('bonus', key) })
    }
  }

  take ({ key }) {
    if (key === 'unanimity') {
      this.triple = TRIPLE_TIME
    } else {
      this.repair(key === 'subsidy' ? 8 : 4)
    }
  }

  update (delta) {
    if (this.over) {
      return
    }
    this.time += delta
    this.pause -= delta
    this.reload -= delta
    this.triple -= delta
    this.moveTo(this.x + this.direction * 520 * delta)
    if (this.firing && this.reload <= 0) {
      this.fire()
    }

    this.wait -= delta
    if (this.wait <= 0 && this.queue.length > 0) {
      this.addInvader(this.queue.shift())
      this.wait = Math.max(0.2, 1.5 - this.year * 0.15)
    }

    for (const shot of this.shots) {
      shot.x += shot.vx * delta
      shot.y -= SHOT_SPEED * delta
      shot.angle += 9 * delta
      const target = this.invaders.find((invader) => invader.strength > 0 && Math.abs(invader.x - shot.x) < invader.width / 2 + 6 && Math.abs(invader.y - shot.y) < invader.height / 2 + 6)
      if (target) {
        shot.done = true
        this.hitInvader(target)
      }
    }
    for (const invader of this.invaders.filter(({ strength }) => strength > 0)) {
      const margin = Math.min(invader.width / 2, this.width / 2)
      invader.flash -= delta
      invader.y += invader.speed * delta
      invader.x = clamp(invader.x + Math.sin(this.time * 1.5 + invader.phase) * invader.swing * delta, margin, this.width - margin)
      if (invader.kind !== 'friend') {
        this.hitWall(invader)
      }
      if (invader.y > HEIGHT - 20) {
        invader.strength = 0
        if (invader.kind === 'friend') {
          this.gain(invader.value, invader)
        } else {
          this.lives--
          this.explode(invader.x, HEIGHT - 20, 'brick', 30)
        }
      }
    }
    for (const bonus of this.bonuses) {
      bonus.y += 110 * delta
      if (Math.abs(bonus.y - HOUSE.y + HOUSE.height / 2) < HOUSE.height / 2 + 12 && Math.abs(bonus.x - this.x) < (bonus.width + HOUSE.width) / 2) {
        bonus.done = true
        this.take(bonus)
      }
    }
    for (const particle of this.particles) {
      particle.x += particle.vx * delta
      particle.y += particle.vy * delta
      particle.vy += 500 * delta
      particle.life -= delta
    }
    for (const text of this.texts) {
      text.y -= 40 * delta
      text.life -= delta
    }

    this.shots = this.shots.filter(({ y, done }) => y > -20 && !done)
    this.invaders = this.invaders.filter(({ strength }) => strength > 0)
    this.bonuses = this.bonuses.filter(({ y, done }) => y < HEIGHT + 20 && !done)
    this.particles = this.particles.filter(({ life }) => life > 0)
    this.texts = this.texts.filter(({ life }) => life > 0)
    this.over = this.lives <= 0
    if (!this.over && this.queue.length === 0 && this.invaders.length === 0) {
      this.repair(3)
      this.startYear()
    }
  }
}
