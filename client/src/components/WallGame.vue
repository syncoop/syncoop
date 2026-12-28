<template>
  <div class="wall-game">
    <div class="bar">
      <span>{{ $t('game.saved', { amount: formatEuros(score) }) }}</span>
      <span :title="$t('game.lives')"><v-icon v-for="life in 3" :key="life" size="20" :icon="life <= lives ? 'mdi-home' : 'mdi-home-outline'"></v-icon></span>
      <v-spacer></v-spacer>
      <span v-if="best > 0">{{ $t('game.best', { amount: formatEuros(best) }) }}</span>
      <v-btn size="small" prepend-icon="mdi-fast-forward" :variant="fast ? 'flat' : 'outlined'" :aria-pressed="fast" :title="$t('game.fast_forward')" :aria-label="$t('game.fast_forward')" @click="fast = !fast">×2</v-btn>
      <v-btn icon="mdi-close" variant="text" size="small" :title="$t('form.close')" @click="$emit('close')"></v-btn>
    </div>
    <div ref="area" class="area">
      <canvas ref="canvas" @pointermove="aim" @pointerdown="aim($event, true)" @pointerup="release" @pointercancel="release" @pointerleave="release"></canvas>
      <div v-if="state !== 'playing'" class="panel">
        <h2 class="text-headline-medium mb-4">{{ $t('game.' + state + '.title') }}</h2>
        <p class="mb-4">{{ $t('game.' + state + '.text', { amount: formatEuros(score), years: Math.max(0, year - 1) }) }}</p>
        <p v-if="state === 'start'" class="mb-4">{{ $t('game.keys') }}</p>
        <v-btn color="primary" size="large" autofocus @click="play">{{ $t('game.' + state + '.button') }}</v-btn>
      </div>
    </div>
  </div>
</template>

<script>
import { BRICK_HEIGHT, COLUMNS, HEIGHT, HOUSE, WALL_TOP, WallGame } from '@/utils/wallgame'

const BEST = 'wallgame.best'
const FONT = 'Roboto, sans-serif'
const COLORS = { brick: '#448aff', tax: '#e53935', charge: '#ef6c00', trouble: '#8e24aa', boss: '#b71c1c', friend: '#00838f', bonus: '#2e7d32' }

function readBest () {
  try {
    return Number(localStorage.getItem(BEST)) || 0
  } catch {
    return 0
  }
}

