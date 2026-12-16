// The cockpit: dash, display, steering wheel, switch panel, roll cage, nets, seat, door cards and
// the loose equipment, and the three mirrors. Everything is carbon weave or a cell of the trim atlas (see trim.ts).
import * as THREE from 'three'
import { RoundedBoxGeometry, mat, mergeStatic, screen } from '../kit'
import type { Shell } from './shell'
import { lerp, path, rad, roundRect, smooth, spline } from './surf'
import { WEAVE_SPAN, carbonMaterial, trimAtlas, type Rect } from './trim'

const SX = 0.36 // centre line of the driver's seat
/** Where the driver's eyes are, in body space. */
export const EYE = new THREE.Vector3(SX, 1.03, -0.44)
// The display stands behind the steering wheel with its top edge no higher, seen from the eye, than the bonnet.
const DISPLAY_Y = 0.8405
const DISPLAY_Z = 0.33
const WEAVE = 0.032 // metres per repeat of the carbon texture

export interface Cabin {
	steering: THREE.Object3D
	/** Show speed (km/h), gear (0 is neutral) and revs (0 to 1) on the display and the shift lights. */
	setDash(speed: number, gear: number, revs: number): void
	/** Redraw the display if it changed and a redraw is due. t is the game's clock in seconds. */
	tick(t: number): void
}

type P3 = number[]
const vec = (p: P3) => new THREE.Vector3(p[0], p[1], p[2])
const mix = (a: P3, b: P3, t: number): P3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]
const box = (w: number, h: number, d: number, r = 0.008, segments = 1) => new RoundedBoxGeometry(w, h, d, segments, Math.min(r, w / 2.1, h / 2.1, d / 2.1))
const slab = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d)
/** A cylinder lying along z; `far` is the radius at the +z end. */
const rod = (radius: number, length: number, sides = 16, far = radius) => new THREE.CylinderGeometry(far, radius, length, sides).rotateX(Math.PI / 2)
const curve = (points: P3[], tension = 0.12) => new THREE.CatmullRomCurve3(points.map(vec), false, 'catmullrom', tension)
const tube = (points: P3[], radius = 0.02, sides = 12, tension = 0.12, segments = points.length === 2 ? 1 : points.length * 6) =>
	new THREE.TubeGeometry(curve(points, tension), segments, radius, sides)
/** Padding or a cable through closely spaced points: one segment between each pair. */
const sleeve = (points: P3[], radius: number, sides = 10) => tube(points, radius, sides, 0.5, points.length - 1)
/** Part of the path through `points`, from t0 to t1 of its length in keys, as closely spaced points. */
function along(points: P3[], t0: number, t1: number, tension = 0.12, n = 16): P3[] {
	const line = curve(points, tension)
	const out: P3[] = []
	for (let i = 0; i <= n; i++) out.push(line.getPoint(lerp(t0, t1, i / n)).toArray())
	return out
}

/** A surface through a grid of points; uvs run 0 to 1 along the rows and across them. */
function loft(rows: P3[][]): THREE.BufferGeometry {
	const n = rows.length
	const m = rows[0].length
	const position = new Float32Array(n * m * 3)
	const uv = new Float32Array(n * m * 2)
	const index: number[] = []
	for (let i = 0; i < n; i++) {
		for (let j = 0; j < m; j++) {
			position.set(rows[i][j], (i * m + j) * 3)
			uv[(i * m + j) * 2] = j / (m - 1)
			uv[(i * m + j) * 2 + 1] = i / (n - 1)
		}
	}
	for (let i = 0; i < n - 1; i++) {
		for (let j = 0; j < m - 1; j++) {
			const a = i * m + j
			index.push(a, a + 1, a + m, a + 1, a + m + 1, a + m)
		}
	}
	const geometry = new THREE.BufferGeometry()
	geometry.setAttribute('position', new THREE.BufferAttribute(position, 3))
	geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
	geometry.setIndex(index)
	geometry.computeVertexNormals()
	return geometry
}
/** A closed skin over rings of points, all of the same length. A ring given twice makes a crease; `start` and `end` close the ends on a point. */
function hull(rings: P3[][], start?: P3, end?: P3): THREE.BufferGeometry {
	const n = rings[0].length
	const rows = rings.map((ring) => [...ring, ring[0]])
	if (start) rows.unshift(rows[0].map(() => start))
	if (end) rows.push(rows[0].map(() => end))
	const geometry = loft(rows)
	// The first and last point of a ring are the same place, so they share a normal.
	const normal = geometry.getAttribute('normal')
	for (let i = 0; i < rows.length; i++) {
		const a = i * (n + 1)
		const b = a + n
		const x = normal.getX(a) + normal.getX(b)
		const y = normal.getY(a) + normal.getY(b)
		const z = normal.getZ(a) + normal.getZ(b)
		const l = Math.hypot(x, y, z) || 1
		normal.setXYZ(a, x / l, y / l, z / l)
		normal.setXYZ(b, x / l, y / l, z / l)
	}
	return geometry
}
/** A loop of `n` points round a rounded section: `at` gets the two coordinates of a superellipse, each from -1 to 1. */
function loop(n: number, at: (c: number, s: number) => P3, power = 2.5): P3[] {
	const out: P3[] = []
	for (let k = 0; k < n; k++) {
		const a = (k / n) * Math.PI * 2
		out.push(at(Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** (2 / power), Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** (2 / power)))
	}
	return out
}
/** Rings of a bar swept along a path in the xy plane. Keys are [x, y, half-width in the plane, half-depth]. */
function sweep(keys: number[][], sides: number, steps: number, z: number): P3[][] {
	const line = new THREE.CatmullRomCurve3(
		keys.map(([x, y]) => new THREE.Vector3(x, y, 0)),
		false,
		'catmullrom',
		0.5,
	)
	const rings: P3[][] = []
	for (let i = 0; i <= steps; i++) {
		const t = i / steps
		const p = line.getPoint(t)
		const tangent = line.getTangent(t)
		const f = t * (keys.length - 1)
		const k = Math.min(keys.length - 2, Math.floor(f))
		const w = lerp(keys[k][2], keys[k + 1][2], f - k)
		const d = lerp(keys[k][3], keys[k + 1][3], f - k)
		rings.push(loop(sides, (c, s) => [p.x - tangent.y * w * c, p.y + tangent.x * w * c, z + d * s], 2))
	}
	return rings
}
/** Round the corners of a closed outline of [x, y] points. */
function fillet(points: number[][], radius: number, steps = 2): number[][] {
	const out: number[][] = []
	const n = points.length
	for (let i = 0; i < n; i++) {
		const p = points[i]
		const a = points[(i + n - 1) % n]
		const b = points[(i + 1) % n]
		const la = Math.hypot(a[0] - p[0], a[1] - p[1])
		const lb = Math.hypot(b[0] - p[0], b[1] - p[1])
		const ta = Math.min(radius, la / 2.2) / la
		const tb = Math.min(radius, lb / 2.2) / lb
		for (let k = 0; k <= steps; k++) {
			const t = k / steps
			const u = 1 - t
			out.push([
				u * u * lerp(p[0], a[0], ta) + 2 * u * t * p[0] + t * t * lerp(p[0], b[0], tb),
				u * u * lerp(p[1], a[1], ta) + 2 * u * t * p[1] + t * t * lerp(p[1], b[1], tb),
			])
		}
	}
	return out
}

