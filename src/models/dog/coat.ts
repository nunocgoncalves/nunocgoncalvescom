// The coat: black and tan painted on the vertices, and the material that makes it read as fur.
import * as THREE from 'three'
import { printed } from '../kit'
import { J } from './rig'
import { P } from './shape'

const linear = (hex: number) => new THREE.Color(hex).toArray()

export const INK = {
	black: linear(0x0f0d0c),
	tan: linear(0xb07a46),
	red: linear(0x9a6030),
	cream: linear(0xd6ae78),
	nose: linear(0x060606),
	pad: linear(0x1b1817),
	lip: linear(0x130f0f),
	mouth: linear(0x6e3038),
	tongue: linear(0xc9666f),
	tooth: linear(0xe9e3d1),
	iris: linear(0x3d2210),
	irisLight: linear(0x6e431f),
	white: linear(0x2b221d),
	glint: [1, 1, 1],
	pupil: linear(0x040303),
	claw: linear(0x161210),
	earSkin: linear(0xa87f66),
}

function hash(i: number, j: number, k: number): number {
	let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 1274126177)
	h = Math.imul(h ^ (h >>> 13), 1274126177)
	return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

/** Smooth noise from 0 to 1. */
export function noise(x: number, y: number, z: number): number {
	const i = Math.floor(x)
	const j = Math.floor(y)
	const k = Math.floor(z)
	let u = x - i
	let v = y - j
	let w = z - k
	u = u * u * (3 - 2 * u)
	v = v * v * (3 - 2 * v)
	w = w * w * (3 - 2 * w)
	const a = hash(i, j, k) + (hash(i + 1, j, k) - hash(i, j, k)) * u
	const b = hash(i, j + 1, k) + (hash(i + 1, j + 1, k) - hash(i, j + 1, k)) * u
	const c = hash(i, j, k + 1) + (hash(i + 1, j, k + 1) - hash(i, j, k + 1)) * u
	const d = hash(i, j + 1, k + 1) + (hash(i + 1, j + 1, k + 1) - hash(i, j + 1, k + 1)) * u
	const ab = a + (b - a) * v
	return ab + (c + (d - c) * v - ab) * w
}

const step = (a: number, b: number, x: number) => {
	const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
	return t * t * (3 - 2 * t)
}

/** The lower edge of the saddle along the body: [z, height]. */
const SADDLE = [
	[-0.6, 0.4],
	[-0.4, 0.44],
	[-0.3, 0.46],
	[-0.2, 0.465],
	[-0.08, 0.45],
	[0.04, 0.455],
	[0.11, 0.5],
	[0.17, 0.575],
	[0.22, 0.65],
	[0.3, 0.75],
]

function saddleEdge(z: number): number {
	for (let i = 1; i < SADDLE.length; i++) {
		if (z <= SADDLE[i][0]) {
			const [z0, y0] = SADDLE[i - 1]
			const [z1, y1] = SADDLE[i]
			return y0 + ((y1 - y0) * Math.max(0, z - z0)) / (z1 - z0)
		}
	}
	return 1
}

