// The back of the rack: the rear faces of the equipment, two vertical power strips, the power
// cords, the network cables down from the patch panel, and the mains lead.
import * as THREE from 'three'
import { type Ctx, type Rect, type V3, LED, RY, U, ZF, facing, ground, legend, once, paint, style, uy } from './batch'
import { handle } from './gear'

const FONT = 'Arial, Helvetica, sans-serif'
const _v = new THREE.Vector3()

function c14(pen: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
	pen.fillStyle = '#0a0a0b'
	pen.beginPath()
	pen.roundRect(x, y, w, h, h * 0.14)
	pen.fill()
	pen.fillStyle = '#b9b9b2'
	for (const k of [0.25, 0.5, 0.75]) pen.fillRect(x + w * k - w * 0.035, y + h * (k === 0.5 ? 0.2 : 0.42), w * 0.07, h * 0.36)
}

function rj45(pen: CanvasRenderingContext2D, x: number, y: number): void {
	pen.fillStyle = '#d5d7d8'
	pen.fillRect(x, y, 28, 24)
	pen.fillStyle = '#08080a'
	pen.fillRect(x + 3, y + 7, 22, 15)
	pen.fillRect(x + 9, y + 3, 10, 5)
	pen.fillStyle = '#3ac25a'
	pen.fillRect(x + 2, y + 1, 5, 4)
	pen.fillStyle = '#e09a20'
	pen.fillRect(x + 21, y + 1, 5, 4)
}

const grid = (n: number): [number, number] => (n === 1 ? [2, 1] : n === 2 ? [1, 2] : [2, 2])
const S = 2028

function rearPrint(ctx: Ctx, n: number): Rect {
	const hpx = Math.round((n * U - 0.0012) * S)
	return ctx.atlas.draw(866, hpx, (pen, w, h) => {
		ground(pen, w, h, '#a3a7ab')
		const [cols, rows] = grid(n)
		// Perforated vent field between the power supplies and the I/O.
		pen.fillStyle = '#17181a'
		for (let y = 9, r = 0; y < h - 6; y += 9, r++) {
			for (let x = 22 + cols * 154 + (r % 2) * 5; x < 600; x += 10) {
				pen.beginPath()
				pen.arc(x, y, 3.3, 0, Math.PI * 2)
				pen.fill()
			}
		}
		for (let c = 0; c < cols; c++) {
			for (let r = 0; r < rows; r++) {
				const x = 6 + c * 154
				const y = h - 4 - (r + 1) * 82 + 3
				pen.fillStyle = '#8d9195'
				pen.fillRect(x, y, 150, 79)
				pen.strokeStyle = '#4c4f53'
				pen.lineWidth = 2
				pen.strokeRect(x + 1, y + 1, 148, 77)
				pen.fillStyle = '#0c0d0e'
				pen.beginPath()
				pen.arc(x + 40, y + 40, 33, 0, Math.PI * 2)
				pen.fill()
				pen.strokeStyle = '#8d9195'
				pen.lineWidth = 2.4
				for (const rr of [8, 16, 24]) {
					pen.beginPath()
					pen.arc(x + 40, y + 40, rr, 0, Math.PI * 2)
					pen.stroke()
				}
				pen.beginPath()
				pen.moveTo(x + 7, y + 40)
				pen.lineTo(x + 73, y + 40)
				pen.moveTo(x + 40, y + 7)
				pen.lineTo(x + 40, y + 73)
				pen.stroke()
				c14(pen, x + 88, y + 22, 52, 40)
			}
		}
		// I/O: three network ports, USB, video.
		const ix = 614
		const iy = h - 78
		pen.fillStyle = '#c9ccce'
		pen.fillRect(ix, iy, 244, 72)
		for (let k = 0; k < 3; k++) rj45(pen, ix + 8 + k * 34, iy + 38)
		pen.fillStyle = '#1d4fa8'
		pen.fillRect(ix + 118, iy + 38, 28, 10)
		pen.fillRect(ix + 118, iy + 52, 28, 10)
		pen.beginPath()
		pen.moveTo(ix + 158, iy + 40)
		pen.lineTo(ix + 214, iy + 40)
		pen.lineTo(ix + 208, iy + 60)
		pen.lineTo(ix + 164, iy + 60)
		pen.closePath()
		pen.fill()
		pen.fillStyle = '#6f7377'
		for (const x of [ix + 152, ix + 220]) {
			pen.beginPath()
			pen.arc(x, iy + 50, 4, 0, Math.PI * 2)
			pen.fill()
		}
		pen.fillStyle = '#2a2b2d'
		pen.font = `bold 11px ${FONT}`
		pen.textBaseline = 'middle'
		pen.fillText('MGMT', ix + 8, iy + 26)
		pen.fillText('1', ix + 52, iy + 26)
		pen.fillText('2', ix + 86, iy + 26)
		// Expansion slot covers.
		const slot = (x: number, y: number, sw: number, sh: number, ports: boolean): void => {
			pen.fillStyle = '#b4b8bb'
			pen.fillRect(x, y, sw, sh)
			pen.strokeStyle = '#63676b'
			pen.lineWidth = 1.5
			pen.strokeRect(x + 0.5, y + 0.5, sw - 1, sh - 1)
			pen.fillStyle = '#1a1b1d'
			const tall = sh > sw
			for (let k = 0; k < (ports ? 2 : 9); k++) {
				const t = (k + 0.5) / (ports ? 2 : 9)
				if (ports) pen.fillRect(tall ? x + 5 : x + sw * (0.2 + t * 0.3), tall ? y + sh * (0.15 + t * 0.3) : y + 5, tall ? sw - 10 : 30, tall ? 28 : sh - 10)
				else pen.fillRect(tall ? x + 6 : x + 14 + t * (sw - 28), tall ? y + 14 + t * (sh - 28) : y + 6, tall ? sw - 12 : 5, tall ? 5 : sh - 12)
			}
		}
		if (n >= 4) for (let k = 0; k < 7; k++) slot(614 + k * 35, 10, 30, h - 98, k === 5)
		else if (n === 2) for (let k = 0; k < 2; k++) slot(614, 10 + k * 44, 244, 38, k === 0)
	})
}

