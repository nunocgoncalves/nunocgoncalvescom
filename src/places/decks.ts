import type { Game, Place } from '../game'
import type { Decks, Screen } from '../models/api'
import { loadModel } from '../models/load'
import { heightAt } from '../world/land'
import { bounds, clamp, facing, footprint, grip, seated } from './util'

const AT = { x: 42, z: 35 }
/** Controls that start somewhere other than the middle. */
const START: Record<string, number> = { 'fader:1': 0, 'fader:2': 0.85, 'fader:3': 0.85, 'fader:4': 0, master: 0.7 }
const JOG_SPEED = (33.3 / 60) * Math.PI * 2

function drawScreen(screen: Screen, t: number, playing: boolean, bpm: number, hue: string): void {
	const { canvas, texture } = screen
	const pen = canvas.getContext('2d')!
	const w = canvas.width
	const h = canvas.height
	pen.fillStyle = '#0b0c0e'
	pen.fillRect(0, 0, w, h)
	// A scrolling waveform with the play head in the middle, as on the real player.
	const bars = 96
	const shift = playing ? t * 14 : 0
	pen.fillStyle = hue
	for (let i = 0; i < bars; i++) {
		const n = i + Math.floor(shift)
		const beat = n % 8 === 0 ? 1 : 0.35 + 0.5 * Math.abs(Math.sin(n * 12.9898) * Math.cos(n * 4.1414))
		const height = beat * h * 0.3
		pen.fillRect((i / bars) * w, h * 0.42 - height / 2, (w / bars) * 0.7, height)
	}
	pen.fillStyle = '#e8e6e0'
	pen.fillRect(w / 2 - 1, h * 0.2, 2, h * 0.44)
	pen.font = `600 ${Math.round(h * 0.12)}px ui-monospace, Menlo, Consolas, monospace`
	pen.textBaseline = 'alphabetic'
	pen.fillText(bpm.toFixed(1), w * 0.05, h * 0.9)
	pen.textAlign = 'right'
	const seconds = Math.floor(playing ? t % 360 : 0)
	pen.fillText(`${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`, w * 0.95, h * 0.9)
	pen.textAlign = 'left'
	texture.needsUpdate = true
}

/** The booth: two CDJs and a mixer you can actually mix on, and speakers that carry across the water. */
export async function createDecks(game: Game): Promise<Place> {
	const decks = await loadModel<Decks>('decks', [5, 1.2, 1])
	const root = decks.group
	grip(decks.headphones)
	root.position.set(AT.x, Math.max(0, heightAt(AT.x, AT.z)), AT.z)
	// The speakers face the middle of the lake; the DJ looks out over them.
	root.rotation.y = facing(0, 0, AT.x, AT.z)
	root.updateMatrixWorld(true)
	const { centre, radius } = bounds(root)

	const values = new Map<string, number>()
	const value = (name: string) => values.get(name) ?? START[name] ?? 0.5
	function set(name: string, v: number): void {
		values.set(name, v)
		decks.setControl(name, v)
		game.audio.mix(name, v)
	}
	for (const [name, v] of Object.entries(START)) decks.setControl(name, v)

	const jog = [0, 0]
	let dragging = ''
	let screenClock = 0
	/** What each deck's screen last showed. */
	const shown = ['', '']
	let wired = false

	function toggle(deck: number, on = !game.audio.isPlaying(deck)): void {
		game.audio.play(deck, on)
		decks.setPlaying(deck, on)
		game.audio.click(1.4)
	}
	game.listen('rave', () => {
		toggle(0, true)
		toggle(1, true)
	})

	const stand = seated(game, decks.stand, {
		click(part) {
			const [kind, id] = part.split(':')
			if (kind === 'play') toggle(Number(id))
			else if (kind === 'cue') toggle(Number(id), false)
			else if (kind === 'headphones') game.take('headset', decks.headphones)
		},
		press(part) {
			const kind = part.split(':')[0]
			const control = ['fader', 'crossfader', 'trim', 'hi', 'mid', 'low', 'color', 'master', 'tempo'].includes(kind)
			dragging = control ? part : ''
		},
		drag(dx, dy) {
			if (!dragging) return
			const across = dragging === 'crossfader'
			set(dragging, clamp(value(dragging) + (across ? dx : -dy) * 0.006, 0, 1))
		},
		release() {
			dragging = ''
		},
	})

	return {
		root,
		centre,
		radius,
		colliders: footprint(root),

		update(t, dt, distance) {
			decks.update(t, dt)
			if (!wired && game.audio.ready) {
				wired = true
				for (const name of ['crossfader', 'master', 'fader:2', 'fader:3']) game.audio.mix(name, value(name))
			}
			game.audio.placeBooth(centre.x, 1.5, centre.z, distance)

			let loudest = 0
			for (let deck = 0; deck < 2; deck++) {
				const playing = game.audio.isPlaying(deck)
				if (playing) decks.setJog(deck, (jog[deck] -= JOG_SPEED * dt))
				const side = deck === 0 ? Math.cos((value('crossfader') * Math.PI) / 2) : Math.sin((value('crossfader') * Math.PI) / 2)
				const level = game.audio.beat(deck) * value(`fader:${deck + 2}`)
				decks.setLevel(deck + 2, playing ? 0.25 * value(`fader:${deck + 2}`) + level * 0.75 : 0)
				loudest = Math.max(loudest, level * side)
			}
			decks.setLevel(0, loudest * value('master') * 1.2)
			decks.setCone(loudest * value('master'))

			screenClock -= dt
			if (distance < 9 && screenClock <= 0) {
				screenClock = 0.09
				for (let deck = 0; deck < 2; deck++) {
					// A stopped deck shows the same picture until something changes; only a playing one needs drawing again.
					const playing = game.audio.isPlaying(deck)
					const showing = playing ? `${t}` : `stopped at ${game.audio.bpm}`
					if (showing === shown[deck]) continue
					shown[deck] = showing
					drawScreen(decks.screens[deck], t + deck * 40, playing, game.audio.bpm, deck === 0 ? '#5aa7c7' : '#c98a5a')
				}
			}
		},

		usable: () => true,

		use(part) {
			if (part === 'headphones') game.take('headset', decks.headphones)
			else game.control(stand, 1.4)
		},
	}
}
