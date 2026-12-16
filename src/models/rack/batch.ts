// Shared plumbing for the rack: one printed atlas, a geometry batcher that bakes colour, roughness
// and metalness into vertices (so a whole group draws with one material), and the instanced
// status LEDs and fan rotors that `update` animates.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry, printed, screen } from '../kit'

export type V3 = [number, number, number]
export type Face = 'px' | 'nx' | 'py' | 'ny' | 'pz' | 'nz'
export type Axis = 'x' | 'y' | 'z'
export interface Rect {
	u0: number
	v0: number
	u1: number
	v1: number
}
export interface Style {
	r: number
	g: number
	b: number
	rough: number
	metal: number
}
export type Paint = (pen: CanvasRenderingContext2D, w: number, h: number) => void

/** One rack unit, the bottom of U1, and the faces of the front and rear mounting rails. */
export const U = 0.04445
export const Y0 = 0.09
export const ZF = 0.44
export const ZR = -0.28
export const uy = (n: number): number => Y0 + (n - 1) * U

export const PX = 1
export const NX = 2
export const PY = 4
export const NY = 8
export const PZ = 16
export const NZ = 32

export function style(hex: number, rough = 0.6, metal = 0): Style {
	const c = new THREE.Color(hex)
	return { r: c.r, g: c.g, b: c.b, rough, metal }
}

export const T = (x: number, y: number, z: number): THREE.Matrix4 => new THREE.Matrix4().makeTranslation(x, y, z)
export const RY = (a: number): THREE.Matrix4 => new THREE.Matrix4().makeRotationY(a)
export const RX = (a: number): THREE.Matrix4 => new THREE.Matrix4().makeRotationX(a)
export const RZ = (a: number): THREE.Matrix4 => new THREE.Matrix4().makeRotationZ(a)
/** A frame at (x, y, z) whose +Z is the given direction; text drawn in it reads upright. */
export function facing(face: Face, x = 0, y = 0, z = 0): THREE.Matrix4 {
	const m = T(x, y, z)
	if (face === 'nz') m.multiply(RY(Math.PI))
	else if (face === 'px') m.multiply(RY(Math.PI / 2))
	else if (face === 'nx') m.multiply(RY(-Math.PI / 2))
	else if (face === 'py') m.multiply(RX(-Math.PI / 2))
	else if (face === 'ny') m.multiply(RX(Math.PI / 2))
	return m
}

const PAD = 4

/** Every printed legend of the rack on one texture. */
export class Atlas {
	readonly texture: THREE.CanvasTexture
	readonly white: Rect
	/** Rows of the texture in use, from 0 to 1. */
	get used(): number {
		return this.y / this.height
	}
	private readonly pen: CanvasRenderingContext2D
	private shelves: { y: number; h: number; x: number }[] = []
	private y = 0

	constructor(
		readonly size = 4096,
		readonly height = 2048,
	) {
		const { canvas, texture } = screen(size, height)
		this.texture = texture
		this.pen = canvas.getContext('2d')!
		this.pen.fillStyle = '#fff'
		this.pen.fillRect(0, 0, size, height)
		const at = this.draw(8, 8, () => {})
		const u = (at.u0 + at.u1) / 2
		const v = (at.v0 + at.v1) / 2
		this.white = { u0: u, v0: v, u1: u, v1: v }
	}

	/** Reserve w by h pixels and paint them. The pen's origin is the top left of the cell. */
	draw(w: number, h: number, paint: Paint): Rect {
		const size = this.size
		const fw = w + PAD * 2
		const fh = h + PAD * 2
		// Shelf packing: use the lowest shelf that fits without wasting much height, else open one.
		let shelf = this.shelves.filter((s) => s.h >= fh && s.h <= fh * 1.35 && s.x + fw <= size).sort((p, q) => p.h - q.h)[0]
		if (!shelf) {
			if (this.y + fh > this.height) throw new Error('rack atlas is full')
			shelf = { y: this.y, h: fh, x: 0 }
			this.shelves.push(shelf)
			this.y += fh
		}
		const ox = shelf.x + PAD
		const oy = shelf.y + PAD
		shelf.x += fw
		const pen = this.pen
		pen.save()
		pen.translate(ox, oy)
		pen.beginPath()
		pen.rect(-PAD, -PAD, w + PAD * 2, h + PAD * 2)
		pen.clip()
		paint(pen, w, h)
		pen.restore()
		return { u0: ox / size, v0: 1 - (oy + h) / this.height, u1: (ox + w) / size, v1: 1 - oy / this.height }
	}
}

