import type * as THREE from 'three'

/**
 * The contract between the models and the game.
 *
 * Conventions shared by every model:
 * - 1 unit is 1 metre and the model is the size of the real object. Y is up.
 * - The origin of `group` is on the ground: y = 0 is the surface the object stands on.
 * - The side a person uses, or the direction a vehicle travels, faces +Z. Facing +Z, left is +X.
 * - Clickable parts carry `userData.part` (set it with `tag` from kit.ts). The game reports the
 *   nearest tagged ancestor of whatever was clicked, so tag the moving part, not its children.
 * - An eye anchor is an empty Object3D placed where a person's eyes would be and oriented like
 *   a camera: it looks down its own -Z with +Y up (make it with `anchor` from kit.ts).
 * - A model only moves when one of its methods is called. `update` runs once a frame for
 *   anything that runs by itself, such as blinking lights and fans.
 */
export interface Model {
	group: THREE.Group
	/** t is seconds since the game started, dt the seconds since the last frame. */
	update(t: number, dt: number): void
}

/** A surface the game draws on. After drawing on `canvas`, the game sets `texture.needsUpdate`. */
export interface Screen {
	canvas: HTMLCanvasElement
	texture: THREE.CanvasTexture
}

/** Steinway & Sons Model D concert grand, lid open on the long stick, with its bench. Keyboard towards +Z. */
export interface Piano extends Model {
	/** Move one key. midi runs from 21 (A0) to 108 (C8); depth from 0 (at rest) to 1 (fully down). */
	setKey(midi: number, depth: number): void
	/** Move a pedal: 0 una corda, 1 sostenuto, 2 sustain. depth from 0 to 1. */
	setPedal(index: number, depth: number): void
	/** An empty object on the music desk, beside the score, where a small object can lie. */
	keySpot: THREE.Object3D
	/** Eye anchor of a player sitting on the bench, looking at the keyboard and the music desk. */
	seat: THREE.Object3D
	// Tagged parts: `key:<midi>` on each key, `sheet` on the score, `pedal:<index>`.
}

/** A DJ booth: two Pioneer CDJ-3000 players either side of a DJM-900NXS2 mixer, headphones, and a PA speaker stack each side. */
export interface Decks extends Model {
	/** Turn a jog wheel to an absolute angle in radians. player 0 is the left CDJ, 1 the right. */
	setJog(player: number, angle: number): void
	/** Light a player's play and cue buttons and its jog ring the way a real CDJ shows playing or paused. */
	setPlaying(player: number, playing: boolean): void
	/**
	 * Move a control. Values run from 0 to 1; knobs and tempo sliders rest at 0.5.
	 * Names: `fader:1`…`fader:4`, `crossfader` (0 is fully left), `trim:<ch>`, `hi:<ch>`, `mid:<ch>`,
	 * `low:<ch>`, `color:<ch>` for mixer channels 1 to 4, `master`, and `tempo:<player>`.
	 * The left CDJ plays into channel 2, the right into channel 3.
	 */
	setControl(name: string, value: number): void
	/** Light a channel's LED level meter. channel is 1 to 4, or 0 for the master meter. level from 0 to 1. */
	setLevel(channel: number, level: number): void
	/** Push every speaker cone outwards. amount from 0 (at rest) to 1 (full excursion). */
	setCone(amount: number): void
	/** The two CDJ touch displays, left then right. */
	screens: [Screen, Screen]
	/** The headphones lying on the booth. The game hides them when the player takes them. */
	headphones: THREE.Object3D
	/** Eye anchor of a DJ standing at the booth, looking down at the mixer. */
	stand: THREE.Object3D
	// Tagged parts: `play:<player>`, `cue:<player>`, `jog:<player>`, `headphones`,
	// and every control under the name `setControl` takes.
}

/** Porsche 911 GT3 R (type 992) race car, left-hand drive, nose towards +Z, origin on the ground midway between the axles. */
export interface Car extends Model {
	/** Everything carried by the suspension. The game pitches and rolls it; the wheels stay on the ground. */
	body: THREE.Object3D
	/** Turn the front wheels and the steering wheel. angle is the road-wheel angle in radians, positive to the left. */
	setSteer(angle: number): void
	/** Roll all four wheels forwards by this many radians. */
	spinWheels(delta: number): void
	setLights(lights: { head?: boolean; brake?: boolean }): void
	/** Swing the driver's door. open from 0 (shut) to 1 (fully open). */
	setDoor(open: number): void
	/** Show what the car is doing on the dash display and its shift lights. speed in km/h, gear 0 for neutral, revs from 0 to 1. */
	setDash(dash: { speed: number; gear: number; revs: number }): void
	/** Eye anchor of the driver, looking ahead over the steering wheel. */
	driverEye: THREE.Object3D
	/** Distance between the axles, and the rolling radius of the tyres, in metres. */
	wheelbase: number
	wheelRadius: number
	// Tagged parts: `door` on the driver's door, `car` on the body.
}

