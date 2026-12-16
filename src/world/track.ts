import * as THREE from 'three'
// Centre line and widths of Spa-Francorchamps, from the TUMFTM racetrack-database (see README).
import csv from '../data/spa.csv?raw'
import { SAND, SAND_REPEAT, sandGrain } from './land'

export interface TrackPoint {
	x: number
	z: number
	/** Unit direction of travel. */
	tx: number
	tz: number
	/** Track width to the left and right of the centre line, in metres. */
	left: number
	right: number
}

/** Where the start line sits in the world. The hub the player walks around is at the origin. */
const START = { x: 40, z: -140 }
const ROAD_Y = 0.05
const VERGE = 1.6

function load(): TrackPoint[] {
	const rows = csv
		.split('\n')
		.filter((line) => line && !line.startsWith('#'))
		.map((line) => line.split(',').map(Number))
	// Data is x east, y north. World Z runs south, so the map keeps its handedness.
	const raw = rows.map(([x, y, right, left]) => ({ x, z: -y, left, right }))
	const origin = raw[0]
	const fx = raw[5].x - origin.x
	const fz = raw[5].z - origin.z
	const length = Math.hypot(fx, fz)
	const ux = fx / length
	const uz = fz / length
	// Turn the circuit so the start straight runs towards -X and the open side of it faces +Z.
	const points = raw.map((p) => {
		const dx = p.x - origin.x
		const dz = p.z - origin.z
		return { x: START.x - (ux * dx + uz * dz), z: START.z + (uz * dx - ux * dz), tx: 0, tz: 0, left: p.left, right: p.right }
	})
	points.forEach((p, i) => {
		const before = points[(i - 1 + points.length) % points.length]
		const after = points[(i + 1) % points.length]
		const span = Math.hypot(after.x - before.x, after.z - before.z)
		p.tx = (after.x - before.x) / span
		p.tz = (after.z - before.z) / span
	})
	return points
}

function asphalt(): THREE.Texture {
	const canvas = document.createElement('canvas')
	canvas.width = canvas.height = 512
	const pen = canvas.getContext('2d')!
	pen.fillStyle = '#4b4a4c'
	pen.fillRect(0, 0, 512, 512)
	for (let i = 0; i < 9000; i++) {
		const shade = 60 + Math.random() * 40
		pen.fillStyle = `rgba(${shade},${shade},${shade + 2},0.35)`
		pen.fillRect(Math.random() * 512, Math.random() * 512, 1 + Math.random() * 2, 1 + Math.random() * 2)
	}
	// Rubber laid down along the racing line, and the white lines at each edge.
	const rubber = pen.createLinearGradient(0, 0, 512, 0)
	rubber.addColorStop(0.2, 'rgba(20,20,22,0)')
	rubber.addColorStop(0.5, 'rgba(20,20,22,0.28)')
	rubber.addColorStop(0.8, 'rgba(20,20,22,0)')
	pen.fillStyle = rubber
	pen.fillRect(0, 0, 512, 512)
	pen.fillStyle = '#d9d6cf'
	pen.fillRect(8, 0, 7, 512)
	pen.fillRect(497, 0, 7, 512)
	const texture = new THREE.CanvasTexture(canvas)
	texture.colorSpace = THREE.SRGBColorSpace
	texture.wrapT = THREE.RepeatWrapping
	texture.anisotropy = 8
	return texture
}

type Edge = (p: TrackPoint) => { offset: number; y: number }

/** A strip along the circuit between two edges. Each edge is a distance to the left of the centre line, and a height. */
function ribbon(points: TrackPoint[], leftEdge: Edge, rightEdge: Edge): THREE.BufferGeometry {
	const positions: number[] = []
	const uvs: number[] = []
	const indices: number[] = []
	let along = 0
	const count = points.length
	for (let i = 0; i <= count; i++) {
		const p = points[i % count]
		if (i > 0) along += Math.hypot(p.x - points[i - 1].x, p.z - points[i - 1].z)
		// Facing along the direction of travel, left is (tz, -tx).
		const lx = p.tz
		const lz = -p.tx
		const a = leftEdge(p)
		const b = rightEdge(p)
		positions.push(p.x + lx * a.offset, a.y, p.z + lz * a.offset, p.x + lx * b.offset, b.y, p.z + lz * b.offset)
		uvs.push(0, along / 12, 1, along / 12)
		if (i < count) indices.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
	}
	const geometry = new THREE.BufferGeometry()
	geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
	geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
	geometry.setIndex(indices)
	geometry.computeVertexNormals()
	return geometry
}

