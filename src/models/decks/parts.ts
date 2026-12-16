// Shared building blocks for the DJ booth: materials, printed panels and the geometry helpers
// the players and the mixer both use. Inside a player or the mixer one unit is a millimetre;
// their groups are scaled by 0.001.
import * as THREE from 'three'
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry, mat, printed, screen } from '../kit'

export const TAU = Math.PI * 2
export const FONT = '"Helvetica Neue", Helvetica, Arial, "Liberation Sans", sans-serif'
export const LEGEND = '#cfcfcf'

export type Pen = CanvasRenderingContext2D
export type Shape = (pen: Pen) => void

export const circle =
	(x: number, z: number, r: number): Shape =>
	(pen) =>
		pen.arc(x, z, r, 0, TAU)

export const rect =
	(x: number, z: number, w: number, d: number, radius = 0): Shape =>
	(pen) =>
		pen.roundRect(x - w / 2, z - d / 2, w, d, Math.min(radius, w / 2, d / 2))

export const ring =
	(x: number, z: number, inner: number, outer: number): Shape =>
	(pen) => {
		pen.arc(x, z, outer, 0, TAU)
		pen.moveTo(x + inner, z)
		pen.arc(x, z, inner, 0, TAU, true)
	}

/** A triangle pointing right (dir 1) or left (dir -1). */
export const arrow =
	(x: number, z: number, size: number, dir: number): Shape =>
	(pen) => {
		pen.moveTo(x + dir * size * 0.6, z)
		pen.lineTo(x - dir * size * 0.5, z - size * 0.62)
		pen.lineTo(x - dir * size * 0.5, z + size * 0.62)
		pen.closePath()
	}

/** Collects geometry by material, then adds one mesh per material to a parent. Geometry passed in is moved, so pass fresh geometry. */
export class Batch {
	private readonly lists = new Map<THREE.Material, THREE.BufferGeometry[]>()

	add(material: THREE.Material, geometry: THREE.BufferGeometry, x = 0, y = 0, z = 0): this {
		if (x !== 0 || y !== 0 || z !== 0) geometry.translate(x, y, z)
		const list = this.lists.get(material)
		if (list) list.push(geometry)
		else this.lists.set(material, [geometry])
		return this
	}

	into(parent: THREE.Object3D): void {
		for (const [material, list] of this.lists) parent.add(new THREE.Mesh(join(list), material))
	}
}

export interface TextStyle {
	colour?: string
	weight?: number
	align?: CanvasTextAlign
	rotate?: number
	lit?: number
}

/**
 * Draws the legends of a panel. Coordinates are the device's own X and Z in millimetres, as
 * seen from above. Anything drawn with `lit` above zero is also drawn on the panel's emissive
 * layer at that strength, so it shows as an LED or a backlit legend.
 */
export class Print {
	constructor(
		private readonly pen: Pen,
		private readonly glow: Pen,
	) {}

	both(lit: number, draw: (pen: Pen) => void): void {
		draw(this.pen)
		if (lit <= 0) return
		this.glow.globalAlpha = lit
		draw(this.glow)
		this.glow.globalAlpha = 1
	}

	fill(colour: string, shape: Shape, lit = 0): void {
		this.both(lit, (pen) => {
			pen.fillStyle = colour
			pen.beginPath()
			shape(pen)
			pen.fill()
		})
	}

	/** Fill a shape on the face and black out whatever was lit beneath it. */
	cover(colour: string, shape: Shape): void {
		this.fill(colour, shape)
		this.glow.fillStyle = '#000'
		this.glow.beginPath()
		shape(this.glow)
		this.glow.fill()
	}

	stroke(colour: string, width: number, shape: Shape, lit = 0): void {
		this.both(lit, (pen) => {
			pen.strokeStyle = colour
			pen.lineWidth = width
			pen.beginPath()
			shape(pen)
			pen.stroke()
		})
	}

