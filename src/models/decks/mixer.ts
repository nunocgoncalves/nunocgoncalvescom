// The DJM-900NXS2 mixer. Built in millimetres about the centre of its footprint, standing on
// y = 0, and scaled to metres. +Z is the DJ's side.
import * as THREE from 'three'
import { mat, printed, tag } from '../kit'
import { Batch, INK, barrel, button, faderCap, keycap, knob, revolve, slab, swatch, turn, type Panel, type Shared } from './parts'
import { CH, CROSS, FADER_TRAVEL, FX_X, LEFT_X, MASTER_X, MD, METER, MW, ROW } from './mixerFace'

export const TOP = 88
const BACK = -MD / 2

export interface Mixer {
	group: THREE.Group
	/** Move a control by the name `Decks.setControl` takes. Value from 0 to 1. */
	set(name: string, value: number): void
	/** Light a meter: channel 1 to 4, or 0 for the master. */
	level(channel: number, level: number): void
}

/** A column of LED segments, lowest first, so a draw range lights it from the bottom up. */
function meterGeometry(columns: number[]): THREE.BufferGeometry {
	const positions: number[] = []
	const normals: number[] = []
	const uvs: number[] = []
	const w = METER.w / 2
	const d = METER.d / 2
	for (let i = 0; i < METER.count; i++) {
		const z = METER.z0 - i * METER.pitch
		const u = i >= 14 ? 5 / 6 : i >= 11 ? 0.5 : 1 / 6
		for (const x of columns) {
			positions.push(x - w, 0, z - d, x - w, 0, z + d, x + w, 0, z + d, x - w, 0, z - d, x + w, 0, z + d, x + w, 0, z - d)
			for (let k = 0; k < 6; k++) {
				normals.push(0, 1, 0)
				uvs.push(u, 0.5)
			}
		}
	}
	const geometry = new THREE.BufferGeometry()
	geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
	geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
	geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
	geometry.setDrawRange(0, 0)
	return geometry
}

