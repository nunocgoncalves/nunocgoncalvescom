// Rack-mount equipment seen from the front: mounting ears, blanking panels, the UPS and its
// battery module, and servers with hot-swap drive bays.
import * as THREE from 'three'
import { Batch, type Ctx, type Style, type V3, LED, NZ, PZ, T, ZF, facing, ground, legend, once, paint, style, uy } from './batch'
import { serverRear, upsRear } from './rear'
import type { Common } from './enclosure'

const FONT = 'Arial, Helvetica, sans-serif'

/** The screws that hold a unit n U tall, whose bottom is at U number u, to the front rails. */
export function rackScrews(b: Batch, pr: Common, u: number, n: number, z = ZF + 0.0025): void {
	const holes = n < 3 ? [uy(u) + 0.00635, uy(u + n - 1) + 0.0381] : [uy(u) + 0.00635, uy(u) + 0.0381, uy(u + n - 1) + 0.00635, uy(u + n - 1) + 0.0381]
	for (const sx of [-1, 1]) for (const y of holes) b.screw(sx * 0.23255, y, z, 0.0047, paint.steel, pr.screw)
}

/** The rack ears of a unit, with its mounting screws. */
export function ears(b: Batch, pr: Common, u: number, n: number, s: Style = paint.coat): void {
	const y0 = uy(u) + 0.0005
	const y1 = uy(u + n) - 0.0005
	for (const sx of [-1, 1]) b.span(Math.min(sx * 0.2165, sx * 0.2413), Math.max(sx * 0.2165, sx * 0.2413), y0, y1, ZF, ZF + 0.0025, s)
	rackScrews(b, pr, u, n)
}

/** A steel blanking panel. */
export function blank(b: Batch, pr: Common, u: number, n: number): void {
	const y0 = uy(u) + 0.0005
	const y1 = uy(u + n) - 0.0005
	b.bevel(-0.2413, 0.2413, y0, y1, ZF, ZF + 0.0022, 0.0007, paint.coat, undefined, 0)
	for (const sx of [-1, 1]) {
		for (const y of n === 1 ? [uy(u) + 0.022225] : [uy(u) + 0.022225, uy(u + n - 1) + 0.022225]) {
			b.screw(sx * 0.23255, y, ZF + 0.0022, 0.0047, paint.steel, pr.screw)
		}
	}
}

/** A bar handle standing `out` proud of z, running from y0 to y1 at x. */
export function handle(b: Batch, x: number, y0: number, y1: number, z: number, out: number, r: number, s: Style, radial = 8, tubular = 26): void {
	const k = Math.min(0.009, out * 0.5)
	const q = k * 0.29
	const points: V3[] = [
		[x, y0, z - 0.002],
		[x, y0, z + out - k],
		[x, y0 + q, z + out - q],
		[x, y0 + k, z + out],
		[x, (y0 + y1) / 2, z + out],
		[x, y1 - k, z + out],
		[x, y1 - q, z + out - q],
		[x, y1, z + out - k],
		[x, y1, z - 0.002],
	]
	b.tube(points, r, s, radial, tubular)
	if (radial >= 8) for (const y of [y0, y1]) b.cyl(x, y, z + 0.001, r * 1.5, 0.002, 'z', s, 10)
}

