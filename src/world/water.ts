import * as THREE from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'
import { MOUNDS } from './land'
import { HAZE } from './sky'

const MAX_RINGS = 8

const shader = {
	name: 'LakeShader',
	uniforms: {
		color: { value: null },
		tDiffuse: { value: null },
		textureMatrix: { value: null },
		uTime: { value: 0 },
		uBed: { value: new THREE.Color(0x8b8473) },
		uSand: { value: new THREE.Color(0xa59a84) },
		// x, z, radius, height of each sandbar, so the water knows where it runs shallow
		uMounds: { value: MOUNDS.map((m) => new THREE.Vector4(m.x, m.z, m.r, m.h)) },
		uHaze: { value: HAZE },
		uDensity: { value: 0.0062 },
		// x, z, age in seconds, strength
		uRings: { value: Array.from({ length: MAX_RINGS }, () => new THREE.Vector4(0, 0, 99, 0)) },
	},
	vertexShader: /* glsl */ `
		uniform mat4 textureMatrix;
		varying vec4 vUv;
		varying vec3 vWorld;
		void main() {
			vec4 world = modelMatrix * vec4(position, 1.0);
			vWorld = world.xyz;
			vUv = textureMatrix * vec4(position, 1.0);
			gl_Position = projectionMatrix * viewMatrix * world;
		}
	`,
	fragmentShader: /* glsl */ `
		uniform sampler2D tDiffuse;
		uniform float uTime;
		uniform vec3 uBed;
		uniform vec3 uSand;
		uniform vec4 uMounds[${MOUNDS.length}];
		uniform vec3 uHaze;
		uniform float uDensity;
		uniform vec4 uRings[${MAX_RINGS}];
		varying vec4 vUv;
		varying vec3 vWorld;
		void main() {
			vec3 toEye = cameraPosition - vWorld;
			float dist = length(toEye);
			vec3 view = toEye / dist;
			vec2 p = vWorld.xz;

			// A slow swell, barely there, plus rings spreading from whatever touched the water.
			vec2 slope = vec2(
				sin(p.x * 0.55 + uTime * 0.4) + sin(p.y * 0.8 - uTime * 0.3 + p.x * 0.3),
				sin(p.y * 0.7 + uTime * 0.35) + sin(p.x * 0.6 + uTime * 0.25 - p.y * 0.4)
			) * 0.3;
			for (int i = 0; i < ${MAX_RINGS}; i++) {
				vec4 ring = uRings[i];
				vec2 away = p - ring.xy;
				float r = length(away);
				float front = ring.z * 1.1;
				float wave = sin((r - front) * 9.0) * exp(-abs(r - front) * 2.2) * exp(-ring.z * 0.9) * ring.w;
				slope += (away / max(r, 0.001)) * wave * 5.0;
			}
			// Far away the waves are smaller than a pixel; there the water is a plain mirror.
			slope /= 1.0 + dist * dist * 0.012;

			// Reflections on still water stretch up and down, hardly at all sideways.
			vec4 uv = vUv;
			uv.xy += slope * vec2(0.003, 0.011) * uv.w;
			vec3 mirrored = texture2DProj(tDiffuse, uv).rgb;

			// Looking straight down you see the bed; anywhere else, the sky.
			float facing = max(view.y, 0.0);
			float mirror = mix(0.58, 1.0, pow(1.0 - facing, 2.5));
			// Where a sandbar comes up to the surface the water thins out, and the sand shows through it.
			float bed = -0.05;
			for (int i = 0; i < ${MOUNDS.length}; i++) {
				float d = length(p - uMounds[i].xy) / uMounds[i].z;
				if (d < 1.0) bed = max(bed, uMounds[i].w * pow(cos(d * 1.5708), 1.5) - 0.05);
			}
			// It thins gradually: full sand only at the waterline itself, a faint warmth far out.
			float shallow = smoothstep(-0.05, 0.0, bed);
			shallow *= shallow;
			mirror *= 1.0 - 0.85 * shallow;
			vec3 colour = mix(mix(uBed, uSand, shallow), mirrored, mirror);
			float haze = 1.0 - exp(-uDensity * uDensity * dist * dist);
			colour = mix(colour, uHaze, haze);
			gl_FragColor = vec4(colour, 1.0);
			#include <tonemapping_fragment>
			#include <colorspace_fragment>
		}
	`,
}

/**
 * A flat disc 60 km across, made of rings of triangles that are small in the middle and grow with
 * distance. One big square would do for the shape, but a graphics card places the mirror image
 * across a triangle that large only roughly, and reflections near the eye come loose from the
 * things they belong to. The middle of the disc is kept under whoever is looking.
 */
function sheet(): THREE.BufferGeometry {
	const RADII = [6, 24, 96, 400, 1600, 6400, 30000]
	const SPOKES = 24
	const positions = [0, 0, 0]
	const indices: number[] = []
	RADII.forEach((radius, ring) => {
		for (let i = 0; i < SPOKES; i++) {
			const angle = (i / SPOKES) * Math.PI * 2
			positions.push(Math.cos(angle) * radius, Math.sin(angle) * radius, 0)
			const here = 1 + ring * SPOKES + i
			const next = 1 + ring * SPOKES + ((i + 1) % SPOKES)
			if (ring === 0) indices.push(0, here, next)
			else indices.push(here - SPOKES, here, next, here - SPOKES, next, next - SPOKES)
		}
	})
	const geometry = new THREE.BufferGeometry()
	geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
	geometry.setIndex(indices)
	return geometry
}

/** The lake: a still sheet of water over everything, mirroring the sky and whatever stands in it. */
export function createWater(scene: THREE.Scene, detail: number) {
	const water = new Reflector(sheet(), {
		shader,
		clipBias: 0.003,
		textureWidth: Math.round(innerWidth * detail),
		textureHeight: Math.round(innerHeight * detail),
	})
	water.rotation.x = -Math.PI / 2
	// Nothing lies under the water, so it is drawn first and everything else goes over it.
	// That way no surface near the waterline can flicker against it, however far away.
	water.renderOrder = -1
	;(water.material as THREE.ShaderMaterial).depthWrite = false
	water.raycast = () => {}
	water.frustumCulled = false
	const mirror = water.onBeforeRender
	water.onBeforeRender = function (...args: Parameters<typeof mirror>) {
		const eye = args[2].matrixWorld.elements
		water.position.set(eye[12], 0, eye[14])
		water.updateMatrixWorld()
		mirror.apply(this, args)
	}
	scene.add(water)
	const uniforms = (water.material as THREE.ShaderMaterial).uniforms
	const rings = uniforms.uRings.value as THREE.Vector4[]
	let next = 0

	return {
		update(t: number, dt: number, density: number): void {
			uniforms.uTime.value = t
			uniforms.uDensity.value = density
			for (const ring of rings) ring.z += dt
		},
		/** Start a ring of ripples at a point on the water. strength around 1 for a footstep. */
		ripple(x: number, z: number, strength = 1): void {
			rings[next].set(x, z, 0, strength)
			next = (next + 1) % MAX_RINGS
		},
		resize(): void {
			water.getRenderTarget().setSize(Math.round(innerWidth * detail), Math.round(innerHeight * detail))
		},
	}
}
