import './style.css'
import * as THREE from 'three'
import { AudioEngine } from './audio'
import { PARTS, type Collider, type Controller, type Game, type Part, type PartState, type Place, type Pose } from './game'
import { Hud } from './hud'
import { Input } from './input'
import { limitTextures } from './models/load'
import { createCamera } from './places/camera'
import { createCar } from './places/car'
import { createDecks } from './places/decks'
import { createDog } from './places/dog'
import { createPiano } from './places/piano'
import { createPlane } from './places/plane'
import { createRack } from './places/rack'
import { partOf } from './places/util'
import { Player, yawTowards } from './player'
import { createLand, heightAt } from './world/land'
import { createSky } from './world/sky'
import { createTrack } from './world/track'
import { createWater } from './world/water'

/** Where the player comes to: a low sandbar beside the plane's left wing. */
const WAKE = { x: 5.5, z: -5 }
/** How far an arm reaches, in metres. */
const REACH = 3.2
/** Walk this far from the plane and the dream brings you back to it. */
const EDGE = 340

/** Past this many metres of haze, at ground level, nothing can be seen (see FogExp2: 2.2 is where 1% is left). */
const SIGHT = 2.2

// A phone gets a lighter picture: smaller printed textures, fewer pixels. So does a machine that
// could not hold the full one: if the graphics card gives up, or the page was killed while the
// game was open, the next load in this tab is the lighter one.
const LIGHT_KEY = 'nuno.light'
const OPEN_KEY = 'nuno.open'
const coarse = matchMedia('(pointer: coarse)').matches
if (sessionStorage.getItem(OPEN_KEY)) sessionStorage.setItem(LIGHT_KEY, '1')
sessionStorage.setItem(OPEN_KEY, '1')
addEventListener('pagehide', () => sessionStorage.removeItem(OPEN_KEY))
const light = coarse || sessionStorage.getItem(LIGHT_KEY) !== null || new URLSearchParams(location.search).has('light')
if (light) limitTextures(1024)

const stage = document.getElementById('stage')!
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
renderer.setPixelRatio(Math.min(devicePixelRatio, light ? 1.5 : 2))
renderer.domElement.addEventListener('webglcontextlost', () => {
	if (light) return
	sessionStorage.setItem(LIGHT_KEY, '1')
	location.reload()
})
renderer.toneMapping = THREE.NeutralToneMapping
renderer.toneMappingExposure = 0.95
renderer.shadowMap.enabled = true
renderer.localClippingEnabled = true
renderer.shadowMap.type = THREE.PCFShadowMap
stage.append(renderer.domElement)

const scene = new THREE.Scene()
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 9000)
const sky = createSky(renderer, scene)
const water = createWater(scene, light ? 0.4 : 0.6)
const land = createLand(scene)
const track = createTrack(scene)

const audio = new AudioEngine()
const input = new Input(renderer.domElement)
const player = new Player()
const parts = Object.fromEntries(PARTS.map((part) => [part, 'missing'])) as Record<Part, PartState>
const listeners = new Map<string, (() => void)[]>()
let places: Place[] = []
let colliders: Collider[] = []
let animations: ((dt: number) => boolean)[] = []
let wantSnapshot: ((url: string) => void) | null = null
let started = false
let booted = false
let wanted = false

const hud = new Hud({
	start() {
		audio.start()
		wanted = true
		if (booted) begin()
	},
	back: () => (current?.back ? current.back() : control(null)),
})

// Who has the view

let current: Controller | null = null
const pose: Pose = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion(), fov: 62 }
const from: Pose = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion(), fov: 62 }
let blend = 1
let blendTime = 1

const walker: Controller = {
	capture: true,
	update: (dt, out) => player.update(dt, input, colliders, out),
	key(code, down) {
		if (!down || (code !== 'KeyE' && code !== 'Enter')) return false
		use(innerWidth / 2, innerHeight / 2)
		return true
	},
}
const active = () => current ?? walker

function control(next: Controller | null, seconds = 1): void {
	const previous = current
	if (previous === next) return
	current = next
	previous?.leave?.()
	from.position.copy(camera.position)
	from.quaternion.copy(camera.quaternion)
	from.fov = camera.fov
	blendTime = seconds
	blend = seconds > 0 ? 0 : 1
	input.capture = active().capture
	if (input.capture) input.lock()
	else input.unlock()
	hud.back(next !== null && !next.fixed && (!next.capture || input.touch || !input.locked))
	hud.reticle(next ? 'off' : 'dot')
}

// Pointing at things

const raycaster = new THREE.Raycaster()
const ndc = new THREE.Vector2()
const shown = (object: THREE.Object3D | null): boolean => {
	for (let o = object; o; o = o.parent) if (!o.visible) return false
	return true
}