/** Paint one vertex of the skin. See `Paint` in skin.ts. */
export function paint(out: Float32Array, x: number, y: number, z: number, nx: number, ny: number, nz: number, part: number): void {
	const broad = noise(x * 13, y * 13, z * 8) - 0.5
	const fine = noise(x * 60, y * 60, z * 38) - 0.5
	// Tan, paler low on the legs, underneath and on the inside of the legs.
	let pale = 1 - step(0.12, 0.44, y)
	pale = Math.max(pale, step(0.25, 0.8, -ny) * 0.75)
	let red = step(0.3, 0.55, y) * 0.55 + broad * 0.5
	let black = 0
	let down = 0
	let fur = 1
	let ink: readonly number[] | null = null

	switch (part) {
		case P.torso:
		case P.shoulder:
		case P.thigh: {
			black = step(-0.035, 0.035, y - saddleEdge(z) + broad * 0.06 + fine * 0.03)
			if (part !== P.torso) pale = Math.max(pale, step(0.1, 0.6, -nx) * 0.7)
			// The forechest is a little paler.
			pale = Math.max(pale, step(0.3, 0.8, nz) * step(0.2, 0.28, z) * 0.35)
			down = part === P.torso ? 0 : 0.5
			break
		}
		case P.neck: {
			const along = step(0.56, 0.82, y)
			black = step(0.3, 0.85, ny * 0.6 - nz * 0.5 + broad * 0.35) * (0.92 - along * 0.5)
			pale = Math.max(pale, step(0.2, 0.8, nz * 0.7 - ny * 0.5) * 0.55)
			down = 0.5
			break
		}
		case P.head:
		case P.muzzle: {
			// The mask: black muzzle, reaching back to the eyes and furthest along the bridge of the nose.
			const reach = 0.545 - step(0.72, 0.75, y) * 0.03
			black = step(reach - 0.02, reach + 0.03, z + broad * 0.02)
			const eye = Math.hypot(x - J.eye[0] - 0.002, (y - J.eye[1]) * 1.3, z - J.eye[2])
			black = Math.max(black, 1 - step(0.011, 0.019, eye))
			// A darker forehead, paler cheeks and throat.
			black = Math.max(black, step(0.2, 0.9, ny) * (0.3 + broad * 0.3))
			pale = step(0.735, 0.69, y) * 0.5
			fur = 0.55
			// The roof of the mouth and the edge of the lips.
			if (part === P.muzzle && ny < -0.8 && y < 0.7 && Math.abs(x) < 0.012) {
				ink = INK.mouth
			} else if (part === P.muzzle && y < 0.696 && ny < -0.2) {
				ink = INK.lip
			}
			break
		}
		case P.nose:
			ink = INK.nose
			break
		case P.jaw: {
			black = step(0.47, 0.52, z + broad * 0.02 - step(0, 0.8, -ny) * 0.03)
			pale = 0.7
			fur = 0.5
			if (ny > 0.55 && y > 0.686) ink = Math.abs(x) < 0.016 ? INK.mouth : INK.lip
			break
		}
		case P.foreleg:
		case P.hindleg:
			pale = Math.max(pale, step(0.1, 0.6, -nx) * 0.7)
			down = 1
			break
		case P.frontPaw:
		case P.hindPaw:
			pale = 0.9
			down = 0.5
			fur = 0.6
			if (ny < -0.6 && y < 0.02) ink = INK.pad
			break
		case P.tail: {
			black = Math.max(step(0.34, 0.2, y + broad * 0.08), step(0.1, -0.5, nz + broad * 0.4))
			pale *= 0.5
			down = 1
			break
		}
	}

	if (ink) {
		out[0] = ink[0]
		out[1] = ink[1]
		out[2] = ink[2]
		out[3] = 0
		out[4] = 0
		return
	}
	red = Math.min(1, Math.max(0, red)) * (1 - pale)
	const shade = 1 + fine * 0.3 + broad * 0.2
	for (let c = 0; c < 3; c++) {
		let tan = INK.tan[c] + (INK.cream[c] - INK.tan[c]) * pale
		tan += (INK.red[c] - tan) * red
		out[c] = (tan + (INK.black[c] - tan) * black) * shade
	}
	out[3] = down
	out[4] = fur
}

/**
 * Strands of hair running along u, to tile over the coat: red is how light the strand is, green the
 * slope across the strands (for the shading), so one texture read gives both.
 */
function strands(): THREE.CanvasTexture {
	const size = 512
	let seed = 7
	const random = () => {
		seed = (Math.imul(seed, 1664525) + 1013904223) | 0
		return (seed >>> 0) / 4294967296
	}
	const tone = new Float32Array(size * size)
	// Three layers of streaks, each a grid of random values much longer than it is wide, with a
	// wave along its length: clumps, strands and single hairs.
	for (const [long, wide, gain, wave] of [
		[9, 44, 0.3, 7],
		[22, 150, 0.42, 4],
		[40, 256, 0.28, 2.5],
	]) {
		const lattice = new Float32Array(long * wide)
		for (let i = 0; i < lattice.length; i++) lattice[i] = random()
		const shift = new Float32Array(size)
		const a = random() * 6.28
		const b = random() * 6.28
		for (let x = 0; x < size; x++) shift[x] = wave * (Math.sin((x / size) * 12.566 + a) + 0.6 * Math.sin((x / size) * 31.416 + b))
		const column = new Float32Array(wide + 1)
		for (let x = 0; x < size; x++) {
			const gx = (x / size) * long
			const x0 = Math.floor(gx)
			const x1 = (x0 + 1) % long
			let tx = gx - x0
			tx = tx * tx * (3 - 2 * tx)
			for (let i = 0; i < wide; i++) column[i] = lattice[i * long + x0] + (lattice[i * long + x1] - lattice[i * long + x0]) * tx
			column[wide] = column[0]
			let gy = (((shift[x] + size) % size) / size) * wide
			const step = wide / size
			for (let at = x; at < tone.length; at += size, gy += step) {
				if (gy >= wide) gy -= wide
				const y0 = gy | 0
				tone[at] += (column[y0] + (column[y0 + 1] - column[y0]) * (gy - y0)) * gain
			}
		}
	}
	const texture = printed(size, size, (pen) => {
		const image = pen.createImageData(size, size)
		const data = image.data
		for (let y = 0; y < size; y++) {
			const above = ((y + size - 1) % size) * size
			const below = ((y + 1) % size) * size
			for (let x = 0; x < size; x++) {
				const at = (y * size + x) * 4
				data[at] = Math.max(0, Math.min(255, 128 + (tone[y * size + x] - 0.5) * 520))
				data[at + 1] = Math.max(0, Math.min(255, 128 + (tone[below + x] - tone[above + x]) * 420))
				data[at + 3] = 255
			}
		}
		pen.putImageData(image, 0, 0)
	})
	texture.colorSpace = THREE.NoColorSpace
	texture.wrapS = texture.wrapT = THREE.RepeatWrapping
	return texture
}

