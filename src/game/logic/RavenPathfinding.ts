import { vec3 } from "gl-matrix";

type Obstacle = { x: number; z: number; radius: number };
type Point = { x: number; z: number };
type Bounds = { minX: number; maxX: number; minZ: number; maxZ: number };

export class RavenPathfinding {
    private readonly obstacles: readonly Obstacle[];
    private readonly bounds: Bounds;
    private readonly radius: number;

    constructor(obstacles: readonly Obstacle[], bounds: Bounds, radius = 0.6) {
        this.obstacles = obstacles;
        this.bounds = bounds;
        this.radius = radius;
    }

    // Test the whole flight segment, including the space between grid points.
    private clear(a: Point, b: Point, clearance = this.radius): boolean {
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const lengthSquared = dx * dx + dz * dz;

        for (const obstacle of this.obstacles) {
            const projection = (obstacle.x - a.x) * dx + (obstacle.z - a.z) * dz;
            const t = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1, projection / lengthSquared));
            const x = a.x + t * dx - obstacle.x;
            const z = a.z + t * dz - obstacle.z;
            if (x * x + z * z <= (obstacle.radius + clearance) ** 2) {
                return false;
            }
        }
        return true;
    }

    private inside(point: Point): boolean {
        return point.x >= this.bounds.minX + this.radius &&
            point.x <= this.bounds.maxX - this.radius &&
            point.z >= this.bounds.minZ + this.radius &&
            point.z <= this.bounds.maxZ - this.radius;
    }

    findPath(from: vec3, target: vec3, reach = 0): vec3[] | null {
        const start = { x: from[0], z: from[2] };
        const goal = { x: target[0], z: target[2] };
        if (!this.inside(start) || !this.clear(start, start) ||
            !Number.isFinite(goal.x) || !Number.isFinite(goal.z) ||
            !Number.isFinite(reach) || reach < 0) {
            return null;
        }

        const distance = (p: Point) => Math.hypot(goal.x - p.x, goal.z - p.z);
        const waypoint = (p: Point) => vec3.fromValues(p.x, from[1], p.z);
        const finish = (p: Point): Point => {
            const totalDistance = distance(p);

            if (totalDistance <= reach) {
                return p;
            }

            const fraction = 1 - reach / totalDistance;

            return {
                x: p.x + (goal.x - p.x) * fraction,
                z: p.z + (goal.z - p.z) * fraction
            };
        };

        const end = finish(start);
        if (this.inside(end) && this.clear(start, end) && this.clear(end, goal, 0)) {
            return distance(start) <= reach + 0.00001 ? [] : [waypoint(end)];
        }

        type Node = Point & { cost: number; score: number; parent?: Node };
        const open = new Set<Node>();
        const best = new Map<string, Node>();

        const visit = (x: number, z: number, parent?: Node) => {
            const point = { x, z };
            const previous = parent ?? start;
            const cost = (parent?.cost ?? 0) + Math.hypot(x - previous.x, z - previous.z);
            const key = x + "," + z;
            const known = best.get(key);
            if ((known && known.cost <= cost) || !this.inside(point) || !this.clear(previous, point)) {
                return;
            }
            if (known) {
                open.delete(known);
            }
            const score = cost + Math.max(0, distance(point) - reach);
            const node = { x, z, cost, score, parent };
            best.set(key, node);
            open.add(node);
        };

        for (let x = Math.floor(start.x) - 1; x <= Math.ceil(start.x) + 1; x++) {
            for (let z = Math.floor(start.z) - 1; z <= Math.ceil(start.z) + 1; z++) {
                visit(x, z);
            }
        }

        while (open.size > 0) {
            let current: Node | undefined;
            for (const node of open) {
                if (!current || node.score < current.score) {
                    current = node;
                }
            }
            if (!current) break;
            open.delete(current);

            const last = finish(current);
            if (distance(current) <= reach + Math.SQRT2 && this.inside(last) &&
                this.clear(current, last) && this.clear(last, goal, 0)) {
                const path: Point[] = [last];
                for (let node: Node | undefined = current; node; node = node.parent) {
                    if (!this.clear(node.parent ?? start, path[0])) {
                        path.unshift(node);
                    }
                }
                return path.map(waypoint);
            }

            for (let dx = -1; dx <= 1; dx++) {
                for (let dz = -1; dz <= 1; dz++) {
                    if (dx !== 0 || dz !== 0) {
                        visit(current.x + dx, current.z + dz, current);
                    }
                }
            }
        }
        return null;
    }
}