/** Hidden behind the wall of the home page. The rules are in `utils/wallgame.js`. */
export default {
  name: 'WallGame',
  emits: ['close'],
  data: () => ({
    state: 'start', // Then `playing`, `paused` or `over`
    fast: false,
    score: 0,
    lives: 3,
    year: 1,
    best: readBest()
  }),
  mounted: function () {
    // Not reactive: they change at each image
    this.context = this.$refs.canvas.getContext('2d')
    this.keys = new Set()
    this.observer = new ResizeObserver(() => this.resize())
    this.observer.observe(this.$refs.area)
    window.addEventListener('keydown', this.press)
    window.addEventListener('keyup', this.lift)
    window.addEventListener('blur', this.pause)
    this.resize()
  },
  beforeUnmount: function () {
    this.observer.disconnect()
    cancelAnimationFrame(this.frame)
    window.removeEventListener('keydown', this.press)
    window.removeEventListener('keyup', this.lift)
    window.removeEventListener('blur', this.pause)
    this.saveBest()
  },
  methods: {
    formatEuros (value) {
      return value.toLocaleString(this.$i18n.locale) + ' €'
    },
    getName (kind, key) {
      // Not only a colour
      return (kind === 'friend' ? '♥ ' : '') + this.$t('game.' + (kind === 'bonus' ? 'bonuses.' : 'invaders.') + key)
    },
    getFont (kind) {
      return (kind === 'boss' ? 'bold 24px ' : '500 15px ') + FONT
    },
    /** The height is always the same for the rules, and the width follows the screen. */
    resize () {
      const { clientWidth, clientHeight } = this.$refs.area
      if (!clientWidth || !clientHeight) {
        return
      }
      const pixels = window.devicePixelRatio || 1
      Object.assign(this.$refs.canvas, { width: clientWidth * pixels, height: clientHeight * pixels })
      this.scale = clientHeight / HEIGHT
      this.width = clientWidth / this.scale
      this.context.setTransform(this.scale * pixels, 0, 0, this.scale * pixels, 0, 0)
      this.game?.resize(this.width)
      this.draw()
    },
    play () {
      if (this.state !== 'paused') {
        this.game = new WallGame(this.width, (kind, key) => {
          this.context.font = this.getFont(kind)
          return this.context.measureText(this.getName(kind, key)).width + 28
        })
      }
      this.state = 'playing'
      this.last = performance.now()
      this.frame = requestAnimationFrame(this.run)
    },
    pause () {
      if (this.state === 'playing') {
        this.state = 'paused'
        cancelAnimationFrame(this.frame)
        this.keys.clear()
        this.steer()
        this.game.firing = false
      }
    },
    run (now) {
      const delta = Math.min(0.05, (now - this.last) / 1000)
      this.game.update(delta)
      if (this.fast && !this.game.over) {
        this.game.update(delta)
      }
      this.last = now
      const { score, lives, year, over } = this.game
      Object.assign(this, { score, lives, year })
      this.draw()
      if (over) {
        this.state = 'over'
        this.saveBest()
      } else {
        this.frame = requestAnimationFrame(this.run)
      }
    },
    saveBest () {
      if (this.score > this.best) {
        this.best = this.score
        try {
          localStorage.setItem(BEST, String(this.score))
        } catch {
          // The browser keeps nothing
        }
      }
    },
    aim (event, pressed = false) {
      if (this.state !== 'playing') {
        return
      }
      this.game.moveTo(event.offsetX / this.scale)
      if (pressed) {
        this.game.firing = true
      }
    },
    release () {
      if (this.game && !this.keys.has('Space')) {
        this.game.firing = false
      }
    },
    steer () {
      this.game.direction = (this.keys.has('ArrowRight') ? 1 : 0) - (this.keys.has('ArrowLeft') ? 1 : 0)
    },
    press (event) {
      if (this.state !== 'playing') {
        return
      }
      if (event.code === 'KeyP') {
        this.pause()
      } else if (['ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
        event.preventDefault()
        this.keys.add(event.code)
        this.steer()
        this.game.firing = this.game.firing || event.code === 'Space'
      }
    },
    lift ({ code }) {
      if (this.game && this.keys.delete(code)) {
        this.steer()
        this.game.firing = this.game.firing && code !== 'Space'
      }
    },
    drawBrick (x, y, width, height) {
      const { context } = this
      context.fillStyle = COLORS.brick
      context.beginPath()
      context.roundRect(x, y, width, height, 2)
      context.fill()
      context.strokeStyle = '#1565c0'
      context.lineWidth = 2
      context.stroke()
    },
    drawName (kind, { key, x, y, width, height = 28, strength, max, flash }) {
      const { context } = this
      context.fillStyle = flash > 0 ? '#ffffff' : COLORS[kind]
      context.beginPath()
      context.roundRect(x - width / 2, y - height / 2, width, height, 8)
      context.fill()
      context.fillStyle = flash > 0 ? COLORS[kind] : '#ffffff'
      context.font = this.getFont(kind)
      context.fillText(this.getName(kind, key), x, y + 1)
      if (max > 1) {
        context.fillStyle = 'rgba(255, 255, 255, 0.8)'
        context.fillRect(x - width / 2, y + height / 2 + 4, width * strength / max, 4)
      }
    },
    /** The house of the logo, with its halo. */
    drawHouse (x) {
      const { context } = this
      const { width, height, y } = HOUSE
      const roof = y - height + 26
      context.strokeStyle = this.game.triple > 0 ? '#ffd54f' : '#ffffff'
      context.lineWidth = 3
      context.beginPath()
      context.ellipse(x, y - height, 17, 5, 0, 0, Math.PI * 2)
      context.stroke()
      context.fillStyle = '#ffffff'
      context.beginPath()
      context.moveTo(x - width / 2, roof)
      context.lineTo(x, y - height + 9)
      context.lineTo(x + width / 2, roof)
      context.closePath()
      context.fill()
      context.fillRect(x - 21, roof, 42, y - roof)
      context.fillStyle = COLORS.brick
      for (const [left, top] of [[-14, 5], [-4, 5], [6, 5], [-14, 15], [6, 15]]) {
        context.fillRect(x + left, roof + top, 8, 7)
      }
      context.fillRect(x - 4, y - 13, 8, 13)
    },
    draw () {
      const { context, game, width } = this
      context.fillStyle = '#0d1b3e'
      context.fillRect(0, 0, width, HEIGHT)
      context.fillStyle = 'rgba(255, 255, 255, 0.5)'
      for (let star = 0; star < 70; star++) {
        context.fillRect((star * 137.5) % width, (star * 89.3) % (WALL_TOP - 40), 2, 2)
      }
      context.fillStyle = '#1b5e20'
      context.fillRect(0, HOUSE.y, width, HEIGHT - HOUSE.y)
      if (!game) {
        return
      }
      context.textAlign = 'center'
      context.textBaseline = 'middle'
      const size = width / COLUMNS
      game.wall.forEach((bricks, row) => bricks.forEach((whole, column) => {
        if (whole) {
          this.drawBrick(column * size + 2, WALL_TOP + row * BRICK_HEIGHT + 2, size - 4, BRICK_HEIGHT - 4)
        }
      }))
      for (const { x, y, angle } of game.shots) {
        context.save()
        context.translate(x, y)
        context.rotate(angle)
        this.drawBrick(-9, -5, 18, 10)
        context.restore()
      }
      game.bonuses.forEach(bonus => this.drawName('bonus', bonus))
      game.invaders.forEach(invader => this.drawName(invader.kind, invader))
      this.drawHouse(game.x)
      for (const { x, y, life, color } of game.particles) {
        context.globalAlpha = Math.max(0, life / 0.7)
        context.fillStyle = COLORS[color]
        context.fillRect(x - 4, y - 3, 8, 6)
      }
      context.font = 'bold 18px ' + FONT
      for (const { x, y, life, value } of game.texts) {
        context.globalAlpha = Math.max(0, Math.min(1, life))
        context.fillStyle = value > 0 ? '#a5d6a7' : '#ff8a80'
        context.fillText((value > 0 ? '+' : '') + this.formatEuros(value), x, y)
      }
      context.globalAlpha = 1
      if (game.pause > 0) {
        context.font = 'bold 34px ' + FONT
        context.fillStyle = '#ffffff'
        context.fillText(this.$t(game.year % 3 === 0 ? 'game.year_boss' : 'game.year', { year: game.year }), width / 2, HEIGHT / 3)
      }
    }
  }
}
</script>

<style scoped>
.wall-game {
  display: flex;
  flex-direction: column;
  height: 100%;
  color: #fff;
  background: #0d1b3e;
}

.bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 12px;
  padding: 8px 16px;
}

.area {
  position: relative;
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

canvas {
  display: block;
  width: 100%;
  height: 100%;
  touch-action: none;
}

.panel {
  position: absolute;
  top: 40%;
  left: 50%;
  width: min(560px, 90%);
  padding: 32px;
  text-align: center;
  background: rgba(13, 27, 62, 0.92);
  border: 2px solid #448aff;
  border-radius: 12px;
  transform: translate(-50%, -50%);
}
</style>