/** The furry coat. Vertex colours carry the pattern; the strands are laid over it in the shader. */
export function furMaterial(): THREE.Material {
	const material = new THREE.MeshPhysicalMaterial({
		vertexColors: true,
		roughness: 0.86,
		metalness: 0,
		sheen: 1,
		sheenRoughness: 0.55,
		sheenColor: new THREE.Color(0.42, 0.33, 0.24),
	})
	const map = { value: strands() }
	material.onBeforeCompile = (shader) => {
		shader.uniforms.furMap = map
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', '#include <common>\nattribute vec2 fur;\nvarying vec3 vFurP;\nvarying vec3 vFurN;\nvarying vec2 vFur;')
			.replace('#include <begin_vertex>', '#include <begin_vertex>\nvFurP = position;\nvFurN = normal;\nvFur = fur;')
		shader.fragmentShader = shader.fragmentShader
			.replace('#include <common>', '#include <common>\nuniform sampler2D furMap;\nvarying vec3 vFurP;\nvarying vec3 vFurN;\nvarying vec2 vFur;')
			.replace(
				'#include <color_fragment>',
				/* glsl */ `#include <color_fragment>
				// Hair runs backwards along the body, slanting on the shoulders and thighs, and straight
				// down the legs and tail (vFur.x says which). Flat projections of the resting dog, weighted
				// by which way the skin faces.
				vec3 furW = abs( vFurN );
				furW *= furW;
				furW *= furW;
				furW /= furW.x + furW.y + furW.z;
				vec3 furAt = vFurP * 4.5;
				float furBackW = clamp( 1.0 - vFur.x * 2.0, 0.0, 1.0 );
				float furDownW = clamp( vFur.x * 2.0 - 1.0, 0.0, 1.0 );
				float furSlantW = 1.0 - furBackW - furDownW;
				vec2 furBack = texture2D( furMap, furAt.zy ).rg;
				vec2 furSlant = texture2D( furMap, vec2( furAt.z - furAt.y, furAt.z + furAt.y ) * 0.7071 + 0.37 ).rg;
				vec2 furDown = texture2D( furMap, furAt.yz + 0.61 ).rg;
				vec2 furTop = texture2D( furMap, furAt.zx + 0.21 ).rg;
				vec2 furFront = texture2D( furMap, furAt.yx + 0.83 ).rg;
				float furTone = furW.x * ( furBackW * furBack.r + furSlantW * furSlant.r + furDownW * furDown.r ) + furW.y * furTop.r + furW.z * furFront.r;
				diffuseColor.rgb *= mix( 1.0, 0.6 + 0.8 * furTone, vFur.y );
				vec3 furSlope = furW.x * ( furBackW * ( furBack.g - 0.5 ) * vec3( 0.0, 1.0, 0.0 ) + furSlantW * ( furSlant.g - 0.5 ) * vec3( 0.0, 0.7071, 0.7071 ) + furDownW * ( furDown.g - 0.5 ) * vec3( 0.0, 0.0, 1.0 ) )
					+ vec3( furW.y * ( furTop.g - 0.5 ) + furW.z * ( furFront.g - 0.5 ), 0.0, 0.0 );`,
			)
			.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n// Bare skin, such as the nose, is smooth and a little moist.\nroughnessFactor *= mix( 0.45, 1.0, min( 1.0, vFur.y * 3.0 ) );')
			.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize( normal - mat3( viewMatrix ) * furSlope * ( 2.2 * vFur.y ) );')
	}
	return material
}

/** Eyes, nose leather, tongue, teeth and claws: smooth and wet. */
export function wetMaterial(): THREE.Material {
	return new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.35, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.1 })
}