/** The rear face of a server n U tall. `frame` sits at the bottom centre of the face. */
export function serverRear(ctx: Ctx, frame: THREE.Matrix4, n: number, nic = true, w = 0.2135): void {
	const b = ctx.main
	const print = once(ctx, `rear${n}`, () => rearPrint(ctx, n))
	const R = frame.clone().multiply(RY(Math.PI))
	const H = n * U - 0.0012
	const [cols, rows] = grid(n)
	b.in(R, () => {
		b.quad([-w, 0, 0], [w, 0, 0], [w, H, 0], [-w, H, 0], paint.zinc, print)
		for (let c = 0; c < cols; c++) {
			for (let r = 0; r < rows; r++) {
				const x0 = -w + (6 + c * 154) / S
				const yb = (1 + r * 82) / S
				handle(b, x0 + 0.0405, yb + 0.006, yb + 0.033, 0, 0.016, 0.0017, paint.steel, 5, 12)
				b.box(x0 + 0.0715, yb + 0.034, 0.002, 0.005, 0.004, 0.004, paint.tab)
				ctx.lights.add(R, x0 + 0.0715, yb + 0.006, 0.0002, 0.0022, 0.0022, 'pz', 0x35e05a, LED.steady)
				ctx.inlets.push(_v.set(x0 + 114 / S, yb + 37 / S, 0).applyMatrix4(b.m).toArray() as V3)
			}
		}
		if (nic) ctx.nics.push(_v.set(-w + 636 / S, 28 / S, 0).applyMatrix4(b.m).toArray() as V3)
	})
}

