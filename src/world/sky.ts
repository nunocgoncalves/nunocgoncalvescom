import * as THREE from 'three'

/** Direction towards the sun: low over the lake, in the direction the plane will leave. */
export const SUN = new THREE.Vector3(0.22, 0.25, 1).normalize()
/** The colour distance dissolves into. The sky's horizon band is the same colour, so things fade without an edge. */
export const HAZE = new THREE.Color(0xe9dac8)
const FOG_DENSITY = 0.0062

const NOISE = /* glsl */ `
	float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
	float noise(vec2 p) {
		vec2 i = floor(p);
		vec2 f = fract(p);
		f = f * f * (3.0 - 2.0 * f);
		return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
	}
	float fbm(vec2 p) {
		float sum = 0.0;
		float amp = 0.5;
		for (int i = 0; i < 4; i++) { sum += amp * noise(p); p *= 2.07; amp *= 0.5; }
		return sum;
	}
`

function skyMaterial(): THREE.ShaderMaterial {
	return new THREE.ShaderMaterial({
		side: THREE.BackSide,
		depthWrite: false,
		fog: false,
		uniforms: {
			uTime: { value: 0 },
			uSun: { value: SUN },
			uHaze: { value: HAZE },
			uLow: { value: new THREE.Color(0xf7cfa6) },
			uMid: { value: new THREE.Color(0xb7cbe3) },
			uHigh: { value: new THREE.Color(0x6d93c6) },
			uGlow: { value: new THREE.Color(0xffc9a0) },
		},
		vertexShader: /* glsl */ `
			varying vec3 vDir;
			void main() {
				vDir = position;
				gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
				// Always the farthest thing there is, so no view, mirrored or not, can cut a piece out of it.
				gl_Position.z = gl_Position.w;
			}
		`,
		fragmentShader: /* glsl */ `
			uniform float uTime;
			uniform vec3 uSun;
			uniform vec3 uHaze;
			uniform vec3 uLow;
			uniform vec3 uMid;
			uniform vec3 uHigh;
			uniform vec3 uGlow;
			varying vec3 vDir;
			${NOISE}
			void main() {
				vec3 d = normalize(vDir);
				// Below the horizon the sky repeats itself, a little darker, as still water would show it.
				float h = abs(d.y);
				float towardsSun = max(dot(normalize(vec3(d.x, h, d.z)), uSun), 0.0);
				vec3 colour = mix(uHaze, uLow, smoothstep(0.0, 0.06, h) * (0.35 + 0.65 * towardsSun));
				colour = mix(colour, uMid, smoothstep(0.03, 0.3, h));
				colour = mix(colour, uHigh, smoothstep(0.25, 0.95, h));
				colour += uGlow * (pow(towardsSun, 5.0) * 0.28 + pow(towardsSun, 40.0) * 0.45);
				colour += vec3(1.0, 0.93, 0.82) * smoothstep(0.99965, 0.9999, towardsSun) * 4.0;
				// High, thin cloud, stretched towards the horizon.
				vec2 plane = d.xz / (h + 0.18);
				float cloud = fbm(plane * 1.3 + vec2(uTime * 0.004, 0.0));
				float streak = smoothstep(0.48, 0.8, cloud) * smoothstep(0.03, 0.35, h);
				colour = mix(colour, mix(vec3(1.0, 0.96, 0.92), uGlow, 0.35 * towardsSun), streak * 0.4);
				if (d.y < 0.0) colour *= 0.9;
				gl_FragColor = vec4(colour, 1.0);
				#include <tonemapping_fragment>
				#include <colorspace_fragment>
			}
		`,
	})
}

/** Dawn sky, haze, sun and the light they cast. */
export function createSky(renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
	const material = skyMaterial()
	const dome = new THREE.Mesh(new THREE.SphereGeometry(5000, 48, 24), material)
	dome.frustumCulled = false
	dome.renderOrder = -2
	dome.raycast = () => {}
	scene.add(dome)

	// Reflections on lacquer, paint and glass come from the same sky.
	const studio = new THREE.Scene()
	studio.add(new THREE.Mesh(dome.geometry, material))
	scene.environment = new THREE.PMREMGenerator(renderer).fromScene(studio, 0.02, 1, 6000).texture
	scene.environmentIntensity = 0.9

	const fog = new THREE.FogExp2(HAZE, FOG_DENSITY)
	scene.fog = fog
	scene.background = HAZE

	const ambient = new THREE.HemisphereLight(0xe9e3dd, 0xc4b196, 1.2)
	const sun = new THREE.DirectionalLight(0xffdcb8, 2.6)
	sun.castShadow = true
	sun.shadow.mapSize.set(2048, 2048)
	sun.shadow.bias = -0.0006
	sun.shadow.normalBias = 0.06
	const reach = 30
	const shadow = sun.shadow.camera
	shadow.left = shadow.bottom = -reach
	shadow.right = shadow.top = reach
	shadow.near = 1
	shadow.far = 400
	shadow.updateProjectionMatrix()
	scene.add(ambient, sun, sun.target)

	return {
		fog,
		/** Keep the dome and the shadowed area centred on the viewer, and thin the haze with height. */
		update(t: number, eye: THREE.Vector3): void {
			material.uniforms.uTime.value = t
			dome.position.copy(eye)
			// Snap the shadow to whole metres so its edges do not swim as the viewer moves.
			sun.target.position.set(Math.round(eye.x), 0, Math.round(eye.z))
			sun.position.copy(sun.target.position).addScaledVector(SUN, 200)
			fog.density = FOG_DENSITY * (0.25 + 0.75 * Math.exp(-Math.max(eye.y - 2, 0) / 70))
		},
	}
}
