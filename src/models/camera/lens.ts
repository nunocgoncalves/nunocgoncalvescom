// A standard zoom the size of the Sony E 16-55mm F2.8 G (73 x 100 mm, 67 mm filter), in millimetres.
// The origin is the centre of the mount's flange and the lens looks along +Z.
import * as THREE from 'three'
import type { Mats } from './materials'
import { FRONT, LEFT, RAD, UP, bandDecal, button, coneDecal, decal, dome, lathe, loft, pad, part, ribbed } from './parts'
import type { Cells } from './parts'

/** How far the zoom ring turns, and how far the inner barrel comes out, from 16 to 55 mm. */
export const ZOOM_TURN = 78 * RAD
export const ZOOM_REACH = 27

/** The petal hood: long petals above and below, short ones at the sides. */
function hood(): THREE.BufferGeometry {
	const around = 96
	const reach = (angle: number) => {
		const c = Math.cos(angle * 2)
		return 21 + ((c < 0 ? 19 : 8.5) * (1 - Math.cos(Math.PI * Math.abs(c)))) / 2
	}
	const radius = (z: number) => (z < 96.2 ? 36.9 : z <= 103.5 ? 37.3 : z < 104.5 ? 37.3 + (z - 103.5) * 0.4 : 37.7 + (z - 104.5) * 0.268)
	const row = (along: (end: number) => number, wall: (z: number) => number) =>
		Array.from({ length: around }, (_, i) => {
			const angle = (i / around) * Math.PI * 2
			const z = along(95.5 + reach(angle))
			const r = wall(z)
			return new THREE.Vector3(Math.cos(angle) * r, Math.sin(angle) * r, z)
		})
	const flare = [0.25, 0.5, 0.75, 0.93, 1]
	const inner = (z: number) => (z < 104.5 ? 35.75 : radius(z) - 1.5)
	return loft([
		row(() => 95.5, radius),
		row(() => 96.2, radius),
		row(() => 103.5, radius),
		row(() => 104.5, radius),
		...flare.map((s) => row((end) => 104.5 + (end - 104.5) * s, radius)),
		...flare.toReversed().map((s) => row((end) => 104.5 + (end - 104.5) * s, inner)),
		row(() => 104.5, inner),
		row(() => 100.2, inner),
	])
}

/**
 * `fixed` takes the parts that never move, `zoom` the zoom ring (it turns about Z), and `barrel`
 * the inner barrel with the front element and the hood (it slides along Z).
 */
export function buildLens(fixed: THREE.Object3D, zoom: THREE.Object3D, barrel: THREE.Object3D, m: Mats, cells: Cells): void {
	// The bayonet, the rear barrel with its switch, and the barrel between the rings.
	part(
		fixed,
		lathe([
			[-0.8, 29],
			[-0.8, 30],
			[1.2, 30],
			[1.2, 29],
		]),
		m.metal,
	)
	part(
		fixed,
		lathe([
			[1.2, 29.5],
			[1.2, 30.3],
			[2.2, 31.1],
			[14, 31.1],
			[19, 34.7],
			[33.3, 34.7],
			[33.3, 33],
		]),
		m.body,
	)
	part(
		fixed,
		lathe([
			[59.5, 33],
			[59.5, 35.2],
			[60, 35.7],
			[74.9, 35.7],
			[75.5, 35.1],
			[75.5, 33],
		]),
		m.body,
	)
	part(fixed, ribbed(75.8, 93.8, 36.5, 0.5, 128, { chamfer: 0.6, wall: 0 }), m.rubber)
	part(
		fixed,
		lathe([
			[93.9, 33.4],
			[93.9, 35.5],
			[94.6, 35.5],
			[94.6, 33.2],
		]),
		m.body,
	)

	// The focus mode switch and the focus hold button, on the photographer's left.
	part(fixed, pad(9.4, 4.6, 1.2, 0.35, 0.2), m.glass, [34.55, 0, 26], LEFT, UP)
	part(fixed, pad(3.4, 3.8, 0.6, 1.2, 0.4), m.satin, [34.6, 0, 27.6], LEFT, UP)
	part(fixed, decal(cells.white, 0.7, 3), m.decal, [35.85, 0, 27.6], LEFT, UP)
	const label = 9 * RAD
	part(fixed, decal(cells.afmf, 8.6, 1.64), m.decal, [Math.cos(label) * 34.76, Math.sin(label) * 34.76, 26], new THREE.Vector3(Math.cos(label), Math.sin(label), 0), UP)
	part(fixed, button(4.6, 1.3, 0.6, 0.25), m.satin, [35.5, 0, 67.3], LEFT, UP)
	part(fixed, new THREE.RingGeometry(4.75, 5.4, 32), m.glass, [35.72, 0, 67.3], LEFT, UP)
	// The index for the focal length scale, and the mounting index.
	part(fixed, decal(cells.white, 0.7, 2.4), m.decal, [0, 34.76, 31.6], UP, FRONT)
	const dot = -12 * RAD
	part(fixed, decal(cells.dot, 2, 2), m.decal, [Math.cos(dot) * 31.16, Math.sin(dot) * 31.16, 8], new THREE.Vector3(Math.cos(dot), Math.sin(dot), 0), UP)

	// The zoom ring: a smooth collar carrying the focal lengths, then the ribbed rubber.
	part(
		zoom,
		lathe([
			[33.6, 33],
			[33.6, 35.3],
			[34, 35.7],
			[38.4, 35.7],
			[38.4, 34],
		]),
		m.rubber,
	)
	part(zoom, ribbed(38.5, 59.2, 36.5, 0.55, 128, { chamfer: 0.6, wall: 0 }), m.rubber)
	part(zoom, bandDecal(cells.focal, 35.76, 34.3, 37.9, 0, 100 * RAD), m.decal)

	// The inner barrel: tube, front ring with the filter thread, and the ring of print round the glass.
	part(
		barrel,
		lathe([
			[60, 32.6],
			[95, 32.6],
		]),
		m.body,
	)
	part(
		barrel,
		lathe([
			[94.8, 32.6],
			[94.8, 35.5],
			[98.8, 35.5],
			[99.6, 35.1],
			[100, 34.4],
			[100, 33.7],
			[99.4, 33.5],
			[97.3, 33.5],
			[97.2, 32.8],
			[96.2, 26.8],
			[95.4, 26.6],
		]),
		m.body,
	)
	part(barrel, coneDecal(cells.nameRing, 32.6, 97.22, 27, 96.28), m.decal)
	// Looking in: the front element, then baffles and two more coated elements behind it.
	part(barrel, dome(93.6, 26.7, 4), m.front)
	part(
		barrel,
		lathe([
			[95.4, 26.6],
			[92.5, 26.6],
			[90, 23.5],
			[80, 20],
			[79, 17.6],
			[69.5, 14.6],
			[69, 12.2],
			[64, 9],
			[64, 0],
		], 48),
		m.glass,
	)
	part(barrel, dome(77.6, 19.9, 3.4, 32), m.coated)
	part(barrel, dome(67.4, 14.4, 2.6, 32), m.coated)
	part(barrel, hood(), m.body)
}
