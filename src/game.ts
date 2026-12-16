import type * as THREE from 'three'
import type { AudioEngine } from './audio'
import type { Hud } from './hud'
import type { Input } from './input'
import type { Player } from './player'
import type { Track } from './world/track'

/** Where the view is and how wide it sees. Controllers write one every frame. */
export interface Pose {
	position: THREE.Vector3
	quaternion: THREE.Quaternion
	fov: number
}

/**
 * Whatever currently owns the view and the controls: sitting at the piano, looking through the
 * camera, driving, flying. With no controller the player is walking.
 */
export interface Controller {
	/** True when the mouse steers (driving, flying, the viewfinder); false when it is a cursor on the scene. */
	capture: boolean
	update(dt: number, pose: Pose): void
	/** Return true when the key was used. */
	key?(code: string, down: boolean): boolean
	/** A click on a tagged part, or '' when it hit nothing tagged. */
	click?(part: string, hit: THREE.Intersection | null): void
	press?(part: string, hit: THREE.Intersection | null): void
	drag?(dx: number, dy: number): void
	release?(): void
	wheel?(delta: number): void
	/** There is nothing to step back from here, so the way-out button never shows. */
	fixed?: boolean
	/** What the way-out button does here, when that is more than stepping back. */
	back?(): void
	leave?(): void
}

export interface Collider {
	x: number
	z: number
	r: number
}

/** One of the things standing in the world. */
export interface Place {
	/** Everything of this place that can be clicked. */
	root: THREE.Object3D
	/** Roughly where it is and how big, to decide when it is worth testing clicks against it. */
	centre: THREE.Vector3
	radius: number
	colliders: Collider[]
	/** distance is how far the viewer is from the place, in metres. */
	update(t: number, dt: number, distance: number): void
	/** Runs just before the frame is drawn, for anything that needs to draw a picture of its own. */
	before?(): void
	/** Whether the player, on foot, can use this part right now. */
	usable(part: string): boolean
	/** The player, on foot, used a part within reach. */
	use(part: string, hit: THREE.Intersection): void
}

export const PARTS = ['propeller', 'battery', 'fuel', 'key', 'headset'] as const
export type Part = (typeof PARTS)[number]
/** A part is still out in the world, in the player's hands, or back on the plane. */
export type PartState = 'missing' | 'held' | 'fitted'

export interface Game {
	scene: THREE.Scene
	camera: THREE.PerspectiveCamera
	renderer: THREE.WebGLRenderer
	audio: AudioEngine
	input: Input
	hud: Hud
	track: Track
	player: Player
	parts: Record<Part, PartState>
	/** Seconds since the game started. */
	time: number
	/** The objects the player is carrying, hidden until the plane takes them. */
	carried: Partial<Record<Part, THREE.Object3D>>
	/** Pick a part up. The object, if there is one, disappears into the player's hands. */
	take(part: Part, object?: THREE.Object3D): void
	/** Put a part on the plane. */
	fit(part: Part): void
	/** Tell every place that something happened, such as a word typed at the console. */
	signal(name: string): void
	listen(name: string, heard: () => void): void
	/** Hand the view to a controller, or pass null to go back to walking. seconds is how long the view takes to get there. */
	control(controller: Controller | null, seconds?: number): void
	controller(): Controller | null
	/** Every circle in the world that blocks the way. */
	colliders(): Collider[]
	/** Ripples on the water at a point. */
	ripple(x: number, z: number, strength?: number): void
	/** Fade the whole picture to white (1) or back (0). */
	veil(amount: number, seconds: number): Promise<void>
	/** Photograph the next frame; resolves with a JPEG data URL. */
	snapshot(): Promise<string>
	/** Run something every frame until it returns false. */
	animate(step: (dt: number) => boolean): void
}
