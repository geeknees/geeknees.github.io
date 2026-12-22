// ABOUTME: The music switch. Music is off until the visitor turns it on, and follows the visible chapter.
import { createScore } from './score.js'

const button = document.querySelector('#sound'), state = button.querySelector('b')
const chapters = [...document.querySelectorAll('[data-chapter]')]
const Context = window.AudioContext || window.webkitAudioContext
let ctx, score, timer, on = false

// The choice lasts for this visit, so changing the language does not stop the music for good.
const remember = (v) => { try { sessionStorage.setItem('music', v) } catch { /* Storage can be blocked. */ } }
const remembered = () => { try { return sessionStorage.getItem('music') === 'on' } catch { return false } }

function chapter() {
  const middle = scrollY + innerHeight / 2
  const far = chapters.map((el) => Math.abs(el.offsetTop + el.offsetHeight / 2 - middle))
  return far.indexOf(Math.min(...far))
}
const fill = () => score.fill(ctx.currentTime + 0.6, chapter())

async function set(value) {
  on = value
  button.setAttribute('aria-pressed', on)
  state.textContent = on ? button.dataset.on : button.dataset.off
  remember(on ? 'on' : 'off')
  if (on && !ctx) {
    ctx = new Context()
    score = createScore(ctx)
    score.out.gain.value = 0
    score.out.connect(ctx.destination)
  }
  if (!ctx) return
  const now = ctx.currentTime, gain = score.out.gain
  clearInterval(timer)
  if (on) {
    await ctx.resume()
    if (!on) return
    fill()
    timer = setInterval(fill, 150)
  } else {
    setTimeout(() => { if (!on) ctx.suspend() }, 900)
  }
  gain.cancelScheduledValues(now)
  gain.setTargetAtTime(on ? 1.7 : 0, ctx.currentTime, on ? 0.9 : 0.2)
}

if (Context) {
  button.hidden = false
  button.addEventListener('click', () => set(!on))
  document.addEventListener('visibilitychange', () => {
    if (!on) return
    clearInterval(timer)
    if (document.hidden) ctx.suspend()
    else ctx.resume().then(() => { if (on) timer = setInterval(fill, 150) })
  })
  if (remembered()) {
    // Browsers allow sound only after an action on the page.
    const start = (e) => {
      removeEventListener('pointerup', start); removeEventListener('keydown', start)
      if (!on && !e.target.closest?.('#sound')) set(true)
    }
    addEventListener('pointerup', start); addEventListener('keydown', start)
  }
}
