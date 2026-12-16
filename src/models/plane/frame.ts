// The airframe's coordinate frame, the wing's shape, and the materials every part shares.
//
// Parts are built in the airframe frame: origin at the centre of the main axle, Z along the fuselage
// datum towards the nose, Y up, X to the pilot's left. On the ground the datum sits 6 degrees
// nose-up (measured off the three-view in the 172S handbook), so plane.ts pitches the whole
// airframe by PITCH about the main axle.
import * as THREE from 'three'
import { mat, printed } from '../kit'
import { DEG, clamp, lerp, naca, v3 } from './shape'

export const PITCH = 6 * DEG
/** Height of the main axle above the ground: the rolling radius of a 6.00-6 tyre. */
export const AXLE = 0.215
const cosP = Math.cos(PITCH)
const sinP = Math.sin(PITCH)

/** A point read off the handbook's side view (metres ahead of the main axle, metres above the ground) in the airframe frame, as [z, y]. */
export function D(z: number, y: number): [number, number] {
	const dy = y - AXLE
	return [z * cosP + dy * sinP, -z * sinP + dy * cosP]
}

/** The thrust line and the front of the cowling. */
export const NOSE = { axisY: 0.9, ringZ: 2.4, ringR: 0.146, firewall: 1.372 }

/** The wing: 64 in chord to the strut station, tapering to 44 in; NACA 2412 washing out to 0012. */
export const WING = {
	root: 0.5,
	kink: 2.55,
	tip: 5.27,
	chord: 1.626,
	tipChord: 1.118,
	leZ: 0.829,
	leY: 1.617,
	sweep: 0.145,
	dihedral: 1.733 * DEG,
	incidence: 1.5 * DEG,
	washout: 3 * DEG,
}

export function wingAt(x: number): { z: number; y: number; chord: number; incidence: number; camber: number } {
	const out = clamp((x - WING.kink) / (WING.tip - WING.kink), 0, 1.2)
	return {
		z: WING.leZ - WING.sweep * out,
		y: WING.leY + (x - 0.55) * Math.tan(WING.dihedral),
		chord: lerp(WING.chord, WING.tipChord, out),
		incidence: WING.incidence - WING.washout * out,
		camber: 0.02 * (1 - Math.min(out, 1)),
	}
}

/** A point on the wing surface x metres from the centreline at chord fraction s, `lift` metres off the skin. */
export function wingPoint(x: number, s: number, upper: boolean, lift = 0): THREE.Vector3 {
	const w = wingAt(x)
	const along = s * w.chord
	const up = naca(clamp(s, 0, 1), upper, 0.12, w.camber) * w.chord + (upper ? lift : -lift)
	const c = Math.cos(w.incidence)
	const n = Math.sin(w.incidence)
	return v3(x, w.y - along * n + up * c, w.z - along * c - up * n)
}

/** Multiply a geometry's texture coordinates, to turn LoftGeometry's 0..1 into metres. */
export function scaleUV(geometry: THREE.BufferGeometry, u: number, v: number): THREE.BufferGeometry {
	const uv = geometry.getAttribute('uv')
	for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * u, uv.getY(i) * v)
	return geometry
}

const WHITE = 0xf0f0ea

/** Riveted skin: one rib bay wide (u) by once round the section (v). Returns the colour and the relief. */
function rivets(): [THREE.CanvasTexture, THREE.CanvasTexture] {
	const rows = [0.045, 0.1, 0.16, 0.22, 0.28, 0.34, 0.4, 0.44, 0.56, 0.6, 0.66, 0.72, 0.78, 0.84, 0.9, 0.955]
	const seams = [0.1, 0.34, 0.66, 0.9]
	const draw = (relief: boolean) => (pen: CanvasRenderingContext2D) => {
		const w = pen.canvas.width
		const h = pen.canvas.height
		pen.fillStyle = relief ? '#808080' : '#ffffff'
		pen.fillRect(0, 0, w, h)
		// Skin laps: along the rib at the tile edge and along the spars.
		pen.fillStyle = relief ? '#5a5a5a' : '#c9cccf'
		pen.fillRect(0, 0, 1.5, h)
		for (const v of seams) pen.fillRect(0, v * h, w, 1.5)
		const dot = (x: number, y: number) => {
			if (relief) {
				pen.fillStyle = '#c8c8c8'
				pen.beginPath()
				pen.arc(x, y, 2.1, 0, Math.PI * 2)
				pen.fill()
			} else {
				pen.fillStyle = 'rgba(120,126,132,0.55)'
				pen.beginPath()
				pen.arc(x + 0.5, y + 0.6, 2, 0, Math.PI * 2)
				pen.fill()
				pen.fillStyle = '#f4f5f6'
				pen.beginPath()
				pen.arc(x, y, 1.5, 0, Math.PI * 2)
				pen.fill()
			}
		}
		for (let y = 8; y < h; y += 16) for (const x of [5, w - 5]) dot(x, y)
		for (const v of rows) for (let x = 12; x < w - 8; x += 16) dot(x, v * h + (seams.includes(v) ? 5 : 0))
	}
	const make = (relief: boolean) => {
		const texture = printed(256, 2048, draw(relief))
		texture.wrapS = texture.wrapT = THREE.RepeatWrapping
		texture.repeat.set(1 / 0.46, 1)
		if (relief) texture.colorSpace = THREE.NoColorSpace
		return texture
	}
	return [make(false), make(true)]
}

