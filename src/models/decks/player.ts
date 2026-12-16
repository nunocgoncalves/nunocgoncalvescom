// One CDJ-3000 multi player. Built in millimetres about the centre of its footprint, standing on
// y = 0, and scaled to metres. +Z is the DJ's side.
import * as THREE from 'three'
import type { Screen } from '../api'
import { mat, screen, tag } from '../kit'
import { Batch, INK, TAU, barrel, button, faderCap, join, keycap, knob, mesh, prism, revolve, slab, swatch, type Panel, type Shared } from './parts'
import { D, HOT_X, HOUSING_Z, JOG_Z, REAR, SLOPE, SOFT_X, TEMPO, W, drawIdle } from './playerFace'

/** Height of the top plate, and of the front lip of the display housing. */
export const TOP = 88
const LIP = 92
const TILT = Math.asin((118 - LIP) / SLOPE)
/** The body stops short of the display housing, which overhangs the back. */
const BACK = -197
const FRONT = D / 2

export interface Player {
	group: THREE.Group
	jog: THREE.Object3D
	tempo: THREE.Object3D
	screen: Screen
	play: THREE.MeshStandardMaterial
	cue: THREE.MeshStandardMaterial
	ring: THREE.MeshStandardMaterial
}

/** Move geometry drawn flat in face coordinates (y above the surface) onto the tilted top of the display housing. */
function onSlope<T extends THREE.BufferGeometry>(geometry: T): T {
	geometry.translate(0, 0, -HOUSING_Z).rotateX(TILT).translate(0, LIP, HOUSING_Z)
	return geometry
}

/** The grip of the jog wheel: an outer wall and a sloping band with a ring of finger dimples. */
function jogRim(): THREE.BufferGeometry {
	const dimples = 28
	const segments = dimples * 8
	const profile: number[][] = [
		[103, 0, 0],
		[103, 5.2, 0],
		[101.9, 7.2, 0],
	]
	for (let i = 0; i <= 8; i++) profile.push([101.2 - (i / 8) * 16.2, 7.8 + (i / 8) * 7.8, i / 8])
	profile.push([84.2, 16.1, 0], [83.4, 16.3, 0])
	const positions: number[] = []
	const indices: number[] = []
	profile.forEach(([radius, y, t], row) => {
		for (let j = 0; j < segments; j++) {
			const angle = (j / segments) * TAU
			let dip = 0
			if (row > 2 && row < 12) {
				const cell = (((angle * dimples) / TAU + 0.5) % 1) - 0.5
				const across = (cell * TAU * radius) / dimples
				const along = (t - 0.5) * 18
				dip = Math.max(0, 1 - (across / 8.4) ** 2 - (along / 7.4) ** 2) * 3.2
			}
			positions.push((radius + dip * 0.35) * Math.cos(angle), y - dip, (radius + dip * 0.35) * Math.sin(angle))
		}
		if (row === profile.length - 1) return
		for (let j = 0; j < segments; j++) {
			const a = row * segments + j
			const c = row * segments + ((j + 1) % segments)
			indices.push(a, a + segments, c, a + segments, c + segments, c)
		}
	})
	const geometry = new THREE.BufferGeometry()
	geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
	geometry.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((positions.length / 3) * 2), 2))
	geometry.setIndex(indices)
	geometry.computeVertexNormals()
	const parts = [swatch(geometry, INK.rim)]
	// The pairs of small holes between the dimples.
	const slope = Math.atan2(7.8, 16.2)
	for (let i = 0; i < dimples; i++) {
		for (const [radius, offset] of [
			[98.6, -0.12],
			[98.6, 0.12],
		]) {
			const dot = new THREE.CircleGeometry(1.15, 10).rotateX(-Math.PI / 2).rotateZ(-slope)
			dot.translate(radius, 7.8 + ((101.2 - radius) / 16.2) * 7.8 + 0.08, 0).rotateY(((i + 0.5 + offset) / dimples) * TAU)
			parts.push(swatch(dot, INK.pit))
		}
	}
	return join(parts)
}

