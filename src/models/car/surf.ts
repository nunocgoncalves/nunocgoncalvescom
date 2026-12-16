// Surface tools for the car body: splines, a quad grid with smoothing groups, depth maps for
// draping detail onto the body, and small geometry builders.
import * as THREE from 'three'

export type Fn = (t: number) => number

function endSlope(h0: number, h1: number, d0: number, d1: number): number {
	const m = ((2 * h0 + h1) * d0 - h0 * d1) / (h0 + h1)
	if (m * d0 <= 0) return 0
	if (d0 * d1 <= 0 && Math.abs(m) > 3 * Math.abs(d0)) return 3 * d0
	return m
}

/**
 * A curve through keys `[t, value]`. It is a natural cubic spline (curvature continuous), or with
 * `mono` a monotone one that never overshoots. A third element of 1 marks a corner: the curve
 * keeps its value there but may change direction.
 */
export function spline(keys: number[][], mono = false): Fn {
	const k = keys.slice().sort((a, b) => a[0] - b[0])
	const n = k.length
	const T = k.map((e) => e[0])
	const V = k.map((e) => e[1])
	const m0 = new Array<number>(n - 1).fill(0)
	const m1 = new Array<number>(n - 1).fill(0)

	const solve = (a: number, b: number) => {
		const c = b - a + 1
		const h: number[] = []
		const d: number[] = []
		for (let i = a; i < b; i++) {
			h.push(T[i + 1] - T[i])
			d.push((V[i + 1] - V[i]) / (T[i + 1] - T[i]))
		}
		const m = new Array<number>(c).fill(0)
		if (c === 2) {
			m[0] = m[1] = d[0]
		} else if (mono) {
			for (let i = 1; i < c - 1; i++) {
				if (d[i - 1] * d[i] <= 0) m[i] = 0
				else {
					const w1 = 2 * h[i] + h[i - 1]
					const w2 = h[i] + 2 * h[i - 1]
					m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i])
				}
			}
			m[0] = endSlope(h[0], h[1], d[0], d[1])
			m[c - 1] = endSlope(h[c - 2], h[c - 3], d[c - 2], d[c - 3])
		} else {
			const A = new Array<number>(c).fill(0)
			const B = new Array<number>(c).fill(0)
			const C = new Array<number>(c).fill(0)
			const R = new Array<number>(c).fill(0)
			B[0] = 2
			C[0] = 1
			R[0] = 3 * d[0]
			for (let i = 1; i < c - 1; i++) {
				A[i] = h[i]
				B[i] = 2 * (h[i - 1] + h[i])
				C[i] = h[i - 1]
				R[i] = 3 * (h[i] * d[i - 1] + h[i - 1] * d[i])
			}
			A[c - 1] = 1
			B[c - 1] = 2
			R[c - 1] = 3 * d[c - 2]
			for (let i = 1; i < c; i++) {
				const w = A[i] / B[i - 1]
				B[i] -= w * C[i - 1]
				R[i] -= w * R[i - 1]
			}
			m[c - 1] = R[c - 1] / B[c - 1]
			for (let i = c - 2; i >= 0; i--) m[i] = (R[i] - C[i] * m[i + 1]) / B[i]
		}
		for (let i = a; i < b; i++) {
			m0[i] = m[i - a]
			m1[i] = m[i - a + 1]
		}
	}
	let start = 0
	for (let i = 1; i < n; i++) {
		if (i === n - 1 || k[i][2]) {
			solve(start, i)
			start = i
		}
	}

	return (t) => {
		if (t <= T[0]) return V[0] + (t - T[0]) * m0[0]
		if (t >= T[n - 1]) return V[n - 1] + (t - T[n - 1]) * m1[n - 2]
		let lo = 0
		let hi = n - 1
		while (hi - lo > 1) {
			const mid = (lo + hi) >> 1
			if (T[mid] <= t) lo = mid
			else hi = mid
		}
		const h = T[hi] - T[lo]
		const u = (t - T[lo]) / h
		const u2 = u * u
		const u3 = u2 * u
		return (2 * u3 - 3 * u2 + 1) * V[lo] + (u3 - 2 * u2 + u) * h * m0[lo] + (-2 * u3 + 3 * u2) * V[hi] + (u3 - u2) * h * m1[lo]
	}
}