/** The rear face of the UPS. */
export function upsRear(ctx: Ctx, frame: THREE.Matrix4, h: number): void {
	const b = ctx.main
	const W = 0.216
	const s = 866 / (W * 2)
	const hpx = Math.round(h * s)
	const print = ctx.atlas.draw(866, hpx, (pen, w, ph) => {
		ground(pen, w, ph, '#1b1c1e')
		pen.strokeStyle = '#8e908c'
		pen.fillStyle = '#c9cac4'
		pen.lineWidth = 1.5
		pen.font = `bold 12px ${FONT}`
		pen.textBaseline = 'middle'
		pen.textAlign = 'center'
		// Mains inlet and its breaker.
		pen.strokeRect(40, 30, 150, ph - 60)
		pen.fillText('INPUT  230 V~  16 A', 115, 20)
		c14(pen, 66, ph / 2 - 26, 62, 52)
		pen.fillStyle = '#d8d8d2'
		pen.beginPath()
		pen.arc(160, ph / 2, 12, 0, Math.PI * 2)
		pen.fill()
		// Two groups of four outlets and two high-current outlets.
		pen.fillStyle = '#c9cac4'
		pen.fillText('OUTPUT GROUP 1', 330, 14)
		pen.fillText('OUTPUT GROUP 2', 480, 14)
		pen.fillText('OUTPUT 16 A', 628, 14)
		pen.strokeRect(262, 26, 136, ph - 40)
		pen.strokeRect(412, 26, 136, ph - 40)
		pen.strokeRect(580, 26, 96, ph - 40)
		for (let c = 0; c < 4; c++) for (let r = 0; r < 2; r++) c14(pen, 270 + c * 68 + (c > 1 ? 14 : 0), 38 + r * 62, 52, 40)
		for (let r = 0; r < 2; r++) c14(pen, 598, 34 + r * 62, 60, 46)
		// Network card and emergency power-off terminal.
		pen.fillStyle = '#a9adb0'
		pen.fillRect(712, 40, 130, 60)
		rj45(pen, 724, 58)
		pen.fillStyle = '#17181a'
		pen.fillRect(766, 62, 26, 12)
		pen.fillStyle = '#c9cac4'
		pen.fillText('NETWORK', 777, 28)
		pen.fillText('EPO', 777, 124)
		pen.fillStyle = '#2f8f4a'
		pen.fillRect(752, 134, 50, 22)
	})
	const R = frame.clone().multiply(RY(Math.PI))
	b.in(R, () => {
		b.quad([-W, 0, 0], [W, 0, 0], [W, h, 0], [-W, h, 0], paint.coat, print)
		for (const [px, py] of [
			[628, 57],
			[628, 119],
			[97, hpx / 2],
		]) {
			ctx.feeds.push(_v.set(-W + px / s, h - py / s, 0).applyMatrix4(b.m).toArray() as V3)
		}
	})
}

const cord = style(0x0d0d0e, 0.75)
const cat = [style(0x1f4fa0, 0.6), style(0x1f4fa0, 0.6), style(0x8a8d90, 0.6), style(0xc9a214, 0.6), style(0x1f4fa0, 0.6)]