/** Cessna 172S Skyhawk standing on its wheels, nose towards +Z. */
export interface Plane extends Model {
	/** The propeller and spinner, as one object the game can hide and show. It spins around its own Z. */
	propeller: THREE.Object3D
	/** Turn the propeller by this many radians, and fade from solid blades to a blur disc. blur from 0 to 1. */
	spinPropeller(delta: number, blur: number): void
	/** Deflect the control surfaces and the yoke. aileron, elevator and rudder from -1 to 1; flaps from 0 to 1. */
	setControls(controls: { aileron?: number; elevator?: number; rudder?: number; flaps?: number }): void
	/** Swing the pilot's door (left side). open from 0 to 1. */
	setDoor(open: number): void
	/** Open the engine cowling so the engine bay and the battery tray show. open from 0 to 1. */
	setCowl(open: number): void
	/** Switch lights. Beacon and strobes flash by themselves in `update` while on. */
	setLights(lights: { nav?: boolean; beacon?: boolean; strobe?: boolean; landing?: boolean }): void
	/** Empty objects where the game fits found parts: the battery tray, the fuel filler, the pilot's headset hook, the ignition switch. */
	batterySpot: THREE.Object3D
	fuelSpot: THREE.Object3D
	headsetSpot: THREE.Object3D
	keySpot: THREE.Object3D
	/** Eye anchor of the pilot in the left seat, looking ahead over the instrument panel. */
	pilotEye: THREE.Object3D
	// Tagged parts: `door` on the pilot's door, `propeller`, `cowl`, `plane` on the airframe.
}

/** Sony A6700 with a standard zoom lens, on a photo tripod at standing eye height. The lens points towards +Z. */
export interface Camera extends Model {
	/** Pan and tilt the tripod head. Radians; positive yaw turns the lens to the left, positive pitch tilts it up. */
	setAim(yaw: number, pitch: number): void
	/** Turn the zoom ring and extend the barrel. zoom from 0 (wide) to 1 (long). */
	setZoom(zoom: number): void
	/** Press the shutter button. depth from 0 to 1. */
	setShutter(depth: number): void
	/** Show a picture on the rear LCD, or pass null to switch it off. */
	setLiveView(texture: THREE.Texture | null): void
	/** Eye anchor at the front of the lens, looking where the lens looks. It follows `setAim`. */
	lens: THREE.Object3D
	/** Eye anchor of a person standing behind the camera, looking at the rear LCD. */
	operator: THREE.Object3D
	// Tagged parts: `shutter` on the shutter button, `zoom` on the zoom ring, `camera` on the body.
}

/** A 42U server rack: UPS, GPU servers, storage, switch, patch panel, and a pull-out console with a screen and keyboard. Front towards +Z. */
export interface Rack extends Model {
	/** How hard the GPUs are working, from 0 to 1. Drives fan speed and how busy the LEDs are. */
	setLoad(load: number): void
	/** Switch mains power. Off, the fans spin down and only the UPS and its LEDs stay lit. */
	setPower(on: boolean): void
	/** The console's LCD. */
	console: Screen
	/** The UPS battery module, with a handle, as one object the game can hide when the player takes it. */
	battery: THREE.Object3D
	/** Eye anchor of a person standing at the pulled-out console, looking at its screen. */
	consoleEye: THREE.Object3D
	// Tagged parts: `console` on the console drawer, `gpu:<index>` on each GPU, `battery`.
}

/** An adult male German shepherd, about 64 cm at the withers, standing on all four feet. Nose towards +Z, origin on the ground under the middle of the body. */
export interface Dog extends Model {
	/**
	 * Move the legs and body. The game calls this every frame.
	 * - distance: how far the dog went forwards since the last call, in metres. The legs advance
	 *   through their cycle by this much, so the feet do not slide on the ground.
	 * - pace: its speed in metres per second. 0 is standing still, about 1.5 a walk, 4 a trot,
	 *   9 and more a gallop; blend between the gaits.
	 * - lean: how hard it is turning, from -1 (to its right) to 1 (to its left). The spine bends
	 *   and the body banks into the turn.
	 */
	move(distance: number, pace: number, lean: number): void
	/** Sit on the haunches with the front legs straight. amount from 0 (standing) to 1 (sitting). */
	setSit(amount: number): void
	/** Turn the head and neck from straight ahead. Radians; positive yaw is to its left, positive pitch is up. About 1.2 either way. */
	setLook(yaw: number, pitch: number): void
	/** The tail. wag from -1 to 1 swings it from side to side; lift from 0 (hanging, as at rest) to 1 (carried level with the back). */
	setTail(wag: number, lift: number): void
	/** Open the jaw, from 0 (shut) to 1 (wide). About 0.45 holds a tennis ball. */
	setJaw(open: number): void
	/** The ears, from 0 (laid back) to 1 (pricked). */
	setEars(up: number): void
	/** An empty object between the jaws, just behind the canines, where a carried tennis ball sits. It follows the head and the jaw. */
	mouth: THREE.Object3D
	// `update` breathes, blinks, and pants when the jaw is open.
	// Tagged parts: `dog` on the whole animal.
}
