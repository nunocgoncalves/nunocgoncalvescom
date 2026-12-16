// One wing: the riveted panel, the flap and aileron, the tip, the strut, and what hangs off them.
import * as THREE from 'three'
import { RoundedBoxGeometry } from '../kit'
import { D, materials, painted, part, scaleUV, tint, WING, wingAt, wingPoint } from './frame'
import { bead, cove, fixedRing, leafRing, noseCentre, plain } from './aero'
import { body } from './fuselage'
import { DEG, hinge, lerp, loft, mesh, naca, rod, streamline, tube, v3 } from './shape'

const FLAP = { from: 0.56, to: 2.545, s0: 0.735, lip: 0.8 }
const AILERON = { from: 2.555, to: 5.2 }
const aileronS0 = (x: number) => lerp(0.775, 0.72, (x - WING.kink) / (WING.tip - WING.kink))
/** Where the left wing's landing and taxi lights sit. */
const LIGHTS = { from: 2.62, to: 2.92 }
/** The fuel filler: distance from the centreline and chord fraction. */
export const FILLER = { x: 0.83, s: 0.25 }

export interface Wing {
	/** `rotation.x` deflects it; negative is trailing edge down. */
	aileron: THREE.Group
	/** `rotation.x` and `position` extend it. */
	flap: THREE.Group
}

/** A point of the tip fairing: the section shrinks towards the upper skin as it rounds over. */
function tipPoint(turn: number, s: number, upper: boolean): THREE.Vector3 {
	const x = WING.tip + 0.2 * Math.sin(turn)
	const w = wingAt(x)
	const lead = 0.2 * (1 - Math.cos(turn))
	const chord = w.chord * (1 - lead)
	const top = naca(s, true, 0.12, w.camber)
	const up = (upper ? top : top - (top - naca(s, false, 0.12, w.camber)) * Math.cos(turn)) * chord
	const along = lead * w.chord + s * chord
	return v3(x, w.y - along * Math.sin(w.incidence) + up * Math.cos(w.incidence), w.z - along * Math.cos(w.incidence) - up * Math.sin(w.incidence))
}

