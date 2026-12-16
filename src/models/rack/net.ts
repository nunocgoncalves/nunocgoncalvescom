// The network gear at eye level: a 48-port patch panel, a 48-port switch patched to it port
// for port, and a horizontal cable manager below them.
import * as THREE from 'three'
import { type Ctx, type V3, LED, PZ, T, ZF, ground, paint, style, uy } from './batch'
import type { Common } from './enclosure'
import { ears, hostLabel, rackScrews } from './gear'
import { serverRear } from './rear'

const FONT = 'Arial, Helvetica, sans-serif'
const PITCH = 0.0138
const W = 0.2135
const MM = 2
/** Centre of port column c (0 to 23), the same on the switch and the patch panel. */
const portX = (c: number): number => -0.196 + c * PITCH + Math.floor(c / 6) * 0.0045 + PITCH / 2
const ROW = [0.0145, 0.029]

/** An 8P8C jack opening centred on (cx, cy) in pixels, latch notch up or down. */
function jack(pen: CanvasRenderingContext2D, cx: number, cy: number, up: boolean): void {
	const d = up ? -1 : 1
	pen.fillStyle = '#050506'
	pen.fillRect(cx - 5.85 * MM, cy - 4 * MM, 11.7 * MM, 8 * MM)
	pen.fillRect(cx - 3 * MM, cy + d * 4 * MM - (up ? 2.2 * MM : 0), 6 * MM, 2.2 * MM)
	pen.fillRect(cx - 1.7 * MM, cy + d * 6.2 * MM - (up ? 1.1 * MM : 0), 3.4 * MM, 1.1 * MM)
	pen.fillStyle = '#b8933c'
	for (let k = 0; k < 8; k++) pen.fillRect(cx - 4.1 * MM + k * 1.02 * MM, up ? cy + 1.6 * MM : cy - 3.9 * MM, 0.5 * MM, 2.3 * MM)
}

const px = (x: number): number => (x + W) * 1000 * MM
const cables = [0x1f55ad, 0x1f55ad, 0x1f55ad, 0xc9a214, 0x1f55ad, 0x8f9498, 0x1f55ad, 0x1f55ad, 0xb5342a, 0x1f55ad, 0x2f8f4a, 0x1f55ad].map((hex) => style(hex, 0.55))
const clear = style(0xd9dfe2, 0.22)

/** An RJ45 plug pushed into a jack whose face is at z, with its boot. */
function plug(ctx: Ctx, x: number, y: number, z: number, s = cables[0]): void {
	const b = ctx.main
	b.span(x - 0.0057, x + 0.0057, y - 0.0039, y + 0.0039, z - 0.001, z + 0.0075, clear)
	b.cyl(x, y, z + 0.0155, 0.0049, 0.016, 'z', s, 8, 0.62, true)
}