export const smooth = (a: number, b: number, t: number) => {
	const u = Math.min(1, Math.max(0, (t - a) / (b - a)))
	return u * u * (3 - 2 * u)
}
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const rad = (degrees: number) => (degrees * Math.PI) / 180

/** A cubic Hermite point: from p0 leaving along m0 to p1 arriving along m1 (tangents already scaled). */
export function hermite(p0: number[], m0: number[], p1: number[], m1: number[], t: number, out: number[]): number[] {
	const t2 = t * t
	const t3 = t2 * t
	const a = 2 * t3 - 3 * t2 + 1
	const b = t3 - 2 * t2 + t
	const c = -2 * t3 + 3 * t2
	const d = t3 - t2
	for (let i = 0; i < p0.length; i++) out[i] = a * p0[i] + b * m0[i] + c * p1[i] + d * m1[i]
	return out
}

/** Fill the gaps between sorted break values with steps of about `step`. */
export function subdivide(breaks: number[], step: number | ((a: number, b: number) => number)): number[] {
	const out: number[] = []
	for (let i = 0; i < breaks.length - 1; i++) {
		const a = breaks[i]
		const b = breaks[i + 1]
		const h = typeof step === 'number' ? step : step(a, b)
		const n = Math.max(1, Math.round(Math.abs(b - a) / h))
		for (let j = 0; j < n; j++) out.push(a + ((b - a) * j) / n)
	}
	out.push(breaks[breaks.length - 1])
	return out
}

interface Extra {
	x: number
	y: number
	z: number
	bits: number
}

/**
 * A grid of ni rows by nj columns of points, skinned with quads. Each cell carries a material
 * number (0 leaves a hole), a part number, and smoothing bits: two cells that meet at a point
 * share its normal only when they have a bit in common, which is how creases are made.
 */
export class Grid {
	P: Float32Array
	mat: Uint8Array
	part: Uint8Array
	bits: Uint8Array
	private extras = new Map<number, Extra[]>()
	private faces: Float32Array | null = null

	constructor(
		public ni: number,
		public nj: number,
	) {
		this.P = new Float32Array(ni * nj * 3)
		const cells = (ni - 1) * (nj - 1)
		this.mat = new Uint8Array(cells).fill(1)
		this.part = new Uint8Array(cells)
		this.bits = new Uint8Array(cells).fill(1)
	}

	set(i: number, j: number, x: number, y: number, z: number): void {
		const o = (i * this.nj + j) * 3
		this.P[o] = x
		this.P[o + 1] = y
		this.P[o + 2] = z
	}
	get(i: number, j: number, out = new THREE.Vector3()): THREE.Vector3 {
		const o = (i * this.nj + j) * 3
		return out.set(this.P[o], this.P[o + 1], this.P[o + 2])
	}
	cell(i: number, j: number): number {
		return i * (this.nj - 1) + j
	}
	/** Apply `fn` to every cell in the row and column ranges (end exclusive). */
	each(i0: number, i1: number, j0: number, j1: number, fn: (cell: number, i: number, j: number) => void): void {
		for (let i = Math.max(0, i0); i < Math.min(this.ni - 1, i1); i++) {
			for (let j = Math.max(0, j0); j < Math.min(this.nj - 1, j1); j++) fn(this.cell(i, j), i, j)
		}
	}