/** Spa-Francorchamps at full size, laid flat across the lake as a causeway. */
export function createTrack(scene: THREE.Scene) {
	const points = load()
	const count = points.length

	// A bank of sand slopes from each edge of the road down to the waterline: the same sand as the bars, wet at the water.
	const grain = sandGrain()
	const sand = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, map: grain, bumpMap: grain, bumpScale: 1.5 })
	const dry = new THREE.Color(SAND.dry)
	const wet = new THREE.Color(SAND.wet)
	const banks = [
		ribbon(points, (p) => ({ offset: p.left + VERGE, y: 0 }), (p) => ({ offset: p.left, y: ROAD_Y })),
		ribbon(points, (p) => ({ offset: -p.right, y: ROAD_Y }), (p) => ({ offset: -p.right - VERGE, y: 0 })),
	].map((geometry) => {
		const position = geometry.getAttribute('position')
		const uvs: number[] = []
		const colours: number[] = []
		for (let i = 0; i < position.count; i++) {
			uvs.push(position.getX(i) / SAND_REPEAT, position.getZ(i) / SAND_REPEAT)
			const colour = position.getY(i) > 0 ? dry : wet
			colours.push(colour.r, colour.g, colour.b)
		}
		geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
		geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3))
		return new THREE.Mesh(geometry, sand)
	})
	const road = new THREE.Mesh(
		ribbon(points, (p) => ({ offset: p.left, y: ROAD_Y }), (p) => ({ offset: -p.right, y: ROAD_Y })),
		new THREE.MeshStandardMaterial({ map: asphalt(), roughness: 0.82 }),
	)
	for (const mesh of [road, ...banks]) {
		mesh.receiveShadow = true
		mesh.raycast = () => {}
		scene.add(mesh)
	}

	// Chequered start line.
	const start = points[0]
	const chequer = document.createElement('canvas')
	chequer.width = 256
	chequer.height = 16
	const pen = chequer.getContext('2d')!
	for (let i = 0; i < 32; i++) {
		for (let j = 0; j < 2; j++) {
			pen.fillStyle = (i + j) % 2 ? '#e6e3dc' : '#1b1b1d'
			pen.fillRect(i * 8, j * 8, 8, 8)
		}
	}
	const texture = new THREE.CanvasTexture(chequer)
	texture.colorSpace = THREE.SRGBColorSpace
	texture.magFilter = THREE.NearestFilter
	const line = new THREE.Mesh(
		new THREE.PlaneGeometry(start.left + start.right, 0.8),
		// Drawn just in front of the road it is painted on, however far away it is seen from.
		new THREE.MeshStandardMaterial({ map: texture, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
	)
	// Lay it flat, then turn it across the track.
	line.rotation.set(-Math.PI / 2, Math.atan2(start.tx, start.tz), 0, 'YXZ')
	line.position.set(start.x + start.tz * (start.left - start.right) * 0.5, ROAD_Y + 0.004, start.z - start.tx * (start.left - start.right) * 0.5)
	line.receiveShadow = true
	line.raycast = () => {}
	scene.add(line)

	/** Nearest centre-line point. Pass the last result as `hint` to search only nearby. */
	function nearest(x: number, z: number, hint = -1): { index: number; side: number; distance: number } {
		let best = 0
		let closest = Infinity
		const from = hint < 0 ? 0 : hint - 40
		const to = hint < 0 ? count : hint + 40
		for (let i = from; i < to; i++) {
			const p = points[((i % count) + count) % count]
			const d = (p.x - x) ** 2 + (p.z - z) ** 2
			if (d < closest) {
				closest = d
				best = ((i % count) + count) % count
			}
		}
		const p = points[best]
		// Positive when the point is to the left of the direction of travel.
		const side = (x - p.x) * p.tz - (z - p.z) * p.tx
		return { index: best, side, distance: Math.sqrt(closest) }
	}

	/** A grid slot just behind the start line: position, and the heading that faces down the track. */
	const slot = points[count - 4]
	const grid = {
		x: slot.x + slot.tz * 2.6,
		z: slot.z - slot.tx * 2.6,
		heading: Math.atan2(slot.tx, slot.tz),
	}

	return { points, count, nearest, grid, y: ROAD_Y }
}

export type Track = ReturnType<typeof createTrack>