/** Webbing along a path, `width` wide in the direction `across`. */
function strap(points: P3[], width: number, across: P3): THREE.BufferGeometry {
	const h = width / 2
	return loft(points.map((p) => [[p[0] - across[0] * h, p[1] - across[1] * h, p[2] - across[2] * h], [p[0] + across[0] * h, p[1] + across[1] * h, p[2] + across[2] * h]]))
}
/** A ribbed air hose along +z, open at the far end. */
function hose(length: number, radius: number): THREE.BufferGeometry {
	const points: THREE.Vector2[] = []
	const ribs = Math.round(length / 0.007)
	for (let k = 0; k <= ribs; k++) points.push(new THREE.Vector2(radius + (k % 2 ? 0.0028 : 0), (length * k) / ribs))
	points.push(new THREE.Vector2(radius + 0.005, length), new THREE.Vector2(radius + 0.005, length + 0.014), new THREE.Vector2(radius - 0.005, length + 0.014), new THREE.Vector2(radius - 0.006, length * 0.2))
	return new THREE.LatheGeometry(points, 20).rotateX(Math.PI / 2)
}

/** Uvs for the carbon weave: each triangle is mapped flat along the axis it faces most, in metres. */
function weave(source: THREE.BufferGeometry): THREE.BufferGeometry {
	const geometry = source.index ? source.toNonIndexed() : source
	const p = geometry.getAttribute('position').array
	const count = p.length / 3
	const uv = new Float32Array(count * 2)
	for (let i = 0; i < count; i += 3) {
		const o = i * 3
		const ux = p[o + 3] - p[o]
		const uy = p[o + 4] - p[o + 1]
		const uz = p[o + 5] - p[o + 2]
		const vx = p[o + 6] - p[o]
		const vy = p[o + 7] - p[o + 1]
		const vz = p[o + 8] - p[o + 2]
		const nx = Math.abs(uy * vz - uz * vy)
		const ny = Math.abs(uz * vx - ux * vz)
		const nz = Math.abs(ux * vy - uy * vx)
		const axis = nx >= ny && nx >= nz ? 0 : ny >= nz ? 1 : 2
		for (let k = 0; k < 3; k++) {
			uv[(i + k) * 2] = p[o + k * 3 + ((axis + 1) % 3)] / WEAVE
			uv[(i + k) * 2 + 1] = p[o + k * 3 + ((axis + 2) % 3)] / WEAVE
		}
	}
	geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
	return geometry
}
/** Point a geometry's uvs at one cell of the trim atlas: its centre, or the whole cell when `spread`. */
function skin(geometry: THREE.BufferGeometry, rect: Rect, spread: boolean): THREE.BufferGeometry {
	const count = geometry.getAttribute('position').count
	const old = geometry.getAttribute('uv')
	const uv = new Float32Array(count * 2)
	for (let i = 0; i < count; i++) {
		const u = spread && old ? Math.min(1, Math.max(0, old.getX(i))) : 0.5
		const v = spread && old ? Math.min(1, Math.max(0, old.getY(i))) : 0.5
		uv[i * 2] = lerp(rect[0], rect[2], u)
		uv[i * 2 + 1] = lerp(rect[1], rect[3], v)
	}
	geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
	return geometry
}

/** Uvs into the atlas's sheet of weave at its true scale, taken from two axes of the part, for carbon that shares a mesh with trim. */
function woven(geometry: THREE.BufferGeometry, rect: Rect, a: number, b: number, a0: number, b0: number): THREE.BufferGeometry {
	const position = geometry.getAttribute('position')
	const uv = new Float32Array(position.count * 2)
	for (let i = 0; i < position.count; i++) {
		uv[i * 2] = Math.min(rect[2], rect[0] + Math.max(0, position.getComponent(i, a) - a0) / WEAVE_SPAN)
		uv[i * 2 + 1] = Math.min(rect[3], rect[1] + Math.max(0, position.getComponent(i, b) - b0) / WEAVE_SPAN)
	}
	geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
	return geometry
}

// Text for the display, made once so that redrawing it creates nothing.
const NUMBERS = Array.from({ length: 400 }, (_, i) => String(i))
const RPM_STEPS = 185
const RPM = Array.from({ length: RPM_STEPS + 1 }, (_, i) => String(i * 50))
const GEARS = ['R', 'N', '1', '2', '3', '4', '5', '6']
const LEDS = 12
const LED_ON = ['#35e06a', '#35e06a', '#35e06a', '#35e06a', '#ffd23a', '#ffd23a', '#ffd23a', '#ffd23a', '#ff4334', '#ff4334', '#ff4334', '#ff4334']