export function network(ctx: Ctx, pr: Common, uPanel: number, uSwitch: number, uManager: number): void {
	const b = ctx.main
	const m = new THREE.Matrix4()
	const H = 0.0435
	const hp = Math.round(H * 1000 * MM)
	const wp = Math.round(W * 2000 * MM)
	const yc = (mm: number): number => hp - mm * MM

	// Which switch ports carry a patch cable up to the panel, and which run down into the manager.
	const patched = (c: number, r: number): boolean => c < 22 && (c * 7 + r * 3) % 11 !== 0 && !(c > 15 && c < 19 && r === 1)
	const long = (c: number): boolean => c >= 22

	// Patch panel.
	const py = uy(uPanel) + 0.0005
	const panel = ctx.atlas.draw(wp, hp, (pen, w, h) => {
		ground(pen, w, h, '#18191b')
		pen.textAlign = 'center'
		pen.textBaseline = 'middle'
		for (let g = 0; g < 4; g++) {
			const x0 = px(portX(g * 6) - PITCH / 2)
			const gw = PITCH * 6 * 1000 * MM
			// Moulded jack block and the write-on label strips above and below it.
			pen.fillStyle = '#0c0c0d'
			pen.fillRect(x0 - 1, yc(36.6), gw + 2, 29.7 * MM)
			pen.fillStyle = '#ecebe4'
			pen.fillRect(x0, yc(41.6), gw, 4.4 * MM)
			pen.fillRect(x0, yc(6.3), gw, 4.4 * MM)
			pen.fillStyle = '#18191b'
			pen.font = `bold 8px ${FONT}`
			for (let k = 0; k < 6; k++) {
				const c = g * 6 + k
				const x = px(portX(c))
				pen.fillText(String(c + 1), x, yc(39.3))
				pen.fillText(String(c + 25), x, yc(4))
			}
			for (let k = 0; k < 6; k++) {
				const x = px(portX(g * 6 + k))
				pen.strokeStyle = '#2c2d30'
				pen.lineWidth = 1
				pen.strokeRect(x - 6.6 * MM, yc(35.6), 13.2 * MM, 13.4 * MM)
				pen.strokeRect(x - 6.6 * MM, yc(21.4), 13.2 * MM, 13.4 * MM)
				jack(pen, x, yc(ROW[1] * 1000), true)
				jack(pen, x, yc(ROW[0] * 1000), false)
			}
		}
	})
	b.span(-W, W, py, py + H, ZF - 0.03, ZF + 0.0025, paint.coat, 0, { pz: panel })
	ears(b, pr, uPanel, 1)
	// Cable tie bar behind the panel.
	b.span(-W, W, py + 0.004, py + 0.008, ZF - 0.11, ZF - 0.1, paint.coat)
	for (const sx of [-1, 1]) b.span(sx * W - 0.0015, sx * W + 0.0015, py + 0.004, py + 0.03, ZF - 0.11, ZF - 0.03, paint.coat)

	// Switch.
	const sy = uy(uSwitch) + 0.0005
	const face = ctx.atlas.draw(wp, hp, (pen, w, h) => {
		ground(pen, w, h, '#202226')
		pen.textAlign = 'center'
		pen.textBaseline = 'middle'
		pen.fillStyle = '#c6c8c4'
		pen.font = `bold 7px ${FONT}`
		for (let c = 0; c < 24; c++) {
			pen.fillText(String(c * 2 + 1), px(portX(c)), yc(40))
			pen.fillText(String(c * 2 + 2), px(portX(c)), yc(3.6))
		}
		for (let g = 0; g < 4; g++) {
			const x0 = px(portX(g * 6) - PITCH / 2)
			const gw = PITCH * 6 * 1000 * MM
			pen.fillStyle = '#a9adb1'
			pen.fillRect(x0, yc(36.9), gw, 30.2 * MM)
			pen.strokeStyle = '#5c6064'
			pen.lineWidth = 1
			pen.strokeRect(x0 + 0.5, yc(36.9) + 0.5, gw - 1, 30.2 * MM - 1)
			pen.beginPath()
			pen.moveTo(x0, yc(21.8))
			pen.lineTo(x0 + gw, yc(21.8))
			for (let k = 1; k < 6; k++) {
				pen.moveTo(x0 + k * PITCH * 1000 * MM, yc(36.9))
				pen.lineTo(x0 + k * PITCH * 1000 * MM, yc(6.7))
			}
			pen.stroke()
			for (let k = 0; k < 6; k++) {
				const x = px(portX(g * 6 + k))
				jack(pen, x, yc(ROW[1] * 1000), true)
				jack(pen, x, yc(ROW[0] * 1000), false)
			}
		}
		// Four fibre uplink cages and their numbers.
		for (let k = 0; k < 4; k++) {
			const x = px(0.165 + (k % 2) * 0.0152)
			const y = yc(k < 2 ? 31 : 17)
			pen.fillStyle = '#b4b8bb'
			pen.fillRect(x - 7 * MM, y - 5.2 * MM, 14 * MM, 10.4 * MM)
			pen.fillStyle = '#060607'
			pen.fillRect(x - 6.3 * MM, y - 4.4 * MM, 12.6 * MM, 8.8 * MM)
			pen.fillStyle = '#c6c8c4'
			pen.fillText(String(49 + k), x, k < 2 ? yc(39.6) : yc(8.6))
		}
		// Console port, and legends for the status lights at the left end.
		const cx = px(0.2015)
		pen.fillStyle = '#a9adb1'
		pen.fillRect(cx - 7 * MM, yc(27.5), 14 * MM, 14 * MM)
		jack(pen, cx, yc(20), false)
		pen.fillStyle = '#6fb6e8'
		pen.fillText('CONSOLE', cx, yc(32))
		pen.fillStyle = '#c6c8c4'
		pen.textAlign = 'left'
		pen.font = `bold 6px ${FONT}`
		pen.fillText('PWR', px(-0.2085), yc(30))
		pen.fillText('SYS', px(-0.2085), yc(22))
		pen.fillText('FAN', px(-0.2085), yc(14))
	})
	b.span(-W, W, sy, sy + H, ZF - 0.3, ZF, paint.coat, PZ)
	b.quad([-W, sy, ZF], [W, sy, ZF], [W, sy + H, ZF], [-W, sy + H, ZF], paint.coat, face)
	ears(b, pr, uSwitch, 1)
	serverRear(ctx, T(0, sy, ZF - 0.3), 1, false)
	hostLabel(ctx, b, 'sw-core', 0.229, sy + 0.0216, ZF + 0.0027)
	ctx.lights.add(m, -0.2108, sy + 0.03, ZF, 0.0022, 0.0016, 'pz', 0x35e05a, LED.steady)
	ctx.lights.add(m, -0.2108, sy + 0.022, ZF, 0.0022, 0.0016, 'pz', 0x35e05a, LED.beat, 0.2)
	ctx.lights.add(m, -0.2108, sy + 0.014, ZF, 0.0022, 0.0016, 'pz', 0x35e05a, LED.steady)
	for (let k = 0; k < 4; k++) {
		const x = 0.165 + (k % 2) * 0.0152
		ctx.lights.add(m, x, sy + (k < 2 ? 0.0372 : 0.0108), ZF, 0.0026, 0.0012, 'pz', 0x35e05a, k === 0 ? LED.link : LED.off, 0.9)
	}
	// A fibre transceiver in the first cage with its two-fibre lead dropping into the manager.
	b.span(0.1588, 0.1712, sy + 0.027, sy + 0.035, ZF, ZF + 0.012, paint.steel)
	b.span(0.1594, 0.1706, sy + 0.0262, sy + 0.0274, ZF + 0.004, ZF + 0.016, style(0x2a6fd0, 0.5))

	const my = uy(uManager) + 0.0005
	for (let c = 0; c < 24; c++) {
		for (let r = 0; r < 2; r++) {
			const x = portX(c)
			const ys = sy + ROW[r]
			const yl = r ? sy + 0.0358 : sy + 0.0079
			const linked = patched(c, r) || long(c)
			const rate = 0.2 + ((c * 13 + r * 7) % 10) / 11
			ctx.lights.add(m, x - 0.0048, yl, ZF, 0.0024, 0.0012, 'pz', (c + r) % 5 === 0 ? 0xffa020 : 0x35e05a, linked ? LED.link : LED.off, rate)
			ctx.lights.add(m, x + 0.0048, yl, ZF, 0.0024, 0.0012, 'pz', 0x35e05a, linked ? LED.activity : LED.off, rate)
			if (patched(c, r)) {
				const s = cables[(c * 5 + r * 3) % cables.length]
				const yp = py + ROW[r]
				const out = (r ? 0.05 : 0.064) + ((c * 3) % 5) * 0.0012
				const j = (((c * 7 + r) % 5) - 2) * 0.0007
				plug(ctx, x, ys, ZF, s)
				plug(ctx, x, yp, ZF + 0.0025, s)
				const d = yp - ys
				b.tube(
					[
						[x, ys, ZF + 0.018],
						[x, ys + 0.0005, ZF + 0.032],
						[x + j, ys + d * 0.16, ZF + out * 0.88],
						[x + j * 1.5, ys + d * 0.5, ZF + out],
						[x + j, yp - d * 0.16, ZF + out * 0.88],
						[x, yp - 0.0005, ZF + 0.034],
						[x, yp, ZF + 0.02],
					],
					0.00275,
					s,
					5,
					14,
				)
			} else if (long(c)) {
				// Uplinks: down into the cable manager, along it through the rings, and away through its port.
				const k = (c - 22) * 2 + r
				const s = cables[[3, 5, 8, 10][k]]
				const lane = my + 0.014 + k * 0.0058
				const z = ZF + 0.02 + (k % 2) * 0.012 + (r ? 0.012 : 0)
				plug(ctx, x, ys, ZF, s)
				const points: V3[] = [
					[x, ys, ZF + 0.018],
					[x, ys - 0.001, ZF + 0.034],
					[x - 0.004, ys - 0.016, ZF + 0.043 + r * 0.01],
					[x - 0.02, lane + 0.012, z + 0.012],
					[x - 0.05, lane, z],
				]
				for (let xx = 0.05; xx > -0.15; xx -= 0.05) points.push([xx, lane + Math.sin(xx * 40 + k) * 0.0012, z])
				points.push([-0.165, lane, z - 0.003], [-0.183, my + 0.021 + (k - 1.5) * 0.003, ZF + 0.012], [-0.187, my + 0.021 + (k - 1.5) * 0.003, ZF - 0.012])
				b.tube(points, 0.00275, s, 5, 40)
			}
		}
	}
	// The fibre lead: a thin yellow pair into the manager port.
	b.tube(
		[
			[0.165, sy + 0.0268, ZF + 0.015],
			[0.165, sy + 0.022, ZF + 0.03],
			[0.15, my + 0.03, ZF + 0.035],
			[0.1, my + 0.034, ZF + 0.03],
			[0, my + 0.0345, ZF + 0.03],
			[-0.1, my + 0.034, ZF + 0.03],
			[-0.165, my + 0.031, ZF + 0.026],
			[-0.184, my + 0.027, ZF + 0.01],
			[-0.187, my + 0.027, ZF - 0.012],
		],
		0.0012,
		style(0xe0c020, 0.5),
		4,
		36,
	)

	// Cable manager: a plate with four D-rings and a brushed port at one end.
	b.bevel(-0.2413, 0.2413, my, my + H, ZF, ZF + 0.0022, 0.0007, paint.coat, undefined, 0)
	rackScrews(b, pr, uManager, 1, ZF + 0.0022)
	for (const x of [-0.115, -0.035, 0.045, 0.115]) {
		const y0 = my + 0.006
		const y1 = my + 0.0385
		const z0 = ZF + 0.001
		const z1 = ZF + 0.058
		const k = 0.007
		b.tube(
			[
				[x, y1, z0],
				[x, y1, z1 - k],
				[x, y1 - k * 0.3, z1 - k * 0.3],
				[x, y1 - k, z1],
				[x, (y0 + y1) / 2, z1],
				[x, y0 + k, z1],
				[x, y0 + k * 0.3, z1 - k * 0.3],
				[x, y0, z1 - k],
				[x, y0, z0],
			],
			0.0024,
			paint.darkSteel,
			6,
			22,
		)
		for (const y of [y0, y1]) b.cyl(x, y, z0 + 0.001, 0.0042, 0.002, 'z', paint.darkSteel, 10)
	}
	b.bevel(-0.205, -0.168, my + 0.008, my + 0.036, ZF + 0.0022, ZF + 0.0042, 0.001, paint.rubber)
	b.span(-0.201, -0.172, my + 0.012, my + 0.032, ZF + 0.0042, ZF + 0.0044, paint.void, 0)
}