/** The two vertical power strips, every power cord, the network cables and the mains lead. */
export function power(ctx: Ctx, uPanel: number): void {
	const b = ctx.main
	const outlet = once(ctx, 'c13', () =>
		ctx.atlas.draw(96, 72, (pen, w, h) => {
			ground(pen, w, h, '#1d1e20')
			pen.strokeStyle = '#55585c'
			pen.lineWidth = 2
			pen.strokeRect(3, 3, w - 6, h - 6)
			pen.fillStyle = '#050505'
			pen.beginPath()
			pen.moveTo(18, 14)
			pen.lineTo(78, 14)
			pen.lineTo(78, 46)
			pen.lineTo(66, 58)
			pen.lineTo(30, 58)
			pen.lineTo(18, 46)
			pen.closePath()
			pen.fill()
			pen.fillStyle = '#4a4c50'
			pen.fillRect(28, 30, 6, 14)
			pen.fillRect(62, 30, 6, 14)
			pen.fillRect(45, 22, 6, 14)
		}),
	)
	const meter = once(ctx, 'pdu-meter', () =>
		ctx.atlas.draw(150, 70, (pen, w, h) => {
			ground(pen, w, h, '#0a0f12')
			pen.fillStyle = '#d6e7d0'
			pen.font = `bold 38px ${FONT}`
			pen.textAlign = 'center'
			pen.textBaseline = 'middle'
			pen.fillText('06.2 A', w / 2, h / 2 + 3)
		}),
	)
	const amps = legend(ctx.atlas, '16 A', 26, '#d9d9d4', '#1c1d20')
	const ys: number[][] = [[], []]
	;[1, -1].forEach((side, k) => {
		const X = side * 0.254
		b.in(facing('nz', X, 0, -0.43), () => {
			b.bevel(-0.027, 0.027, 0.23, 1.8, -0.052, 0, 0.003, paint.coat, undefined, 0)
			for (let i = 0; i < 24; i++) {
				const y = 0.37 + i * 0.052 + Math.floor(i / 8) * 0.06
				ys[k].push(y)
				b.bevel(-0.0165, 0.0165, y - 0.0125, y + 0.0125, 0, 0.0018, 0.0005, paint.plastic, outlet)
				if (i % 8 === 7 && i < 23) {
					b.rbox(0, y + 0.062, 0.003, 0.013, 0.021, 0.008, 0.002, paint.grey)
					b.label(0, y + 0.036, 0.0003, 0.0065 * amps.aspect, 0.0065, paint.white, amps.rect)
				}
			}
			b.bevel(-0.02, 0.02, 0.262, 0.31, 0, 0.002, 0.0008, paint.plastic)
			b.label(0, 0.292, 0.0022, 0.03, 0.014, paint.white, meter)
			for (const x of [-0.008, 0.008]) b.cyl(x, 0.272, 0.0028, 0.0028, 0.0016, 'z', paint.grey, 12)
			for (const y of [0.245, 1.786]) b.screw(0, y, 0, 0.0035, paint.steel, once(ctx, 'screw', () => ctx.atlas.white))
			ctx.lights.add(b.m, 0.017, 0.272, 0.0003, 0.0022, 0.0022, 'pz', 0x35e05a, LED.steady)
		})
		// Mounting brackets to the rear rail, and the feed from the UPS.
		for (const y of [0.3, 1.74]) b.span(Math.min(X, side * 0.2485), Math.max(X, side * 0.2485) + 0.002, y, y + 0.03, -0.378, -0.28, paint.darkSteel)
		const [fx, fy, fz] = ctx.feeds[k]
		b.cyl(X, 0.222, -0.404, 0.009, 0.018, 'y', paint.plastic, 12)
		b.rbox(fx, fy, fz - 0.02, 0.034, 0.025, 0.04, 0.003, paint.plastic)
		b.tube(
			[
				[X, 0.215, -0.404],
				[X, 0.17, -0.402],
				[X * 0.86, 0.128, -0.385],
				[(X + fx) / 2, 0.112 + k * 0.012, -0.33],
				[fx + side * 0.03, fy - 0.004, fz - 0.12],
				[fx, fy, fz - 0.07],
				[fx, fy, fz - 0.038],
			],
			0.0052,
			cord,
			8,
			36,
		)
	})

	// One cord from every inlet to the nearest free outlet, alternating between the two strips.
	const taken = [new Set<number>(), new Set<number>()]
	ctx.inlets.forEach(([xi, yi, zi], i) => {
		const k = i % 2
		const side = k ? -1 : 1
		const X = side * 0.254
		let best = -1
		for (let j = 0; j < 24; j++) {
			if (!taken[k].has(j) && (best < 0 || Math.abs(ys[k][j] - yi) < Math.abs(ys[k][best] - yi))) best = j
		}
		if (best < 0) return
		taken[k].add(best)
		const yo = ys[k][best]
		const ax = X - side * 0.054
		b.in(facing('nz', xi, yi, zi), () => b.bevel(-0.0145, 0.0145, -0.01, 0.01, 0, 0.036, 0.004, paint.plastic))
		b.in(facing('nz', X, yo, -0.432), () => b.bevel(-0.0135, 0.0135, -0.01, 0.01, 0, 0.032, 0.004, paint.plastic))
		const zm = Math.min(zi - 0.1, -0.3)
		b.tube(
			[
				[xi, yi, zi - 0.034],
				[xi, yi - 0.003, zi - 0.065],
				[xi + (ax - xi) * 0.3, yi + (yo - yi) * 0.25 - 0.03, (zi - 0.065 + zm) / 2 - 0.02],
				[xi + (ax - xi) * 0.8, yi + (yo - yi) * 0.75 - 0.025, zm - 0.05],
				[ax, yo + 0.002, -0.44],
				[ax + side * 0.004, yo, -0.482],
				[X - side * 0.026, yo, -0.503],
				[X - side * 0.003, yo, -0.492],
				[X, yo, -0.462],
			],
			0.0034,
			cord,
			5,
			22,
		)
	})

	// Network: one cable from the back of the patch panel down the rear corner to every machine.
	const yp = uy(uPanel) + 0.022
	const nics = [...ctx.nics].sort((p, q) => q[1] - p[1])
	let lowest = yp
	nics.forEach(([nx, ny, nz], j) => {
		const a = j * 2.4
		const ox = Math.cos(a) * 0.0075 * ((j % 3) + 1) * 0.5
		const oz = Math.sin(a) * 0.0075 * ((j % 3) + 1) * 0.5
		const x0 = -0.16 + j * 0.036
		const tx = -0.192 + ox
		const tz = -0.305 + oz
		const points: V3[] = [
			[x0, yp, ZF - 0.012],
			[x0 * 0.7 - 0.03, yp + 0.002, 0.3],
			[-0.15 + ox, yp - 0.004, -0.08],
			[tx, yp - 0.05, -0.26 + oz],
			[tx, yp - 0.16, tz],
		]
		for (let y = yp - 0.4; y > ny + 0.14; y -= 0.25) points.push([tx, y, tz])
		points.push([tx, ny + 0.075, tz], [tx + 0.02, ny + 0.02, tz + 0.012], [nx - 0.012, ny + 0.002, Math.max(nz - 0.07, tz + 0.03)], [nx, ny, nz - 0.03], [nx, ny, nz - 0.012])
		b.tube(points, 0.0027, cat[j % cat.length], 5, Math.round(22 + (yp - ny) * 22))
		b.span(nx - 0.0056, nx + 0.0056, ny - 0.0035, ny + 0.0035, nz - 0.014, nz + 0.001, style(0xc8d0d4, 0.3))
		b.span(x0 - 0.0056, x0 + 0.0056, yp - 0.0035, yp + 0.0035, ZF - 0.014, ZF, style(0xc8d0d4, 0.3))
		lowest = Math.min(lowest, ny)
	})
	for (let y = yp - 0.22; y > lowest + 0.3; y -= 0.24) b.cyl(-0.192, y, -0.305, 0.0135, 0.014, 'y', paint.rubber, 14)

	// The mains lead: out of the UPS, over the base, along the ground and away.
	const [mx, my, mz] = ctx.feeds[2]
	b.rbox(mx, my, mz - 0.02, 0.034, 0.025, 0.04, 0.003, paint.plastic)
	b.tube(
		[
			[mx, my, mz - 0.038],
			[mx, my - 0.004, mz - 0.1],
			[mx + 0.01, 0.112, -0.42],
			[mx + 0.01, 0.104, -0.5],
			[mx, 0.05, -0.565],
			[mx - 0.03, 0.009, -0.64],
			[mx - 0.1, 0.006, -0.76],
			[mx - 0.09, 0.006, -0.88],
			[mx - 0.03, 0.004, -0.95],
			[mx - 0.01, -0.008, -0.99],
		],
		0.0058,
		cord,
		8,
		60,
	)
}