/** The display: a bezel with a row of shift lights above a screen. Only the parts that change are redrawn. */
function buildDisplay() {
	const W = 768
	const H = 352
	const { canvas, texture } = screen(W, H)
	const pen = canvas.getContext('2d')!
	const SCREEN = '#03060b'
	pen.fillStyle = '#050506'
	pen.fillRect(0, 0, W, H)
	pen.fillStyle = SCREEN
	pen.fillRect(14, 46, 740, 294)

	const label = (text: string, x: number, y: number, size = 20, style = '#8494a3', align: CanvasTextAlign = 'left') => {
		pen.fillStyle = style
		pen.font = `${size}px sans-serif`
		pen.textAlign = align
		pen.textBaseline = 'alphabetic'
		pen.fillText(text, x, y)
	}
	const frame = (x: number, y: number, w: number, h: number, style = '#56606b') => {
		pen.strokeStyle = style
		pen.lineWidth = 3
		pen.strokeRect(x, y, w, h)
	}
	// Left: speed, then the driver's settings.
	frame(26, 92, 256, 104)
	label('km/h', 212, 180, 22)
	const tags: [string, string, number, number][] = [
		['MAP  4', '#e2c93c', 26, 208],
		['TC-LA  6', '#e0483c', 158, 208],
		['TC-LO  6', '#3fc46a', 26, 250],
		['ABS  5', '#4a78f0', 158, 250],
	]
	for (const [text, style, x, y] of tags) {
		frame(x, y, 124, 34, style)
		label(text, x + 62, y + 25, 22, '#eef2f5', 'center')
	}
	label('WATER', 26, 318, 18)
	label('82°', 96, 320, 26, '#eef2f5')
	label('OIL', 158, 318, 18)
	label('96°', 198, 320, 26, '#eef2f5')
	// Centre: the gear.
	frame(296, 92, 176, 234, '#9aa6b2')
	// Right: revs, lap time, brake bias.
	frame(486, 92, 256, 104)
	label('rpm', 500, 118, 20)
	frame(486, 208, 256, 46)
	label('0:00.00', 614, 243, 32, '#eef2f5', 'center')
	pen.fillStyle = '#1b2632'
	pen.fillRect(486, 262, 256, 30)
	label('Outlap', 614, 285, 22, '#eef2f5', 'center')
	label('BRAKE BIAS', 486, 320, 18)
	label('0.50', 742, 321, 26, '#eef2f5', 'right')

	const paint = (speed: number, gear: number, revs: number) => {
		// Shift lights: they fill from the left, then all turn blue at the limiter.
		const lit = revs >= 191 ? LEDS : Math.min(LEDS, Math.max(0, Math.floor(((revs / 200 - 0.68) / 0.26) * LEDS)))
		pen.fillStyle = '#050506'
		pen.fillRect(160, 6, 448, 36)
		for (let k = 0; k < LEDS; k++) {
			pen.fillStyle = k >= lit ? '#1b1d20' : revs >= 191 ? '#4f8dff' : LED_ON[k]
			pen.beginPath()
			pen.arc(384 + (k - 5.5) * 36, 24, 9, 0, Math.PI * 2)
			pen.fill()
		}
		// Rev bar.
		pen.fillStyle = '#10161d'
		pen.fillRect(26, 56, 716, 24)
		const reach = (716 * revs) / 200
		pen.fillStyle = '#2fbf5f'
		pen.fillRect(26, 56, Math.min(reach, 500), 24)
		if (reach > 500) {
			pen.fillStyle = '#e2c93c'
			pen.fillRect(526, 56, Math.min(reach, 630) - 500, 24)
		}
		if (reach > 630) {
			pen.fillStyle = '#e0483c'
			pen.fillRect(656, 56, reach - 630, 24)
		}
		pen.fillStyle = SCREEN
		for (let k = 1; k < 10; k++) pen.fillRect(26 + k * 71.6 - 1, 56, 2, 24)
		// Gear, speed, revs.
		pen.fillRect(299, 95, 170, 228)
		pen.fillRect(30, 96, 178, 96)
		pen.fillRect(552, 96, 186, 96)
		pen.fillStyle = '#f4f6f8'
		pen.textBaseline = 'alphabetic'
		pen.textAlign = 'center'
		pen.font = 'bold 200px sans-serif'
		pen.fillText(GEARS[gear + 1], 384, 280)
		pen.textAlign = 'right'
		pen.font = 'bold 84px sans-serif'
		pen.fillText(NUMBERS[speed], 204, 180)
		pen.font = 'bold 60px sans-serif'
		pen.fillText(RPM[Math.round((revs / 200) * RPM_STEPS)], 730, 176)
		texture.needsUpdate = true
	}
	const material = mat.lamp(0xffffff, 0.75)
	material.emissiveMap = texture
	return { material, paint }
}