	line(colour: string, width: number, x0: number, z0: number, x1: number, z1: number, lit = 0): void {
		this.stroke(
			colour,
			width,
			(pen) => {
				pen.moveTo(x0, z0)
				pen.lineTo(x1, z1)
			},
			lit,
		)
	}

	text(text: string, x: number, z: number, size: number, { colour = LEGEND, weight = 600, align = 'center', rotate = 0, lit = 0 }: TextStyle = {}): void {
		this.both(lit, (pen) => {
			pen.save()
			pen.translate(x, z)
			if (rotate) pen.rotate(rotate)
			pen.font = `${weight} ${size}px ${FONT}`
			pen.fillStyle = colour
			pen.textAlign = align
			pen.textBaseline = 'middle'
			pen.fillText(text, 0, 0)
			pen.restore()
		})
	}

	/** Text along a circle. `at` is the angle of its middle, clockwise from straight up; `flip` reads along the bottom. */
	arc(text: string, x: number, z: number, radius: number, at: number, size: number, { colour = LEGEND, weight = 600, lit = 0, flip = false } = {}): void {
		this.both(lit, (pen) => {
			pen.font = `${weight} ${size}px ${FONT}`
			pen.fillStyle = colour
			pen.textAlign = 'center'
			pen.textBaseline = 'middle'
			const widths = [...text].map((letter) => pen.measureText(letter).width + size * 0.1)
			const dir = flip ? -1 : 1
			let angle = at - (dir * widths.reduce((sum, w) => sum + w, 0)) / 2 / radius
			;[...text].forEach((letter, i) => {
				angle += (dir * widths[i]) / 2 / radius
				pen.save()
				pen.translate(x + radius * Math.sin(angle), z - radius * Math.cos(angle))
				pen.rotate(flip ? angle + Math.PI : angle)
				pen.fillText(letter, 0, 0)
				pen.restore()
				angle += (dir * widths[i]) / 2 / radius
			})
		})
	}

	/** The scale of dots around a knob. */
	dots(x: number, z: number, radius: number, count = 11, sweep = 300, size = 0.32, colour = LEGEND): void {
		for (let i = 0; i < count; i++) {
			const angle = THREE.MathUtils.degToRad((i / (count - 1) - 0.5) * sweep)
			const big = i === 0 || i === count - 1 || i === (count - 1) / 2
			this.fill(colour, circle(x + radius * Math.sin(angle), z - radius * Math.cos(angle), big ? size * 1.5 : size))
		}
	}
}

export interface Panel {
	material: THREE.MeshStandardMaterial
	print: Print
	/** Map a geometry onto the panel from above. `dx` and `dz` are where its origin sits on the panel. */
	uv<T extends THREE.BufferGeometry>(geometry: T, dx?: number, dz?: number): T
}

/**
 * The printed top of a device: one texture, seen from above, that the faceplate and every button
 * on it share, so a legend is drawn where its button stands. Spans x0…x1 and z0…z1 millimetres.
 */
export function panel(x0: number, z0: number, x1: number, z1: number, density: number, { rough = 0.5, base = '#141416', grain = 0 } = {}): Panel {
	const face = screen(Math.round((x1 - x0) * density), Math.round((z1 - z0) * density))
	const glow = screen(Math.round(((x1 - x0) * density) / 2), Math.round(((z1 - z0) * density) / 2))
	const pen = face.canvas.getContext('2d')!
	const lit = glow.canvas.getContext('2d')!
	const { width, height } = face.canvas
	pen.fillStyle = base
	pen.fillRect(0, 0, width, height)
	if (grain > 0) {
		// Brushed hairlines running front to back.
		let seed = 11
		const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
		for (let i = 0; i < width * 3; i++) {
			pen.fillStyle = random() > 0.5 ? `rgba(255,255,255,${random() * grain})` : `rgba(0,0,0,${random() * grain * 2.5})`
			pen.fillRect(random() * width, random() * height, 1, 60 + random() * height * 0.3)
		}
	}
	lit.fillStyle = '#000'
	lit.fillRect(0, 0, glow.canvas.width, glow.canvas.height)
	pen.setTransform(density, 0, 0, density, -x0 * density, -z0 * density)
	lit.setTransform(density / 2, 0, 0, density / 2, (-x0 * density) / 2, (-z0 * density) / 2)
	const material = new THREE.MeshStandardMaterial({ map: face.texture, roughness: rough, emissive: 0xffffff, emissiveMap: glow.texture, emissiveIntensity: 1 })
	return {
		material,
		print: new Print(pen, lit),
		uv(geometry, dx = 0, dz = 0) {
			const position = geometry.getAttribute('position')
			const uv = geometry.getAttribute('uv')
			for (let i = 0; i < uv.count; i++) {
				uv.setXY(i, (position.getX(i) + dx - x0) / (x1 - x0), 1 - (position.getZ(i) + dz - z0) / (z1 - z0))
			}
			return geometry
		},
	}
}