export function buildPlayer(shared: Shared, face: Panel, index: number): Player {
	const group = new THREE.Group()
	group.scale.setScalar(0.001)
	const batch = new Batch()
	const P = face.material
	/** Add a part whose top carries the printed face: it is mapped from above at the place it stands. */
	const printed = (geometry: THREE.BufferGeometry, x: number, y: number, z: number) => batch.add(P, face.uv(geometry, x, z), x, y, z)
	const key = (x: number, z: number, w: number, d: number, h = 2.2) => printed(keycap(w, h + 1, d, 0.7), x, TOP - 1, z)
	const dome = (x: number, z: number, r: number, h = 2) => printed(button(r, h + 1, r < 6 ? 16 : 28), x, TOP - 1, z)

	// Body: the wide shell, the belly between the feet, and the feet.
	batch.add(shared.body, slab(W, TOP - 30, FRONT - BACK, 2.6, 2), 0, 30, (FRONT + BACK) / 2)
	batch.add(
		shared.body,
		prism(
			[
				[-190, 6],
				[-193, 31],
				[196, 31],
				[176, 6],
			],
			196,
			2,
		),
	)
	for (const x of [-131, 131]) {
		for (const z of [-160, 186]) {
			batch.add(
				shared.silver,
				revolve(
					[
						[
							[28, 1.2],
							[30.2, 2.4],
							[31, 5],
							[31, 31],
						],
					],
					48,
				),
				x,
				0,
				z,
			)
			batch.add(shared.rubber, new THREE.CylinderGeometry(28.2, 28.2, 2, 32).translate(0, 1, 0), x, 0, z)
		}
	}
	// The seam between the top plate and the shell, and the top itself.
	batch.add(shared.pit, new THREE.BoxGeometry(W + 0.3, 0.9, FRONT - BACK - 6), 0, TOP - 7, (FRONT + BACK) / 2)
	printed(new THREE.PlaneGeometry(W - 4.4, FRONT - BACK - 4.4).rotateX(-Math.PI / 2), 0, TOP + 0.02, (FRONT + BACK) / 2)

	// Rear panel and its sockets. The print is drawn as seen from behind, so it is turned round to face -Z.
	const rear = face.uv(new THREE.PlaneGeometry(W - 6, REAR.h - 3).rotateX(-Math.PI / 2), 0, REAR.z0 + REAR.h / 2)
	rear.rotateX(-Math.PI / 2).rotateZ(Math.PI)
	batch.add(P, rear, 0, TOP - REAR.h / 2, BACK - 0.05)
	for (const x of [94.7, 81.5, 59]) {
		batch.add(shared.gold, barrel(4.1, 10, 20), x, TOP - 36.9, BACK)
		batch.add(shared.pit, barrel(2.6, 10.2, 12), x, TOP - 36.9, BACK)
	}
	batch.add(shared.control, swatch(slab(36, 19, 5, 1.5), INK.blue), 61, 8.5, -192.5)
	batch.add(shared.pit, new THREE.BoxGeometry(27, 12, 1), 61, 18, -195.2)
	batch.add(shared.pit, new THREE.BoxGeometry(62, 17, 1), -29, 18, -192.4)

	// The tilted display housing, its glass and the strip of soft keys above the screen.
	batch.add(
		shared.body,
		prism(
			[
				[HOUSING_Z, 80],
				[HOUSING_Z, LIP],
				[HOUSING_Z - SLOPE * Math.cos(TILT), 118],
				[-221.5, 90],
				[-199, 84],
			],
			230,
			1.6,
		),
	)
	const glassDepth = 122
	batch.add(shared.gloss, onSlope(new THREE.PlaneGeometry(224, glassDepth - 2).rotateX(-Math.PI / 2).translate(0, 0.12, HOUSING_Z - glassDepth / 2 - 0.5)))
	const strip = new THREE.PlaneGeometry(226, SLOPE - glassDepth - 2).rotateX(-Math.PI / 2).translate(0, 0.12, HOUSING_Z - (SLOPE + glassDepth) / 2)
	batch.add(P, onSlope(face.uv(strip)))
	for (const x of SOFT_X) batch.add(P, onSlope(face.uv(keycap(29.6, 1.6, 7.6, 0.5).translate(x, 0, HOUSING_Z - 134))))
	const display = screen(1280, 720)
	drawIdle(display.canvas.getContext('2d')!, index)
	const lcd = new THREE.MeshStandardMaterial({ color: 0x050506, roughness: 0.5, emissive: 0xffffff, emissiveMap: display.texture, emissiveIntensity: 0.95 })
	const lcdMesh = new THREE.Mesh(onSlope(new THREE.PlaneGeometry(199, 112).rotateX(-Math.PI / 2).translate(0, 0.3, HOUSING_Z - 64)), lcd)
	lcdMesh.userData.dynamic = true
	group.add(lcdMesh)

	// Media and transport keys, left of the jog wheel.
	dome(-127.6, -167.8, 5.2)
	dome(-140, -109.7, 4)
	key(-149.9, -89.5, 14, 6.5, 1.6)
	key(-130, -89.5, 14, 6.5, 1.6)
	key(-145.7, -58, 21, 11)
	for (const x of HOT_X) key(x, -58, 21, 12, 2.6)
	for (const x of [-147.6, -122, -91.7]) dome(x, -33.4, 7.8, 2.4)
	for (const x of [-147.6, -122]) {
		dome(x, -6.8, 4.7)
		key(x, 16.9, 14, 11)
	}
	batch.add(shared.control, swatch(slab(13, 7, 5.5, 1.2), INK.black), -146.5, TOP - 2, 50.7)
	for (const z of [87.9, 114.7]) {
		for (const dir of [-1, 1]) dome(-137.5 + dir * 10.1, z, 6.5, 2.2)
	}

	// Browse, memory, jog and sync controls, right of the display and the jog wheel.
	for (const z of [-171, -109]) {
		key(121.6, z, 15.5, 13)
		key(139.1, z, 15.5, 13)
	}
	batch.add(
		shared.silver,
		revolve(
			[
				[
					[21.5, 0],
					[21.5, 2.2],
					[19.5, 3.4],
					[17, 3.4],
				],
			],
			48,
		),
		130.4,
		TOP,
		-140,
	)
	batch.add(shared.control, knob(15.5, 21, { flutes: 24, taper: 0.9, pointer: false, segments: 96 }), 130.4, TOP + 1.5, -140)
	batch.add(shared.control, knob(5.2, 13.5, { flutes: 10 }), 137.4, TOP, -57.8)
	batch.add(shared.control, knob(4.8, 12.5, { flutes: 10 }), 90.7, TOP, -4.9)
	for (const dir of [-1, 1]) dome(54.9 + dir * 9, -33.4, 4.3)
	dome(85.3, -33.4, 7, 2.4)
	dome(103.6, -33.4, 4.3)
	key(146.6, -33.4, 15, 11.5)
	key(127.1, -4.2, 14.5, 11)
	key(147.1, -4.2, 14.5, 11)
	key(137.1, 12.2, 20, 7.5)
	dome(137.2, 45.6, 4)
	dome(137.2, 69.1, 4)
	dome(106.2, TEMPO.z, 5)

	// Jog wheel: a ring light and the centre display stay put, the wheel turns round them.
	const jogBase = TOP + 1.2
	const ring = mat.lamp(0xf4f6ff, 0.25)
	const ringMesh = new THREE.Mesh(
		revolve(
			[
				[
					[109.6, 0],
					[109.6, 1.4],
					[108.6, 2.2],
					[105.2, 2.2],
					[104.2, 1.4],
				],
			],
			128,
		),
		ring,
	)
	ringMesh.position.set(0, TOP, JOG_Z)
	ringMesh.userData.dynamic = true
	group.add(ringMesh)
	batch.add(shared.pit, new THREE.CylinderGeometry(36.9, 36.9, 14.6, 64, 1, true).translate(0, 7.3, 0), 0, jogBase, JOG_Z)
	printed(new THREE.CircleGeometry(37, 72).rotateX(-Math.PI / 2), 0, jogBase + 14.6, JOG_Z)

	const jog = tag(new THREE.Group(), `jog:${index}`)
	jog.position.set(0, jogBase, JOG_Z)
	jog.add(new THREE.Mesh(jogRim(), shared.control))
	jog.add(
		new THREE.Mesh(
			revolve(
				[
					[
						[82, 16.6],
						[39.2, 16.6],
					],
				],
				128,
			),
			shared.platter,
		),
	)
	jog.add(
		new THREE.Mesh(
			revolve(
				[
					[
						[83.4, 16.3],
						[82.8, 16.75],
						[82, 16.6],
					],
					[
						[39.2, 16.6],
						[38.4, 16.8],
						[37.5, 16.3],
						[37.5, 14],
					],
				],
				128,
			),
			shared.silver,
		),
	)
	// The playhead marker in the centre display turns with the wheel, as it does on the real player.
	jog.add(mesh(new THREE.RingGeometry(20.5, 25.2, 64, 1, 0.75, TAU - 0.3).rotateX(-Math.PI / 2), shared.marker, 0, 14.75, 0))
	group.add(jog)

	// CUE and PLAY/PAUSE: a metal button inside a ring of light.
	const lamps: THREE.MeshStandardMaterial[] = []
	for (const [name, z, colour] of [
		['cue', 153, 0xff9a1c],
		['play', 199.3, 0x35e05a],
	] as const) {
		const part = tag(new THREE.Group(), `${name}:${index}`)
		part.position.set(-137.5, TOP - 1, z)
		part.add(new THREE.Mesh(face.uv(button(14, 4.6, 64), -137.5, z), P))
		const lamp = mat.lamp(colour, 1)
		lamps.push(lamp)
		part.add(
			new THREE.Mesh(
				revolve(
					[
						[
							[18.2, 0],
							[18.2, 2.3],
							[17.5, 3],
							[15.4, 3],
							[14.7, 2.3],
							[14.7, 0],
						],
					],
					64,
				),
				lamp,
			),
		)
		group.add(part)
	}

	// Tempo slider.
	const tempo = tag(new THREE.Mesh(faderCap(21, 12.5, 9.5), shared.control), `tempo:${index}`)
	tempo.position.set(TEMPO.x, TOP, TEMPO.z)
	group.add(tempo)

	batch.into(group)
	return { group, jog, tempo, screen: display, cue: lamps[0], play: lamps[1], ring }
}
