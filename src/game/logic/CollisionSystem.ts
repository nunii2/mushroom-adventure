import { vec3 } from "gl-matrix";

type CircleCollider = {
    x: number;
    z: number;
    radius: number;
};

export class CollisionSystem {

    private playerRadius = 0.45;

    // ground boundaries
    private worldMinX = -49;
    private worldMaxX = 49;
    private worldMinZ = -49;
    private worldMaxZ = 49;

    // tree collison
    private obstacles: CircleCollider[] = [
        { x: 5, z: -17, radius: 2 },
        { x: -15, z: -9, radius: 2 },
        { x: 16, z: 10, radius: 2 },
        {x: 8, z: 8, radius: 1}
    ];

    private canOccupy(x: number, z: number): boolean {

        // check boundaries
        if (
            x - this.playerRadius < this.worldMinX ||
            x + this.playerRadius > this.worldMaxX ||
            z - this.playerRadius < this.worldMinZ ||
            z + this.playerRadius > this.worldMaxZ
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