export function buildWing(airframe: THREE.Group, left: boolean): Wing {
	const m = materials()
	const side = new THREE.Group()
	side.scale.x = left ? 1 : -1
	airframe.add(side)
	const skin = (sections: THREE.Vector3[][], span: number) => mesh(side, scaleUV(loft(sections, { capStart: true, capEnd: true }), span, 1), m.skin)
	const spread = (from: number, to: number, count: number) => Array.from({ length: count + 1 }, (_, i) => lerp(from, to, i / count))

	// Inboard panel: the upper skin runs back over the flap's nose.
	skin(spread(0.42, WING.kink, 4).map((x) => fixedRing(wingPoint, x, cove(wingPoint, x, FLAP.s0), FLAP.lip, 0.006)), WING.kink - 0.42)

	// Outboard panel, cut back for the aileron. The left one has the landing light bay in its leading edge.
	const outer = (x: number) => fixedRing(wingPoint, x, cove(wingPoint, x, aileronS0(x)))
	if (left) {
		skin([WING.kink, LIGHTS.from].map(outer), 0.07)
		const bay = (x: number) => {
			const cut = cove(wingPoint, x, aileronS0(x))
			const ring: THREE.Vector3[] = []
			for (let k = 12; k >= 0; k--) ring.push(wingPoint(x, lerp(0.05, cut, (k / 12) ** 1.4), false))
			const low = wingPoint(x, 0.085, false)
			const high = wingPoint(x, 0.085, true)
			ring.push(low.clone().lerp(high, 0.12), low.clone().lerp(high, 0.88))
			for (let k = 0; k <= 12; k++) ring.push(wingPoint(x, lerp(0.035, cut, (k / 12) ** 1.4), true))
			return ring
		}
		skin([LIGHTS.from, LIGHTS.to].map(bay), 0.3)
		skin(spread(LIGHTS.to, WING.tip, 4).map(outer), WING.tip - LIGHTS.to)
		// Two lamps behind a clear cover that follows the leading edge.
		const cover = (x: number) => {
			const strip: THREE.Vector3[] = []
			for (let k = 6; k >= 1; k--) strip.push(wingPoint(x, (0.05 * k) / 6, false))
			for (let k = 0; k <= 6; k++) strip.push(wingPoint(x, (0.035 * k) / 6, true))
			return strip
		}
		mesh(side, loft([LIGHTS.from, LIGHTS.to].map(cover), { closed: false, flip: true }), m.glass)
		for (const x of [LIGHTS.from + 0.075, LIGHTS.to - 0.075]) {
			const centre = wingPoint(x, 0.085, false).lerp(wingPoint(x, 0.085, true), 0.5)
			const lens = new THREE.SphereGeometry(0.11, 24, 8, 0, Math.PI * 2, 0, 0.5)
			lens.rotateX(Math.PI / 2)
			mesh(side, lens, m.landing, centre.clone().add(v3(0, 0, -0.09)))
			const rim = new THREE.TorusGeometry(0.054, 0.005, 8, 28)
			part(side, rim, 'chrome', centre.clone().add(v3(0, 0, 0.008)))
		}
	} else {
		skin(spread(WING.kink, WING.tip, 5).map(outer), WING.tip - WING.kink)
	}

	// The trailing edge outboard of the aileron, and the tip fairing.
	skin([AILERON.to + 0.004, WING.tip].map((x) => leafRing(wingPoint, x, aileronS0(x) - 0.012)), 0.07)
	const tip = [0, 15, 30, 45, 60, 72, 82].map((degrees) => {
		const ring: THREE.Vector3[] = []
		for (let k = 16; k >= 1; k--) ring.push(tipPoint(degrees * DEG, (k / 16) ** 1.8, false))
		for (let k = 0; k < 16; k++) ring.push(tipPoint(degrees * DEG, (k / 16) ** 1.8, true))
		return ring
	})
	painted(side, loft(tip, { capEnd: true }))

	// Navigation light and strobe on the tip, behind the leading edge.
	const lamp = tipPoint(80 * DEG, 0.16, true).add(v3(0.004, -0.012, 0))
	const lens = new THREE.SphereGeometry(0.021, 16, 12)
	lens.scale(1, 0.85, 1.7)
	mesh(side, tint(lens, left ? 'navRed' : 'navGreen'), m.nav, lamp)
	const flash = new THREE.CapsuleGeometry(0.011, 0.03, 6, 14)
	flash.rotateX(Math.PI / 2)
	mesh(side, flash, m.strobe, lamp.clone().add(v3(0.006, 0.002, -0.07)))
	const base = new THREE.CapsuleGeometry(0.014, 0.1, 4, 12)
	base.rotateX(Math.PI / 2)
	base.scale(0.6, 1, 1)
	part(side, base, 'alu', lamp.clone().add(v3(-0.008, 0, -0.03)))

	// Flap: its nose tucks under the wing's upper skin, and it slides back as it comes down.
	const flapXs = spread(FLAP.from, FLAP.to, 3)
	const flapHinge = hinge(side, noseCentre(wingPoint, FLAP.from, FLAP.s0, 0.014), noseCentre(wingPoint, FLAP.to, FLAP.s0, 0.014))
	mesh(flapHinge.leaf, flapHinge.into(bead(loft(flapXs.map((x) => leafRing(wingPoint, x, FLAP.s0, 0.014)), { capStart: true, capEnd: true }), FLAP.to - FLAP.from)), m.beaded)
	// The tracks it runs on, under the wing.
	for (const x of [0.95, 2.15]) {
		const from = wingPoint(x, 0.62, false, 0.004)
		const to = wingPoint(x, 0.9, false, 0.05)
		painted(side, streamline(from, to, 0.05, 0.012, v3(0, 1, 0), 1, 10))
	}

	// Aileron, with two static wicks on its trailing edge.
	const aileronXs = spread(AILERON.from, AILERON.to, 4)
	const aileronHinge = hinge(side, noseCentre(wingPoint, AILERON.from, aileronS0(AILERON.from)), noseCentre(wingPoint, AILERON.to, aileronS0(AILERON.to)))
	const aileron = aileronHinge.leaf
	mesh(aileron, aileronHinge.into(bead(loft(aileronXs.map((x) => leafRing(wingPoint, x, aileronS0(x))), { capStart: true, capEnd: true }), AILERON.to - AILERON.from)), m.beaded)
	for (const x of [3.9, 4.9]) {
		const from = wingPoint(x, 0.985, true, 0.001)
		mesh(aileron, aileronHinge.into(plain(rod(from, from.clone().add(v3(0, -0.012, -0.11)), 0.0022, 6), 'black')), m.beaded)
		mesh(aileron, aileronHinge.into(plain(rod(from.clone().add(v3(0, 0.001, 0.02)), from.clone().add(v3(0, -0.002, -0.015)), 0.004, 6), 'alu')), m.beaded)
	}

	// Strut, from the fuselage's lower corner to the front spar, with a cuff at each end.
	const [footZ, footY] = D(0.72, 0.68)
	const foot = v3(body.side(footZ, footY) - 0.02, footY, footZ)
	const head = wingPoint(2.45, 0.22, false, -0.02)
	painted(side, streamline(foot, head, 0.105, 0.04, v3(0, 0, 1), 1, 22))
	const along = head.clone().sub(foot).normalize()
	for (const [centre, size] of [[foot.clone().addScaledVector(along, 0.09), v3(0.04, 0.05, 0.13)], [head.clone().addScaledVector(along, -0.05), v3(0.1, 0.03, 0.1)]]) {
		const cuff = new THREE.SphereGeometry(1, 20, 12)
		cuff.scale(size.x, size.y, size.z)
		painted(side, cuff, centre)
	}

	// Tie-down ring under the strut attachment.
	const ring = new THREE.TorusGeometry(0.016, 0.0035, 8, 20)
	ring.rotateY(Math.PI / 2)
	part(side, ring, 'steel', wingPoint(2.56, 0.24, false, 0.014))

	// Fuel filler: a plate let into the upper skin and the cap on it.
	const filler = wingPoint(FILLER.x, FILLER.s, true)
	part(side, new THREE.CylinderGeometry(0.052, 0.054, 0.004, 32), 'alu', filler.clone().add(v3(0, 0.001, 0)), [-WING.incidence, 0, 0])
	const cap = [[0.038, 0], [0.038, 0.004], [0.037, 0.01], [0.034, 0.014], [0.028, 0.016], [0.001, 0.016]].map(([r, y]) => new THREE.Vector2(r, y))
	part(side, new THREE.LatheGeometry(cap, 32), 'red', filler.clone().add(v3(0, 0.003, 0)), [-WING.incidence, 0, 0])
	part(side, new RoundedBoxGeometry(0.052, 0.012, 0.012, 1, 0.004), 'red', filler.clone().add(v3(0, 0.023, 0)), [-WING.incidence, 0.5, 0])

	if (left) {
		// Pitot tube, the stall warning opening in the leading edge, and the fuel tank vent behind the strut.
		const root = wingPoint(2.15, 0.14, false)
		part(side, tube([root.clone().add(v3(0, 0.01, 0)), root.clone().add(v3(0, -0.06, 0)), root.clone().add(v3(0, -0.085, 0.02)), root.clone().add(v3(0, -0.09, 0.13))], 0.007, 10, 20), 'alu')
		painted(side, streamline(root.clone().add(v3(0, 0.005, -0.004)), root.clone().add(v3(0, -0.07, -0.004)), 0.045, 0.014, v3(0, 0, 1), 1, 12))
		const slot = new THREE.BoxGeometry(0.035, 0.012, 0.004)
		part(side, slot, 'matte', wingPoint(1.5, 0.012, false, 0.0005), [0.9, 0, 0])
		const vent = wingPoint(0.75, 0.3, false)
		part(side, tube([vent.clone().add(v3(0, 0.01, 0)), vent.clone().add(v3(0, -0.04, 0)), vent.clone().add(v3(0, -0.055, 0.015)), vent.clone().add(v3(0, -0.058, 0.05))], 0.004, 8, 14), 'alu')
	}

	return { aileron, flap: flapHinge.leaf }
}