/** The beaded skins of the flaps, ailerons, elevator and rudder: one bead every 2.5 inches along u (in metres). */
function beads(): THREE.CanvasTexture {
	const texture = printed(128, 4, (pen) => {
		for (let x = 0; x < 128; x++) {
			const t = Math.abs(x / 128 - 0.5) / 0.2
			const height = t < 1 ? 0.5 + 0.5 * Math.cos(Math.PI * t) : 0
			const level = Math.round(70 + 150 * height)
			pen.fillStyle = `rgb(${level},${level},${level})`
			pen.fillRect(x, 0, 1, 4)
		}
	})
	texture.wrapS = texture.wrapT = THREE.RepeatWrapping
	texture.repeat.set(1 / 0.0635, 1)
	texture.colorSpace = THREE.NoColorSpace
	return texture
}

/**
 * Every plain-coloured part shares one material, so that the whole aircraft merges into a few
 * draw calls: the colour, roughness and metalness come from a swatch in an atlas, picked by the
 * part's texture coordinates. The top of the atlas holds the cabin's printed surfaces.
 */
const SWATCHES = {
	liner: [0xb9b6ad, 0.85, 0], trim: [0x8d8a82, 0.8, 0], carpet: [0x3d3f42, 0.95, 0], leather: [0x73767b, 0.6, 0], leatherDark: [0x3b3e44, 0.66, 0],
	black: [0x141416, 0.5, 0], matte: [0x0c0c0d, 0.92, 0], grey: [0x55585c, 0.7, 0], primer: [0x70756b, 0.8, 0], rubber: [0x111112, 0.92, 0],
	alu: [0xb4b7bb, 0.42, 1], cast: [0x8d9093, 0.62, 1], steel: [0x8a8c8f, 0.35, 1], chrome: [0xd8dadd, 0.12, 1], darkMetal: [0x2c2d30, 0.5, 1],
	stainless: [0xa9aaa7, 0.3, 1], engine: [0x47525d, 0.45, 0], exhaust: [0x6b5a4c, 0.6, 1], scat: [0xc8571a, 0.8, 0], red: [0xb3261e, 0.5, 0],
	yellow: [0xd9a400, 0.5, 0], copper: [0xb87333, 0.4, 1], white: [0xeeeee8, 0.5, 0], blue: [0x2c4f8c, 0.5, 0], cream: [0xd8d4c8, 0.7, 0],
	navRed: [0xf02a1c, 0.15, 0], navGreen: [0x12d27a, 0.15, 0], navWhite: [0xf2f2ea, 0.15, 0], glare: [0x1b1c1e, 0.95, 0], stripe: [0x5b7080, 0.4, 0],
} as const
export type Swatch = keyof typeof SWATCHES
const NAMES = Object.keys(SWATCHES) as Swatch[]
const ATLAS = 2048
const CELL = 32

/** Give a geometry one flat colour from the atlas. */
export function tint<T extends THREE.BufferGeometry>(geometry: T, swatch: Swatch): T {
	const count = geometry.getAttribute('position').count
	const u = ((NAMES.indexOf(swatch) + 0.5) * CELL) / ATLAS
	const v = (CELL * 0.5) / ATLAS
	const uv = new Float32Array(count * 2)
	for (let i = 0; i < count; i++) uv.set([u, v], i * 2)
	geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
	return geometry
}

/** Map a geometry's 0..1 texture coordinates onto a rectangle of the atlas, given in pixels from its top left. */
export function printedOn<T extends THREE.BufferGeometry>(geometry: T, x: number, y: number, width: number, height: number): T {
	const uv = geometry.getAttribute('uv')
	for (let i = 0; i < uv.count; i++) uv.setXY(i, (x + uv.getX(i) * width) / ATLAS, 1 - (y + (1 - uv.getY(i)) * height) / ATLAS)
	return geometry
}

