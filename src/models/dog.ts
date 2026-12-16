// An adult male German shepherd, 64 cm at the withers. Two skinned meshes (the coat, and the wet
// parts: eyes, teeth, tongue, claws) on one skeleton of 36 bones. The shape is sculpted in
// src/models/dog/shape.ts and the movement is in src/models/dog/pose.ts.
import * as THREE from 'three'
import type { Dog } from './api'
import { tag } from './kit'
import { furMaterial, paint, wetMaterial } from './dog/coat'
import { ears, lids, placeEye, wetParts } from './dog/parts'
import { createPose } from './dog/pose'
import { B, BONES, PARENT, REST } from './dog/rig'
import { meshVolume } from './dog/sculpt'
import { ALLOW, PAW_TOP, bodyPrims, eyeSockets, headSide, jawPrims } from './dog/shape'
import { Builder } from './dog/skin'

export function buildDog(): Dog {
	const group = tag(new THREE.Group(), 'dog')

	const body = bodyPrims()
	eyeSockets(body, placeEye(body))

	// The skin: the body coarsely, the head and the paws finely, overlapping a little where they meet.
	const fur = new Builder(40000, 150000)
	const lap = 0.012
	fur.half(
		meshVolume(body, { x1: 0.2, y0: 0.02, y1: 0.9, z0: -0.78, z1: 0.52, h: 0.0125, keep: (_x, y, z) => y > PAW_TOP - lap && headSide(y, z) < lap }, BONES, ALLOW),
		paint,
	)
	fur.half(meshVolume(body, { x1: 0.1, y0: 0.6, y1: 0.84, z0: 0.3, z1: 0.68, h: 0.006, keep: (_x, y, z) => headSide(y, z) > -lap }, BONES, ALLOW), paint)
	fur.half(meshVolume(body, { x1: 0.16, y0: -0.01, y1: PAW_TOP + 0.03, z0: 0.17, z1: 0.32, h: 0.006, keep: (_x, y) => y < PAW_TOP + lap }, BONES, ALLOW), paint)
	fur.half(meshVolume(body, { x1: 0.16, y0: -0.01, y1: PAW_TOP + 0.03, z0: -0.41, z1: -0.26, h: 0.006, keep: (_x, y) => y < PAW_TOP + lap }, BONES, ALLOW), paint)
	fur.half(meshVolume(jawPrims(), { x1: 0.07, y0: 0.61, y1: 0.75, z0: 0.4, z1: 0.65, h: 0.006 }, BONES, ALLOW), paint)
	ears(fur)
	lids(fur)
	const wet = new Builder(1500, 6000)
	wetParts(wet)

	const bones: THREE.Bone[] = []
	const inverses: THREE.Matrix4[] = []
	for (let i = 0; i < BONES; i++) {
		const bone = new THREE.Bone()
		const parent = PARENT[i]
		const [x, y, z] = REST[i]
		if (parent < 0) bone.position.set(x, y, z)
		else {
			bone.position.set(x - REST[parent][0], y - REST[parent][1], z - REST[parent][2])
			bones[parent].add(bone)
		}
		bones.push(bone)
		inverses.push(new THREE.Matrix4().makeTranslation(-x, -y, -z))
	}
	for (const [name, index] of Object.entries(B)) bones[index].name = name

	const skeleton = new THREE.Skeleton(bones, inverses)
	const coat = new THREE.SkinnedMesh(fur.geometry(), furMaterial())
	coat.add(bones[B.hips])
	const smooth = new THREE.SkinnedMesh(wet.geometry(), wetMaterial())
	for (const mesh of [coat, smooth]) {
		mesh.bind(skeleton, new THREE.Matrix4())
		// The pose moves the skin well outside its rest shape; never cull by the rest shape.
		mesh.boundingSphere = mesh.geometry.boundingSphere!.clone()
		mesh.geometry.computeBoundingBox()
		mesh.boundingBox = mesh.geometry.boundingBox!.clone()
		group.add(mesh)
	}

	const mouth = new THREE.Object3D()
	bones[B.head].add(mouth)
	const pose = createPose(bones, mouth)

	return { group, mouth, ...pose }
}
