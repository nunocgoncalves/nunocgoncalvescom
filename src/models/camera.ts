// A Sony A6700 with a standard zoom, on a carbon tripod with a ball head.
// The parts are drawn in millimetres in src/models/camera/ and assembled here in metres.
import * as THREE from 'three'
import type { Camera } from './api'
import { anchor, mergeStatic, tag } from './kit'
import { buildBody } from './camera/body'
import { ZOOM_REACH, ZOOM_TURN, buildLens } from './camera/lens'
import { createMaterials } from './camera/materials'
import { place } from './camera/parts'
import { BALL_Y, PLATE_Y, buildTripod } from './camera/tripod'

const MM = 0.001
/** Height of the lens axis, and how far the mount sits in front of the tripod screw. */
const AXIS_Y = PLATE_Y + 34.5
const MOUNT_Z = 22
const SHUTTER_TRAVEL = 1.1

/** A child of `parent` that is drawn in millimetres, with its origin at (x, y, z) millimetres. */
function millimetres(parent: THREE.Object3D, x = 0, y = 0, z = 0): THREE.Group {
	const group = new THREE.Group()
	group.scale.setScalar(MM)
	group.position.set(x * MM, y * MM, z * MM)
	parent.add(group)
	return group
}

function moving(parent: THREE.Object3D, part?: string): THREE.Group {
	const group = new THREE.Group()
	if (part) tag(group, part)
	else group.userData.dynamic = true
	parent.add(group)
	return group
}

export function buildCamera(): Camera {
	const { m, cells } = createMaterials()
	const group = new THREE.Group()

	// Everything above the ball turns about its centre: `pan` about the column, `tilt` up and down.
	const pan = moving(group)
	pan.position.y = BALL_Y * MM
	const tilt = moving(pan)
	buildTripod(millimetres(group), millimetres(pan, 0, -BALL_Y), millimetres(tilt, 0, -BALL_Y), m, cells)

	const cam = moving(tilt, 'camera')
	cam.position.set(0, (AXIS_Y - BALL_Y) * MM, MOUNT_Z * MM)
	const zoomRing = moving(cam, 'zoom')
	const barrel = moving(cam)
	const shutter = moving(cam, 'shutter')
	const fixed = millimetres(cam)
	const body = buildBody(fixed, millimetres(shutter), m, cells)
	place(shutter, [body.shutterAt.x * MM, body.shutterAt.y * MM, body.shutterAt.z * MM], body.shutterAxis)
	const shutterRest = shutter.position.clone()
	buildLens(fixed, millimetres(zoomRing), millimetres(barrel), m, cells)

	const lens = anchor(barrel, new THREE.Vector3(0, 0, 0.1), new THREE.Vector3(0, 0, 1))
	// The operator stands behind the camera and turns with it as it pans, to keep the monitor in view.
	const monitor = new THREE.Vector3(-0.004, (AXIS_Y - 9.25 - BALL_Y) * MM, (MOUNT_Z - 45) * MM)
	const operator = anchor(pan, new THREE.Vector3(-0.004, (AXIS_Y + 60 - BALL_Y) * MM, monitor.z - 0.34), monitor)

	for (const root of [shutter, zoomRing, barrel, cam, tilt, pan, group]) mergeStatic(root)

	return {
		group,
		lens,
		operator,
		update() {},
		setAim(yaw, pitch) {
			pan.rotation.y = yaw
			tilt.rotation.x = -pitch
		},
		setZoom(zoom) {
			const amount = THREE.MathUtils.clamp(zoom, 0, 1)
			zoomRing.rotation.z = amount * ZOOM_TURN
			barrel.position.z = amount * ZOOM_REACH * MM
		},
		setShutter(depth) {
			shutter.position.copy(shutterRest).addScaledVector(body.shutterAxis, -THREE.MathUtils.clamp(depth, 0, 1) * SHUTTER_TRAVEL * MM)
		},
		setLiveView(texture) {
			m.lcd.emissiveMap = texture ?? m.blank
			m.lcd.emissiveIntensity = texture ? 0.9 : 0
		},
	}
}
