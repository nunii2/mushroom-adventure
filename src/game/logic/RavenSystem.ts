import { mat4, quat, vec3, vec4 } from "gl-matrix";
import type { Transform } from "../../components/Transform.ts";
import type { CollisionSystem } from "./CollisionSystem.ts";
import { RavenPathfinding } from "./RavenPathfinding.ts";

enum RavenState {
    PERCHED,
    TAKEOFF,
    FLYING,
    WINDUP,
    DIVE,
    ESCAPE,
    COOLDOWN
}

export class RavenSystem {
    private state = RavenState.PERCHED;
    private elapsed = 0;
    private branch = 0;
    private origin: vec3;
    private strike = vec3.create();
    private route: vec3[] = [];
    private replan = 0;
    private readonly navigation: RavenPathfinding;
    private readonly bird: Transform;
    private readonly perches: vec3[];
    private readonly detectionRadius = 12;
    private readonly speed = 19;
    private readonly attackRange = 2.5;
    private readonly windupDuration = 0.45;
    private readonly diveDuration = 0.19;

    constructor(bird: Transform, perches: vec3[], collisions: CollisionSystem) {
        if (perches.length < 2) throw new Error("The raven needs two different perches.");
        this.bird = bird;
        this.perches = perches;
        this.navigation = new RavenPathfinding(collisions.obstacles, collisions.bounds);
        this.origin = vec3.clone(perches[0]);
        bird.location = vec3.clone(this.origin);
        bird.scale = vec3.fromValues(1, 1, 1);
    }

    private enter(state: RavenState): void {
        this.state = state;
        this.elapsed = 0;
        this.origin = vec3.clone(this.bird.location);
        this.replan = 0;
        if (state === RavenState.ESCAPE) {
            // A nonzero offset always sends the bird to another tree.
            const offset = 1 + Math.floor(Math.random() * (this.perches.length - 1));
            this.branch = (this.branch + offset) % this.perches.length;
        }
    }

    private visible(camera: Transform, projection: mat4): boolean {
        // The player camera is unparented. Its local matrix already includes
        // this frame's follow movement before the world matrices are computed.
        const view = mat4.invert(mat4.create(), camera.localMatrix);
        if (!view) return false;
        const [x, y, z] = this.bird.location;
        const clip = vec4.fromValues(x, y + 1, z, 1);
        vec4.transformMat4(clip, clip, view);
        vec4.transformMat4(clip, clip, projection);
        const w = clip[3];
        return w > 0 && Math.abs(clip[0]) <= w && Math.abs(clip[1]) <= w &&
            clip[2] >= 0 && clip[2] <= w;
    }

    // The current model faces +Z and has no skeletal animation clips.
    private face(target: vec3, pitch = 0, bank = 0): void {
        const p = this.bird.location;
        const yaw = Math.atan2(target[0] - p[0], target[2] - p[2]);
        const rotation = quat.rotateY(quat.create(), quat.create(), yaw);
        quat.rotateX(rotation, rotation, pitch);
        this.bird.rotation = quat.rotateZ(rotation, rotation, bank);
    }

    // Return true exactly once on impact so the caller can empty the basket.
    update(dt: number, player: vec3, hasMushrooms: boolean, camera: Transform, projection: mat4): boolean {
        const p = this.bird.location;
        const distance = Math.hypot(player[0] - p[0], player[2] - p[2]);
        this.elapsed += dt;
        const time = this.elapsed;

        switch (this.state) {
            case RavenState.PERCHED:
                if (hasMushrooms && distance <= this.detectionRadius && this.visible(camera, projection)) {
                    this.enter(RavenState.TAKEOFF);
                }
                break;

            case RavenState.TAKEOFF: {
                const t = Math.min(1, time / 0.8);
                this.face(player, -0.5 * Math.sin(Math.PI * t));
                this.bird.location = vec3.fromValues(p[0], this.origin[1] + 1.5 * t * t, p[2]);
                if (t === 1) this.enter(RavenState.FLYING);
                break;
            }

            case RavenState.FLYING: {
                if (!hasMushrooms) {
                    this.enter(RavenState.ESCAPE);
                    break;
                }
                this.replan -= dt;
                // Aim inside attack range so a walking target cannot keep
                // moving the last waypoint away just before the raven arrives.
                const inRange = distance <= this.attackRange;
                if (inRange || this.replan <= 0 || !this.route.length) {
                    const path = this.navigation.findPath(p, player, inRange ? this.attackRange : 1);
                    if (!path) {
                        this.enter(RavenState.ESCAPE);
                        break;
                    }
                    this.route = path;
                    this.replan = 0.2;
                }
                const next = this.route[0];
                if (!next) {
                    vec3.set(this.strike, player[0], 0, player[2]);
                    this.enter(RavenState.WINDUP);
                    break;
                }
                const length = Math.hypot(next[0] - p[0], next[2] - p[2]);
                const t = Math.min(1, this.speed * dt / Math.max(length, 0.0001));
                const position = vec3.lerp(vec3.create(), p, next, t);
                position[1] = Math.max(2.4 + 0.12 * Math.sin(time * 10), p[1] - dt * 5);
                this.face(next, 0.4, 0.12 * Math.sin(time * 8));
                this.bird.location = position;
                if (t === 1) this.route.shift();
                break;
            }

            case RavenState.WINDUP: {
                // Track the player until the instant the dive begins.
                const t = Math.min(1, time / this.windupDuration);
                this.face(player, -0.35);
                this.bird.location = vec3.fromValues(p[0], this.origin[1] + 0.45 * Math.sin(Math.PI * t), p[2]);
                if (t < 1) {
                    vec3.set(this.strike, player[0], 0, player[2]);
                    break;
                }

                // Interpolate the lock point if this frame spans both phases.
                const overshoot = time - this.windupDuration;
                vec3.lerp(this.strike, this.strike, player, 1 - overshoot / dt);
                this.strike[1] = 0;
                this.enter(RavenState.DIVE);
                this.elapsed = overshoot;
                // Apply the rest of this frame to the dive.
            }
            case RavenState.DIVE: {
                const t = Math.min(1, this.elapsed / this.diveDuration);
                this.face(this.strike, -0.35 + t * 1.1);
                this.bird.location = vec3.lerp(vec3.create(), this.origin, this.strike, t);
                if (t === 1) {
                    this.enter(RavenState.ESCAPE);
                    return hasMushrooms && vec3.distance(player, this.strike) <= 1.2;
                }
                break;
            }

            case RavenState.ESCAPE: {
                // Climb above the canopy, cross to a new tree, then descend.
                const destination = this.perches[this.branch];
                const t = Math.min(1, time / 5);
                const across = Math.min(1, Math.max(0, (t - 0.25) * 2));
                const position = vec3.lerp(vec3.create(), this.origin, destination, across);
                if (t < 0.25) position[1] = this.origin[1] + (26 - this.origin[1]) * t * 4;
                else if (t <= 0.75) position[1] = 26;
                else position[1] = destination[1] + (26 - destination[1]) * (1 - t) * 4;
                this.face(destination, t < 0.25 ? -0.7 : 0.35);
                this.bird.location = position;
                if (t === 1) {
                    this.bird.rotation = quat.create();
                    this.enter(RavenState.COOLDOWN);
                }
                break;
            }

            case RavenState.COOLDOWN:
                if (time >= 15) this.enter(RavenState.PERCHED);
                break;
        }
        return false;
    }
}
