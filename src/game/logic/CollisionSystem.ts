import { vec3 } from "gl-matrix";

export type Collider =
    | { shape: "circle"; x: number; z: number; radius: number }
    | { shape: "cylinder"; x: number; z: number; radius: number; minY: number; maxY: number };

// the lake is at y = 0, the rest of the ground is a bit higher
export function getGroundHeight(x: number, z: number): number {
    const lakeX = 18;
    const lakeZ = 14.5;
    const lakeRadius = 6.5;

    if (Math.hypot(x - lakeX, z - lakeZ) < lakeRadius) {
        return 0;
    }
    return 0.31;
}

export class CollisionSystem {

    private playerRadius = 0.45;
    private playerHeight = 1;

    readonly bounds = { minX: -30, maxX: 30, minZ: -30, maxZ: 30 };

    readonly obstacles: Collider[];

    constructor(colliders: Collider[]) {
        // the circle in the middle is the house
        this.obstacles = [...colliders, { shape: "circle", x: 0, z: 0, radius: 2.6 }];
    }

    canOccupy(x: number, z: number, y = 0): boolean {

        // check boundaries
        if (
            x - this.playerRadius < this.bounds.minX ||
            x + this.playerRadius > this.bounds.maxX ||
            z - this.playerRadius < this.bounds.minZ ||
            z + this.playerRadius > this.bounds.maxZ
        ) {
            return false;
        }

        for (const obstacle of this.obstacles) {

            // a cylinder has a height, so it only blocks between its bottom and top
            /*
            if (obstacle.shape === "cylinder" && (y < obstacle.minY - 1 || y > obstacle.maxY)) {
                continue;
            }*/
               // two cylinders only collide if their height ranges overlap
            if (obstacle.shape === "cylinder") {
                const feet = y;
                const head = y + this.playerHeight;

                if (head < obstacle.minY || feet > obstacle.maxY) {
                    continue;
                }
            }

            const dx = x - obstacle.x;
            const dz = z - obstacle.z;

            const distanceSquared = dx * dx + dz * dz;

            const minimumDistance =
                this.playerRadius + obstacle.radius;

            if (distanceSquared < minimumDistance * minimumDistance) {
                return false;
            }
        }

        return true;
    }

// horiz movement
    move(currentPosition: vec3, movementX: number, movementZ: number): vec3 {

        let x = currentPosition[0];
        let z = currentPosition[2];

        const candidateX = x + movementX;

        if (this.canOccupy(candidateX, z, currentPosition[1])) {
            x = candidateX;
        }

        const candidateZ = z + movementZ;

        if (this.canOccupy(x, candidateZ, currentPosition[1])) {
            z = candidateZ;
        }

        return vec3.fromValues(
            x,
            currentPosition[1],
            z
        );
    }
}