/** Colours of the palette material that knobs, fader caps and the headphones share. */
export const PALETTE = ['#1b1b1e', '#ececec', '#26262a', '#a4a7ad', '#ff8a1c', '#09090a', '#3a3a3f', '#d0342c', '#1f55c8', '#131314', '#232326']
export const INK = { black: 0, white: 1, grey: 2, silver: 3, orange: 4, pit: 5, lightGrey: 6, red: 7, blue: 8, soft: 9, rim: 10 }

/** Point every UV of a geometry at one colour of the palette. */
export function swatch<T extends THREE.BufferGeometry>(geometry: T, index: number): T {
	const uv = geometry.getAttribute('uv')
	for (let i = 0; i < uv.count; i++) uv.setXY(i, (index + 0.5) / PALETTE.length, 0.5)
	return geometry
}

/**
 * Revolve profile strips about the Y axis. A strip is a list of [radius, y, flute] points and is
 * shaded smoothly; separate strips meet at a hard edge. Walk each strip up the outside and then
 * inwards across the top for normals that face out. `flutes` cuts that many grooves into the
 * points whose third number is above zero (the groove depth).
 */
export function revolve(strips: number[][][], segments = 48, flutes = 0): THREE.BufferGeometry {
	const positions: number[] = []
	const indices: number[] = []
	let base = 0
	for (const strip of strips) {
		for (const [radius, y, flute = 0] of strip) {
			for (let j = 0; j < segments; j++) {
				const angle = (j / segments) * TAU
				const r = radius - (flutes > 0 ? flute * (0.5 + 0.5 * Math.cos(angle * flutes)) : 0)
				positions.push(r * Math.cos(angle), y, r * Math.sin(angle))
			}
		}
		for (let i = 0; i < strip.length - 1; i++) {
			for (let j = 0; j < segments; j++) {
				const a = base + i * segments + j
				const b = a + segments
				const c = base + i * segments + ((j + 1) % segments)
				const d = c + segments
				indices.push(a, b, c, b, d, c)
			}
		}
		base += strip.length * segments
	}
	const geometry = new THREE.BufferGeometry()
	geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
	geometry.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((positions.length / 3) * 2), 2))
	geometry.setIndex(indices)
	geometry.computeVertexNormals()
	return geometry
}

/** Smooth the shading across every edge shallower than `angle` radians and keep the rest hard. */
export function soften(geometry: THREE.BufferGeometry, angle = 0.9): THREE.BufferGeometry {
	return toCreasedNormals(geometry, angle)
}

/**
 * A polygon of [z, y] points extruded along X and centred on X = 0. `bevel` rounds the edges
 * of the two end faces.
 */
export function prism(points: number[][], width: number, bevel = 0): THREE.BufferGeometry {
	const shape = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(-z, y)))
	const geometry = new THREE.ExtrudeGeometry(
		shape,
		bevel > 0
			? { depth: width - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2 }
			: { depth: width, bevelEnabled: false },
	)
	geometry.rotateY(Math.PI / 2).translate(-width / 2 + bevel, 0, 0)
	return bevel > 0 ? soften(geometry) : geometry
}