	private faceNormals(): Float32Array {
		if (this.faces) return this.faces
		const { ni, nj, P } = this
		const F = new Float32Array((ni - 1) * (nj - 1) * 3)
		for (let i = 0; i < ni - 1; i++) {
			for (let j = 0; j < nj - 1; j++) {
				const a = (i * nj + j) * 3
				const b = a + 3
				const d = ((i + 1) * nj + j) * 3
				const c = d + 3
				// Cross product of the diagonals: the area-weighted normal of the quad.
				const ux = P[c] - P[a]
				const uy = P[c + 1] - P[a + 1]
				const uz = P[c + 2] - P[a + 2]
				const vx = P[d] - P[b]
				const vy = P[d + 1] - P[b + 1]
				const vz = P[d + 2] - P[b + 2]
				const o = (i * (nj - 1) + j) * 3
				F[o] = uy * vz - uz * vy
				F[o + 1] = uz * vx - ux * vz
				F[o + 2] = ux * vy - uy * vx
			}
		}
		this.faces = F
		return F
	}

	/** The cells around point (i, j) as [x, y, z, bits] face normals. */
	private around(i: number, j: number): Extra[] {
		const F = this.faceNormals()
		const out: Extra[] = []
		for (let di = -1; di <= 0; di++) {
			for (let dj = -1; dj <= 0; dj++) {
				const ci = i + di
				const cj = j + dj
				if (ci < 0 || cj < 0 || ci >= this.ni - 1 || cj >= this.nj - 1) continue
				const c = this.cell(ci, cj)
				out.push({ x: F[c * 3], y: F[c * 3 + 1], z: F[c * 3 + 2], bits: this.bits[c] })
			}
		}
		return out
	}

	/** Make this grid and `other` shade as one surface along a shared edge given as matching [i, j] lists. */
	stitch(mine: number[][], other: Grid, theirs: number[][]): void {
		for (let n = 0; n < mine.length; n++) {
			const a = this.around(mine[n][0], mine[n][1])
			const b = other.around(theirs[n][0], theirs[n][1])
			const ka = mine[n][0] * this.nj + mine[n][1]
			const kb = theirs[n][0] * other.nj + theirs[n][1]
			this.extras.set(ka, [...(this.extras.get(ka) ?? []), ...b])
			other.extras.set(kb, [...(other.extras.get(kb) ?? []), ...a])
		}
	}
	/** Points on the car's centre plane: shade them as if the mirrored half were attached. */
	mirrorSeam(points: number[][]): void {
		for (const [i, j] of points) {
			const key = i * this.nj + j
			const mirrored = [...this.around(i, j), ...(this.extras.get(key) ?? [])].map((e) => ({ ...e, x: -e.x }))
			this.extras.set(key, [...(this.extras.get(key) ?? []), ...mirrored])
		}
	}