/** Fill a cell and its bleed margin. */
export function ground(pen: CanvasRenderingContext2D, w: number, h: number, color: string): void {
	pen.fillStyle = color
	pen.fillRect(-PAD, -PAD, w + PAD * 2, h + PAD * 2)
}

/** Part of a printed cell, in fractions measured from its left and bottom edges. */
export function sub(r: Rect, a: number, b: number, c: number, d: number): Rect {
	const w = r.u1 - r.u0
	const h = r.v1 - r.v0
	return { u0: r.u0 + a * w, v0: r.v0 + b * h, u1: r.u0 + c * w, v1: r.v0 + d * h }
}

const _a = new THREE.Vector3()
const _b = new THREE.Vector3()
const _c = new THREE.Vector3()
const _d = new THREE.Vector3()
const _e = new THREE.Vector3()
const _n = new THREE.Vector3()
const _M = new THREE.Matrix4()
const _N = new THREE.Matrix3()
const unitCylinders = new Map<string, THREE.BufferGeometry>()
const lathes = new Map<string, THREE.BufferGeometry>()
let screwHead: THREE.BufferGeometry | undefined

/**
 * Collects geometry for one mesh. Coordinates are in the frame set by `in`, which starts as the
 * rack's own; `origin` is where the finished mesh's parent sits, so a tagged part can have its
 * pivot at its own centre while everything is still placed in rack coordinates.
 */
export class Batch {
	readonly m = new THREE.Matrix4()
	private pos: number[] = []
	private nor: number[] = []
	private uvs: number[] = []
	private col: number[] = []
	private rms: number[] = []
	private idx: number[] = []
	private count = 0
	private mirrored = false

	constructor(
		readonly atlas: Atlas,
		readonly origin = new THREE.Vector3(),
	) {}

	in(local: THREE.Matrix4, build: () => void): void {
		const saved = this.m.clone()
		this.m.multiply(local)
		this.mirrored = this.m.determinant() < 0
		build()
		this.m.copy(saved)
		this.mirrored = this.m.determinant() < 0
	}

	private put(p: THREE.Vector3, n: THREE.Vector3, u: number, v: number, s: Style, white: boolean): void {
		this.pos.push(p.x - this.origin.x, p.y - this.origin.y, p.z - this.origin.z)
		this.nor.push(n.x, n.y, n.z)
		this.uvs.push(u, v)
		if (white) this.col.push(1, 1, 1)
		else this.col.push(s.r, s.g, s.b)
		this.rms.push(s.rough, s.metal)
		this.count++
	}