/** The 2U online UPS at the bottom of the rack. Returns its battery module, which the game can take. */
export function ups(ctx: Ctx, pr: Common): THREE.Group {
	const b = ctx.main
	const y0 = uy(1) + 0.0005
	const y1 = uy(3) - 0.0005
	const back = ZF - 0.6
	const bay = ZF - 0.42
	// Chassis, hollow where the battery slides in.
	b.span(-0.216, -0.004, y0, y1, back, ZF, paint.coat)
	b.span(-0.004, 0.216, y0, y1, back, bay, paint.coat)
	b.span(0.21, 0.216, y0, y1, bay, ZF, paint.coat)
	b.span(-0.004, 0.21, y1 - 0.004, y1, bay, ZF, paint.coat)
	b.span(-0.004, 0.21, y0, y0 + 0.004, bay, ZF, paint.coat)
	b.span(-0.004, 0.21, y0 + 0.004, y1 - 0.004, bay, bay + 0.001, paint.void)
	// Guide rails and the DC socket at the back of the bay.
	for (const x of [0.002, 0.204]) b.span(x - 0.002, x + 0.002, y0 + 0.004, y0 + 0.012, bay, ZF - 0.01, paint.zinc)
	ears(b, pr, 1, 2)

	// Moulded bezel with the display, over the electronics half.
	const face = ctx.atlas.draw(820, 312, (pen, w, h) => {
		ground(pen, w, h, '#17181a')
		pen.fillStyle = '#050506'
		for (let y = 34; y < h - 30; y += 15) {
			pen.beginPath()
			pen.roundRect(28, y, 400, 7, 3.5)
			pen.fill()
		}
		pen.fillStyle = '#202225'
		pen.beginPath()
		pen.roundRect(462, 24, 338, 264, 14)
		pen.fill()
		// The status display: light figures on a dark panel, lit whether or not mains is present.
		pen.fillStyle = '#05080c'
		pen.beginPath()
		pen.roundRect(482, 44, 222, 150, 5)
		pen.fill()
		pen.fillStyle = '#081a2c'
		pen.fillRect(488, 50, 210, 138)
		pen.fillStyle = '#cfe8ff'
		pen.textBaseline = 'middle'
		pen.font = `bold 17px ${FONT}`
		pen.textAlign = 'left'
		pen.fillText('OUT 230 V', 496, 64)
		pen.textAlign = 'right'
		pen.fillText('50 Hz', 690, 64)
		pen.textAlign = 'left'
		const bar = (y: number, name: string, value: string, fill: number): void => {
			pen.font = `bold 16px ${FONT}`
			pen.fillText(name, 496, y)
			pen.strokeStyle = '#cfe8ff'
			pen.lineWidth = 1.5
			pen.strokeRect(552, y - 8, 86, 15)
			pen.fillRect(555, y - 5, 80 * fill, 9)
			pen.textAlign = 'right'
			pen.fillText(value, 690, y)
			pen.textAlign = 'left'
		}
		bar(94, 'LOAD', '62%', 0.62)
		bar(122, 'BATT', '100%', 1)
		pen.font = `bold 18px ${FONT}`
		pen.fillText('RUNTIME', 496, 166)
		pen.textAlign = 'right'
		pen.fillText('23 min', 690, 166)
		// Legends for the indicator lights and the keys.
		pen.fillStyle = '#b9bbb8'
		pen.strokeStyle = '#b9bbb8'
		pen.textAlign = 'center'
		pen.font = `bold 15px ${FONT}`
		pen.fillText('~', 512, 262)
		pen.lineWidth = 1.6
		pen.strokeRect(556, 255, 20, 12)
		pen.fillRect(576, 258, 3, 6)
		pen.beginPath()
		pen.moveTo(620, 268)
		pen.lineTo(630, 251)
		pen.lineTo(640, 268)
		pen.closePath()
		pen.stroke()
		pen.font = `bold 11px ${FONT}`
		pen.fillText('!', 630, 263)
		pen.strokeRect(676, 255, 20, 12)
		pen.fillRect(696, 258, 3, 6)
		pen.beginPath()
		pen.moveTo(680, 257)
		pen.lineTo(692, 265)
		pen.moveTo(692, 257)
		pen.lineTo(680, 265)
		pen.stroke()
		pen.font = `bold 12px ${FONT}`
		pen.fillText('ESC', 756, 134)
		pen.fillText('OK', 756, 276)
	})
	const bx0 = -0.2413
	const bx1 = -0.012
	const zb = ZF + 0.032
	b.bevel(bx0, bx1, y0, y1, ZF + 0.0025, zb, 0.004, paint.plastic, face)
	const px = (x: number): number => bx0 + (x / 820) * (bx1 - bx0)
	const py = (y: number): number => y1 - (y / 312) * (y1 - y0)
	b.cyl(px(756), py(66), zb + 0.001, 0.0062, 0.002, 'z', paint.grey, 20)
	b.cyl(px(756), py(66), zb + 0.0021, 0.0035, 0.0004, 'z', paint.plastic, 16)
	for (const y of [110, 162, 206, 250]) b.rbox(px(756), py(y), zb + 0.0008, 0.011, 0.0075, 0.0022, 0.001, paint.grey)
	const m = new THREE.Matrix4()
	ctx.lights.add(m, px(512), py(226), zb, 0.004, 0.004, 'pz', 0x35e05a, LED.steady)
	ctx.lights.add(m, px(566), py(226), zb, 0.004, 0.004, 'pz', 0xffa020, LED.onBattery)
	ctx.lights.add(m, px(630), py(226), zb, 0.004, 0.004, 'pz', 0xff3020, LED.off)
	ctx.lights.add(m, px(686), py(226), zb, 0.004, 0.004, 'pz', 0xff3020, LED.replace)
	ctx.lights.add(m, px(756), py(66), zb + 0.0023, 0.0022, 0.0022, 'pz', 0x35e05a, LED.ups)

	// The battery module: a steel sleeve of cells with a moulded front, a carry handle and its DC plug.
	const label = ctx.atlas.draw(520, 330, (pen, w, h) => {
		ground(pen, w, h, '#e6e5df')
		pen.fillStyle = '#16171a'
		pen.fillRect(0, 0, w, 58)
		pen.fillStyle = '#f2f2ee'
		pen.textBaseline = 'middle'
		pen.textAlign = 'left'
		pen.font = `bold 34px ${FONT}`
		pen.fillText('BATTERY MODULE', 16, 31)
		pen.fillStyle = '#16171a'
		pen.font = `bold 40px ${FONT}`
		pen.fillText('96 V', 16, 96)
		pen.fillRect(112, 88, 34, 4)
		pen.fillRect(112, 98, 9, 4)
		pen.fillRect(124, 98, 9, 4)
		pen.fillRect(137, 98, 9, 4)
		pen.fillText('5 Ah', 166, 96)
		pen.font = `bold 20px ${FONT}`
		pen.fillText('8 x 12 V sealed lead-acid   480 Wh   18 kg', 16, 138)
		pen.font = `17px ${FONT}`
		const lines = [
			'Hot-swappable. Unplug the DC connector before removal.',
			'Do not open, crush or short the terminals.',
			'Replace only with a module of the same type.',
			'Lift with both hands. Recycle: contains lead (Pb).',
		]
		lines.forEach((text, i) => pen.fillText(text, 96, 180 + i * 26))
		// Warning triangle.
		pen.fillStyle = '#f2c200'
		pen.strokeStyle = '#16171a'
		pen.lineWidth = 5
		pen.lineJoin = 'round'
		pen.beginPath()
		pen.moveTo(48, 166)
		pen.lineTo(84, 228)
		pen.lineTo(12, 228)
		pen.closePath()
		pen.fill()
		pen.stroke()
		pen.fillStyle = '#16171a'
		pen.fillRect(45, 186, 6, 22)
		pen.fillRect(45, 213, 6, 6)
		// Recycling mark for lead.
		pen.lineWidth = 4
		pen.beginPath()
		pen.moveTo(48, 244)
		pen.lineTo(78, 290)
		pen.lineTo(18, 290)
		pen.closePath()
		pen.stroke()
		pen.font = `bold 16px ${FONT}`
		pen.textAlign = 'center'
		pen.fillText('Pb', 48, 276)
		pen.textAlign = 'left'
		pen.font = `bold 18px ${FONT}`
		pen.fillText('+', 440, 96)
		pen.fillText('RBM-96-5', 96, 296)
		pen.strokeRect(2.5, 2.5, w - 5, h - 5)
	})
	const tagPrint = ctx.atlas.draw(260, 64, (pen, w, h) => {
		ground(pen, w, h, '#f2c200')
		pen.fillStyle = '#16171a'
		pen.textBaseline = 'middle'
		pen.textAlign = 'center'
		pen.font = `bold 26px ${FONT}`
		pen.fillText('96 V DC - PULL', w / 2, h / 2 + 2)
		pen.lineWidth = 4
		pen.strokeStyle = '#16171a'
		pen.strokeRect(2, 2, w - 4, h - 4)
	})
	const bw = 0.198
	const bh = 0.0705
	const pulled = 0.21
	const cx = 0.103
	const by = y0 + 0.0065
	const front = ZF + pulled
	const origin = new THREE.Vector3(cx, by + bh / 2, front - 0.2)
	const k = new Batch(ctx.atlas, origin)
	const x0 = cx - bw / 2
	const x1 = cx + bw / 2
	k.span(x0, x1, by, by + bh, front - 0.4, front, paint.zinc, PZ)
	// Folded seams and vent slots along the sleeve.
	k.span(x0 - 0.0006, x1 + 0.0006, by + bh, by + bh + 0.0008, front - 0.4, front - 0.385, paint.zinc)
	k.span(x0 - 0.0006, x1 + 0.0006, by + bh, by + bh + 0.0008, front - 0.012, front, paint.zinc)
	k.in(facing('py', 0, by + bh + 0.0003, 0), () => {
		k.label(cx, -(front - 0.125), 0, 0.17, 0.108, paint.white, label)
		for (const sx of [-1, 1]) for (const z of [front - 0.03, front - 0.37]) k.screw(cx + sx * 0.088, -z, 0, 0.003, paint.steel, pr.screw)
	})
	k.bevel(x0 - 0.003, x1 + 0.003, by - 0.003, by + bh + 0.003, front, front + 0.014, 0.003, paint.plastic)
	const zf = front + 0.014
	// Recessed grip plate and the handle that swings out over it.
	k.bevel(cx - 0.062, cx + 0.062, by + 0.012, by + bh - 0.012, zf, zf + 0.0012, 0.0006, paint.grey)
	k.tube(
		[
			[cx - 0.05, by + bh / 2, zf],
			[cx - 0.05, by + bh / 2, zf + 0.024],
			[cx - 0.046, by + bh / 2, zf + 0.031],
			[cx - 0.038, by + bh / 2, zf + 0.034],
			[cx, by + bh / 2, zf + 0.034],
			[cx + 0.038, by + bh / 2, zf + 0.034],
			[cx + 0.046, by + bh / 2, zf + 0.031],
			[cx + 0.05, by + bh / 2, zf + 0.024],
			[cx + 0.05, by + bh / 2, zf],
		],
		0.0055,
		paint.darkSteel,
		10,
		30,
	)
	k.cyl(cx, by + bh / 2, zf + 0.034, 0.0075, 0.07, 'x', paint.rubber, 14)
	for (const sx of [-1, 1]) k.cyl(cx + sx * 0.05, by + bh / 2, zf + 0.0015, 0.009, 0.003, 'z', paint.darkSteel, 14)
	// Captive thumbscrews, the DC plug on its short lead, and the voltage tag.
	for (const sx of [-1, 1]) {
		k.cyl(cx + sx * 0.089, by + bh - 0.011, zf + 0.004, 0.0055, 0.008, 'z', paint.steel, 16)
		k.screw(cx + sx * 0.089, by + bh - 0.011, zf + 0.008, 0.0035, paint.steel, pr.screw)
	}
	k.label(cx - 0.064, by + 0.0085, zf + 0.0003, 0.046, 0.0105, paint.white, tagPrint)
	k.bevel(cx + 0.07, cx + 0.094, by + 0.006, by + 0.03, zf, zf + 0.016, 0.002, style(0x6c7076, 0.5))
	for (const sx of [-1, 1]) k.span(cx + 0.082 + sx * 0.005 - 0.003, cx + 0.082 + sx * 0.005 + 0.003, by + 0.011, by + 0.025, zf + 0.016, zf + 0.0162, paint.void)
	upsRear(ctx, T(0, y0, back), y1 - y0)
	const battery = new THREE.Group()
	battery.position.copy(origin)
	battery.add(k.mesh(ctx.surface))
	return battery
}