	/**
	 * Triangles for every cell `pick` gives a key for, grouped by key. `mirror` flips the result to
	 * the other side of the car.
	 */
	emit(pick: (cell: number, i: number, j: number) => string | null, mirror: boolean, into: Map<string, Soup>, tiled = '', pitch = 1): void {
		const { ni, nj, P } = this
		const F = this.faceNormals()
		const normal = [0, 0, 0]
		let world = false
		const corner = (i: number, j: number, bits: number, soup: Soup) => {
			let x = 0
			let y = 0
			let z = 0
			for (let di = -1; di <= 0; di++) {
				for (let dj = -1; dj <= 0; dj++) {
					const ci = i + di
					const cj = j + dj
					if (ci < 0 || cj < 0 || ci >= ni - 1 || cj >= nj - 1) continue
					const c = ci * (nj - 1) + cj
					if ((this.bits[c] & bits) === 0) continue
					x += F[c * 3]
					y += F[c * 3 + 1]
					z += F[c * 3 + 2]
				}
			}
			const extra = this.extras.get(i * nj + j)
			if (extra) {
				for (const e of extra) {
					if ((e.bits & bits) === 0) continue
					x += e.x
					y += e.y
					z += e.z
				}
			}
			const length = Math.hypot(x, y, z) || 1
			normal[0] = x / length
			normal[1] = y / length
			normal[2] = z / length
			const o = (i * nj + j) * 3
			// Cells of the `tiled` key get uvs in metres over `pitch`, for a repeating texture.
			const u = world ? P[o] / pitch : j / (nj - 1)
			const v = world ? P[o + 2] / pitch : i / (ni - 1)
			if (mirror) soup.push(-P[o], P[o + 1], P[o + 2], -normal[0], normal[1], normal[2], u, v)
			else soup.push(P[o], P[o + 1], P[o + 2], normal[0], normal[1], normal[2], u, v)
		}
		for (let i = 0; i < ni - 1; i++) {
			for (let j = 0; j < nj - 1; j++) {
				const c = i * (nj - 1) + j
				if (this.mat[c] === 0) continue
				const key = pick(c, i, j)
				if (key === null) continue
				let soup = into.get(key)
				if (!soup) into.set(key, (soup = new Soup()))
				const bits = this.bits[c]
				world = key === tiled
				// Skip cells squeezed to nothing.
				const f = Math.hypot(F[c * 3], F[c * 3 + 1], F[c * 3 + 2])
				if (f < 1e-9) continue
				if (mirror) {
					corner(i, j, bits, soup)
					corner(i + 1, j, bits, soup)
					corner(i, j + 1, bits, soup)
					corner(i, j + 1, bits, soup)
					corner(i + 1, j, bits, soup)
					corner(i + 1, j + 1, bits, soup)
				} else {
					corner(i, j, bits, soup)
					corner(i, j + 1, bits, soup)
					corner(i + 1, j, bits, soup)
					corner(i, j + 1, bits, soup)
					corner(i + 1, j + 1, bits, soup)
					corner(i + 1, j, bits, soup)
				}
			}
		}
	}
}

/** Loose triangles: position, normal and uv per corner. */
export class Soup {
	position: number[] = []
	normal: number[] = []
	uv: number[] = []
	push(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number): void {
		this.position.push(x, y, z)
		this.normal.push(nx, ny, nz)
		this.uv.push(u, v)
	}
	geometry(): THREE.BufferGeometry {
		const geometry = new THREE.BufferGeometry()
		geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3))
		geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.normal, 3))
		geometry.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2))
		return geometry
	}
}

/**
 * The body seen straight along one axis, as a picture of depths. Detail is drawn flat in the two
 * other axes and dropped onto the body through it. `axis` 0, 1, 2 is x, y, z; the picture keeps
 * the largest depth along that axis, or the smallest when `sign` is -1.
 */
export class DepthMap {
	private data: Float32Array
	private nu: number
	private nv: number
	private ua: number
	private va: number
	constructor(
		private axis: number,
		private sign: number,
		private u0: number,
		u1: number,
		private v0: number,
		v1: number,
		private size = 0.004,
	) {
		this.ua = (axis + 1) % 3
		this.va = (axis + 2) % 3
		this.nu = Math.ceil((u1 - u0) / size) + 1
		this.nv = Math.ceil((v1 - v0) / size) + 1
		this.data = new Float32Array(this.nu * this.nv).fill(-Infinity)
	}
	/** The two axes of the picture, as indices into x, y, z. */
	get axes(): [number, number] {
		return [this.ua, this.va]
	}

