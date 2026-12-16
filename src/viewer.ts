// A turntable for looking at one model on its own, in the game's light: /viewer.html?model=piano
// Camera: az and el in degrees, dist in metres, tx/ty/tz for the point looked at. Without them
// the model is framed whole. grid=1 draws a 1 m grid. Development only; the site build skips it.
import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import type { Model } from './models/api'

const modules = import.meta.glob<Record<string, unknown>>('./models/*.ts')
const query = new URLSearchParams(location.search)
const number = (name: string, fallback: number) => (query.has(name) ? Number(query.get(name)) : fallback)

const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.toneMapping = THREE.NeutralToneMapping
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFShadowMap
document.body.append(renderer.domElement)

const scene = new THREE.Scene()
scene.background = new THREE.Color(0xd9d4cc)
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture
scene.environmentIntensity = 0.55
scene.add(new THREE.HemisphereLight(0xdfe6f0, 0x8a8478, 0.7))
const sun = new THREE.DirectionalLight(0xffe2c2, 2.4)
sun.castShadow = true
sun.shadow.mapSize.set(2048, 2048)
sun.shadow.bias = -0.0004
scene.add(sun, sun.target)

const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ color: 0xb9b3a8, roughness: 0.9 }))
ground.rotation.x = -Math.PI / 2
ground.receiveShadow = true
scene.add(ground)
if (query.has('grid')) {
	const grid = new THREE.GridHelper(20, 20, 0x555555, 0x888888)
	grid.position.y = 0.002
	scene.add(grid, new THREE.AxesHelper(1))
}

const camera = new THREE.PerspectiveCamera(number('fov', 35), 1, 0.01, 500)

function redraw(): void {
	renderer.setSize(innerWidth, innerHeight)
	camera.aspect = innerWidth / innerHeight
	camera.updateProjectionMatrix()
	renderer.render(scene, camera)
	Object.assign(window, { stats: { ...stats, triangles: renderer.info.render.triangles, calls: renderer.info.render.calls } })
}
let stats: Record<string, unknown> = {}

async function load(): Promise<void> {
	const name = query.get('model') ?? ''
	const module = await modules[`./models/${name}.ts`]?.()
	if (!module) throw new Error(`no model named "${name}"`)
	const build = Object.entries(module).find(([key, value]) => key.startsWith('build') && typeof value === 'function')
	if (!build) throw new Error(`${name}.ts exports no build function`)
	const model = (build[1] as () => Model)()
	model.group.traverse((object) => {
		object.castShadow = object.receiveShadow = (object as THREE.Mesh).isMesh === true
	})
	scene.add(model.group)
	model.update(number('t', 0), 0)

	const box = new THREE.Box3().setFromObject(model.group)
	const size = box.getSize(new THREE.Vector3())
	const centre = box.getCenter(new THREE.Vector3())
	const target = new THREE.Vector3(number('tx', centre.x), number('ty', centre.y), number('tz', centre.z))
	const az = THREE.MathUtils.degToRad(number('az', 35))
	const el = THREE.MathUtils.degToRad(number('el', 18))
	const dist = number('dist', (size.length() * 0.62) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)))
	camera.position.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(dist).add(target)
	camera.lookAt(target)
	camera.near = Math.max(0.005, dist / 200)

	// Low, warm sun from the front left, with the shadow fitted to the model.
	const reach = size.length()
	sun.target.position.copy(centre)
	sun.position.copy(centre).add(new THREE.Vector3(0.55, 0.62, 0.56).multiplyScalar(reach * 2))
	const shadow = sun.shadow.camera
	shadow.left = shadow.bottom = -reach
	shadow.right = shadow.top = reach
	shadow.near = 0.1
	shadow.far = reach * 5
	shadow.updateProjectionMatrix()

	const round = (v: THREE.Vector3) => v.toArray().map((n) => Math.round(n * 1000) / 1000)
	stats = { size: round(size), min: round(box.min), max: round(box.max) }
	Object.assign(window, { model, THREE, scene, camera, redraw })
	redraw()
	Object.assign(window, { ready: true })
}

addEventListener('resize', redraw)
load().catch((error: unknown) => {
	Object.assign(window, { failed: String(error instanceof Error ? (error.stack ?? error.message) : error) })
	document.body.append(String(error))
})
