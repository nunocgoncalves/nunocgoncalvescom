import * as THREE from 'three'

/** Low rises of sand that stand a little above the water. grass is how thickly it grows there, 0 to 1. */
export const MOUNDS = [
	{ x: 7, z: -6, r: 9, h: 0.22, grass: 0.1 }, // where you wake
	{ x: -49, z: -21, r: 24, h: 0.7, grass: 1 }, // the rack, in tall grass
	{ x: 17, z: -32, r: 13, h: 0.33, grass: 0.2 }, // the camera
	{ x: 42, z: 35, r: 17, h: 0.38, grass: 0.12 }, // the booth
	{ x: -22, z: 50, r: 11, h: 0.18, grass: 0.5 }, // clear of the plane's take-off run along x = 0
	{ x: 70, z: -12, r: 15, h: 0.3, grass: 0.6 },
]

function ripple(x: number, z: number): number {
	return Math.sin(x * 0.9 + z * 0.35) * Math.sin(z * 0.8 - x * 0.2) * 0.5 + Math.sin(x * 2.3 - z * 1.7) * 0.2
}

/** Height of the ground at a point. Zero or less is under the water. */
export function heightAt(x: number, z: number): number {
	let height = -0.05
	for (const mound of MOUNDS) {
		const d = Math.hypot(x - mound.x, z - mound.z) / mound.r
		if (d >= 1) continue
		const dome = Math.cos(d * Math.PI * 0.5) ** 1.5
		height = Math.max(height, mound.h * dome * (1 + ripple(x, z) * 0.18) - 0.05)
	}
	return height
}

function blade(): THREE.BufferGeometry {
	// A tapering strip, one unit tall, bent slightly; instances scale it.
	const geometry = new THREE.BufferGeometry()
	const w = 0.5
	geometry.setAttribute(
		'position',
		new THREE.Float32BufferAttribute([-w, 0, 0, w, 0, 0, -w * 0.7, 0.5, 0.06, w * 0.7, 0.5, 0.06, 0, 1, 0.2], 3),
	)
	geometry.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4])
	// Lit like the ground it grows from, whichever way a blade faces, and darker towards the root.
	geometry.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3))
	geometry.setAttribute('color', new THREE.Float32BufferAttribute([0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.8, 0.8, 0.8, 0.8, 0.8, 0.8, 1, 1, 1], 3))
	return geometry
}

/** Sand where it is dry, and where the water has just left it. */
export const SAND = { dry: 0xdcc79d, wet: 0xa08f70 }
/** One texture repeat of sand covers this many metres. */
export const SAND_REPEAT = 2.4

let grainTexture: THREE.CanvasTexture | undefined

/** Wind ripples in sand, for use as both a faint shade and a bump. */
export function sandGrain(): THREE.CanvasTexture {
	if (grainTexture) return grainTexture
	const ripples = document.createElement('canvas')
	ripples.width = ripples.height = 256
	const pen = ripples.getContext('2d')!
	const pixels = pen.createImageData(256, 256)
	for (let y = 0; y < 256; y++) {
		for (let x = 0; x < 256; x++) {
			const wave = Math.sin(((y + 7 * Math.sin((x / 256) * Math.PI * 4) + 3 * Math.sin((x / 256) * Math.PI * 10)) / 32) * Math.PI * 2)
			const shade = 214 + wave * 22 + (Math.random() - 0.5) * 22
			pixels.data.set([shade, shade, shade, 255], (y * 256 + x) * 4)
		}
	}
	pen.putImageData(pixels, 0, 0)
	const grain = new THREE.CanvasTexture(ripples)
	grain.wrapS = grain.wrapT = THREE.RepeatWrapping
	grain.anisotropy = 8
	grainTexture = grain
	return grain
}