	/** Corners anticlockwise seen from the front, starting bottom left. A print replaces the style's colour. */
	quad(a: V3, b: V3, c: V3, d: V3, s: Style, rect?: Rect): void {
		const r = rect ?? this.atlas.white
		const white = rect !== undefined
		_a.set(a[0], a[1], a[2]).applyMatrix4(this.m)
		_b.set(b[0], b[1], b[2]).applyMatrix4(this.m)
		_c.set(c[0], c[1], c[2]).applyMatrix4(this.m)
		_d.set(d[0], d[1], d[2]).applyMatrix4(this.m)
		_n.subVectors(_b, _a).cross(_e.subVectors(_d, _a))
		if (_n.lengthSq() < 1e-16) _n.subVectors(_c, _b).cross(_e.subVectors(_a, _b))
		if (this.mirrored) _n.negate()
		_n.normalize()
		const i = this.count
		this.put(_a, _n, r.u0, r.v0, s, white)
		this.put(_b, _n, r.u1, r.v0, s, white)
		this.put(_c, _n, r.u1, r.v1, s, white)
		this.put(_d, _n, r.u0, r.v1, s, white)
		if (this.mirrored) this.idx.push(i, i + 2, i + 1, i, i + 3, i + 2)
		else this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3)
	}

	/** A box between two corners. `skip` leaves faces out; `prints` puts a print on a face. */
	span(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, s: Style, skip = 0, prints?: Partial<Record<Face, Rect>>): void {
		if (!(skip & PZ)) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], s, prints?.pz)
		if (!(skip & NZ)) this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], s, prints?.nz)
		if (!(skip & PX)) this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], s, prints?.px)
		if (!(skip & NX)) this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], s, prints?.nx)
		if (!(skip & PY)) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], s, prints?.py)
		if (!(skip & NY)) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], s, prints?.ny)
	}

	/** A box by centre and size. */
	box(x: number, y: number, z: number, w: number, h: number, d: number, s: Style, skip = 0, prints?: Partial<Record<Face, Rect>>): void {
		this.span(x - w / 2, x + w / 2, y - h / 2, y + h / 2, z - d / 2, z + d / 2, s, skip, prints)
	}

	/** A box whose +Z face has its four edges bevelled by c, as moulded bezels and pressed panels have. */
	bevel(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, c: number, s: Style, rect?: Rect, skip = NZ): void {
		const zc = z1 - c
		this.quad([x0 + c, y0 + c, z1], [x1 - c, y0 + c, z1], [x1 - c, y1 - c, z1], [x0 + c, y1 - c, z1], s, rect)
		this.quad([x0, y0, zc], [x1, y0, zc], [x1 - c, y0 + c, z1], [x0 + c, y0 + c, z1], s)
		this.quad([x1, y0, zc], [x1, y1, zc], [x1 - c, y1 - c, z1], [x1 - c, y0 + c, z1], s)
		this.quad([x1, y1, zc], [x0, y1, zc], [x0 + c, y1 - c, z1], [x1 - c, y1 - c, z1], s)
		this.quad([x0, y1, zc], [x0, y0, zc], [x0 + c, y0 + c, z1], [x0 + c, y1 - c, z1], s)
		this.span(x0, x1, y0, y1, z0, zc, s, skip | PZ)
	}

	/** A flat print lying just proud of a surface, facing +Z of the current frame, centred on (x, y). */
	label(x: number, y: number, z: number, w: number, h: number, s: Style, rect: Rect): void {
		this.quad([x - w / 2, y - h / 2, z], [x + w / 2, y - h / 2, z], [x + w / 2, y + h / 2, z], [x - w / 2, y + h / 2, z], s, rect)
	}

	/** Any three.js geometry. With a print, its 0..1 UVs map onto the print; `tint` multiplies the print by the style's colour. */
	add(geometry: THREE.BufferGeometry, local: THREE.Matrix4, s: Style, rect?: Rect, tint = false): void {
		_M.multiplyMatrices(this.m, local)
		_N.getNormalMatrix(_M)
		const flip = _M.determinant() < 0
		const position = geometry.getAttribute('position')
		const normal = geometry.getAttribute('normal')
		const uv = geometry.getAttribute('uv')
		const r = rect ?? this.atlas.white
		const base = this.count
		for (let i = 0; i < position.count; i++) {
			_a.fromBufferAttribute(position, i).applyMatrix4(_M)
			_n.fromBufferAttribute(normal, i).applyMatrix3(_N).normalize()
			const u = rect && uv ? r.u0 + uv.getX(i) * (r.u1 - r.u0) : r.u0
			const v = rect && uv ? r.v0 + uv.getY(i) * (r.v1 - r.v0) : r.v0
			this.put(_a, _n, u, v, s, rect !== undefined && !tint)
		}
		const index = geometry.getIndex()
		const total = index ? index.count : position.count
		for (let i = 0; i < total; i += 3) {
			const p = base + (index ? index.getX(i) : i)
			const q = base + (index ? index.getX(i + 1) : i + 1)
			const t = base + (index ? index.getX(i + 2) : i + 2)
			if (flip) this.idx.push(p, t, q)
			else this.idx.push(p, q, t)
		}
	}

	/** A cylinder or cone centred on (x, y, z). `taper` is the radius at the +axis end over r. */
	cyl(x: number, y: number, z: number, r: number, length: number, axis: Axis, s: Style, seg = 16, taper = 1, open = false): void {
		const key = `${seg}:${taper}:${open}`
		let unit = unitCylinders.get(key)
		if (!unit) {
			unit = new THREE.CylinderGeometry(taper, 1, 1, seg, 1, open)
			unitCylinders.set(key, unit)
		}
		const local = T(x, y, z)
		if (axis === 'z') local.multiply(RX(Math.PI / 2))
		else if (axis === 'x') local.multiply(RZ(-Math.PI / 2))
		local.scale(_e.set(r, length, r))
		this.add(unit, local, s)
	}

	/**
	 * A solid of revolution about `axis` through (x, y, z). The profile is [radius, height] pairs;
	 * walk it up the outside and down the inside so the faces point outwards. Edges between
	 * profile segments stay sharp.
	 */
	lathe(x: number, y: number, z: number, profile: [number, number][], axis: Axis, s: Style, seg = 24): void {
		const key = `${seg}:${profile.join(';')}`
		let geometry = lathes.get(key)
		if (!geometry) {
			const pos: number[] = []
			const nor: number[] = []
			const idx: number[] = []
			for (let i = 0; i + 1 < profile.length; i++) {
				const [r0, h0] = profile[i]
				const [r1, h1] = profile[i + 1]
				const length = Math.hypot(r1 - r0, h1 - h0) || 1
				const nr = (h1 - h0) / length
				const nh = -(r1 - r0) / length
				const base = pos.length / 3
				for (let j = 0; j <= seg; j++) {
					const a = (j / seg) * Math.PI * 2
					const c = Math.cos(a)
					const n = Math.sin(a)
					pos.push(r0 * c, h0, r0 * n, r1 * c, h1, r1 * n)
					nor.push(nr * c, nh, nr * n, nr * c, nh, nr * n)
				}
				for (let j = 0; j < seg; j++) {
					const p = base + j * 2
					idx.push(p, p + 1, p + 2, p + 1, p + 3, p + 2)
				}
			}
			geometry = new THREE.BufferGeometry()
			geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
			geometry.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
			geometry.setIndex(idx)
			lathes.set(key, geometry)
		}
		const local = T(x, y, z)
		if (axis === 'z') local.multiply(RX(Math.PI / 2))
		else if (axis === 'x') local.multiply(RZ(-Math.PI / 2))
		this.add(geometry, local, s)
	}

	/** A flat sheet at height y, facing up, printed with a tile repeated every `size` metres. */
	tiles(x0: number, x1: number, z0: number, z1: number, y: number, size: number, s: Style, tile: Rect): void {
		for (let x = x0; x < x1 - 1e-6; x += size) {
			for (let z = z0; z < z1 - 1e-6; z += size) {
				const xe = Math.min(x + size, x1)
				const ze = Math.min(z + size, z1)
				this.quad([x, y, ze], [xe, y, ze], [xe, y, z], [x, y, z], s, sub(tile, 0, 0, (xe - x) / size, (ze - z) / size))
			}
		}
	}

	/** A round cable or bar through the points. */
	tube(points: V3[], radius: number, s: Style, radial = 6, tubular = points.length * 4, closed = false): void {
		const curve = new THREE.CatmullRomCurve3(
			points.map((p) => new THREE.Vector3(p[0], p[1], p[2])),
			closed,
			'centripetal',
		)
		const geometry = new THREE.TubeGeometry(curve, tubular, radius, radial, closed)
		this.add(geometry, _identity, s)
		geometry.dispose()
	}

	/** A box with all edges rounded. */
	rbox(x: number, y: number, z: number, w: number, h: number, d: number, radius: number, s: Style, seg = 1): void {
		const geometry = new RoundedBoxGeometry(w, h, d, seg, radius)
		this.add(geometry, T(x, y, z), s)
		geometry.dispose()
	}

	/** A pan-head screw facing +Z with its base at z. `cross` is the print of the head. */
	screw(x: number, y: number, z: number, r: number, s: Style, cross: Rect): void {
		if (!screwHead) {
			const seg = 12
			const pos: number[] = []
			const nor: number[] = []
			const uv: number[] = []
			const idx: number[] = []
			// Domed cap: a centre point and two rings, then a short straight side.
			pos.push(0, 0, 1)
			nor.push(0, 0, 1)
			uv.push(0.5, 0.5)
			for (let ring = 0; ring < 3; ring++) {
				const rr = [0.62, 1, 1][ring]
				const zz = [0.94, 0.55, 0][ring]
				const nz = [0.92, 0.45, 0][ring]
				for (let i = 0; i < seg; i++) {
					const a = (i / seg) * Math.PI * 2
					pos.push(Math.cos(a) * rr, Math.sin(a) * rr, zz)
					const nr = Math.sqrt(1 - nz * nz)
					nor.push(Math.cos(a) * nr, Math.sin(a) * nr, nz)
					uv.push(0.5 + Math.cos(a) * rr * 0.47, 0.5 + Math.sin(a) * rr * 0.47)
				}
			}
			for (let i = 0; i < seg; i++) {
				const j = (i + 1) % seg
				idx.push(0, 1 + i, 1 + j)
				for (let ring = 0; ring < 2; ring++) {
					const p = 1 + ring * seg
					const q = p + seg
					idx.push(p + i, q + i, q + j, p + i, q + j, p + j)
				}
			}
			screwHead = new THREE.BufferGeometry()
			screwHead.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
			screwHead.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
			screwHead.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
			screwHead.setIndex(idx)
		}
		this.add(screwHead, T(x, y, z).scale(_e.set(r, r, r * 0.55)), s, cross, true)
	}

	/** A keycap standing on y with its top inset, facing up; the print goes on the top. */
	key(x: number, y: number, z: number, w: number, d: number, h: number, inset: number, s: Style, rect?: Rect): void {
		const x0 = x - w / 2
		const x1 = x + w / 2
		const z0 = z - d / 2
		const z1 = z + d / 2
		const a = inset
		const t = y + h
		this.quad([x0 + a, t, z1 - a], [x1 - a, t, z1 - a], [x1 - a, t, z0 + a * 0.6], [x0 + a, t, z0 + a * 0.6], s, rect)
		this.quad([x0, y, z1], [x1, y, z1], [x1 - a, t, z1 - a], [x0 + a, t, z1 - a], s)
		this.quad([x1, y, z1], [x1, y, z0], [x1 - a, t, z0 + a * 0.6], [x1 - a, t, z1 - a], s)
		this.quad([x1, y, z0], [x0, y, z0], [x0 + a, t, z0 + a * 0.6], [x1 - a, t, z0 + a * 0.6], s)
		this.quad([x0, y, z0], [x0, y, z1], [x0 + a, t, z1 - a], [x0 + a, t, z0 + a * 0.6], s)
	}

	get triangles(): number {
		return this.idx.length / 3
	}

	mesh(material: THREE.Material): THREE.Mesh {
		const geometry = new THREE.BufferGeometry()
		geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
		geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3))
		geometry.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2))
		geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
		geometry.setAttribute('rm', new THREE.Float32BufferAttribute(this.rms, 2))
		geometry.setIndex(this.idx)
		geometry.computeBoundingSphere()
		geometry.computeBoundingBox()
		return new THREE.Mesh(geometry, material)
	}
}

