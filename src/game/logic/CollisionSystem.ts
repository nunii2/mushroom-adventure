import { vec3 } from "gl-matrix";

type CircleCollider = {
    x: number;
    z: number;
    radius: number;
};

export class CollisionSystem {

    private playerRadius = 0.45;

    // ground boundaries
    readonly bounds = { minX: -30, maxX: 30, minZ: -30, maxZ: 30 };

    readonly obstacles: CircleCollider[];

    constructor(treePositions: vec3[]) {
        this.obstacles = treePositions.map(([x, , z]) => ({ x, z, radius: 0.5 }));
        this.obstacles.push({ x: 0, z: 0, radius: 2.6 });
    }

    canOccupy(x: number, z: number): boolean {

        // check boundaries
        if (
            x - this.playerRadius < this.bounds.minX ||
            x + this.playerRadius > this.bounds.maxX ||
            z - this.playerRadius < this.bounds.minZ ||
            z + this.playerRadius > this.bounds.maxZ
        ) {
            return false;
        }

        // Check collisions with obstacles.
        for (const obstacle of this.obstacles) {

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

        if (this.canOccupy(candidateX, z)) {
            x = candidateX;
        }

        const candidateZ = z + movementZ;

        if (this.canOccupy(x, candidateZ)) {
            z = candidateZ;
        }

        return vec3.fromValues(
            x,
            currentPosition[1],
            z
        );
    }
}