/** A hot-swap drive carrier whose lower-left corner is (x, y) on the plane z, with its two lights. `frame` is the frame the main batch is in. */
export function carrier(ctx: Ctx, frame: THREE.Matrix4, x: number, y: number, z: number, w: number, h: number, seed: number, loaded: boolean): void {
	const b = ctx.main
	const print = once(ctx, 'carrier', () =>
		ctx.atlas.draw(300, 76, (pen, pw, ph) => {
			ground(pen, pw, ph, '#2a2c30')
			pen.fillStyle = '#08080a'
			for (let row = 0; row < 5; row++) {
				for (let col = 0; col < 13; col++) {
					pen.beginPath()
					pen.arc(40 + col * 11.5 + (row % 2) * 5.75, 14 + row * 10, 3.9, 0, Math.PI * 2)
					pen.fill()
				}
			}
			pen.fillStyle = '#111214'
			pen.fillRect(8, 56, 28, 12)
		}),
	)
	b.bevel(x + 0.0006, x + w - 0.0006, y + 0.0006, y + h - 0.0006, z, z + 0.0052, 0.0009, paint.grey, print)
	const zf = z + 0.0052
	// Lever across the right-hand third and its release catch.
	b.bevel(x + w * 0.64, x + w - 0.014, y + h * 0.3, y + h * 0.78, zf, zf + 0.0026, 0.0009, paint.plastic)
	b.bevel(x + w - 0.0125, x + w - 0.004, y + h * 0.22, y + h * 0.86, zf, zf + 0.0032, 0.0009, paint.tab)
	const rate = 0.25 + ((seed * 37) % 11) / 14
	ctx.lights.add(frame, x + 0.0052, y + 0.0048, zf, 0.0028, 0.0018, 'pz', 0x3d8dff, loaded ? LED.steady : LED.off)
	ctx.lights.add(frame, x + 0.0098, y + 0.0048, zf, 0.0028, 0.0018, 'pz', 0x35e05a, loaded ? LED.activity : LED.off, rate)
}

