// The camera body, in millimetres. The origin is the centre of the lens mount's flange; the lens
// looks along +Z and the grip is on -X (the photographer's right hand).
import * as THREE from 'three'
import type { Mats } from './materials'
import { BACK, FRONT, LEFT, RIGHT, UP, boxUV, button, decal, discDecal, fluted, lathe, loft, pad, part, place, plate, ribbed, roundRect, rounded, shell } from './parts'
import type { Cells, P3 } from './parts'

const X0 = -79 // the grip's side
const X1 = 43 // the viewfinder's side
const TOP = 32 // the top deck
const BOTTOM = -34.5
const FACE = -3 // the front face the mount stands on
const REAR = -44 // the back, around the controls
const STEP = -27.5 // the rear edge of the top deck
const SHELF = 26.5 // the shoulder behind the top deck, where it starts sloping to the back
const TILE = 22 // millimetres to one tile of paint speckle
const smooth = THREE.MathUtils.smoothstep
const lerp = THREE.MathUtils.lerp

/** How far the grip reaches forward at height y: full below, waisted under the head for the middle finger. */
function gripFront(y: number): number {
	return y < -8 ? 18.6 - 2.6 * ((y + 8) / (BOTTOM + 8)) ** 2 : 18.6 - 4 * smooth(y, -2, 12.5)
}
/** The sloping top of the grip's head. */
function headTop(z: number): number {
	return 27.3 - 0.25 * (z - FACE)
}

export interface Body {
	lcd: THREE.Mesh
	/** Where the shutter button stands on the grip, and the way it points. */
	shutterAt: THREE.Vector3
	shutterAxis: THREE.Vector3
}

