import { mat4, quat, vec3, vec4 } from "gl-matrix";
import type { Transform } from "../../components/Transform.ts";
import type { CollisionSystem } from "./CollisionSystem.ts";
import { RavenPathfinding } from "./RavenPathfinding.ts";
import { soundSystem } from "../audio/SoundSystem.ts";
import { playAnimation } from "../../systems/AnimationSystem.ts";
import type { Entity } from "../../Entity.ts";
import type { Scene } from "../../Scene.ts";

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

    private readonly scene: Scene;
    private readonly raven: Entity;

    constructor(scene: Scene, raven: Entity, bird: Transform, perches: vec3[], collisions: CollisionSystem) {

        this.scene = scene;
        this.raven = raven;

        if (perches.length < 2) throw new Error("The raven needs two different perches.");
        this.bird = bird;
        this.perches = perches;
        this.navigation = new RavenPathfinding(
            // the raven flies above the rocks
            collisions.obstacles.filter((o) => o.shape === "cylinder" || (o.x === 0 && o.z === 0)),
            collisions.bounds
        );
        this.origin = vec3.clone(perches[0]);

        bird.location = vec3.clone(this.origin);
        bird.scale = vec3.fromValues(0.85, 0.85, 0.85);

    }

    private enter(state: RavenState): void {
        this.state = state;
        this.elapsed = 0;
        this.origin = vec3.clone(this.bird.location);
        this.replan = 0;

        /*
        if (state === RavenState.DIVE) {
            playAnimation(this.scene, this.raven, "Atack");
        }*/

        if (state === RavenState.ESCAPE) {
            const offset = 1 + Math.floor(Math.random() * (this.perches.length - 1));
            this.branch = (this.branch + offset) % this.perches.length;
        }
    }

    private visible(camera: Transform, projection: mat4): boolean {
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

    private face(target: vec3, pitch = 0, bank = 0): void {
        const position = this.bird.location;

        const dx = target[0] - position[0];
        const dz = target[2] - position[2];

        const yaw = Math.atan2(dx, dz);

        const rotation = quat.create();

        quat.rotateY(rotation, rotation, yaw);
        quat.rotateX(rotation, rotation, pitch);
        quat.rotateZ(rotation, rotation, bank);

        this.bird.rotation = rotation;
    }

    update(dt: number, player: vec3, hasMushrooms: boolean, camera: Transform, projection: mat4): boolean {
        const p = this.bird.location;
        const distance = Math.hypot(player[0] - p[0], player[2] - p[2]);
        this.elapsed += dt;
        const time = this.elapsed;

        switch (this.state) {
            case RavenState.PERCHED:
                if (hasMushrooms && distance <= this.detectionRadius && this.visible(camera, projection)) {
                    soundSystem.playRaven();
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
                const t = Math.min(1, time / this.windupDuration);
                this.face(player, -0.35);
                this.bird.location = vec3.fromValues(p[0], this.origin[1] + 0.45 * Math.sin(Math.PI * t), p[2]);
                if (t < 1) {
                    vec3.set(this.strike, player[0], 0, player[2]);
                    break;
                }

                const overshoot = time - this.windupDuration;
                vec3.lerp(this.strike, this.strike, player, 1 - overshoot / dt);
                this.strike[1] = 0;
                this.enter(RavenState.DIVE);
                this.elapsed = overshoot;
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
                const destination = this.perches[this.branch];
                const position = vec3.clone(this.origin);
                const flightHeight = 26;

                if (time < 1.25) {
                    const t = time / 1.25;

                    position[1] = this.origin[1] +
                        (flightHeight - this.origin[1]) * t;

                    this.face(destination, -0.7);
                } else if (time < 3.75) {
                    const t = (time - 1.25) / 2.5;

                    vec3.lerp(position, this.origin, destination, t);
                    position[1] = flightHeight;

                    this.face(destination, 0.35);
                } else {
                    const t = Math.min(1, (time - 3.75) / 1.25);

                    vec3.copy(position, destination);

                    position[1] = flightHeight +
                        (destination[1] - flightHeight) * t;

                    this.face(destination, 0.35);
                }

                this.bird.location = position;

                if (time >= 5) {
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