function pick(x: number, y: number, reach: number): { place: Place; part: string; hit: THREE.Intersection } | null {
	ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1)
	raycaster.setFromCamera(ndc, camera)
	raycaster.far = reach
	let best: { place: Place; part: string; hit: THREE.Intersection } | null = null
	for (const place of places) {
		if (camera.position.distanceTo(place.centre) > place.radius + reach) continue
		const hit = raycaster.intersectObject(place.root, true).find((candidate) => shown(candidate.object))
		if (hit && (!best || hit.distance < best.hit.distance)) best = { place, part: partOf(hit.object), hit }
	}
	return best
}

function use(x: number, y: number): void {
	const target = pick(x, y, REACH)
	if (target?.place.usable(target.part)) target.place.use(target.part, target.hit)
}

input.onKey = (code, down) => {
	if (!started) return
	if (active().key?.(code, down)) return
	// Escape steps back from anything you sit or stand at.
	if (code === 'Escape' && down && current && !current.capture) control(null)
}
// Driving, flying and the viewfinder keep the mouse. Whenever they do not have it (after Escape, or
// before the browser hands it over), the way out is a button on the screen.
input.onLock = (locked) => {
	if (current?.capture && !current.fixed && !input.touch) hud.back(!locked)
}
input.onClick = (x, y) => {
	if (!started) return
	const controller = active()
	if (controller === walker) use(x, y)
	else if (controller.capture) controller.click?.('', null)
	else {
		const target = pick(x, y, 6)
		controller.click?.(target?.part ?? '', target?.hit ?? null)
	}
}
input.onPress = (x, y) => {
	if (!started || !current) return
	const target = pick(x, y, 6)
	current.press?.(target?.part ?? '', target?.hit ?? null)
}
input.onDrag = (dx, dy) => current?.drag?.(dx, dy)
input.onRelease = () => current?.release?.()
input.onWheel = (delta) => current?.wheel?.(delta)
input.onContext = () => {
	if (current && !current.capture) control(null)
}

// The game, as the places see it

const game: Game = {
	scene,
	camera,
	renderer,
	audio,
	input,
	hud,
	track,
	player,
	parts,
	carried: {},
	time: 0,
	take(part, object) {
		if (parts[part] !== 'missing') return
		parts[part] = 'held'
		if (object) {
			object.visible = false
			game.carried[part] = object
		}
		audio.found()
		hud.parts(parts)
	},
	fit(part) {
		parts[part] = 'fitted'
		hud.parts(parts)
	},
	signal: (name) => listeners.get(name)?.forEach((heard) => heard()),
	listen: (name, heard) => void listeners.set(name, [...(listeners.get(name) ?? []), heard]),
	control,
	controller: () => current,
	colliders: () => colliders,
	ripple: (x, z, strength) => water.ripple(x, z, strength),
	veil: (amount, seconds) => hud.veil(amount, seconds),
	snapshot: () => new Promise((resolve) => (wantSnapshot = resolve)),
	animate: (step) => void animations.push(step),
}

player.onStep = (wet) => {
	audio.footstep(wet)
	if (wet) water.ripple(player.position.x, player.position.z, 1)
}

// Waking up

function wake(): Controller {
	const yaw = yawTowards(0 - WAKE.x, 1 - WAKE.z)
	const ground = Math.max(0, heightAt(WAKE.x, WAKE.z))
	const euler = new THREE.Euler(0, 0, 0, 'YXZ')
	let t = 0
	return {
		capture: true,
		fixed: true,
		update(dt, out) {
			t += dt
			// On your back, looking at the sky, for as long as it takes the plane to be there; then up, and round to it.
			if (!arrived.has(places[0])) t = Math.min(t, 2)
			const k = THREE.MathUtils.smootherstep(t, 2, 7.5)
			out.position.set(WAKE.x, ground + 0.24 + k * 1.42, WAKE.z)
			out.quaternion.setFromEuler(euler.set(1.2 * (1 - k), yaw + (1 - k) * 1.1, 0.45 * (1 - k)))
			out.fov = 62
			if (t > 7.6) {
				player.place(WAKE.x, WAKE.z, yaw)
				control(null, 0)
				hud.keys(!input.touch)
			}
		},
	}
}