const _identity = new THREE.Matrix4()

/** The one material of the rack's solid surfaces: colour, roughness and metalness come from the vertices, print from the atlas. */
export function surfaceMaterial(atlas: Atlas): THREE.MeshStandardMaterial {
	const material = new THREE.MeshStandardMaterial({ map: atlas.texture, vertexColors: true })
	material.onBeforeCompile = (shader) => {
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', '#include <common>\nattribute vec2 rm;\nvarying vec2 vRm;')
			.replace('#include <begin_vertex>', '#include <begin_vertex>\nvRm = rm;')
		shader.fragmentShader = shader.fragmentShader
			.replace('#include <common>', '#include <common>\nvarying vec2 vRm;')
			.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vRm.x;')
			.replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vRm.y;')
	}
	material.customProgramCacheKey = () => 'rack-surface'
	return material
}

/** Perforated sheet steel: round holes in a hexagonal pattern, 6.35 mm apart. UVs count holes. */
export const PERF_X = 0.00635
export const PERF_Y = 0.00635 * Math.sqrt(3)
export function perfMaterial(): THREE.MeshStandardMaterial {
	const map = printed(64, 128, (pen) => {
		pen.fillStyle = '#fff'
		pen.fillRect(0, 0, 64, 128)
		pen.globalCompositeOperation = 'destination-out'
		for (const [x, y] of [
			[0, 0],
			[64, 0],
			[0, 128],
			[64, 128],
			[32, 64],
		]) {
			pen.beginPath()
			pen.ellipse(x, y, 23, 26.5, 0, 0, Math.PI * 2)
			pen.fill()
		}
	})
	map.wrapS = map.wrapT = THREE.RepeatWrapping
	return new THREE.MeshStandardMaterial({
		color: 0x1b1c1f,
		roughness: 0.55,
		metalness: 0,
		map,
		transparent: true,
		alphaTest: 0.25,
		side: THREE.DoubleSide,
	})
}