/** Give a geometry the fuselage paint's plain white. */
export function white<T extends THREE.BufferGeometry>(geometry: T): T {
	const count = geometry.getAttribute('position').count
	const uv = new Float32Array(count * 2)
	for (let i = 0; i < count; i++) uv.set([0.001, 0.999], i * 2)
	geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
	return geometry
}

function lamp(lens: THREE.ColorRepresentation, light: THREE.ColorRepresentation): THREE.MeshStandardMaterial {
	const material = mat.lamp(light, 0)
	material.color.set(lens)
	material.roughness = 0.15
	return material
}

function build() {
	const [rivetMap, rivetRelief] = rivets()
	const skin = mat.paint(WHITE, { rough: 0.36 })
	skin.map = rivetMap
	skin.bumpMap = rivetRelief
	skin.bumpScale = 0.6

	const atlas = printed(ATLAS, ATLAS, (pen) => {
		pen.fillStyle = '#808080'
		pen.fillRect(0, 0, ATLAS, ATLAS)
		NAMES.forEach((name, i) => {
			pen.fillStyle = `#${SWATCHES[name][0].toString(16).padStart(6, '0')}`
			pen.fillRect(i * CELL, ATLAS - CELL, CELL, CELL)
		})
	})
	atlas.anisotropy = 16
	// Roughness in green and metalness in blue, laid out like the atlas. Printed surfaces are satin.
	const finish = printed(ATLAS / 4, ATLAS / 4, (pen) => {
		pen.fillStyle = 'rgb(0,140,0)'
		pen.fillRect(0, 0, ATLAS / 4, ATLAS / 4)
		NAMES.forEach((name, i) => {
			pen.fillStyle = `rgb(0,${Math.round(SWATCHES[name][1] * 255)},${SWATCHES[name][2] * 255})`
			pen.fillRect((i * CELL) / 4, (ATLAS - CELL) / 4, CELL / 4, CELL / 4)
		})
	})
	finish.colorSpace = THREE.NoColorSpace
	const parts = new THREE.MeshStandardMaterial({ map: atlas, roughnessMap: finish, metalnessMap: finish, roughness: 1, metalness: 1 })
	// The three navigation lights: the lens colour is the swatch, and the light is the same colour.
	const nav = new THREE.MeshStandardMaterial({ map: atlas, color: 0x777777, roughness: 0.15, emissiveMap: atlas, emissive: 0xffffff, emissiveIntensity: 0 })

	// Control surfaces: colour from the atlas, and the beads from a second set of texture coordinates.
	const beaded = mat.paint(0xffffff, { rough: 0.36 })
	beaded.map = atlas
	beaded.bumpMap = beads()
	beaded.bumpMap.channel = 1
	beaded.bumpScale = 3

	return {
		/** Fuselage paint; fuselage.ts gives it the livery. Plain white parts use it through `white`. */
		livery: mat.paint(0xffffff, { rough: 0.36 }),
		/** Riveted wing and tail skins, and the beaded skins of the control surfaces. */
		skin,
		beaded,
		/** Seen from outside only, so the view out of the cabin stays clear. */
		glass: new THREE.MeshPhysicalMaterial({ color: 0x24343a, roughness: 0.03, metalness: 0, transparent: true, opacity: 0.3, depthWrite: false, clearcoat: 1, clearcoatRoughness: 0.02 }),
		/** Everything else, coloured by `tint`. */
		parts,
		atlas,
		nav,
		strobe: lamp(0xdfe4e6, 0xffffff),
		beacon: lamp(0x8a1a14, 0xff2412),
		landing: lamp(0xd9dcd8, 0xfff1d6),
	}
}

let made: ReturnType<typeof build> | undefined
/** The materials, made on first use (they need a document for their canvases). */
export function materials(): ReturnType<typeof build> {
	return (made ??= build())
}

/** Add a mesh in the shared parts material, coloured by a swatch. */
export function part(parent: THREE.Object3D, geometry: THREE.BufferGeometry, swatch: Swatch, position?: THREE.Vector3, rotation?: [number, number, number]): THREE.Mesh {
	const object = new THREE.Mesh(tint(geometry, swatch), materials().parts)
	if (position) object.position.copy(position)
	if (rotation) object.rotation.set(rotation[0], rotation[1], rotation[2])
	parent.add(object)
	return object
}

/** Add a mesh in plain white paint. */
export function painted(parent: THREE.Object3D, geometry: THREE.BufferGeometry, position?: THREE.Vector3, rotation?: [number, number, number]): THREE.Mesh {
	const object = new THREE.Mesh(white(geometry), materials().livery)
	if (position) object.position.copy(position)
	if (rotation) object.rotation.set(rotation[0], rotation[1], rotation[2])
	parent.add(object)
	return object
}
