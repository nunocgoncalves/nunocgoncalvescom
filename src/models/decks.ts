// A DJ booth: two CDJ-3000 players either side of a DJM-900NXS2 mixer on a booth table,
// headphones, and a PA stack at each end. The DJ stands on the +Z side and faces -Z.
import * as THREE from 'three'
import type { Decks } from './api'
import { anchor, mergeStatic } from './kit'
import { TABLE, buildCables, buildHeadphones, buildStack, buildTable } from './decks/booth'
import { materials } from './decks/parts'
import { buildMixer } from './decks/mixer'
import { mixerFace } from './decks/mixerFace'
import { buildPlayer } from './decks/player'
import { TEMPO, playerFace } from './decks/playerFace'

/** Where the centres of the players sit on the table, and the stacks beside it. */
const PLAYER_X = 0.341
const PLAYER_Z = 0.07
const MIXER_Z = PLAYER_Z + 0.0194
const STACK_X = 1.3

export function buildDecks(): Decks {
	const group = new THREE.Group()
	const shared = materials()
	const face = playerFace()

	const players = [0, 1].map((index) => {
		const player = buildPlayer(shared, face, index)
		player.group.position.set(index === 0 ? -PLAYER_X : PLAYER_X, TABLE.top, PLAYER_Z)
		group.add(player.group)
		return player
	})
	const playing = [false, false]
	const mixer = buildMixer(shared, mixerFace())
	mixer.group.position.set(0, TABLE.top, MIXER_Z)
	group.add(mixer.group)

	group.add(buildTable(shared))
	group.add(buildCables(shared, { playerX: PLAYER_X, playerRear: PLAYER_Z - 0.197, mixerRear: MIXER_Z - 0.2071, stackX: STACK_X, stackRear: 0.36 }))

	const stacks = [-1, 1].map((side) => {
		const stack = buildStack(shared)
		stack.group.position.x = side * STACK_X
		group.add(stack.group)
		return stack.cones
	})

	const headphones = buildHeadphones(shared)
	headphones.position.set(0.74, TABLE.top, -0.08)
	headphones.rotation.y = 0.35
	group.add(headphones)
	const stand = anchor(group, new THREE.Vector3(0, 1.62, 0.64), new THREE.Vector3(0, TABLE.top + 0.09, 0.1))

	// Playing: PLAY/PAUSE and CUE are lit and the jog ring is bright. Paused: CUE stays lit, PLAY/PAUSE flashes, the ring dims.
	let time = 0
	const light = (index: number) => {
		const player = players[index]
		const on = playing[index]
		player.play.emissiveIntensity = on || (time * 2) % 1 < 0.5 ? 1.1 : 0.05
		player.cue.emissiveIntensity = 1
		player.ring.emissiveIntensity = on ? 0.9 : 0.2
	}

	const model: Decks = {
		group,
		screens: [players[0].screen, players[1].screen],
		headphones,
		stand,
		setJog(player, angle) {
			const jog = players[player]?.jog
			if (jog) jog.rotation.y = -angle
		},
		setPlaying(player, on) {
			if (!players[player]) return
			playing[player] = on
			light(player)
		},
		setControl(name, value) {
			const v = THREE.MathUtils.clamp(value, 0, 1)
			const [kind, id] = name.split(':')
			if (kind === 'tempo') {
				const tempo = players[Number(id)]?.tempo
				if (tempo) tempo.position.z = TEMPO.z + (v - 0.5) * TEMPO.travel
			} else mixer.set(name, v)
		},
		setLevel(channel, level) {
			mixer.level(channel, level)
		},
		setCone(amount) {
			for (const cones of stacks) cones.morphTargetInfluences![0] = THREE.MathUtils.clamp(amount, 0, 1)
		},
		update(t) {
			time = t
			light(0)
			light(1)
		},
	}
	mergeStatic(group)
	return model
}