/** What a status LED does in `update`. */
export const LED = {
	/** Lit whenever mains power is on. */
	steady: 0,
	/** A network link light: lit, winking off as traffic passes. */
	link: 1,
	/** A drive or processor activity light: dark, flickering in bursts. */
	activity: 2,
	/** Slow heartbeat. */
	beat: 3,
	/** Fitted but dark: a fault light, or a port with nothing plugged in. */
	off: 4,
	/** The UPS: lit with or without mains. */
	ups: 5,
	/** The UPS on-battery light: lit only without mains. */
	onBattery: 6,
	/** The UPS replace-battery light: flashes while the battery module is out. */
	replace: 7,
	/** Lit while the GPUs work hard. */
	busy: 8,
} as const

function hash(i: number, k: number): number {
	let h = (Math.imul(i, 374761393) + Math.imul(k, 668265263)) | 0
	h = Math.imul(h ^ (h >>> 13), 1274126177)
	return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

/** Every status LED of the rack, as one instanced mesh coloured per instance. */
export class Lights {
	private frames: THREE.Matrix4[] = []
	private colors: number[] = []
	private modes: number[] = []
	private rates: number[] = []
	private mesh: THREE.InstancedMesh | undefined
	private readonly color = new THREE.Color()

	/** An LED w by h facing `face`, at (x, y, z) in `frame`. `rate` is how busy an activity or link light is, 0 to 1. */
	add(frame: THREE.Matrix4, x: number, y: number, z: number, w: number, h: number, face: Face, hex: number, mode: number, rate = 0.5): void {
		const m = frame.clone().multiply(facing(face, x, y, z)).scale(new THREE.Vector3(w, h, 0.0008))
		this.frames.push(m)
		const c = new THREE.Color(hex)
		this.colors.push(c.r, c.g, c.b)
		this.modes.push(mode)
		this.rates.push(rate)
	}

	build(): THREE.InstancedMesh {
		const lens = new THREE.CircleGeometry(0.54, 8)
		lens.rotateZ(Math.PI / 8)
		lens.translate(0, 0, 0.3)
		const material = new THREE.MeshStandardMaterial({ color: 0x404040, roughness: 0.35, emissive: 0xffffff, emissiveIntensity: 0.9 })
		material.onBeforeCompile = (shader) => {
			shader.fragmentShader = shader.fragmentShader.replace(
				'#include <emissivemap_fragment>',
				'#include <emissivemap_fragment>\n\ttotalEmissiveRadiance *= vColor.rgb;',
			)
		}
		material.customProgramCacheKey = () => 'rack-led'
		const mesh = new THREE.InstancedMesh(lens, material, this.frames.length)
		this.frames.forEach((m, i) => {
			mesh.setMatrixAt(i, m)
			mesh.setColorAt(i, this.color.setRGB(0, 0, 0))
		})
		mesh.userData.dynamic = true
		mesh.raycast = () => {}
		this.mesh = mesh
		return mesh
	}

	update(t: number, power: boolean, load: number, batteryIn: boolean): void {
		const mesh = this.mesh
		if (!mesh || !mesh.instanceColor) return
		const out = mesh.instanceColor.array as Float32Array
		const { colors, modes, rates } = this
		for (let i = 0; i < modes.length; i++) {
			const mode = modes[i]
			const rate = rates[i]
			let lit = 0
			if (mode === LED.ups) lit = 1
			else if (mode === LED.onBattery) lit = power ? 0 : 1
			else if (mode === LED.replace) lit = batteryIn ? 0 : Math.floor(t * 2) % 2
			else if (!power || mode === LED.off) lit = 0
			else if (mode === LED.steady) lit = 1
			else if (mode === LED.beat) lit = (t + rate * 3) % 1.2 < 0.6 ? 1 : 0
			else if (mode === LED.busy) lit = load > 0.5 ? 1 : 0
			else {
				// Traffic comes in bursts about half a second long; within a burst the light flickers at 10 to 20 Hz.
				const busy = Math.min(0.95, rate * (0.35 + load * 0.9))
				const burst = hash(i, Math.floor(t * 2.3 + i * 0.37)) < busy
				const flick = hash(i + 977, Math.floor(t * (11 + (i % 7) * 1.7))) < 0.5
				if (mode === LED.activity) lit = burst && flick ? 1 : 0
				else lit = burst && flick ? 0 : 1
			}
			const k = lit ? 1 : 0.035
			out[i * 3] = colors[i * 3] * k
			out[i * 3 + 1] = colors[i * 3 + 1] * k
			out[i * 3 + 2] = colors[i * 3 + 2] * k
		}
		mesh.instanceColor.needsUpdate = true
	}
}

function rotorGeometry(): THREE.BufferGeometry {
	const R = 0.044
	const hub = 0.0155
	const parts: THREE.BufferGeometry[] = []
	const body = new THREE.CylinderGeometry(hub, hub, 0.012, 24)
	body.rotateX(Math.PI / 2)
	parts.push(body)
	const ring = new THREE.CylinderGeometry(R + 0.0008, R + 0.0008, 0.006, 40, 1, true)
	ring.rotateX(Math.PI / 2)
	parts.push(ring)
	const blades = 9
	const nr = 5
	const nc = 3
	for (let k = 0; k < blades; k++) {
		const pos: number[] = []
		const uv: number[] = []
		const idx: number[] = []
		for (let i = 0; i <= nr; i++) {
			const s = i / nr
			const r = hub * 0.96 + s * (R - hub * 0.96)
			const centre = (k / blades) * Math.PI * 2 - s * 0.55
			const chord = ((Math.PI * 2) / blades) * (0.5 + 0.42 * Math.sin(s * 2.2 + 0.5))
			for (let j = 0; j <= nc; j++) {
				const c = j / nc - 0.5
				const a = centre + c * chord
				pos.push(Math.cos(a) * r, Math.sin(a) * r, c * (0.0085 - s * 0.003) - 0.0005)
				uv.push(s, c + 0.5)
			}
		}
		for (let i = 0; i < nr; i++) {
			for (let j = 0; j < nc; j++) {
				const p = i * (nc + 1) + j
				idx.push(p, p + nc + 1, p + nc + 2, p, p + nc + 2, p + 1)
			}
		}
		const blade = new THREE.BufferGeometry()
		blade.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
		blade.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
		blade.setIndex(idx)
		blade.computeVertexNormals()
		parts.push(blade)
	}
	return mergeGeometries(parts)
}

/** Every fan rotor of the rack, as one instanced mesh. Rotors are 88 mm across at scale 1 and spin about their own Z. */
export class Fans {
	private base: THREE.Matrix4[] = []
	private gain: number[] = []
	private mesh: THREE.InstancedMesh | undefined
	private readonly turn = new THREE.Matrix4()
	private readonly out = new THREE.Matrix4()

	add(frame: THREE.Matrix4, x: number, y: number, z: number, face: Face, scale = 1, gain = 1): void {
		this.base.push(frame.clone().multiply(facing(face, x, y, z)).scale(new THREE.Vector3(scale, scale, scale)))
		this.gain.push(gain)
	}

	build(): THREE.InstancedMesh {
		const material = new THREE.MeshStandardMaterial({ color: 0x1a1b1e, roughness: 0.42, metalness: 0, side: THREE.DoubleSide })
		const mesh = new THREE.InstancedMesh(rotorGeometry(), material, this.base.length)
		mesh.userData.dynamic = true
		mesh.raycast = () => {}
		this.mesh = mesh
		this.spin(0)
		return mesh
	}

	/** Set every rotor to `angle` radians, scaled by its own gain so they do not turn in step. */
	spin(angle: number): void {
		const mesh = this.mesh
		if (!mesh) return
		for (let i = 0; i < this.base.length; i++) {
			this.turn.makeRotationZ(-(angle * this.gain[i] + i * 0.7))
			mesh.setMatrixAt(i, this.out.multiplyMatrices(this.base[i], this.turn))
		}
		mesh.instanceMatrix.needsUpdate = true
	}
}

/** What every part of the rack is built into. */
export interface Ctx {
	atlas: Atlas
	/** Everything that never moves and is not a tagged part. */
	main: Batch
	/** Perforated sheet. */
	perf: Batch
	lights: Lights
	fans: Fans
	/** The material every solid batch is drawn with. */
	surface: THREE.Material
	/** Prints shared between parts, by name. */
	prints: Map<string, Rect>
	/** Mains inlets at the back of the equipment, in rack coordinates, for the power cords. */
	inlets: V3[]
	/** Network ports at the back of the equipment, for the cables to the patch panel. */
	nics: V3[]
	/** The outlets at the back of the UPS that feed the two power strips, then its mains inlet. */
	feeds: V3[]
}

/** A print that several parts share, drawn the first time it is asked for. */
export function once(ctx: Ctx, key: string, make: () => Rect): Rect {
	let rect = ctx.prints.get(key)
	if (!rect) {
		rect = make()
		ctx.prints.set(key, rect)
	}
	return rect
}

let ruler: CanvasRenderingContext2D | undefined

/** A line of lettering as its own print. `aspect` is its width over its height. */
export function legend(atlas: Atlas, text: string, px: number, fg: string, bg: string, weight = 'bold'): { rect: Rect; aspect: number } {
	ruler ??= document.createElement('canvas').getContext('2d')!
	const font = `${weight} ${px}px Arial, Helvetica, sans-serif`
	ruler.font = font
	const w = Math.ceil(ruler.measureText(text).width) + 6
	const h = Math.ceil(px * 1.25)
	const rect = atlas.draw(w, h, (pen) => {
		ground(pen, w, h, bg)
		pen.fillStyle = fg
		pen.font = font
		pen.textAlign = 'center'
		pen.textBaseline = 'middle'
		pen.fillText(text, w / 2, h / 2 + px * 0.06)
	})
	return { rect, aspect: w / h }
}

export const paint = {
	coat: style(0x232428, 0.46),
	coatDark: style(0x131416, 0.62),
	zinc: style(0xa3a7ab, 0.5, 0.55),
	steel: style(0x8b9096, 0.34, 1),
	darkSteel: style(0x2b2d31, 0.45, 0.8),
	plastic: style(0x151618, 0.48),
	grey: style(0x2c2e33, 0.58),
	rubber: style(0x0e0e0f, 0.9),
	alu: style(0xc6c9cd, 0.46, 1),
	nickel: style(0xc9c7c0, 0.24, 1),
	gold: style(0xd0a646, 0.3, 1),
	pcb: style(0x12402a, 0.45),
	pcbBlack: style(0x101315, 0.5),
	void: style(0x030303, 0.9),
	tab: style(0xb4531f, 0.5),
	white: style(0xd8d8d4, 0.6),
}