function begin(): void {
	if (started) return
	started = true
	void hud.veil(0, 5)
	// In development, /#piano and the like start beside that place instead of waking up.
	const jump = import.meta.env.DEV ? places[['plane', 'piano', 'decks', 'rack', 'camera', 'car'].indexOf(location.hash.slice(1))] : undefined
	if (jump) {
		// Stand a few metres off, on the side nearer the plane, looking at it.
		const out = new THREE.Vector3(WAKE.x - jump.centre.x, 0, WAKE.z - jump.centre.z).normalize()
		player.place(jump.centre.x + out.x * 6, jump.centre.z + out.z * 6, yawTowards(-out.x, -out.z))
		control(null, 0)
		input.capture = true
	} else {
		control(wake(), 0)
	}
}

let returning = false
async function comeBack(): Promise<void> {
	returning = true
	await hud.veil(1, 1.6)
	player.place(WAKE.x, WAKE.z, yawTowards(-WAKE.x, 1 - WAKE.z))
	await hud.veil(0, 3)
	returning = false
}

/** Let the browser draw and listen before the next piece of work. */
const breath = () => new Promise<void>((resolve) => setTimeout(resolve, 16))

// Getting things onto the graphics card
//
// A browser that has never seen the game spends many seconds compiling its shaders. Nothing waits
// for all of that: the game starts once the sky, the water and the land are ready, and each place
// arrives when its own shaders are done, compiled in the background meanwhile.

/** A second eye, for looking at things before the player does. */
const scout = new THREE.PerspectiveCamera(62, 1, 0.1, 9000)
/** Stands in for the pictures drawn off the screen (the water's mirror, the camera's rear screen), which need shaders of their own. */
const offscreen = new THREE.WebGLRenderTarget(1, 1)
/** Places that are in the world and can be seen. */
const arrived = new Set<Place>()
/** Places whose shaders are ready, waiting for the next frame to put them in the world. */
const arriving: Place[] = []

/** Start compiling every shader that drawing `root` will need, without waiting for any of them. */
function compile(root: THREE.Object3D): void {
	renderer.compile(root, scout, scene)
	renderer.setRenderTarget(offscreen)
	renderer.compile(root, scout, scene)
	renderer.setRenderTarget(null)
}

/** Whether every shader for `root` has finished compiling. */
function compiled(root: THREE.Object3D): boolean {
	let ready = true
	root.traverse((object) => {
		const material = (object as THREE.Mesh).material
		if (!ready || !material) return
		for (const one of [material].flat()) {
			const { programs } = renderer.properties.get(one) as { programs?: Map<string, { isReady(): boolean }> }
			programs?.forEach((program) => (ready &&= program.isReady()))
		}
	})
	return ready
}

async function ready(root: THREE.Object3D): Promise<void> {
	compile(root)
	while (!compiled(root)) await breath()
}

/**
 * Draw what stands at a point once, a few pixels large, from just outside it. That puts its
 * shapes and textures on the graphics card now, not in the middle of someone's first look at it.
 */
function warm(centre: THREE.Vector3, radius: number): void {
	const reach = radius * 1.6
	scout.position.set(centre.x + reach, centre.y + reach * 0.6, centre.z + reach)
	scout.lookAt(centre)
	scout.updateMatrixWorld()
	sky.update(game.time, scout.position)
	renderer.setViewport(0, 0, 4, 4)
	renderer.render(scene, scout)
	renderer.setViewport(0, 0, innerWidth, innerHeight)
}

/** Put the next place whose shaders are ready into the world. One a frame, so no frame carries two. */
function arrive(): void {
	const place = arriving.shift()
	if (!place) return
	place.root.visible = true
	scene.add(place.root)
	warm(place.centre, place.radius)
	arrived.add(place)
}

async function boot(): Promise<void> {
	// One piece of work at a time, with a breath after each: the page keeps responding, and the
	// dot in the middle shows how far along it is.
	const plane = await createPlane(game)
	const rest = [createPiano, createDecks, createRack, (g: Game) => createCamera(g, plane), createCar, (g: Game) => createDog(g, plane)]
	const total = rest.length + 3
	let done = 0
	const step = () => (hud.loading(++done / total), breath())
	await step()
	places = [plane]
	for (const create of rest) {
		places.push(await create(game))
		await step()
	}
	for (const place of places) {
		place.root.traverse((object) => {
			const mesh = object as THREE.Mesh
			if (!mesh.isMesh) return
			const material = mesh.material as THREE.Material
			mesh.castShadow = !material.transparent
			mesh.receiveShadow = true
		})
	}
	colliders = places.flatMap((place) => place.colliders)

	await ready(scene)
	await step()
	warm(new THREE.Vector3(WAKE.x, 0, WAKE.z), 12)
	if (import.meta.env.DEV) Object.assign(window, { game, places, THREE })
	booted = true
	hud.loading(1)
	if (wanted) begin()

	// The plane first, then the others, nearest first.
	const from = new THREE.Vector3(WAKE.x, 0, WAKE.z)
	for (const place of [plane, ...places.slice(1).sort((a, b) => a.centre.distanceTo(from) - b.centre.distanceTo(from))]) {
		await ready(place.root)
		arriving.push(place)
		while (arriving.length > 0) await breath()
	}
}

