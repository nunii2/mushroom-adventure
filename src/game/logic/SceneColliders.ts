import { vec3 } from "gl-matrix";
import { Mesh } from "../../components/Mesh.ts";
import { Transform } from "../../components/Transform.ts";
import type { Scene } from "../../Scene.ts";
import { computeTransforms } from "../../systems/TransformSystem.ts";
import type { Collider } from "./CollisionSystem.ts";

// Builds colliders from the models in the scene, so they always match the forest.

const TREE_PREFIX = "SM_FreeTree";
const ROCK_PREFIX = "Icosphere";
const FLOATS_PER_VERTEX = 11;
// Parts of a tree starting this close to its lowest point count as trunks.
const TRUNK_START = 0.35;
// Height of the slice used to measure the base of a trunk.
const TRUNK_SLICE = 0.1;

export function buildSceneColliders(scene: Scene): Collider[] {
    computeTransforms(scene);
    const colliders: Collider[] = [];

    for (const entity of scene.entities) {
        const isTree = entity.name?.startsWith(TREE_PREFIX);
        const isRock = entity.name?.startsWith(ROCK_PREFIX);
        if (!isTree && !isRock) continue;

        const mesh = entity.getComponent(Mesh);
        const transform = entity.getComponent(Transform);
        if (!mesh || !transform) continue;

        // One entity can hold several separate pieces (all rocks are one mesh).
        const parts: vec3[][] = [];
        for (const primitives of mesh.primitives.values()) {
            for (const primitive of primitives) {
                const points: vec3[] = [];
                for (let i = 0; i < primitive.vertices.length; i += FLOATS_PER_VERTEX) {
                    const point = vec3.fromValues(
                        primitive.vertices[i],
                        primitive.vertices[i + 1],
                        primitive.vertices[i + 2]
                    );
                    points.push(vec3.transformMat4(point, point, transform.worldMatrix));
                }
                parts.push(...splitIntoParts(points, primitive.indices));
            }
        }

        if (isTree) {
            let bottom = Infinity;
            let top = -Infinity;
            for (const part of parts) {
                for (const [, y] of part) {
                    bottom = Math.min(bottom, y);
                    top = Math.max(top, y);
                }
            }

            for (const part of parts) {
                const partBottom = part.reduce((min, p) => Math.min(min, p[1]), Infinity);
                if (partBottom > bottom + TRUNK_START) continue;

                const base = part.filter((p) => p[1] <= partBottom + TRUNK_SLICE);
                colliders.push({ shape: "cylinder", ...footprint(base), minY: bottom, maxY: top });
            }
        } else {
            for (const part of parts) {
                // Ignore the buried half of the rock.
                const visible = part.filter((p) => p[1] >= 0);
                if (visible.length > 0) {
                    colliders.push({ shape: "circle", ...footprint(visible) });
                }
            }
        }
    }

    return colliders;
}

// Circle around the points, seen from above.
function footprint(points: vec3[]) {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const [x, , z] of points) {
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minZ = Math.min(minZ, z);
        maxZ = Math.max(maxZ, z);
    }
    return {
        x: (minX + maxX) / 2,
        z: (minZ + maxZ) / 2,
        radius: (maxX - minX + maxZ - minZ) / 4,
    };
}

// Groups vertices that are connected by triangles.
function splitIntoParts(points: vec3[], indices: ArrayLike<number>): vec3[][] {
    // Vertices are duplicated along UV/normal seams, so merge them by position.
    const ids = new Map<string, number>();
    const welded = points.map((p) => {
        const key = `${p[0].toFixed(3)},${p[1].toFixed(3)},${p[2].toFixed(3)}`;
        if (!ids.has(key)) ids.set(key, ids.size);
        return ids.get(key)!;
    });

    const parent = Array.from({ length: ids.size }, (_, i) => i);
    const find = (i: number): number => {
        while (parent[i] !== i) {
            parent[i] = parent[parent[i]];
            i = parent[i];
        }
        return i;
    };

    for (let i = 0; i < indices.length; i += 3) {
        const a = find(welded[indices[i]]);
        parent[find(welded[indices[i + 1]])] = a;
        parent[find(welded[indices[i + 2]])] = a;
    }

    const parts = new Map<number, vec3[]>();
    points.forEach((point, i) => {
        const root = find(welded[i]);
        if (!parts.has(root)) parts.set(root, []);
        parts.get(root)!.push(point);
    });
    return [...parts.values()];
}