	private triangle(P: Float32Array, a: number, b: number, c: number): void {
		const { ua, va, axis, sign, size, u0, v0, nu, nv, data } = this
		const au = (P[a + ua] - u0) / size
		const av = (P[a + va] - v0) / size
		const bu = (P[b + ua] - u0) / size
		const bv = (P[b + va] - v0) / size
		const cu = (P[c + ua] - u0) / size
		const cv = (P[c + va] - v0) / size
		const area = (bu - au) * (cv - av) - (bv - av) * (cu - au)
		if (Math.abs(area) < 1e-9) return
		const ad = P[a + axis] * sign
		const bd = P[b + axis] * sign
		const cd = P[c + axis] * sign
		const iu0 = Math.max(0, Math.floor(Math.min(au, bu, cu)))
		const iu1 = Math.min(nu - 1, Math.ceil(Math.max(au, bu, cu)))
		const iv0 = Math.max(0, Math.floor(Math.min(av, bv, cv)))
		const iv1 = Math.min(nv - 1, Math.ceil(Math.max(av, bv, cv)))
		for (let iv = iv0; iv <= iv1; iv++) {
			for (let iu = iu0; iu <= iu1; iu++) {
				const w0 = ((bu - iu) * (cv - iv) - (bv - iv) * (cu - iu)) / area
				const w1 = ((cu - iu) * (av - iv) - (cv - iv) * (au - iu)) / area
				const w2 = 1 - w0 - w1
				if (w0 < -0.02 || w1 < -0.02 || w2 < -0.02) continue
				const depth = w0 * ad + w1 * bd + w2 * cd
				const o = iv * nu + iu
				if (depth > data[o]) data[o] = depth
			}
		}
	}
	add(grid: Grid, use?: (cell: number) => boolean): void {
		const { ni, nj, P } = grid
		for (let i = 0; i < ni - 1; i++) {
			for (let j = 0; j < nj - 1; j++) {
				if (use && !use(grid.cell(i, j))) continue
				const a = (i * nj + j) * 3
				const d = ((i + 1) * nj + j) * 3
				this.triangle(P, a, a + 3, d)
				this.triangle(P, a + 3, d + 3, d)
			}
		}
	}
	/** Depth at (u, v), or NaN where the body is not under that point. */
	at(u: number, v: number): number {
		const fu = Math.min(this.nu - 1.001, Math.max(0, (u - this.u0) / this.size))
		const fv = Math.min(this.nv - 1.001, Math.max(0, (v - this.v0) / this.size))
		const iu = Math.floor(fu)
		const iv = Math.floor(fv)
		const tu = fu - iu
		const tv = fv - iv
		const o = iv * this.nu + iu
		const a = this.data[o]
		const b = this.data[o + 1]
		const c = this.data[o + this.nu]
		const d = this.data[o + this.nu + 1]
		let sum = 0
		let weight = 0
		if (a > -1e9) {
			sum += a * (1 - tu) * (1 - tv)
			weight += (1 - tu) * (1 - tv)
		}
		if (b > -1e9) {
			sum += b * tu * (1 - tv)
			weight += tu * (1 - tv)
		}
		if (c > -1e9) {
			sum += c * (1 - tu) * tv
			weight += (1 - tu) * tv
		}
		if (d > -1e9) {
			sum += d * tu * tv
			weight += tu * tv
		}
		return weight > 1e-6 ? (sum / weight) * this.sign : NaN
	}
	/** The body point under (u, v), pushed `lift` out along the axis. */
	point(u: number, v: number, lift: number, out: number[]): number[] {
		let depth = this.at(u, v)
		if (Number.isNaN(depth)) depth = this.nearest(u, v)
		out[this.axis] = depth + lift * this.sign
		out[this.ua] = u
		out[this.va] = v
		return out
	}
	private nearest(u: number, v: number): number {
		for (let r = 1; r < 12; r++) {
			for (let k = 0; k < 8; k++) {
				const a = (k * Math.PI) / 4
				const d = this.at(u + Math.cos(a) * r * this.size * 2, v + Math.sin(a) * r * this.size * 2)
				if (!Number.isNaN(d)) return d
			}
		}
		return 0
	}