export function buildInterior(shell: Shell, body: THREE.Group, doorParts: THREE.Object3D): Cabin {
	const carbon = carbonMaterial()
	const { material: trim, rects } = trimAtlas()
	const { top, side } = shell
	const cellOf = (name: string): Rect => {
		const rect = rects[name]
		if (!rect) throw new Error(`no trim cell "${name}"`)
		return rect
	}
	const place = (parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number) => {
		const mesh = new THREE.Mesh(geometry, material)
		mesh.position.set(x, y, z)
		parent.add(mesh)
		return mesh
	}
	/** A carbon part. */
	const C = (geometry: THREE.BufferGeometry, x = 0, y = 0, z = 0, parent: THREE.Object3D = body) => place(parent, weave(geometry), carbon, x, y, z)
	/** A part in one plain cell of the trim atlas. */
	const T = (cell: string, geometry: THREE.BufferGeometry, x = 0, y = 0, z = 0, parent: THREE.Object3D = body) => place(parent, skin(geometry, cellOf(cell), false), trim, x, y, z)
	/** A part that shows the whole of a printed cell. */
	const P = (cell: string, geometry: THREE.BufferGeometry, x = 0, y = 0, z = 0, parent: THREE.Object3D = body) => place(parent, skin(geometry, cellOf(cell), true), trim, x, y, z)
	/** A carbon part in the trim mesh: the door cards and the steering wheel, which would otherwise each need a mesh of their own. */
	const W = (geometry: THREE.BufferGeometry, a: number, b: number, a0: number, b0: number, x: number, y: number, z: number, parent: THREE.Object3D) =>
		place(parent, woven(geometry, cellOf('weave'), a, b, a0, b0), trim, x, y, z)
	// Whatever is added to this group appears mirrored on the right-hand side of the car.
	const mirror = new THREE.Group()
	mirror.scale.x = -1
	body.add(mirror)
	const both = (mesh: THREE.Mesh) => {
		mirror.add(mesh.clone())
		return mesh
	}
	const aimed = (x: number, y: number, z: number, tx: number, ty: number, tz: number, parent: THREE.Object3D = body) => {
		const group = new THREE.Group()
		group.position.set(x, y, z)
		parent.add(group)
		group.lookAt(tx, ty, tz)
		return group
	}

	// ---- Tub: carbon floor, tunnel, sills and bulkheads ----
	C(slab(1.62, 0.012, 1.9), 0, 0.137, -0.02)
	C(box(0.2, 0.17, 1.86, 0.03), 0, 0.2, -0.02)
	both(C(box(0.1, 0.2, 1.24, 0.03), 0.77, 0.23, 0.04))
	C(slab(1.4, 0.6, 0.008), 0, 0.44, 0.915)
	C(slab(1.46, 0.62, 0.008), 0, 0.46, -0.955)
	C(slab(1.2, 0.008, 0.66), 0, 0.846, -1.29)

	// ---- Dash: a flocked deck under the windscreen and a carbon fascia with the 911's recessed band ----
	const cowl = (x: number) => 0.985 - 0.35 * (x / 0.72) ** 2
	const BROW = [
		[0.455, 0.812],
		[0.432, 0.8],
		[0.419, 0.781],
		[0.431, 0.772],
		[0.431, 0.706],
		[0.416, 0.697],
		[0.416, 0.662],
		[0.43, 0.636],
		[0.48, 0.622],
		[0.64, 0.622],
	]
	const deck: P3[][] = []
	const fascia: P3[][] = []
	for (let i = 0; i <= 28; i++) {
		const x = lerp(-0.72, 0.72, i / 28)
		deck.push([
			[x, 0.785, cowl(x)],
			[x, 0.804, lerp(cowl(x), 0.455, 0.6)],
			[x, 0.813, 0.49],
			[x, 0.812, 0.455],
		])
		fascia.push(BROW.map(([z, y]) => [x, y, z]))
	}
	T('flock', loft(deck))
	C(loft(fascia))
	both(C(slab(0.01, 0.19, 0.2), 0.72, 0.717, 0.52))

	// The display is carried on the steering column behind the wheel: a slim unit in a carbon back shell.
	const display = buildDisplay()
	const panel = aimed(SX, DISPLAY_Y, DISPLAY_Z, EYE.x, EYE.y, EYE.z)
	T('plastic', box(0.262, 0.127, 0.012, 0.008), 0, 0, -0.0062, panel)
	C(box(0.246, 0.112, 0.03, 0.012), 0, 0, -0.026, panel)
	place(panel, new THREE.PlaneGeometry(0.25, 0.1146), display.material, 0, 0, 0.0002)
	C(box(0.1, 0.13, 0.026, 0.008), SX, DISPLAY_Y - 0.1, DISPLAY_Z + 0.035)
	// The air hose on top of the dash. It lies across the dash, so the driver sees its ribbed side and its mouth.
	T('hose', hose(0.19, 0.038), 0, 0, 0, aimed(0.19, 0.828, 0.6, -0.2, 0.86, 0.1))

	// ---- Switch panel on the centre console, turned towards the driver ----
	// In the pod, +x is the driver's right, +y is up the panel and +z comes out of it.
	const pod = aimed(0.07, 0.63, 0.26, 0.27, 0.9, -0.4)
	C(box(0.21, 0.38, 0.012, 0.006), 0, 0, 0, pod)
	C(box(0.2, 0.37, 0.32, 0.02), 0, 0, -0.165, pod)
	C(box(0.17, 0.3, 0.22, 0.02), 0, -0.28, -0.13, pod)
	T('plastic', box(0.078, 0.174, 0.008, 0.006), 0, 0.075, 0.007, pod)
	const KEYS = ['keyLight', 'keyRain', 'keyFan', 'keyHeat', 'keyOption1', 'keyOption2', 'keyWet', 'keyTc', 'keyFuel', 'keyHazard']
	KEYS.forEach((name, k) => {
		const x = ((k % 2) - 0.5) * 0.034
		const y = 0.075 + (2 - Math.floor(k / 2)) * 0.033
		T('plastic', box(0.029, 0.029, 0.006, 0.003), x, y, 0.011, pod)
		P(name, new THREE.PlaneGeometry(0.027, 0.027), x, y, 0.0143, pod)
	})
	T('redAno', rod(0.021, 0.024, 28), -0.068, 0.126, 0.018, pod)
	T('redAno', rod(0.023, 0.004, 28), -0.068, 0.126, 0.008, pod)
	for (const y of [0.128, 0.068]) {
		T('alu', rod(0.0065, 0.008, 10), 0.066, y, 0.01, pod)
		T('alu', rod(0.003, 0.024, 8, 0.0038), 0.066, y + 0.004, 0.023, pod).rotation.x = -0.4
		T('led', box(0.022, 0.007, 0.004, 0.002), 0.066, y + 0.024, 0.007, pod)
		T('led', box(0.007, 0.007, 0.004, 0.002), 0.049, y + 0.01, 0.007, pod)
		T('led', box(0.007, 0.007, 0.004, 0.002), 0.049, y - 0.01, 0.007, pod)
	}
	T('led', box(0.022, 0.007, 0.004, 0.002), 0.066, 0.03, 0.007, pod)
	T('yellow', rod(0.0095, 0.008, 16), 0.066, 0.01, 0.01, pod)
	T('plastic', box(0.036, 0.054, 0.006, 0.01), 0, -0.058, 0.008, pod)
	T('rubber', rod(0.009, 0.018, 14, 0.007), 0, -0.064, 0.02, pod)
	P('fire', new THREE.PlaneGeometry(0.03, 0.03), 0, -0.106, 0.0065, pod)
	T('plastic', rod(0.015, 0.006, 20), 0, -0.143, 0.008, pod)
	T('red', rod(0.011, 0.01, 20), 0, -0.143, 0.012, pod)
	for (const [x, y] of [
		[-0.09, 0.172],
		[0.09, 0.172],
		[-0.09, -0.172],
		[0.09, -0.172],
		[-0.09, 0],
		[0.09, -0.03],
	]) {
		T('steel', rod(0.005, 0.003, 10), x, y, 0.0065, pod)
	}
	// The second air hose, low on the passenger side of the pod.
	const low = new THREE.Group()
	low.position.set(0.1, -0.12, -0.1)
	low.rotation.y = 0.4
	pod.add(low)
	T('hose', hose(0.17, 0.033), 0, 0, 0, low)

	// ---- Steering column and wheel. The wheel leans away from the driver and turns around the column ----
	const column = new THREE.Group()
	column.position.set(SX, 0.76, 0.06)
	column.rotation.x = 0.3
	body.add(column)
	C(rod(0.033, 0.36, 20), 0, 0, 0.27, column)
	T('plastic', rod(0.042, 0.05, 20), 0, 0, 0.1, column)
	// Coiled cable from the wheel's plug, sagging away to the left and into the dash.
	const coil: P3[] = []
	const TURNS = 13
	for (let k = 0; k <= TURNS * 10; k++) {
		const u = k / (TURNS * 10)
		const a = u * TURNS * Math.PI * 2
		coil.push([lerp(0.05, 0.16, u) + Math.cos(a) * 0.014, -0.012 - 0.055 * Math.sin(Math.PI * u) + Math.sin(a) * 0.014, lerp(0.092, 0.37, u)])
	}
	T('rubber', sleeve(coil, 0.0045, 6), 0, 0, 0, column)

	// The wheel faces -z. Seen from the seat, +x is on the left.
	const steering = new THREE.Group()
	column.add(steering)
	const v2 = (points: number[][], s = 1) => points.map(([x, y]) => new THREE.Vector2(s * x, y))
	const extruded = (outline: number[][], depth: number, bevel: number, front: number) =>
		new THREE.ExtrudeGeometry(new THREE.Shape(v2(outline)), { depth: depth - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1 }).translate(0, 0, front + bevel)
	const FACE = -0.009 // the front of the carbon plate
	// The carbon plate: a shield between the two button pods, an arm over the top of each grip and a
	// web down to each lower corner of the rim. Half of its outline, from the top centre to the bottom centre.
	const PLATE = [
		[0, 0.096],
		[0.03, 0.096],
		[0.035, 0.093],
		[0.049, 0.093],
		[0.118, 0.1155],
		[0.143, 0.114],
		[0.1495, 0.101],
		[0.1475, 0.085],
		[0.128, 0.0805],
		[0.076, 0.049],
		[0.0745, -0.058],
		[0.084, -0.068],
		[0.118, -0.081],
		[0.126, -0.1],
		[0.094, -0.108],
		[0.072, -0.095],
		[0.032, -0.092],
		[0.027, -0.089],
		[0, -0.089],
	]
	W(extruded(fillet([...PLATE, ...PLATE.slice(1, -1).reverse().map(([x, y]) => [-x, y])], 0.004), 0.008, 0.0015, FACE), 0, 1, -0.17, -0.14, 0, 0, 0, steering)
	// The pod that carries the buttons: along the arm, then down the side of the shield.
	const POD = [
		[0.0505, 0.0905],
		[0.118, 0.1125],
		[0.1415, 0.111],
		[0.1465, 0.1005],
		[0.145, 0.0875],
		[0.128, 0.0835],
		[0.074, 0.0505],
		[0.0725, -0.057],
		[0.067, -0.0635],
		[0.0535, -0.0635],
		[0.0505, -0.057],
	]
	const BUTTONS = [
		[0.119, 0.0905],
		[0.102, 0.08],
		[0.085, 0.0695],
		[0.0615, 0.016],
		[0.061, -0.01],
		[0.0605, -0.036],
	]
	const SCREWS = [
		[0.062, 0.082],
		[0.137, 0.104],
		[0.0625, 0.043],
		[0.0605, -0.056],
	]
	// Moulded grip, as [y, x of its centre, half-width outwards, half-width inwards, half-depth to the front, half-depth to the back].
	// The lug on the inside, level with the hub, is the thumb rest.
	const GRIP = [
		[0.078, 0.131, 0.0185, 0.0185, 0.021, 0.02],
		[0.06, 0.1315, 0.0195, 0.0195, 0.0235, 0.021],
		[0.042, 0.132, 0.0195, 0.022, 0.0255, 0.021],
		[0.024, 0.132, 0.0195, 0.03, 0.0275, 0.0205],
		[0.008, 0.132, 0.0195, 0.0285, 0.027, 0.021],
		[-0.01, 0.1315, 0.0195, 0.021, 0.025, 0.022],
		[-0.04, 0.1305, 0.0195, 0.0195, 0.0235, 0.022],
		[-0.074, 0.129, 0.019, 0.019, 0.022, 0.021],
	]
	const [gx, gOut, gIn, gFront, gBack] = [1, 2, 3, 4, 5].map((k) =>
		spline(
			GRIP.map((key) => [key[0], key[k]]),
			true,
		),
	)
	const CORNER = [
		[0.129, -0.068, 0.0165, 0.019],
		[0.1285, -0.09, 0.0165, 0.0185],
		[0.1215, -0.108, 0.016, 0.0175],
		[0.107, -0.1165, 0.0155, 0.0165],
		[0.08, -0.118, 0.0148, 0.0155],
	]
	const PADDLE = [
		[0.1, 0.052],
		[0.124, 0.066],
		[0.143, 0.055],
		[0.149, 0.01],
		[0.143, -0.045],
		[0.122, -0.06],
		[0.102, -0.05],
		[0.097, 0],
	]
	const RIM = -0.004 // the middle of the rim's depth
	const LEFT_CAPS = ['capN', 'capRadio', 'capCrank', 'capAlt', 'capDrink', 'capFlash']
	const RIGHT_CAPS = ['capPit', 'capOk', 'capWiper', 'capFcy', 'capPlus', 'capMinus']
	// A push button's cap: a shallow dome, with the legend laid flat across it.
	const dome = new THREE.SphereGeometry(0.00845, 12, 3, 0, Math.PI * 2, 0, 0.79).rotateX(-Math.PI / 2).translate(0, 0, 0.00595)
	const domeAt = dome.getAttribute('position')
	const domeUv = dome.getAttribute('uv')
	for (let i = 0; i < domeAt.count; i++) domeUv.setXY(i, 0.5 - domeAt.getX(i) / 0.0124, 0.5 + domeAt.getY(i) / 0.0124)
	for (const s of [1, -1]) {
		const side = (points: number[][]) => points.map(([x, ...rest]) => [s * x, ...rest])
		// The section of the grip at `y`, drawn at the height `at`; the top ends in a dome under the arm.
		const ringAt = (y: number, at = y, scale = 1) =>
			loop(16, (c, d) => [s * (gx(y) + (c > 0 ? gOut(y) : gIn(y)) * c * scale), at, RIM + (d < 0 ? gFront(y) : gBack(y)) * d * scale])
		const rings = [ringAt(0.078, 0.0865, 0.45), ringAt(0.078, 0.0835, 0.82)]
		for (let i = 0; i <= 20; i++) rings.push(ringAt(lerp(0.078, -0.074, i / 20)))
		P('grip', hull(rings, [s * 0.131, 0.0875, RIM], [s * 0.129, -0.076, RIM]), 0, 0, 0, steering)
		// The lower corner of the rim is wrapped in carbon.
		W(hull(sweep(side(CORNER), 12, 10, RIM), undefined, [s * 0.078, -0.118, RIM]), 0, 1, -0.17, -0.14, 0, 0, 0, steering)
		T('pod', extruded(fillet(side(POD), 0.004), 0.0045, 0.001, FACE - 0.0045), 0, 0, 0, steering)
		const caps = s === 1 ? LEFT_CAPS : RIGHT_CAPS
		BUTTONS.forEach(([x, y], k) => {
			T('plastic', rod(0.0074, 0.005, 14, 0.0082), s * x, y, FACE - 0.007, steering)
			P(caps[k], dome.clone(), s * x, y, FACE - 0.0095, steering)
		})
		for (const [x, y] of SCREWS) T('steel', rod(0.0021, 0.002, 6), s * x, y, FACE - 0.0052, steering)
		// Shift paddle behind the grip, on an arm from the hub.
		W(extruded(fillet(side(PADDLE), 0.008), 0.004, 0.001, 0), 0, 1, -0.17, -0.14, 0, 0, 0.03, steering)
		T('plastic', slab(0.075, 0.02, 0.008), s * 0.062, 0.004, 0.03, steering)
	}
	P('grip', new THREE.CylinderGeometry(0.0135, 0.0135, 0.17, 14).rotateZ(Math.PI / 2), 0, -0.118, RIM, steering)
	// Rotary switches. Each stands in a recess under a lit ring of its own colour; the fourth has a coloured dial instead.
	const collar = new THREE.LatheGeometry(
		[
			[0.0138, 0],
			[0.0172, 0],
			[0.0172, 0.0012],
			[0.0162, 0.003],
			[0.0146, 0.003],
			[0.0138, 0.0016],
		].map(([r, h]) => new THREE.Vector2(r, h)),
		28,
	).rotateX(-Math.PI / 2)
	const KNOBS: [string, string, number, number, number][] = [
		['ringRed', 'tagTcLat', 0.031, 0.04, 0.35],
		['ringGreen', 'tagTcLong', -0.031, 0.04, -0.5],
		['dial', 'tagMap', 0.025, -0.036, 1.2],
		['ringBlue', 'tagAbs', -0.025, -0.036, 0.15],
	]
	for (const [ring, legend, x, y, turn] of KNOBS) {
		if (ring === 'dial') P(ring, new THREE.CircleGeometry(0.0165, 28).rotateY(Math.PI), x, y, FACE - 0.0006, steering)
		else {
			T(ring, collar.clone(), x, y, FACE, steering)
			T('flock', new THREE.CircleGeometry(0.014, 24).rotateY(Math.PI), x, y, FACE - 0.0004, steering)
		}
		const knob = new THREE.Group()
		knob.position.set(x, y, FACE)
		knob.rotation.z = turn
		steering.add(knob)
		const small = ring === 'dial' ? 0.75 : 1
		T('plastic', rod(0.0088 * small, 0.009, 18, 0.0098 * small), 0, 0, -0.0045, knob)
		T('plastic', box(0.0065, 0.0215 * small, 0.008, 0.0025), 0, 0, -0.0115, knob)
		T('white', slab(0.0014, 0.007, 0.0006), 0, 0.006 * small, -0.0156, knob)
		P(legend, new THREE.PlaneGeometry(0.018, 0.006).rotateY(Math.PI), x, y + 0.0215, FACE - 0.0003, steering)
	}
	// Behind the plate: the electronics box and the quick-release hub.
	T('plastic', box(0.094, 0.15, 0.02, 0.006), 0, 0.002, 0.009, steering)
	T('plastic', rod(0.031, 0.05, 20), 0, 0, 0.045, steering)
	T('alu', rod(0.034, 0.008, 20), 0, 0, 0.05, steering)
	// Everything on the wheel becomes one mesh; the group itself is what turns.
	mergeStatic(steering)
	steering.userData.dynamic = true

	// ---- Roll cage: white tubes, padded where the driver could hit them ----
	const pipe = (points: P3[], radius = 0.02) => T('white', tube(points, radius))
	const HOOP = -0.72
	const hoop: P3[] = [
		[0.68, 0.14, HOOP],
		[0.66, 0.75, HOOP],
		[0.54, 1.0, HOOP],
		[0.42, 1.1, HOOP],
		[0, 1.12, HOOP],
	]
	pipe([...hoop, ...hoop.slice(0, 4).map(([x, y, z]) => [-x, y, z]).reverse()])
	pipe([
		[0.54, 1.0, HOOP],
		[-0.62, 0.16, HOOP],
	])
	// The bar the shoulder belts are anchored to.
	pipe([
		[0.63, 0.82, HOOP],
		[-0.63, 0.82, HOOP],
	])
	// The roof rails and the bar across between them are tucked up under the roof. The bar crosses above
	// the driver's forehead, not at the top of the windscreen, where it would cut off the view up the road.
	const under = (x: number, z: number, drop: number): P3 => [x, top.point(z, Math.abs(x), -drop, [0, 0, 0])[1], z]
	const corner = under(0.56, 0.1, 0.042)
	const node = under(0.552, 0, 0.043)
	const crown = under(0, 0.03, 0.036)
	const half = [node, under(0.45, 0.008, 0.038), under(0.3, 0.02, 0.036), under(0.15, 0.027, 0.036)]
	pipe([...half, crown, ...half.map(([x, y, z]) => [-x, y, z]).reverse()])
	const spine = under(0, -0.3, 0.05)
	pipe([crown, spine, [0, 1.12, HOOP]])
	pipe([
		[0.69, 0.6, 0.63],
		[-0.69, 0.6, 0.63],
	])
	// From the main hoop along the roof, down the windscreen pillar to the floor.
	const rail: P3[] = [
		[0.5, 1.07, HOOP],
		under(0.535, -0.2, 0.044),
		node,
		corner,
		[0.63, 0.86, 0.42],
		[0.68, 0.7, 0.6],
		[0.7, 0.14, 0.68],
	]
	const upper: P3[] = [
		[0.72, 0.55, 0.62],
		[0.74, 0.4, 0],
		[0.7, 0.2, -0.68],
	]
	const lower: P3[] = [
		[0.72, 0.22, 0.62],
		[0.74, 0.4, 0],
		[0.7, 0.6, -0.68],
	]
	for (const bar of [rail, upper, lower]) both(pipe(bar))
	both(
		pipe([
			[0.45, 1.08, HOOP],
			[0.4, 0.8, -1.4],
		]),
	)
	T('pad', sleeve(along(rail, 0.067, 0.25, 0.12, 11), 0.027, 12))
	T('pad', sleeve(along(upper, 0.06, 0.46, 0.12, 10), 0.029))
	T('pad', sleeve(along(lower, 0.54, 0.94, 0.12, 10), 0.029))
	both(T('white', box(0.13, 0.012, 0.13, 0.004), 0.7, 0.149, 0.68))
	both(T('white', box(0.13, 0.012, 0.13, 0.004), 0.68, 0.149, HOOP))
	// Gusset plates in the corners where tubes meet, each with a lightening hole.
	const gusset = (corner: P3, a: P3, b: P3, size = 0.13) => {
		const o = vec(corner)
		const u = vec(a).sub(o).setLength(size)
		const v = vec(b).sub(o).setLength(size)
		const plate = new THREE.BufferGeometry().setFromPoints([o, o.clone().add(u), o.clone().add(v)])
		plate.computeVertexNormals()
		both(T('white', plate))
		const normal = u.clone().cross(v).normalize()
		const centre = o.clone().addScaledVector(u, 0.36).addScaledVector(v, 0.36)
		for (const s of [1, -1]) {
			const hole = T('flock', new THREE.CircleGeometry(size * 0.11, 14), 0, 0, 0)
			hole.position.copy(centre).addScaledVector(normal, s * 0.0008)
			hole.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal.clone().multiplyScalar(s))
			both(hole)
		}
	}
	gusset(node, half[1], corner, 0.11)
	gusset(node, half[1], rail[1], 0.11)
	gusset(rail[0], rail[1], hoop[2], 0.11)
	gusset([0.66, 0.75, HOOP], [0.54, 1.0, HOOP], [0, 0.82, HOOP], 0.11)
	gusset([0, 1.12, HOOP], [0.42, 1.12, HOOP], spine, 0.1)

	// ---- Roof: carbon lining, the rescue hatch, the sun strip, the wiper seen from inside ----
	// Picture axes of `top` are [z, x].
	const headerZ = (x: number) => 0.23 - 0.06 * (x / 0.525) ** 2
	both(C(top.patch((s, t) => [lerp(headerZ(lerp(0, 0.585, t)) + 0.006, -0.89, s), lerp(0, 0.585, t)], 22, 12, -0.012)))
	both(T('flock', top.patch((s, t) => [headerZ(lerp(0, 0.5, s)) + lerp(-0.004, 0.056, t), lerp(0, 0.5, s)], 14, 3, -0.004)))
	T('alu', top.ribbon(roundRect(-0.6, 0.1, -0.15, 0.47, 0.04), 0.016, -0.0135, true))
	for (const z of [-0.6, -0.15]) {
		const p = top.point(z, 0.285, -0.02, [0, 0, 0])
		T('redAno', box(0.05, 0.012, 0.022, 0.004), p[0], p[1], p[2])
	}
	T(
		'rubber',
		top.ribbon(
			path([
				[0.93, 0.03],
				[0.9, -0.34],
			]),
			0.02,
			0.0105,
		),
	)

	// ---- Nets: webbing from a latch at the front, fanning out to the main hoop ----
	const net = (apex: P3, high: P3, low: P3, ties: number[], out: number) => {
		for (const t of [0, 0.5, 1]) P('web', strap([apex, mix(high, low, t)], 0.046, [0, 1, 0]))
		for (const t of ties) {
			const a = mix(apex, high, t)
			const b = mix(apex, low, t)
			a[0] += out
			b[0] += out
			a[1] += 0.023
			b[1] -= 0.023
			P('web', strap([a, b], 0.04, [0, 0, 1]))
		}
		// The latch, with its red pull tag.
		T('alu', box(0.03, 0.034, 0.06, 0.006), apex[0], apex[1], apex[2] + 0.02)
		T('redAno', new THREE.CylinderGeometry(0.014, 0.014, 0.034, 18), apex[0], apex[1] + 0.03, apex[2] + 0.02)
		P('webRed', strap([[apex[0] + out * 4, apex[1] - 0.01, apex[2] + 0.03], [apex[0] + out * 6, apex[1] - 0.13, apex[2] + 0.04]], 0.026, [0, 0, 1]))
	}
	net([0.632, 0.85, 0.4], [0.6, 0.93, HOOP + 0.02], [0.668, 0.56, HOOP + 0.02], [0.3, 0.44, 0.58, 0.72, 0.86, 1], -0.002)
	net([0.03, 0.83, 0.3], [0.09, 1.0, HOOP + 0.02], [0.09, 0.5, HOOP + 0.02], [0.34, 0.56, 0.78, 1], 0.002)

	// ---- Seat: a cloth-covered shell with thigh, torso, shoulder and head wings ----
	const cloth = (geometry: THREE.BufferGeometry, x: number, y: number, z: number, angle = 0) => {
		const mesh = P('fabric', geometry, SX + x, y, z)
		mesh.rotation.x = angle
		return mesh
	}
	cloth(box(0.34, 0.08, 0.42, 0.035, 3), 0, 0.235, -0.17, -0.12)
	cloth(box(0.34, 0.62, 0.08, 0.035, 3), 0, 0.56, -0.5, -0.3)
	cloth(box(0.3, 0.22, 0.06, 0.03, 3), 0, 0.95, -0.66)
	for (const s of [1, -1]) {
		cloth(box(0.07, 0.15, 0.44, 0.03, 3), s * 0.195, 0.28, -0.16, -0.12)
		cloth(box(0.065, 0.36, 0.2, 0.03, 3), s * 0.2, 0.52, -0.4, -0.3)
		cloth(box(0.06, 0.2, 0.24, 0.03, 3), s * 0.21, 0.78, -0.5, -0.3)
		cloth(box(0.045, 0.19, 0.24, 0.022, 3), s * 0.1925, 0.945, -0.56)
		C(box(0.012, 0.18, 0.22, 0.004), SX + s * 0.221, 0.945, -0.565)
		T('alu', box(0.03, 0.06, 0.36, 0.004), SX + s * 0.17, 0.175, -0.2)
	}
	C(box(0.42, 0.7, 0.014, 0.004), SX, 0.547, -0.545).rotation.x = -0.3
	C(box(0.45, 0.22, 0.014, 0.004), SX, 0.95, -0.697)
	// Six-point harness, lying in the empty seat. Shoulder belts come from the bar behind.
	for (const s of [1, -1]) {
		const x = SX + s * 0.085
		P(
			'web',
			strap(
				[
					[x, 0.848, -0.541],
					[x, 0.578, -0.453],
					[x, 0.342, -0.378],
					[SX + s * 0.05, 0.297, -0.3],
					[SX + s * 0.028, 0.291, -0.215],
				],
				0.072,
				[1, 0, 0],
			),
		)
		P('web', strap([[x, 0.852, -0.55], [x, 0.83, HOOP + 0.015]], 0.072, [1, 0, 0]))
		T('alu', box(0.08, 0.008, 0.04, 0.003), x, 0.6, -0.455).rotation.x = Math.PI / 2 - 0.3
		P('web', strap([[SX + s * 0.162, 0.345, -0.34], [SX + s * 0.03, 0.295, -0.212]], 0.05, [0, 0, 1]))
		P('web', strap([[SX + s * 0.02, 0.293, -0.19], [SX + s * 0.03, 0.283, -0.04]], 0.04, [1, 0, 0]))
	}
	T('steel', new THREE.CylinderGeometry(0.033, 0.033, 0.016, 24), SX, 0.3, -0.21).rotation.x = -0.12
	T('redAno', new THREE.CylinderGeometry(0.014, 0.014, 0.022, 16), SX, 0.302, -0.21).rotation.x = -0.12

	// ---- Door cards: bare carbon with a recessed pocket, a red release handle and a pull strap ----
	// Picture axes of `side` are [y, z]. The door's rear edge sweeps forwards towards the sill.
	const doorRear = (y: number) => -0.5 + 0.4 * Math.min(1, Math.max(0, (0.58 - y) / 0.38)) ** 2.5
	const card: P3[][] = []
	const spot = [0, 0, 0]
	for (let i = 0; i <= 24; i++) {
		const y = lerp(0.24, 0.846, i / 24)
		const zr = doorRear(y)
		const row: P3[] = []
		for (let j = 0; j <= 40; j++) {
			const z = lerp(0.655, zr, j / 40)
			const gap = lerp(0.03, 0.004, smooth(0.79, 0.846, y))
			const pocket = smooth(0.41, 0.44, y) * smooth(0.63, 0.6, y) * smooth(0.5, 0.46, z) * smooth(zr + 0.1, zr + 0.14, z)
			row.push([Math.min(side.point(y, z, -gap, spot)[0], 0.83) + 0.03 * pocket, y, z])
		}
		card.push(row)
	}
	const fit = (make: (parent: THREE.Object3D) => THREE.Mesh) => {
		make(doorParts)
		make(mirror)
	}
	fit((parent) => W(loft(card), 2, 1, -0.5, 0.24, 0, 0, 0, parent))
	fit((parent) => T('plastic', box(0.04, 0.085, 0.17, 0.012), 0.848, 0.52, 0.14, parent))
	fit((parent) => T('red', box(0.022, 0.042, 0.08, 0.007), 0.82, 0.52, 0.14, parent))
	fit((parent) =>
		P(
			'webRed',
			strap(
				[
					[0.818, 0.7, -0.12],
					[0.812, 0.63, -0.14],
					[0.81, 0.59, -0.18],
					[0.812, 0.63, -0.22],
					[0.818, 0.7, -0.24],
				],
				0.026,
				[1, 0, 0],
			),
			0,
			0,
			0,
			parent,
		),
	)
	fit((parent) => T('steel', rod(0.007, 0.004, 10).rotateY(Math.PI / 2), 0.826, 0.7, -0.12, parent))
	fit((parent) => T('steel', rod(0.007, 0.004, 10).rotateY(Math.PI / 2), 0.826, 0.7, -0.24, parent))
	both(C(slab(0.008, 0.62, 0.27), 0.8, 0.45, 0.79))

	// ---- Pedal box: footrest, brake and throttle on a carbon plate ----
	C(box(0.5, 0.014, 0.34, 0.004), 0.42, 0.152, 0.72)
	P('holes', box(0.11, 0.26, 0.008, 0.003), 0.62, 0.3, 0.76).rotation.x = 0.55
	const pedal = (x: number, w: number, h: number, y: number) => {
		T('alu', box(0.022, y - 0.16, 0.012, 0.003), x, (y + 0.16) / 2, 0.745).rotation.x = 0.3
		P('holes', box(w, h, 0.012, 0.004), x, y, 0.7).rotation.x = 0.4
		T('plastic', box(0.05, 0.03, 0.07, 0.006), x, 0.172, 0.79)
	}
	pedal(0.42, 0.085, 0.07, 0.37)
	pedal(0.265, 0.05, 0.15, 0.33)
	// Heel plate under the driver's feet.
	P('holes', box(0.4, 0.004, 0.2, 0.001), 0.4, 0.146, 0.44)

	// ---- Passenger side: extinguisher bottle and electronics on the floor ----
	const BOTTLE: P3 = [-0.42, 0.225, 0.74]
	const round = (radius: number, length: number, sides = 28) => new THREE.CylinderGeometry(radius, radius, length, sides).rotateZ(Math.PI / 2)
	T('red', round(0.062, 0.3), BOTTLE[0], BOTTLE[1], BOTTLE[2])
	for (const s of [1, -1]) {
		T('red', new THREE.SphereGeometry(0.062, 24, 12).scale(0.6, 1, 1), BOTTLE[0] + s * 0.15, BOTTLE[1], BOTTLE[2])
		T('alu', round(0.0635, 0.02), BOTTLE[0] + s * 0.11, BOTTLE[1], BOTTLE[2])
		T('alu', box(0.03, 0.03, 0.15, 0.004), BOTTLE[0] + s * 0.11, 0.157, BOTTLE[2])
	}
	P('label', new THREE.CylinderGeometry(0.0627, 0.0627, 0.12, 16, 1, true, 1.75, 1.3).rotateZ(Math.PI / 2), BOTTLE[0], BOTTLE[1], BOTTLE[2])
	T('alu', round(0.018, 0.05, 14), BOTTLE[0] + 0.205, BOTTLE[1], BOTTLE[2])
	T('rubber', tube([[BOTTLE[0] + 0.23, BOTTLE[1], BOTTLE[2]], [BOTTLE[0] + 0.3, 0.27, 0.7], [-0.11, 0.3, 0.55], [-0.105, 0.3, 0.2]], 0.006, 5, 0.5, 12))
	const unit = (x: number, z: number, w: number, d: number, h: number) => {
		T('plastic', box(w, h, d, 0.006), x, 0.15 + h / 2, z)
		P('fins', new THREE.PlaneGeometry(w - 0.02, d - 0.02).rotateX(-Math.PI / 2), x, 0.151 + h, z)
		// Plugs on the rear face, with a loom running to the tunnel.
		for (let k = 0; k < 3; k++) {
			const px = x + (k - 1) * w * 0.28
			T('alu', rod(0.011, 0.03, 12), px, 0.15 + h * 0.55, z - d / 2 - 0.012)
			T('rubber', tube([[px, 0.15 + h * 0.55, z - d / 2 - 0.02], [px, 0.17, z - d / 2 - 0.08], [lerp(px, -0.13, 0.6), 0.155, z - d / 2 - 0.13], [-0.11, 0.2, z - d / 2 - 0.16]], 0.0055, 5, 0.5, 9))
		}
	}
	unit(-0.36, 0.36, 0.2, 0.24, 0.07)
	unit(-0.62, 0.42, 0.16, 0.2, 0.055)
	C(box(0.56, 0.008, 0.72, 0.002), -0.47, 0.146, 0.42)

	// ---- Mirrors: the wide one under the windscreen header and one on each door ----
	// A mirror head looks along its own +z: a shell that is open at the back, where the glass sits in a
	// recess behind a lip. `skew` makes one end taller, the glass is convex with the given radius, and `turn` angles it in the shell.
	const mirrorHead = (head: THREE.Object3D, a: number, b: number, depth: number, power: number, skew: number, radius: number, turn: number) => {
		const ring = (inset: number, z: (x: number, y: number) => number, scale = 1) =>
			loop(
				28,
				(c, s) => {
					const x = (a - inset) * scale * c
					const y = (b - inset) * scale * s * (1 + (skew * x) / a)
					return [x, y, z(x, y)]
				},
				power,
			)
		const swing = Math.abs(Math.sin(turn)) * a
		const recess = (a * a + b * b) / (2 * radius) + swing + 0.004
		const rings = [ring(0.007, () => -recess), ring(0.0055, () => 0), ring(0, () => 0), ring(0, () => 0), ring(0, () => -recess - 0.002)]
		for (const degrees of [20, 40, 58, 74, 85]) rings.push(ring(0, () => -recess - 0.002 - depth * Math.sin(rad(degrees)), Math.cos(rad(degrees)) ** 0.8))
		T('gloss', hull(rings, undefined, [0, 0, -recess - 0.002 - depth]), 0, 0, 0, head)
		const glass = new THREE.Group()
		glass.position.z = -0.003 - swing
		glass.rotation.y = turn
		head.add(glass)
		const curved = (x: number, y: number) => -(x * x + y * y) / (2 * radius)
		const pane = hull([ring(0.0065, curved), ring(0.0065, curved, 0.66), ring(0.0065, curved, 0.33)], undefined, [0, 0, 0])
		// A mirror shows every flaw in its normals, so they are set exactly.
		const at = pane.getAttribute('position')
		const normal = pane.getAttribute('normal')
		for (let i = 0; i < at.count; i++) {
			const l = Math.hypot(at.getX(i) / radius, at.getY(i) / radius, 1)
			normal.setXYZ(i, at.getX(i) / radius / l, at.getY(i) / radius / l, 1 / l)
		}
		T('mirror', pane, 0, 0, 0, glass)
	}
	// The wide mirror hangs on a short stalk from the roof, just behind the top of the windscreen.
	const rear = aimed(0, 1.12, 0.085, 0.2935, 1.031, -0.867)
	mirrorHead(rear, 0.125, 0.026, 0.012, 6, 0, 0.7, 0)
	const foot = under(0, 0.15, 0.014)
	T('steel', new THREE.SphereGeometry(0.011, 12, 8), -0.008, 1.125, 0.115)
	T('plastic', tube([[-0.008, 1.125, 0.115], foot], 0.007, 8))
	T('plastic', box(0.05, 0.008, 0.04, 0.003), foot[0], foot[1], foot[2])
	for (const s of [1, -1]) {
		const parent = s === 1 ? doorParts : body
		const head = aimed(s * 0.93, 0.885, 0.36, s * 0.72, 0.955, -0.615, parent)
		// In the head, +x points at the car on the left-hand mirror and away from it on the right-hand one.
		mirrorHead(head, 0.092, 0.056, 0.085, 3.4, -s * 0.14, 1.4, s === 1 ? 0.05 : -0.09)
		// The blade it stands on, growing out of the door's shoulder.
		const BLADE = [
			[0.775, 0.806, 0.43, 0.075, 0.014],
			[0.83, 0.815, 0.425, 0.062, 0.012],
			[0.88, 0.824, 0.42, 0.052, 0.01],
			[0.925, 0.832, 0.415, 0.046, 0.01],
		]
		T('gloss', hull(BLADE.map(([x, y, z, chord, thick]) => loop(12, (c, d) => [s * x, y + (thick / 2) * d, z + (chord / 2) * c], 2))), 0, 0, 0, parent)
	}

	// ---- The display's state ----
	let speed = 0
	let gear = 0
	let revs = 0
	let stale = false
	let drawn = -1
	display.paint(0, 0, 0)
	return {
		steering,
		setDash(kmh, selected, fraction) {
			const s = kmh > 0 ? Math.min(399, Math.round(kmh)) : kmh < 0 ? Math.min(399, Math.round(-kmh)) : 0
			const g = selected >= 0.5 ? Math.min(6, Math.round(selected)) : selected <= -0.5 ? -1 : 0
			const r = fraction > 0 ? Math.min(200, Math.round(fraction * 200)) : 0
			if (s === speed && g === gear && r === revs) return
			speed = s
			gear = g
			revs = r
			stale = true
		},
		tick(t) {
			// At most ten redraws a second.
			if (!stale || (t >= drawn && t - drawn < 0.1)) return
			display.paint(speed, gear, revs)
			drawn = t
			stale = false
		},
	}
}