/** A label-maker strip with the machine's name, facing +Z of the batch's frame. */
export function hostLabel(ctx: Ctx, b: Batch, name: string, x: number, y: number, z: number, h = 0.0052): void {
	const l = legend(ctx.atlas, name, 30, '#141414', '#f1f1ec')
	b.label(x, y, z, h * l.aspect, h, paint.white, l.rect)
}

/** A server n U tall with `rows` rows of four 3.5-inch hot-swap bays across its front. */
export function bayServer(ctx: Ctx, pr: Common, u: number, n: number, rows: number, depth: number, name: string, empty: number[] = []): void {
	const b = ctx.main
	const y0 = uy(u) + 0.0006
	const y1 = uy(u + n) - 0.0006
	b.span(-0.2135, 0.2135, y0, y1, ZF - depth, ZF, paint.zinc, PZ | NZ)
	b.quad([-0.2135, y0, ZF], [0.2135, y0, ZF], [0.2135, y1, ZF], [-0.2135, y1, ZF], paint.coatDark)
	ears(b, pr, u, n)
	const pitchY = 0.0263
	const start = y0 + (y1 - y0 - rows * pitchY) / 2
	const m = new THREE.Matrix4()
	for (let row = 0; row < rows; row++) {
		for (let col = 0; col < 4; col++) {
			const seed = u * 31 + row * 4 + col
			carrier(ctx, m, -0.2075 + col * 0.1038, start + row * pitchY, ZF + 0.0005, 0.1036, pitchY, seed, !empty.includes(row * 4 + col))
		}
	}
	// Left ear: power, activity and network lights. Right ear: the power button and the name.
	const mid = (y0 + y1) / 2
	const ze = ZF + 0.0025
	ctx.lights.add(m, -0.2215, mid + 0.006, ze, 0.0022, 0.0022, 'pz', 0x35e05a, LED.steady)
	ctx.lights.add(m, -0.2215, mid, ze, 0.0022, 0.0022, 'pz', 0xffa020, LED.activity, 0.5 + (u % 3) * 0.15)
	ctx.lights.add(m, -0.2215, mid - 0.006, ze, 0.0022, 0.0022, 'pz', 0x35e05a, LED.link, 0.6)
	if (n > 1) {
		b.cyl(0.2218, mid, ze + 0.0008, 0.0036, 0.0016, 'z', paint.grey, 14)
		ctx.lights.add(m, 0.2218, mid, ze + 0.0016, 0.0016, 0.0016, 'pz', 0x35e05a, LED.steady)
	}
	hostLabel(ctx, b, name, 0.229, y0 + 0.0216, ze + 0.0002)
	if (n >= 3) for (const sx of [-1, 1]) handle(b, sx * 0.2255, mid - 0.032, mid + 0.032, ze, 0.026, 0.004, paint.darkSteel)
	serverRear(ctx, T(0, y0, ZF - depth), n)
}