/** Build the body into `cam`, and the moving shutter button into `press` (whose +Z is the button's axis). */
export function buildBody(cam: THREE.Object3D, press: THREE.Object3D, m: Mats, cells: Cells): Body {
	const print = (name: string, position: P3, normal: THREE.Vector3, up: THREE.Vector3, scale = 1, parent = cam) => {
		const cell = cells[name]
		return part(parent, decal(cell, cell.w * scale, cell.h * scale), m.decal, position, normal, up)
	}
	const painted = (geometry: THREE.BufferGeometry) => part(cam, boxUV(geometry, TILE), m.body)

	// The main box: its side profile swept across the width, with the ends rounded in.
	const profile = rounded(
		[
			[FACE, BOTTOM, 3],
			[FACE, TOP, 1.2],
			[STEP, TOP, 0.7],
			[STEP, SHELF, 1.5],
			[REAR, 20, 4],
			[REAR, BOTTOM, 3],
		],
		5,
	)
	const inset = (r: number, e: number) => (r <= 0 || e >= r ? 0 : r - Math.sqrt(r * r - (r - e) * (r - e)))
	const section = (x: number, e: number, front: number, back: number) => {
		const z0 = REAR + inset(back, e)
		const z1 = FACE - inset(front, e)
		const y0 = BOTTOM + inset(2.5, e)
		const y1 = TOP - inset(1.2, e)
		return profile.map((p) => new THREE.Vector3(x, y0 + ((p.y - BOTTOM) / (TOP - BOTTOM)) * (y1 - y0), z0 + ((p.x - REAR) / (FACE - REAR)) * (z1 - z0)))
	}
	const ends = [0, 0.15, 0.4, 0.8, 1.3, 2, 3, 4.2, 5.6, 7.2, 9]
	painted(loft([...ends.map((e) => section(X0 + e, e, 0, 9)), ...ends.toReversed().map((e) => section(X1 - e, e, 5, 4))], { capStart: true, capEnd: true }))

	// The grip below its head.
	const gripOutline = (y: number, bevel: number) =>
		rounded(
			[
				[X0 + bevel, FACE - 0.5, 0.4],
				[X0 + bevel, gripFront(y) - bevel, 13 - bevel],
				[-43 - bevel, gripFront(y) - bevel, 10 - bevel],
				[-43 - bevel, FACE - 0.5, 0.4],
			],
			8,
		).map((p) => new THREE.Vector3(p.x, y, p.y))
	const gripRows: [number, number][] = [
		[BOTTOM, 2.2],
		[BOTTOM + 0.5, 0.9],
		[BOTTOM + 1.4, 0.25],
		[BOTTOM + 2.6, 0],
		...[-28, -22, -16, -10, -5, -1, 2, 4.5, 7, 9, 11, 12.5, 14.5].map((y): [number, number] => [y, 0]),
	]
	painted(loft(gripRows.map(([y, bevel]) => gripOutline(y, bevel)), { capStart: true }))

	// The grip's head, which overhangs the waist and slopes down towards the front.
	const headRows: [number, number][] = [
		[13.8, 1.3],
		[15, 0],
		[20, 0],
		[24.6, 0],
		[25.6, 0.5],
		[26, 1.6],
	]
	painted(
		loft(
			headRows.map(([y, bevel]) =>
				rounded(
					[
						[X0 + bevel, FACE - 0.5, 0.4],
						[X0 + bevel, 18.6 - bevel, 11 - bevel],
						[-42.5 - bevel, 18.6 - bevel, 9 - bevel],
						[-42.5 - bevel, FACE - 0.5, 0.4],
					],
					8,
				).map((p) => new THREE.Vector3(p.x, 13.8 + ((y - 13.8) * (headTop(p.y) - 13.8)) / 12.2, p.y)),
			),
			{ capStart: true, capEnd: true },
		),
	)

	// The grip rubber: a skin over the front of the grip, round its side and onto the thumb rest.
	const N = 8
	const skin = (y: number, lift: number): THREE.Vector2[] => {
		const front = gripFront(y) + lift
		const start = -60.5 - 12.5 * (1 - smooth(y, -9, 3))
		const points = rounded(
			[
				[start, REAR - lift, 0.01],
				[X0 - lift, REAR - lift, 9 + lift],
				[X0 - lift, front, 13 + lift],
				[-43 + lift, front, 10 + lift],
				[-43 + lift, FACE - 0.2, 0.01],
			],
			N,
		)
		return [new THREE.Vector2(start + 0.5, REAR + 0.3), ...points.slice(N, 4 * (N + 1) + 1)]
	}
	const tops = skin(0, 0).map((p) => 12.8 + 4.5 * smooth(-p.y, 3, 30))
	const skinRows = [0, 0.01, ...Array.from({ length: 15 }, (_, i) => (i + 1) / 16), 0.99, 1]
	const rubber = shell(
		skinRows.map((t) =>
			tops.map((top, j) => {
				const y = lerp(-31.6, top, t)
				const p = skin(y, t === 0 || t === 1 ? -0.3 : 0.35)[j]
				return new THREE.Vector3(p.x, y, p.y)
			}),
		),
	)
	part(cam, boxUV(rubber, 16), m.rubber)

	// The front dial: a wheel standing in a slot in the front of the grip's head.
	part(cam, ribbed(-2.2, 2.2, 10, 0.5, 36, { chamfer: 0.4 }), m.satin, [-60, 17.7, 9.75], UP, FRONT)
	part(cam, plate(17, 5.6, 1.2), m.glass, [-60, 17.7, 18.66], FRONT, UP)

	// The lens mount: a black boss, the orange ring, then the metal bayonet.
	part(
		cam,
		lathe([
			[FACE - 0.5, 32],
			[-2.1, 32],
			[-1.7, 31.6],
			[-1.7, 30.5],
		]),
		m.satin,
	)
	part(
		cam,
		lathe([
			[-1.7, 30.2],
			[-1.7, 31],
			[-0.8, 31],
			[-0.8, 29.5],
		]),
		m.orange,
	)
	part(cam, button(4, 2.4, 0.9, 0.3), m.satin, [-28.6, -17.9, FACE - 0.2], FRONT, UP)
	part(
		cam,
		lathe([
			[0, 2.6],
			[0.5, 2.6],
			[0.5, 1.9],
		]),
		m.metal,
		[-39.2, 20.8, FACE - 0.1],
		FRONT,
		UP,
	)
	part(cam, new THREE.CircleGeometry(1.9, 24), m.glass, [-39.2, 20.8, FACE + 0.3], FRONT, UP)
	print('mic', [-14, 27, FACE + 0.05], FRONT, UP)
	print('mic', [12.7, 27, FACE + 0.05], FRONT, UP)

	// The viewfinder housing and its rubber eyecup.
	const ring = (w: number, h: number, r: number, z: number) => roundRect(w, h, r, 28, 22.6).map((p) => new THREE.Vector3(p.x, p.y, z))
	painted(loft([ring(29, 16.8, 2.5, -26), ring(29, 16.8, 2.5, -44.6)], { capEnd: true }))
	part(
		cam,
		loft(
			[
				ring(30, 17.6, 3.6, -44),
				ring(31, 18.6, 4.2, -52),
				ring(32.4, 19.8, 4.8, -55.4),
				ring(31.8, 19.2, 4.6, -56.2),
				ring(30.6, 18, 4.2, -56.5),
				ring(27.4, 15.2, 3.4, -56.3),
				ring(25.6, 13.8, 2.6, -54),
				ring(24.6, 13, 2, -49),
			],
			{ capEnd: true },
		),
		m.rubber,
	)
	part(cam, plate(16.6, 11, 1.2), m.glass, [30.4, 22.6, -49.2], BACK, UP)
	part(cam, plate(1.9, 5.4, 0.9), m.glass, [18.7, 22.6, -49.2], BACK, UP)
	// The dioptre wheel beside it.
	part(cam, ribbed(0, 4.6, 3.7, 0.4, 18, { sharp: true, chamfer: 0.3, wall: 3.2 }), m.satin, [9.3, 22.6, -42.4], BACK, UP)

	// The monitor, its glass and the picture.
	part(cam, pad(78, 47.5, 3, 2.2, 0.5), m.satin, [-4, -9.25, -42.8], BACK, UP)
	part(cam, plate(76.6, 46.1, 2.4), m.glass, [-4, -9.25, -45.03], BACK, UP)
	const picture = new THREE.PlaneGeometry(63.4, 42.3)
	picture.userData.keepUV = true
	const lcd = part(cam, picture, m.lcd, [-4, -9.25, -45.07], BACK, UP)
	lcd.userData.dynamic = true
	part(cam, pad(6.2, 43, 1.4, 0.9, 0.4), m.satin, [39.3, -9.25, -43.9], BACK, UP)

	// The back's buttons and their legends.
	const back = REAR + 0.2
	const key = (x: number, y: number, radius: number, legend?: string, scale = 1) => {
		part(cam, button(radius, 1.2, 0.5, 0.12), m.satin, [x, y, back], BACK, UP)
		part(cam, new THREE.RingGeometry(radius + 0.12, radius + 0.5, 32), m.glass, [x, y, REAR - 0.03], BACK, UP)
		if (legend) print(legend, [x, y, back - 1.11], BACK, UP, scale)
	}
	key(-51.3, 11.3, 4.5, 'afon')
	key(-50.6, -0.1, 4, 'fn')
	key(-53.4, -28, 3.6, 'play', 0.92)
	key(-64.8, -28, 3.6, 'trash', 0.92)
	part(cam, fluted(4.7, 9.2, 1.7, 28, 0.4), m.satin, [-57.9, -14.3, back], BACK, UP)
	part(cam, button(4.3, 2.1, 0.6, 0.15), m.satin, [-57.9, -14.3, back], BACK, UP)
	part(cam, new THREE.RingGeometry(9.3, 9.8, 48), m.glass, [-57.9, -14.3, REAR - 0.03], BACK, UP)
	const legends: [string, number, number, number][] = [
		['zoom', -45.9, 15.4, 0.8],
		['send', -45.6, 4.6, 0.8],
		['disp', -58.2, -3, 1],
		['iso', -69.6, -14.3, 1],
		['timer', -46.3, -12.6, 0.8],
		['drive', -46.3, -16.2, 0.8],
		['expo', -55.6, -22.3, 0.72],
		['index', -58.6, -22.3, 0.72],
		['c3', -69.6, -22.6, 1],
	]
	for (const [name, x, y, scale] of legends) print(name, [x, y, REAR - 0.05], BACK, UP, scale)

	// The shoulder between the top deck and the back carries MENU and C1.
	const slope = new THREE.Vector3(0, REAR - STEP, SHELF - 20).normalize().negate()
	const slopeUp = new THREE.Vector3(0, SHELF - 20, STEP - REAR).normalize()
	const onSlope = (x: number, s: number, lift = 0): P3 => [x, lerp(SHELF, 20, s) + slope.y * lift, lerp(STEP, REAR, s) + slope.z * lift]
	part(cam, pad(10.6, 4.6, 2.3, 1.3, 0.4), m.satin, onSlope(-22.8, 0.46, -0.3), slope, slopeUp)
	print('menu', onSlope(-22.8, 0.46, 1.04), slope, slopeUp)
	part(cam, button(2.9, 1.2, 0.5, 0.1), m.satin, onSlope(-70, 0.6, -0.2), slope, slopeUp)
	print('c1', onSlope(-70, 0.6, 1.03), slope, slopeUp, 0.9)

	// The top deck: hot shoe, dials and buttons.
	const deck = TOP + 0.05
	const shoe = new THREE.Group()
	place(shoe, [0, TOP - 0.1, -18.4], UP, FRONT)
	cam.add(shoe)
	part(shoe, pad(20.4, 19.6, 0.6, 0.6, 0.2), m.satin)
	for (const side of [-1, 1]) {
		part(shoe, pad(2.3, 18.6, 0.3, 2.9, 0.25), m.satin, [side * 9.6, -0.4, 0])
		part(shoe, pad(4.6, 18.6, 0.3, 0.9, 0.25), m.satin, [side * 8.45, -0.4, 2.1])
	}
	part(shoe, pad(17, 1.8, 0.3, 2.9, 0.25), m.satin, [0, 8.1, 0])
	part(shoe, button(1.7, 0.9, 0.25), m.metal, [0, 1.4, 0])
	print('sensor', [13.8, deck, -12.2], UP, FRONT, 0.9)
	print('dots', [-40, deck, -8.1], UP, FRONT, 0.85)
	part(cam, decal(cells.white, 2.3, 0.7), m.decal, [-32.6, deck, -23.5], UP, FRONT)

	const cap = (radius: number, height: number) =>
		lathe(
			[
				[height - 0.5, radius - 0.3],
				[height - 0.1, radius - 0.5],
				[height, radius - 0.9],
				[height, 0],
			],
			48,
		)
	// The mode dial, stacked on the stills / movie / S&Q dial.
	const mode: P3 = [-44.7, TOP, -23.5]
	part(cam, ribbed(0.5, 4.5, 9.2, 0.4, 50, { sharp: true, chamfer: 0.3, wall: 2 }), m.satin, mode, UP, FRONT)
	part(cam, cap(9.2, 5), m.satin, mode, UP, FRONT)
	part(cam, discDecal(cells.modeTop, 8.3), m.decal, [mode[0], TOP + 5.04, mode[2]], UP, FRONT)
	part(cam, ribbed(-4, -0.9, 11.4, 0.45, 44, { chamfer: 0.4, wall: 3 }), m.satin, mode, UP, FRONT)
	part(
		cam,
		lathe([
			[-0.95, 11],
			[-0.65, 10.7],
			[-0.65, 0],
		]),
		m.satin,
		mode,
		UP,
		FRONT,
	)
	part(cam, discDecal(cells.sqRing, 11.3, 9.3), m.decal, [mode[0], TOP - 0.6, mode[2]], UP, FRONT)
	part(cam, pad(3.4, 4, 1, 2.6, 0.5), m.satin, [mode[0] + 8.5, TOP - 3.9, mode[2] - 9.6], UP, FRONT)
	// The rear dial.
	const rear: P3 = [-66.2, TOP, -23.5]
	part(cam, ribbed(0.5, 4.3, 9.2, 0.4, 50, { sharp: true, chamfer: 0.3, wall: 2 }), m.satin, rear, UP, FRONT)
	part(cam, cap(9.2, 4.8), m.satin, rear, UP, FRONT)
	part(cam, discDecal(cells.spun, 8.3), m.decal, [rear[0], TOP + 4.84, rear[2]], UP, FRONT)
	part(
		cam,
		lathe([
			[-5, 8.7],
			[0.5, 8.7],
		]),
		m.satin,
		rear,
		UP,
		FRONT,
	)
	// C2 and the movie button.
	part(cam, button(3.1, 1, 0.4, 0.1), m.satin, [-52.9, TOP - 0.1, -8.1], UP, FRONT)
	print('c2', [-52.9, TOP + 0.93, -8.1], UP, FRONT, 0.9)
	part(cam, button(3.4, 0.8, 0.4, 0.15), m.satin, [-65.2, TOP - 0.1, -8.1], UP, FRONT)
	print('movie', [-65.2, TOP + 0.73, -8.1], UP, FRONT)

	// The shutter button in its power switch, on the sloping head of the grip.
	const shutterAxis = new THREE.Vector3(0, 1, 0.25).normalize()
	const forward = new THREE.Vector3(0, -0.25, 1).normalize()
	const shutterAt = new THREE.Vector3(-59.1, headTop(10), 10)
	const collar = new THREE.Group()
	place(collar, [shutterAt.x, shutterAt.y - 0.2, shutterAt.z], shutterAxis, forward)
	cam.add(collar)
	part(
		collar,
		lathe([
			[0, 8.7],
			[0.9, 8.7],
			[1.5, 8.2],
			[1.5, 6],
		]),
		m.satin,
	)
	part(
		collar,
		lathe(
			[
				[1.5, 7.9],
				[3.2, 7.9],
				[3.5, 7.6],
			],
			48,
		),
		m.satin,
	)
	part(
		collar,
		lathe([
			[3.45, 7.6],
			[3.9, 7],
			[3.9, 5.6],
		]),
		m.satin,
	)
	const lever = part(collar, pad(3.2, 4.4, 0.9, 2.5, 0.5), m.satin, [7.1, 5, 1.3])
	lever.rotation.z = -0.96
	const mark = part(collar, decal(cells.white, 0.7, 2.2), m.decal, [7.1, 5, 3.84])
	mark.rotation.z = -0.96
	for (const [name, x, z] of [
		['on', -63.2, 0.7],
		['off', -69.6, 4.4],
	] as const)
		print(name, [x, headTop(z) + 0.05, z], shutterAxis, forward)
	part(press, button(5.7, 2.6, 1, 0.4), m.satin, [0, 0, 2.6])

	// Strap lugs and the seams of the terminal covers.
	for (const [x, y, z, side] of [
		[X1, 25, -15, LEFT],
		[X0, 21.5, -24, RIGHT],
	] as const) {
		part(
			cam,
			lathe([
				[-0.5, 2.7],
				[1, 2.7],
				[1.6, 1.9],
				[3.4, 1.9],
			]),
			m.metal,
			[x, y, z],
			side,
			UP,
		)
		part(cam, new THREE.TorusGeometry(2.5, 0.6, 10, 28), m.metal, [x + side.x * 5, y, z])
	}
	print('doors', [X1 + 0.05, -4, -22], LEFT, UP, 0.92)

	return { lcd, shutterAt, shutterAxis }
}
