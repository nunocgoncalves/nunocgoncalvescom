import * as THREE from 'three'
import type { Piano } from './api'
import { anchor, mergeStatic } from './kit'
import { BENCH_Z, buildBench } from './piano/bench'
import { buildCase, buildLid } from './piano/case'
import { buildDesk } from './piano/desk'
import { buildInterior, DAMPERS, DAMPER_LIFT } from './piano/interior'
import { buildKeyboard } from './piano/keyboard'
import { materials } from './piano/materials'
import { buildStand } from './piano/stand'

/** How far the una corda pedal slides the keyboard towards the treble. */
const SHIFT = 0.0028

export function buildPiano(): Piano {
	const group = new THREE.Group()
	const m = materials()
	buildCase(group, m)
	buildLid(group, m)
	const interior = buildInterior(group, m)
	const keyboard = buildKeyboard(m)
	group.add(keyboard.group)
	const stand = buildStand(group, m)
	const desk = buildDesk(group, m)
	buildBench(group, m)

	// The player's eyes: sitting on the bench, leaning a little towards the keys.
	const seat = anchor(group, new THREE.Vector3(0, 1.2, BENCH_Z - 0.2), new THREE.Vector3(0, 0.95, -0.24))
	mergeStatic(group)

	// A damper leaves its strings when its key goes down, and all of them do when the sustain pedal does.
	const pressed = new Float32Array(DAMPERS)
	let sustain = 0
	const damper = (index: number) => interior.liftDamper(index, DAMPER_LIFT * Math.max(sustain, THREE.MathUtils.smoothstep(pressed[index], 0.25, 0.7)))

	return {
		group,
		update() {},
		setKey(midi, depth) {
			keyboard.set(midi, depth)
			const index = Math.round(midi) - 21
			if (index < 0 || index >= DAMPERS) return
			pressed[index] = depth
			damper(index)
		},
		setPedal(index, depth) {
			const amount = THREE.MathUtils.clamp(depth, 0, 1)
			stand.setPedal(index, amount)
			if (index === 0) keyboard.group.position.x = SHIFT * amount
			if (index === 2) {
				sustain = amount
				for (let i = 0; i < DAMPERS; i++) damper(i)
			}
		},
		keySpot: desk.keySpot,
		seat,
	}
}