	/**
	 * A patch dropped onto the body: `fn(s, t)` gives picture coordinates for s and t from 0 to 1.
	 * `flip` turns the faces round when the patch is drawn mirrored in the picture.
	 */
	patch(fn: (s: number, t: number) => [number, number], ns: number, nt: number, lift: number | ((s: number, t: number) => number), flip = false): THREE.BufferGeometry {
		const position: number[] = []
		const uv: number[] = []
		const index: number[] = []
		const p = [0, 0, 0]
		for (let i = 0; i <= ns; i++) {
			for (let j = 0; j <= nt; j++) {
				const [u, v] = fn(i / ns, j / nt)
				this.point(u, v, typeof lift === 'number' ? lift : lift(i / ns, j / nt), p)
				position.push(p[0], p[1], p[2])
				uv.push(i / ns, j / nt)
			}
		}
		for (let i = 0; i < ns; i++) {
			for (let j = 0; j < nt; j++) {
				const a = i * (nt + 1) + j
				const b = a + 1
				const d = a + nt + 1
				const c = d + 1
				if (flip) index.push(a, d, b, b, d, c)
				else index.push(a, b, d, b, c, d)
			}
		}
		const geometry = new THREE.BufferGeometry()
		geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
		geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
		geometry.setIndex(index)
		geometry.computeVertexNormals()
		// Face the way the picture looks from.
		const normal = geometry.getAttribute('normal')
		let facing = 0
		for (let i = 0; i < normal.count; i++) facing += normal.getComponent(i, this.axis) * this.sign
		if (facing < 0) {
			const flipped = geometry.getIndex()!.array
			for (let i = 0; i < flipped.length; i += 3) {
				const swap = flipped[i + 1]
				flipped[i + 1] = flipped[i + 2]
				flipped[i + 2] = swap
			}
			geometry.computeVertexNormals()
		}
		return geometry
	}
	/** A line of the given width following `points` (picture coordinates) over the body. */
	ribbon(points: [number, number][], width: number, lift: number, closed = false): THREE.BufferGeometry {
		const n = points.length
		const count = closed ? n + 1 : n
		return this.patch(
			(s, t) => {
				const f = s * (count - 1)
				const i = Math.min(count - 1, Math.round(f))
				const here = points[i % n]
				const before = points[closed ? (i - 1 + n) % n : Math.max(0, i - 1)]
				const after = points[closed ? (i + 1) % n : Math.min(n - 1, i + 1)]
				let du = after[0] - before[0]
				let dv = after[1] - before[1]
				const length = Math.hypot(du, dv) || 1
				du /= length
				dv /= length
				const side = (t - 0.5) * width
				return [here[0] - dv * side, here[1] + du * side]
			},
			count - 1,
			1,
			lift,
		)
	}
}

/** A rounded rectangle outline as picture points, counter-clockwise. */
export function roundRect(u0: number, v0: number, u1: number, v1: number, radius: number, steps = 6): [number, number][] {
	const out: [number, number][] = []
	const corners: [number, number, number][] = [
		[u1 - radius, v1 - radius, 0],
		[u0 + radius, v1 - radius, 1],
		[u0 + radius, v0 + radius, 2],
		[u1 - radius, v0 + radius, 3],
	]
	for (const [cu, cv, quarter] of corners) {
		for (let i = 0; i <= steps; i++) {
			const a = ((quarter + i / steps) * Math.PI) / 2
			out.push([cu + Math.cos(a) * radius, cv + Math.sin(a) * radius])
		}
	}
	return out
}

/** Sample a straight or bent path into evenly spaced picture points. */
export function path(points: [number, number][], step = 0.02): [number, number][] {
	const out: [number, number][] = []
	for (let i = 0; i < points.length - 1; i++) {
		const [au, av] = points[i]
		const [bu, bv] = points[i + 1]
		const n = Math.max(1, Math.ceil(Math.hypot(bu - au, bv - av) / step))
		for (let j = 0; j < n; j++) out.push([au + ((bu - au) * j) / n, av + ((bv - av) * j) / n])
	}
	out.push(points[points.length - 1])
	return out
}
