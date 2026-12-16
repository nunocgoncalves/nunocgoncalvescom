import * as THREE from 'three'
import type { Rack } from './api'
import { anchor, mergeStatic, screen, tag } from './kit'
import { Atlas, Batch, type Ctx, Fans, Lights, perfMaterial, surfaceMaterial } from './rack/batch'
import { consoleDrawer } from './rack/console'
import { commonPrints, enclosure } from './rack/enclosure'
import { bayServer, blank, ups } from './rack/gear'
import { gpuServer } from './rack/gpu'
import { network } from './rack/net'
import { power } from './rack/rear'

/**
 * A 42U, 600 mm wide, 1070 mm deep enclosure full of self-hosted equipment. From the bottom:
 * UPS, two 4U GPU servers (the upper one slid out with its lid off), two 24-bay storage servers,
 * two virtualisation hosts, the console drawer at U24, a firewall, a backup server, and the
 * cable manager, switch and patch panel at eye level.
 */
export function buildRack(): Rack {
	const group = new THREE.Group()
	const atlas = new Atlas()
	const ctx: Ctx = {
		atlas,
		main: new Batch(atlas),
		perf: new Batch(atlas),
		lights: new Lights(),
		fans: new Fans(),
		surface: surfaceMaterial(atlas),
		prints: new Map(),
		inlets: [],
		nics: [],
		feeds: [],
	}
	const pr = commonPrints(ctx)
	const b = ctx.main

	enclosure(ctx, pr)
	const battery = tag(ups(ctx, pr), 'battery')
	blank(b, pr, 3, 1)
	gpuServer(ctx, pr, 4, 'gpu-01')
	const cards = gpuServer(ctx, pr, 8, 'gpu-02', 0.62)
	bayServer(ctx, pr, 12, 4, 6, 0.66, 'nas-01')
	bayServer(ctx, pr, 16, 4, 6, 0.66, 'nas-02', [14, 15, 19, 22, 23])
	bayServer(ctx, pr, 20, 2, 3, 0.68, 'pve-01', [10, 11])
	bayServer(ctx, pr, 22, 2, 3, 0.68, 'pve-02', [7, 9, 10, 11])
	const display = screen(1280, 1024)
	const pen = display.canvas.getContext('2d')!
	pen.fillStyle = '#020304'
	pen.fillRect(0, 0, 1280, 1024)
	const desk = consoleDrawer(ctx, pr, 24, display)
	blank(b, pr, 25, 2)
	blank(b, pr, 27, 2)
	blank(b, pr, 29, 2)
	bayServer(ctx, pr, 31, 1, 1, 0.5, 'fw-01', [2, 3])
	bayServer(ctx, pr, 32, 2, 3, 0.68, 'bak-01', [11])
	blank(b, pr, 34, 2)
	network(ctx, pr, 38, 37, 36)
	blank(b, pr, 39, 2)
	blank(b, pr, 41, 2)
	power(ctx, 38)

	group.add(ctx.main.mesh(ctx.surface), ctx.perf.mesh(perfMaterial()), ctx.lights.build(), ctx.fans.build())
	group.add(battery, tag(desk.drawer, 'console'), ...cards)
	const consoleEye = anchor(group, desk.eye, desk.target)
	mergeStatic(group)
	group.userData.atlasUsed = atlas.used

	let load = 0.35
	let mains = true
	let speed = 0
	let angle = 0
	return {
		group,
		update(t, dt) {
			// Fans idle at about half a turn a second and reach two and a half at full load; they coast down without power.
			const target = mains ? 3 + 13 * load : 0
			speed += (target - speed) * Math.min(1, dt * (mains ? 1.6 : 0.5))
			angle += speed * dt
			ctx.fans.spin(angle)
			ctx.lights.update(t, mains, load, battery.visible)
		},
		setLoad(value) {
			load = Math.min(1, Math.max(0, value))
		},
		setPower(on) {
			mains = on
			desk.panel.emissiveIntensity = on ? 0.9 : 0
		},
		console: display,
		battery,
		consoleEye,
	}
}