export function buildMixer(shared: Shared, face: Panel): Mixer {
	const group = new THREE.Group()
	group.scale.setScalar(0.001)
	const batch = new Batch()
	const P = face.material
	const onFace = (geometry: THREE.BufferGeometry, x: number, y: number, z: number) => batch.add(P, face.uv(geometry, x, z), x, y, z)
	const key = (x: number, z: number, w: number, d: number, h = 2.2) => onFace(keycap(w, h + 1, d, 0.7), x, TOP - 1, z)
	const dome = (x: number, z: number, r: number, h = 2.2) => onFace(button(r, h + 1, r < 6 ? 16 : 32), x, TOP - 1, z)
	const fixed = (geometry: THREE.BufferGeometry, x: number, z: number) => batch.add(shared.control, geometry.clone(), x, TOP, z)

	// Chassis, feet and the printed top.
	batch.add(shared.body, slab(MW, TOP - 9, MD, 2.2, 2), 0, 9, 0)
	batch.add(shared.pit, new THREE.BoxGeometry(MW + 0.3, 0.8, MD - 6), 0, TOP - 4, 0)
	for (const x of [-140, 140]) {
		for (const z of [-165, 165]) batch.add(shared.rubber, new THREE.CylinderGeometry(11, 12, 9.5, 24).translate(0, 4.75, 0), x, 0, z)
	}
	onFace(new THREE.PlaneGeometry(MW - 3.6, MD - 3.6).rotateX(-Math.PI / 2), 0, TOP + 0.02, 0)

	// Rear panel: line and phono inputs for four channels, master, booth, send and return, power.
	const socket = (x: number, y: number, radius: number, length: number, material: THREE.Material = shared.gold) => {
		batch.add(material, barrel(radius, length, 16), x, y, BACK)
		batch.add(shared.pit, barrel(radius * 0.62, length + 0.2, 10), x, y, BACK)
	}
	for (const x of [35.7, -4.3, -44.2, -84.2]) {
		for (const dx of [0, 14.2]) {
			socket(x + dx, 67, 4.2, 9)
			socket(x + dx, 53, 4.2, 9)
		}
	}
	for (const x of [1.9, -12.6]) {
		socket(x, 34, 4.2, 9)
		socket(x, 20, 4.2, 9)
	}
	for (const x of [-102.7, -127.6, -141.8]) socket(x, 20, 4.2, 9)
	for (const x of [-127.6, -141.8]) socket(x, 34, 4.2, 9)
	for (const x of [54.2, 28.4]) socket(x, 26, 11, 5, shared.silver)
	for (const [x, y] of [
		[-31.9, 20],
		[-51.2, 20],
		[98.9, 53],
		[80.2, 53],
		[98.9, 20],
		[80.2, 20],
		[-104.8, 53],
	]) {
		socket(x, y, 6.2, 7, shared.steel)
	}
	socket(-137.8, 61, 11.5, 5, shared.silver)
	batch.add(shared.pit, new THREE.BoxGeometry(16, 13, 2), -83.4, 21.5, BACK - 0.6)
	batch.add(shared.pit, new THREE.BoxGeometry(34, 22, 2), 137.8, 21, BACK - 0.6)
	batch.add(shared.control, swatch(slab(17, 19, 5, 1.2), INK.grey), 137, 37, BACK - 1.5)

	// The controls a DJ plays, each its own tagged part.
	const controls = new Map<string, (value: number) => void>()
	const rotary = (name: string, geometry: THREE.BufferGeometry, x: number, z: number) => {
		const part = tag(new THREE.Mesh(geometry, shared.control), name)
		part.position.set(x, TOP, z)
		group.add(part)
		controls.set(name, (value) => turn(part, value))
	}
	const trim = knob(5.6, 15.5, { flutes: 10, segments: 40 })
	const eq = knob(7, 17.5, { flutes: 12, segments: 48 })
	const color = knob(9.6, 18.5, { flutes: 16, segments: 64, taper: 0.88 })
	const small = knob(6.3, 16, { flutes: 10, segments: 40 })
	const mic = knob(5.2, 14, { flutes: 10, segments: 40 })
	const selector = knob(7.4, 10.5, { flutes: 0, taper: 0.92, bar: true, segments: 40 })
	const cap = faderCap(20, 11.5, 10)
	const lever = swatch(slab(4.4, 6.4, 5.6, 1), INK.lightGrey)

	CH.forEach((x, c) => {
		const n = c + 1
		const select = selector.clone().rotateY(0.63 - (c % 2) * 0.42)
		fixed(select, x, ROW.select)
		rotary(`trim:${n}`, trim, x, ROW.trim)
		rotary(`hi:${n}`, eq, x, ROW.hi)
		rotary(`mid:${n}`, eq, x, ROW.mid)
		rotary(`low:${n}`, eq, x, ROW.low)
		rotary(`color:${n}`, color, x, ROW.color)
		key(x, ROW.cue, 25, 9, 2.6)
		fixed(lever, x, ROW.assign)

		const fader = tag(new THREE.Mesh(cap, shared.control), `fader:${n}`)
		group.add(fader)
		const slide = (value: number) => fader.position.set(x, TOP, ROW.fader + (0.5 - value) * FADER_TRAVEL)
		controls.set(`fader:${n}`, slide)
		slide(0)
	})
	rotary('master', small, MASTER_X, ROW.select)

	const crossfader = tag(new THREE.Mesh(faderCap(21, 9.5, 10).rotateY(Math.PI / 2), shared.control), 'crossfader')
	group.add(crossfader)
	const cross = (value: number) => crossfader.position.set(CROSS.x + (value - 0.5) * CROSS.travel, TOP, CROSS.z)
	controls.set('crossfader', cross)
	cross(0.5)

	// Everything else on the panel.
	fixed(small, MASTER_X, ROW.color)
	fixed(small, MASTER_X, 61.8)
	key(MASTER_X, ROW.cue, 25, 9, 2.6)
	for (const [z, dx] of [
		[92.6, -3.4],
		[115.9, 0],
		[ROW.assign, 0],
	]) {
		fixed(lever, MASTER_X + dx, z)
	}
	for (const x of [-150.2, -120.6]) key(x, -137.6, 12, 8, 1.6)
	fixed(mic, -148, -107)
	fixed(mic, -123.4, -107)
	fixed(mic, LEFT_X, -87.6)
	fixed(mic, LEFT_X, -68.8)
	fixed(lever, LEFT_X - 4.6, -49)
	for (let i = 0; i < 6; i++) key(LEFT_X + ((i % 3) - 1) * 17.4, i < 3 ? -17.2 : 3.8, 12.6, 10.4, 2.4)
	fixed(small, LEFT_X, 28.3)
	key(LEFT_X, 55.4, 15, 10)
	fixed(lever, LEFT_X + 3.6, 77.4)
	fixed(small, LEFT_X, 100.9)
	fixed(small, LEFT_X, 129.3)
	for (const [z, radius] of [
		[161.1, 4.6],
		[178.9, 6.4],
	]) {
		batch.add(
			shared.silver,
			revolve(
				[
					[
						[radius, 0],
						[radius, 1.2],
						[radius - 0.5, 1.6],
						[radius - 1.5, 1.6],
						[radius - 1.5, 0],
					],
				],
				24,
			),
			LEFT_X,
			TOP,
			z,
		)
	}
	fixed(lever, 119.6 - 2.2, -171.6)
	fixed(lever, 119.6 + 2.2, -156)
	fixed(small, 119.4, -134)
	dome(149, -134, 11.6, 3)
	for (const dir of [-1, 1]) key(FX_X + dir * 17.2, -23.2, 14, 8, 2)
	dome(111.7, -3.4, 4.2, 1.8)
	dome(FX_X, -6, 9.2, 2.6)
	dome(150.6, -3.4, 4.2, 1.8)
	for (let i = 0; i < 3; i++) key(FX_X + (i - 1) * 19.2, 19.2, 14.5, 8.4, 2)
	fixed(selector.clone().rotateY(1.2), FX_X - 0.5, 44.3)
	fixed(selector.clone().rotateY(0.25), FX_X - 0.5, 73.9)
	fixed(knob(7.4, 15, { flutes: 18, pointer: false, segments: 54, taper: 0.9 }), FX_X, 104)
	fixed(small, FX_X - 0.5, 137.2)
	dome(FX_X, 170.6, 12.4, 3)

	// LED meters: lit segments are drawn over the dark ones printed on the panel.
	const colours = printed(3, 1, (pen) => {
		;['#39e85c', '#ffa41c', '#ff3b30'].forEach((colour, i) => {
			pen.fillStyle = colour
			pen.fillRect(i, 0, 1, 1)
		})
	})
	colours.magFilter = colours.minFilter = THREE.NearestFilter
	colours.generateMipmaps = false
	const led = mat.lamp(0xffffff, 1)
	led.emissiveMap = colours
	const meters = [METER.master, ...CH.map((x) => [x + METER.dx])].map((columns) => {
		const meter = new THREE.Mesh(meterGeometry(columns), led)
		meter.position.y = TOP + 0.2
		meter.userData.dynamic = true
		meter.frustumCulled = false
		group.add(meter)
		return { geometry: meter.geometry, step: columns.length * 6 }
	})

	batch.into(group)
	return {
		group,
		set(name, value) {
			controls.get(name)?.(THREE.MathUtils.clamp(value, 0, 1))
		},
		level(channel, level) {
			const meter = meters[channel]
			if (meter) meter.geometry.setDrawRange(0, Math.round(THREE.MathUtils.clamp(level, 0, 1) * METER.count) * meter.step)
		},
	}
}