addEventListener('resize', () => {
	renderer.setSize(innerWidth, innerHeight)
	camera.aspect = innerWidth / innerHeight
	water.resize()
})
renderer.setSize(innerWidth, innerHeight)

// Frame loop

const print = document.createElement('canvas')
print.width = print.height = 720
const facingDirection = new THREE.Vector3()
let last = performance.now()
let frame = 0
// Before anyone has clicked, look out from where they will wake.
camera.position.set(WAKE.x, 1.6, WAKE.z)
camera.lookAt(0, 1.5, 1)

// When frames take too long, draw fewer pixels. It only ever goes down: a picture that sharpens
// and softens by turns is worse than a soft one.
const SLOW = 1 / 28
const LEAST_RATIO = 0.7
let ratio = renderer.getPixelRatio()
let slowFor = 0
let settling = 0
document.addEventListener('visibilitychange', () => (settling = 2))

function pace(seconds: number): void {
	// The first frames after coming back to the tab say nothing about how fast it draws.
	if (document.hidden || settling-- > 0) return void (slowFor = 0)
	slowFor = seconds > SLOW ? slowFor + seconds : 0
	if (slowFor < 1.5 || ratio <= LEAST_RATIO) return
	slowFor = 0
	ratio = Math.max(LEAST_RATIO, ratio * 0.8)
	renderer.setPixelRatio(ratio)
}

renderer.setAnimationLoop((now) => {
	const elapsed = (now - last) / 1000
	// ?fast, in development, lets a slow machine keep game time close to real time.
	const dt = Math.min(elapsed, import.meta.env.DEV && location.search.includes('fast') ? 0.5 : 0.1)
	last = now
	arrive()
	// Until the game starts, the veil covers everything.
	if (!started) return
	pace(elapsed)
	game.time += dt
	frame++

	const controller = active()
	controller.update(dt, pose)
	if (blend < 1) {
		blend = Math.min(1, blend + dt / blendTime)
		const k = THREE.MathUtils.smootherstep(blend, 0, 1)
		camera.position.lerpVectors(from.position, pose.position, k)
		camera.quaternion.slerpQuaternions(from.quaternion, pose.quaternion, k)
		camera.fov = THREE.MathUtils.lerp(from.fov, pose.fov, k)
	} else {
		camera.position.copy(pose.position)
		camera.quaternion.copy(pose.quaternion)
		camera.fov = pose.fov
	}
	// Up high, nothing is close, and a longer near plane keeps distant surfaces from flickering.
	camera.near = camera.position.y > 8 ? 0.6 : 0.1
	camera.updateProjectionMatrix()

	const sight = SIGHT / sky.fog.density
	for (const place of places) {
		const distance = camera.position.distanceTo(place.centre)
		// Lost in the haze: not worth drawing.
		place.root.visible = arrived.has(place) && distance - place.radius < sight
		place.update(game.time, dt, distance)
	}
	animations = animations.filter((step) => step(dt))

	if (controller === walker) {
		if (frame % 3 === 0) {
			const target = pick(innerWidth / 2, innerHeight / 2, REACH)
			hud.reticle(target?.place.usable(target.part) ? 'use' : 'dot')
		}
		if (!returning && Math.hypot(player.position.x, player.position.z) > EDGE) void comeBack()
		if (Math.hypot(player.position.x - WAKE.x, player.position.z - WAKE.z) > 2.5) hud.keys(false)
	}
	hud.idle(controller === walker && !input.locked && !input.touch && game.time > 9)

	sky.update(game.time, camera.position)
	water.update(game.time, dt, sky.fog.density)
	land.update(game.time)
	camera.getWorldDirection(facingDirection)
	audio.listen(camera.position.x, camera.position.y, camera.position.z, facingDirection.x, facingDirection.y, facingDirection.z)

	for (const place of places) place.before?.()
	renderer.render(scene, camera)

	if (wantSnapshot) {
		// The canvas only holds its pixels until the browser presents the frame, so copy them now.
		const source = renderer.domElement
		const side = Math.min(source.width, source.height)
		print.getContext('2d')!.drawImage(source, (source.width - side) / 2, (source.height - side) / 2, side, side, 0, 0, print.width, print.height)
		wantSnapshot(print.toDataURL('image/jpeg', 0.88))
		wantSnapshot = null
	}
	input.endFrame()
})

void boot()