/** Sand bars, the grass on them, and the reeds standing in the shallows. */
export function createLand(scene: THREE.Scene) {
	// Only what stands above the water is drawn.
	const grain = sandGrain()
	const sand = new THREE.MeshStandardMaterial({
		vertexColors: true,
		roughness: 1,
		map: grain,
		bumpMap: grain,
		bumpScale: 1.5,
		clippingPlanes: [new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)],
	})
	const dry = new THREE.Color(SAND.dry)
	const wet = new THREE.Color(SAND.wet)
	const green = new THREE.Color(0x8c9467)
	const colour = new THREE.Color()

	for (const mound of MOUNDS) {
		const rings = 28
		const spokes = 96
		const positions: number[] = []
		const uvs: number[] = []
		const colours: number[] = []
		const indices: number[] = []
		for (let ring = 0; ring <= rings; ring++) {
			for (let spoke = 0; spoke < spokes; spoke++) {
				const angle = (spoke / spokes) * Math.PI * 2
				const radius = (ring / rings) * mound.r * 1.02
				const x = mound.x + Math.cos(angle) * radius
				const z = mound.z + Math.sin(angle) * radius
				const y = heightAt(x, z)
				positions.push(x, y, z)
				uvs.push(x / SAND_REPEAT, z / SAND_REPEAT)
				colour.lerpColors(wet, dry, THREE.MathUtils.smoothstep(y, 0, 0.12))
				colour.lerp(green, mound.grass * 0.25 * THREE.MathUtils.smoothstep(y, 0.05, 0.3))
				colour.multiplyScalar(0.94 + ripple(x * 3, z * 3) * 0.06)
				colours.push(colour.r, colour.g, colour.b)
				if (ring === rings) continue
				const a = ring * spokes + spoke
				const b = ring * spokes + ((spoke + 1) % spokes)
				indices.push(a, b, a + spokes, b, b + spokes, a + spokes)
			}
		}
		const geometry = new THREE.BufferGeometry()
		geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
		geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3))
		geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
		geometry.setIndex(indices)
		geometry.computeVertexNormals()
		const mesh = new THREE.Mesh(geometry, sand)
		mesh.receiveShadow = true
		mesh.raycast = () => {}
		scene.add(mesh)
	}

	// Grass and reeds: one instanced blade, swayed in the vertex shader.
	const spots: { x: number; y: number; z: number; height: number; reed: boolean }[] = []
	const random = (() => {
		let seed = 7
		return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
	})()
	for (const mound of MOUNDS) {
		const wanted = Math.round(mound.r * mound.r * mound.grass * 48)
		for (let i = 0; i < wanted; i++) {
			const angle = random() * Math.PI * 2
			const radius = Math.sqrt(random()) * mound.r * 0.97
			const x = mound.x + Math.cos(angle) * radius
			const z = mound.z + Math.sin(angle) * radius
			const y = heightAt(x, z)
			if (y < 0.01) continue
			spots.push({ x, y, z, height: 0.35 + random() * 0.55 * (0.5 + mound.grass), reed: false })
		}
	}
	// Clumps of reeds out in the water.
	for (let clump = 0; clump < 90; clump++) {
		const cx = (random() - 0.5) * 420
		const cz = (random() - 0.5) * 420
		if (Math.abs(cx) < 16 && cz > -20) continue // keep the plane's way out clear
		if (cz < -52) continue // and the track
		if (Math.hypot(cx + 38, cz - 24) < 9) continue // and the piano, which stands in the water
		const size = 1 + random() * 3
		for (let i = 0; i < 40 * size; i++) {
			const angle = random() * Math.PI * 2
			const radius = Math.sqrt(random()) * size
			const x = cx + Math.cos(angle) * radius
			const z = cz + Math.sin(angle) * radius
			if (heightAt(x, z) > 0) continue
			spots.push({ x, y: 0, z, height: 0.5 + random() * 0.8, reed: true })
		}
	}

	const uTime = { value: 0 }
	const material = new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide, vertexColors: true })
	material.onBeforeCompile = (shader) => {
		shader.uniforms.uTime = uTime
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', '#include <common>\nuniform float uTime;')
			.replace(
				'#include <begin_vertex>',
				/* glsl */ `#include <begin_vertex>
				vec3 root = instanceMatrix[3].xyz;
				float gust = sin(uTime * 0.9 + root.x * 0.21 + root.z * 0.17) * 0.6 + sin(uTime * 2.3 + root.x * 1.3) * 0.15;
				transformed.z += gust * 0.22 * transformed.y * transformed.y;`,
			)
		// The back of a blade is as bright as the front.
		shader.fragmentShader = shader.fragmentShader.replace(
			'#include <normal_fragment_begin>',
			'#include <normal_fragment_begin>\nnormal = normalize(vNormal);\nnonPerturbedNormal = normal;',
		)
	}
	const grass = new THREE.InstancedMesh(blade(), material, spots.length)
	const matrix = new THREE.Matrix4()
	const turn = new THREE.Quaternion()
	const up = new THREE.Vector3(0, 1, 0)
	const scale = new THREE.Vector3()
	const place = new THREE.Vector3()
	const young = new THREE.Color(0x9aa26e)
	const old = new THREE.Color(0xc2b383)
	const reed = new THREE.Color(0x8f8a62)
	spots.forEach((spot, i) => {
		turn.setFromAxisAngle(up, random() * Math.PI * 2)
		scale.set(0.014 + random() * 0.018, spot.height, 0.5 + random() * 0.6)
		matrix.compose(place.set(spot.x, spot.y, spot.z), turn, scale)
		grass.setMatrixAt(i, matrix)
		grass.setColorAt(i, spot.reed ? colour.copy(reed).multiplyScalar(0.85 + random() * 0.3) : colour.lerpColors(young, old, random()))
	})
	grass.receiveShadow = true
	grass.frustumCulled = false
	grass.raycast = () => {}
	scene.add(grass)

	return {
		update(t: number): void {
			uTime.value = t
		},
	}
}