/** A box with rounded edges, standing on y = 0. */
export function slab(w: number, h: number, d: number, radius: number, segments = 1): THREE.BufferGeometry {
	return new RoundedBoxGeometry(w, h, d, segments, radius).translate(0, h / 2, 0)
}

/** A key cap standing on y = 0: a box whose top edges are chamfered. Far fewer triangles than `slab`. */
export function keycap(w: number, h: number, d: number, bevel = 0.6): THREE.BufferGeometry {
	const x = w / 2
	const z = d / 2
	const rings = [
		[x, 0, z],
		[x, h - bevel, z],
		[x - bevel, h, z - bevel],
	]
	const positions: number[] = []
	const corner = (ring: number[], k: number) => [k === 0 || k === 3 ? -ring[0] : ring[0], ring[1], k < 2 ? ring[2] : -ring[2]]
	for (let i = 0; i < 2; i++) {
		for (let k = 0; k < 4; k++) {
			const a = corner(rings[i], k)
			const b = corner(rings[i], (k + 1) % 4)
			const c = corner(rings[i + 1], (k + 1) % 4)
			const e = corner(rings[i + 1], k)
			positions.push(...a, ...b, ...c, ...a, ...c, ...e)
		}
	}
	const top = [0, 1, 2, 3].map((k) => corner(rings[2], k))
	positions.push(...top[0], ...top[1], ...top[2], ...top[0], ...top[2], ...top[3])
	const geometry = new THREE.BufferGeometry()
	geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
	geometry.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((positions.length / 3) * 2), 2))
	return soften(geometry, 0.9)
}

/** A cylinder lying along Z, from z = 0 to z = -length. */
export function barrel(radius: number, length: number, segments = 16): THREE.BufferGeometry {
	return new THREE.CylinderGeometry(radius, radius, length, segments).rotateX(Math.PI / 2).translate(0, 0, -length / 2)
}

/** A cable or bar that passes through the points. */
export function tube(points: number[][], radius: number, steps = 40, sides = 8): THREE.BufferGeometry {
	const curve = new THREE.CatmullRomCurve3(
		points.map(([x, y, z]) => new THREE.Vector3(x, y, z)),
		false,
		'centripetal',
	)
	return new THREE.TubeGeometry(curve, steps, radius, sides, false)
}

/** Join geometries that share a material into one. */
export function join(geometries: THREE.BufferGeometry[]): THREE.BufferGeometry {
	const plain = geometries.map((geometry) => {
		const flat = geometry.index ? geometry.toNonIndexed() : geometry
		for (const name of Object.keys(flat.attributes)) {
			if (name !== 'position' && name !== 'normal' && name !== 'uv') flat.deleteAttribute(name)
		}
		if (!flat.getAttribute('normal')) flat.computeVertexNormals()
		if (!flat.getAttribute('uv')) flat.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(flat.getAttribute('position').count * 2), 2))
		flat.clearGroups()
		return flat
	})
	return mergeGeometries(plain)
}

export function mesh(geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
	const object = new THREE.Mesh(geometry, material)
	object.position.set(x, y, z)
	return object
}

/**
 * A rotary knob as one geometry for the palette material: a tapered, fluted body with a white
 * pointer line across the top and down the side. The pointer faces -Z, away from the DJ.
 * `bar` adds the raised grip of a selector switch; `skirt` a wider collar at the foot.
 */
