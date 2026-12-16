import * as THREE from 'three'
import type { Game, Place } from '../game'
import type { Piano } from '../models/api'
import { loadModel } from '../models/load'
import { buildIgnitionKey } from './props'
import { bounds, facing, footprint, grip, seated } from './util'

const AT = { x: -55, z: 35 }

/** Computer keys for an octave and a bit from middle C. */
const TYPED: Record<string, number> = {
	KeyA: 60,
	KeyW: 61,
	KeyS: 62,
	KeyE: 63,
	KeyD: 64,
	KeyF: 65,
	KeyT: 66,
	KeyG: 67,
	KeyY: 68,
	KeyH: 69,
	KeyU: 70,
	KeyJ: 71,
	KeyK: 72,
	KeyO: 73,
	KeyL: 74,
	KeyP: 75,
	Semicolon: 76,
}

/** Seconds per quaver. The piece is in 12/8. */
const QUAVER = 0.44
/** Notes the player must play before the piano answers. */
const ANSWER_AFTER = 5

/**
 * The opening of Chopin's Nocturne in E flat major, Op. 9 No. 2: the melody of the first three
 * bars over a simplified left hand (bass note, then two chords, per beat).
 * Times are in quavers from the first downbeat.
 */
const MELODY: [at: number, midi: number][] = [
	[-1, 70],
	[0, 79],
	[5, 77],
	[6, 79],
	[8, 77],
	[9, 75],
	[11, 70],
	[12, 79],
	[14, 72],
	[15, 84],
	[17, 79],
	[18, 82],
	[21, 80],
	[23, 79],
	[24, 77],
	[29, 79],
	[30, 74],
	[33, 75],
]
const E_FLAT = { bass: 39, chord: [55, 58, 63] }
const C_SEVENTH = { bass: 48, chord: [58, 60, 64] }
const F_MINOR = { bass: 41, chord: [56, 60, 65] }
const B_FLAT_SEVENTH = { bass: 46, chord: [56, 62, 65] }
const HARMONY = [E_FLAT, E_FLAT, E_FLAT, E_FLAT, C_SEVENTH, C_SEVENTH, F_MINOR, F_MINOR, B_FLAT_SEVENTH, B_FLAT_SEVENTH, B_FLAT_SEVENTH, E_FLAT]
const SCORE = [
	...MELODY.map(([at, midi]) => ({ at, midi, velocity: 0.8 })),
	...HARMONY.flatMap(({ bass, chord }, beat) => [
		{ at: beat * 3, midi: bass, velocity: 0.42 },
		...chord.flatMap((midi) => [
			{ at: beat * 3 + 1, midi, velocity: 0.24 },
			{ at: beat * 3 + 2, midi, velocity: 0.2 },
		]),
	]),
	{ at: 36, midi: 39, velocity: 0.4 },
	...E_FLAT.chord.map((midi) => ({ at: 36, midi, velocity: 0.26 })),
].sort((a, b) => a.at - b.at)

/** The Steinway, standing in the water. Sit down and play; play a little and it plays back. */
export async function createPiano(game: Game): Promise<Place> {
	const piano = await loadModel<Piano>('piano', [1.6, 1.5, 3.4])
	const root = piano.group
	root.position.set(AT.x, 0, AT.z)
	root.rotation.y = facing(AT.x, AT.z, -20, 10)
	root.updateMatrixWorld(true)
	const sound = piano.seat.getWorldPosition(new THREE.Vector3())

	// Its streamer goes off the music shelf, across the ledge in front of it and down over the fallboard,
	// where it is seen from the bench.
	const ignition = buildIgnitionKey([
		[0.037, 0.003],
		[0.041, -0.028],
		[0.089, -0.028],
	])
	ignition.visible = false
	piano.keySpot.add(ignition)
	grip(ignition, 0.02)

	/** How far down each moving key is, and whether a finger is holding it. */
	const down = new Map<number, { depth: number; held: boolean }>()
	let played = 0
	let cursor = SCORE.length
	let clock = 0
	let answered = false
	let visited = false
	let lure = 6
	let lureNote = 0
	let pedal = 0
	let pedalTarget = 0

	function strike(midi: number, velocity = 0.7, held = false): void {
		game.audio.note(midi, velocity)
		down.set(midi, { depth: 1, held })
		piano.setKey(midi, 1)
	}

	function nocturne(): void {
		if (cursor < SCORE.length) return
		cursor = 0
		clock = -2.5
	}
	game.listen('chopin', nocturne)

	const seat = seated(game, piano.seat, {
		click(part) {
			if (part.startsWith('key:')) {
				strike(Number(part.slice(4)))
				if (++played === ANSWER_AFTER && !answered) nocturne()
			} else if (part === 'sheet') {
				nocturne()
			} else if (part === 'ignition') {
				game.take('key', ignition)
			}
		},
		key(code, isDown) {
			if (code === 'Space') {
				pedalTarget = isDown ? 1 : 0
				return true
			}
			const midi = TYPED[code]
			if (midi === undefined) return false
			if (isDown) {
				strike(midi, 0.7, true)
				if (++played === ANSWER_AFTER && !answered) nocturne()
			} else {
				const key = down.get(midi)
				if (key) key.held = false
			}
			return true
		},
		leave() {
			for (const key of down.values()) key.held = false
			pedalTarget = 0
		},
	})

	return {
		root,
		...bounds(root),
		colliders: footprint(root),

		update(_t, dt, distance) {
			piano.update(_t, dt)
			game.audio.placePiano(sound.x, sound.y, sound.z)

			if (cursor < SCORE.length) {
				clock += dt / QUAVER
				while (cursor < SCORE.length && SCORE[cursor].at <= clock) {
					strike(SCORE[cursor].midi, SCORE[cursor].velocity)
					cursor++
				}
				if (cursor === SCORE.length && !answered) {
					// The last chord leaves something behind on the music desk.
					answered = true
					if (game.parts.key === 'missing') {
						ignition.visible = true
						game.audio.click(1.7)
					}
				}
			}
			for (const [midi, key] of down) {
				if (key.held) continue
				key.depth = Math.max(0, key.depth - dt * 4.5)
				piano.setKey(midi, key.depth)
				if (key.depth === 0) down.delete(midi)
			}
			if (pedal !== pedalTarget) piano.setPedal(2, (pedal = pedalTarget))

			// Until someone sits down, it plays a note now and then, so it can be found by ear.
			if (distance < 8) visited = true
			lure -= dt
			if (!visited && lure <= 0 && game.audio.ready) {
				lure = 5 + Math.random() * 7
				strike(MELODY[lureNote++ % MELODY.length][1], 0.9)
			}
		},

		usable: () => true,

		use() {
			visited = true
			game.control(seat, 1.4)
		},
	}
}
