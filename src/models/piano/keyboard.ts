// The 88 keys. All white keys draw as one batch and all black keys as another, so the keyboard costs
// two draw calls; each key also has its own invisible pick object, tagged `key:<midi>`, that carries
// the key's shape and moves with it, which is what a click lands on.
import * as THREE from 'three'
import { tag } from '../kit'
import * as L from './layout'
import type { Materials } from './materials'
import { slab, sweep, v2, v3, type Section } from './shape'

/** The balance rail the keys pivot on, and the turn that takes the front of a key 10 mm down. */
const PIVOT_Y = L.KEY_TOP - 0.02
const PIVOT_Z = -0.24
const DIP = Math.atan(0.0102 / -PIVOT_Z)
/** Where the black keys begin and where every key ends, under the fallboard. */
const NOTCH = -0.0505
const BACK = -0.172
/** Half the gap between neighbouring keys. */
const GAP = 0.00045

export interface Keyboard {
	group: THREE.Group
	set(midi: number, depth: number): void
}

/** A white key seen from above: the full-width head, and the tail that is left between the black keys. */
function whiteKey(tailLeft: number, tailRight: number): THREE.BufferGeometry {
	const front = -PIVOT_Z
	const notch = NOTCH - PIVOT_Z
	const back = BACK - PIVOT_Z
	const outline = [v2(GAP, front), v2(L.WHITE - GAP, front)]
	if (tailRight < L.WHITE - 0.001) outline.push(v2(L.WHITE - GAP, notch), v2(tailRight - GAP, notch))
	outline.push(v2(Math.min(tailRight, L.WHITE) - GAP, back), v2(Math.max(tailLeft, 0) + GAP, back))
	if (tailLeft > 0.001) outline.push(v2(tailLeft + GAP, notch), v2(GAP, notch))
	const top = L.KEY_TOP - PIVOT_Y
	const geometry = slab(outline, top - 0.024, top, { radius: 0.0011, radiusBottom: 0, segments: 2, bottom: false })
	// The top and front are the white covering; the sides below it are bare spruce.
	const position = geometry.getAttribute('position')
	const normal = geometry.getAttribute('normal')
	const colors = new Float32Array(position.count * 3)
	for (let i = 0; i < position.count; i++) {
		const wood = position.getY(i) < top - 0.0035 && normal.getZ(i) < 0.5
		colors.set(wood ? [0.62, 0.42, 0.2] : [0.93, 0.92, 0.87], i * 3)
	}
	geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
	return geometry
}

/** A black key: narrower at the top than at the base, with a sloped front and rounded top edges. */
function blackKey(): THREE.BufferGeometry {
	const base = L.KEY_TOP - 0.012 - PIVOT_Y
	const surface = L.KEY_TOP - PIVOT_Y
	const shape = (top: number): Section => {
		const half = 0.0056 - 0.001 * Math.min(1, Math.max(0, (top - surface) / 0.0125))
		const r = Math.min(0.0013, Math.max(0.0002, (top - surface) * 0.4))
		const out: Section = [
			[-0.0056, base],
			[0.0056, base],
			[half + 0.0001, top - r],
		]
		for (let k = 1; k <= 3; k++) out.push([half - r + r * Math.cos((k / 3) * (Math.PI / 2)), top - r + r * Math.sin((k / 3) * (Math.PI / 2))])
		for (let k = 0; k <= 3; k++) out.push([-half + r - r * Math.sin((k / 3) * (Math.PI / 2)), top - r + r * Math.cos((k / 3) * (Math.PI / 2))])
		return out
	}
	const stations: [number, number][] = [
		[0, 0.0005],
		[0.0022, 0.0102],
		[0.0031, 0.0117],
		[0.0048, 0.0125],
		[0.012, 0.0125],
		[NOTCH - 0.0015 - BACK, 0.0118],
	]
	const z0 = NOTCH - 0.0015 - PIVOT_Z
	return sweep(
		stations.map(([d]) => v3(0, 0, z0 - d)),
		(i) => shape(surface + stations[i][1]),
	)
}

export function buildKeyboard(m: Materials): Keyboard {
	const group = new THREE.Group()
	// Twelve tail slots to an octave: five across C to E, seven across F to B.
	const slot = (pitch: number): [number, number] => {
		const white = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6][pitch]
		if (pitch < 5) {
			const width = (3 * L.WHITE) / 5
			return [pitch * width - white * L.WHITE, (pitch + 1) * width - white * L.WHITE]
		}
		const width = (4 * L.WHITE) / 7
		return [(pitch - 5) * width - (white - 3) * L.WHITE, (pitch - 4) * width - (white - 3) * L.WHITE]
	}

	const shapes = new Map<string, THREE.BufferGeometry>()
	const black = blackKey()
	const keys: { geometry: THREE.BufferGeometry; x: number; black: boolean }[] = []
	let whites = 0
	for (let midi = 21; midi <= 108; midi++) {
		const pitch = midi % 12
		const [left, right] = slot(pitch)
		if (L.isBlack(midi)) {
			// Its slot is measured from the left edge of the white key before it.
			keys.push({ geometry: black, x: L.KEYS_LEFT + (whites - 1) * L.WHITE + (left + right) / 2, black: true })
			continue
		}
		const name = midi === 21 ? 'first' : midi === 108 ? 'last' : String(pitch)
		let geometry = shapes.get(name)
		if (!geometry) {
			geometry = whiteKey(midi === 21 ? 0 : left, midi === 108 ? L.WHITE : right)
			shapes.set(name, geometry)
		}
		keys.push({ geometry, x: L.KEYS_LEFT + whites * L.WHITE, black: false })
		whites++
	}

	const count = (geometries: THREE.BufferGeometry[], what: 'position' | 'index') =>
		geometries.reduce((sum, g) => sum + (what === 'index' ? g.index!.count : g.getAttribute('position').count), 0)
	const batch = (geometries: THREE.BufferGeometry[], instances: number, material: THREE.Material) => {
		const mesh = new THREE.BatchedMesh(instances, count(geometries, 'position'), count(geometries, 'index'), material)
		mesh.sortObjects = false
		mesh.perObjectFrustumCulled = false
		// Clicks land on the pick objects, which know which key they are.
		mesh.raycast = () => {}
		mesh.userData.dynamic = true
		group.add(mesh)
		return { mesh, ids: new Map(geometries.map((g) => [g, mesh.addGeometry(g)])) }
	}
	const whiteBatch = batch([...shapes.values()], 52, m.whiteKey)
	const blackBatch = batch([black], 36, m.blackKey)

	const unseen = new THREE.MeshBasicMaterial({ visible: false })
	const picks: THREE.Mesh[] = []
	const slots: { mesh: THREE.BatchedMesh; id: number }[] = []
	for (const [index, key] of keys.entries()) {
		const pick = tag(new THREE.Mesh(key.geometry, unseen), `key:${21 + index}`)
		pick.position.set(key.x, PIVOT_Y, PIVOT_Z)
		pick.updateMatrix()
		group.add(pick)
		picks.push(pick)
		const { mesh, ids } = key.black ? blackBatch : whiteBatch
		const id = mesh.addInstance(ids.get(key.geometry)!)
		mesh.setMatrixAt(id, pick.matrix)
		slots.push({ mesh, id })
	}

	return {
		group,
		set(midi, depth) {
			const pick = picks[Math.round(midi) - 21]
			if (!pick) return
			pick.rotation.x = DIP * Math.min(1, Math.max(0, depth))
			pick.updateMatrix()
			const { mesh, id } = slots[Math.round(midi) - 21]
			mesh.setMatrixAt(id, pick.matrix)
		},
	}
}