export function knob(radius: number, height: number, { flutes = 12, taper = 0.86, skirt = 0, segments = 48, pointer = true, bar = false } = {}): THREE.BufferGeometry {
	const top = radius * taper
	const groove = radius * 0.08
	const strips: number[][][] = []
	if (skirt > 0) {
		strips.push([
			[radius + skirt, 0],
			[radius + skirt, height * 0.12],
			[radius + skirt * 0.15, height * 0.2],
		])
	}
	strips.push([
		[radius, 0, groove],
		[radius - (radius - top) * 0.7, height * 0.7, groove],
		[top + 0.15, height - 1.1, groove * 0.4],
		[top - 0.5, height - 0.25, 0],
	])
	strips.push([
		[top - 0.5, height - 0.25],
		[top - 1.1, height],
		[0, height],
	])
	const parts = [swatch(revolve(strips, segments, flutes), INK.black)]
	if (bar) parts.push(swatch(slab(radius * 0.62, 3.2, top * 2 - 0.6, 0.8).translate(0, height - 0.4, 0), INK.black))
	const lift = bar ? 2.8 : 0
	if (pointer) {
		parts.push(swatch(new THREE.BoxGeometry(radius * 0.17, 0.3, top * 0.8).translate(0, height + lift, -top * 0.56), INK.white))
		const side = new THREE.BoxGeometry(radius * 0.17, height * 0.5, 0.5)
		side.rotateX(-Math.atan2(radius - top, height) * 0.7).translate(0, height * 0.7, -(top + (radius - top) * 0.35) + 0.1)
		parts.push(swatch(side, INK.white))
	}
	return join(parts)
}

/** Turn a knob to a value from 0 to 1: 150 degrees either side of straight up, clockwise for more. */
export function turn(object: THREE.Object3D, value: number, sweep = 300): void {
	object.rotation.y = -THREE.MathUtils.degToRad((THREE.MathUtils.clamp(value, 0, 1) - 0.5) * sweep)
}

/** A round push button standing on y = 0: a low cylinder with a softened top edge. */
export function button(radius: number, height: number, segments = 32): THREE.BufferGeometry {
	const edge = Math.min(0.6, radius * 0.2)
	return revolve(
		[
			[
				[radius, 0],
				[radius, height - edge],
			],
			[
				[radius, height - edge],
				[radius - edge, height],
				[0, height],
			],
		],
		segments,
	)
}

/** The cap of a linear fader: a saddle for the fingertip with a white line across the middle. It slides along Z. */
export function faderCap(width: number, length: number, height: number): THREE.BufferGeometry {
	const l = length / 2
	const body = prism(
		[
			[-l, 0],
			[-l, height * 0.5],
			[-l * 0.72, height],
			[-l * 0.25, height * 0.8],
			[l * 0.25, height * 0.8],
			[l * 0.72, height],
			[l, height * 0.5],
			[l, 0],
		],
		width,
		0.7,
	)
	const line = new THREE.BoxGeometry(width + 0.1, 0.5, length * 0.09).translate(0, height * 0.8, 0)
	return join([swatch(body, INK.black), swatch(line, INK.white)])
}

/** The materials the whole booth shares, so the static parts merge into few draw calls. */
export function materials() {
	const palette = printed(PALETTE.length * 8, 8, (pen) => {
		PALETTE.forEach((colour, i) => {
			pen.fillStyle = colour
			pen.fillRect(i * 8, 0, 8, 8)
		})
	})
	palette.magFilter = palette.minFilter = THREE.NearestFilter
	palette.generateMipmaps = false
	return {
		/** Knobs, fader caps, the jog wheels' rims and the headphones. */
		control: new THREE.MeshStandardMaterial({ map: palette, roughness: 0.56 }),
		/** The same palette for matt surfaces: speaker cones, ear pads, cabinets. */
		matte: new THREE.MeshStandardMaterial({ map: palette, roughness: 0.9 }),
		/** The playhead marker in a jog wheel's display. */
		marker: mat.lamp(0xf2f4f8, 0.7),
		body: mat.plastic(0x131315, 0.5),
		gloss: mat.paint(0x050506, { rough: 0.1 }),
		/** The top of a jog wheel. */
		platter: mat.plastic(0x09090a, 0.42),
		silver: mat.metal(0xb6b9be, 0.32),
		steel: mat.metal(0x7d8086, 0.45),
		pit: mat.plastic(0x040405, 0.9),
		gold: mat.metal(0xc9a24a, 0.3),
		rubber: mat.rubber(0x101012),
	}
}

export type Shared = ReturnType<typeof materials>
