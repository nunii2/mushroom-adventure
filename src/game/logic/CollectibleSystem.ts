
import { vec3 } from "gl-matrix";
import type { Scene } from "../../Scene.ts";
import type { Entity } from "../../Entity.ts";
import { Transform } from "../../components/Transform.ts";
import { Camera } from "../../components/Camera.ts";
import { Mesh } from "../../components/Mesh.ts";
import { KeyframeAnimations } from "../../components/KeyframeAnimation.ts";
import { GLTFParser } from "../../parsers/GLTFParser.ts";
import { getGroundHeight, type CollisionSystem } from "./CollisionSystem.ts";

type Collectible = {
    transform: Transform;
    entities: Entity[];
    pickedUp: boolean;
    drop?: { start: vec3; end: vec3; elapsed: number };
};

export class CollectibleSystem {
    private scene: Scene;
    private mushroomContent: string;
    private collectibles: Collectible[] = [];

    private pool: Collectible[] = [];
    private readonly visibleParts = new Set(["Body", "Cap", "Cap underside"]);

    constructor(scene: Scene, mushroomContent: string) {
        this.scene = scene;
        this.mushroomContent = mushroomContent;
    }

    async initialize(capacity: number) {
        for (let i = 0; i < capacity; i++) {
            const parser = new GLTFParser();

            await parser.setJson(this.mushroomContent, "data/");

            const collectibleScene = await parser.parseScene(0);

            const root = collectibleScene.getEntityByName("MushroomRig");

            const transform = root.getComponent(Transform);

            transform.scale = vec3.fromValues(0.30, 0.30, 0.30);

            const entities = collectibleScene.entities.filter(
                (entity) => !entity.getComponent(Camera)
            );

            for (const entity of entities) {
                if (!this.visibleParts.has(entity.name ?? "")) {
                    entity.removeComponent(Mesh);
                }

                entity.removeComponent(KeyframeAnimations);

                this.scene.addEntity(entity);
            }

            this.pool.push({
                transform,
                entities,
                pickedUp: false
            });
        }
    }

    // All models need GPU buffers before we take them out of the scene.
    clear() {
        for (const item of this.pool) {
            for (const entity of item.entities) this.scene.removeEntity(entity);
        }
        this.collectibles = [];
    }

    startLevel(count: number, player: vec3, collisions: CollisionSystem) {
        this.clear();

        // Leave at least five units between pickups, even with random offsets.
        const positions: vec3[] = [];
        for (let x = -24; x <= 24; x += 8) {
            for (let z = -24; z <= 24; z += 8) {
                const px = x + Math.random() * 3 - 1.5;
                const pz = z + Math.random() * 3 - 1.5;
                if (Math.hypot(px - player[0], pz - player[2]) < 5) continue;
                if (!collisions.canOccupy(px, pz)) continue;
                positions.push(vec3.fromValues(px, getGroundHeight(px, pz), pz));
            }
        }

        this.collectibles = this.pool.slice(0, count);
        for (const item of this.collectibles) {
            const index = Math.floor(Math.random() * positions.length);
            item.transform.location = positions.splice(index, 1)[0];
            item.pickedUp = false;
            item.drop = undefined;
            for (const entity of item.entities) this.scene.addEntity(entity);
        }
    }

    scatter(player: vec3, collisions: CollisionSystem): void {
        const carried = this.collectibles.filter(item => item.pickedUp);
        const angle = Math.random() * Math.PI * 2;
        const landed: vec3[] = [];

        for (const [index, item] of carried.entries()) {
            // Try different directions when a tree or the edge blocks a drop.
            let end = vec3.fromValues(player[0], getGroundHeight(player[0], player[2]), player[2]);
            for (let attempt = 0; attempt < 48; attempt++) {
                const direction = angle + index * 2 * Math.PI / carried.length + attempt * 2.4;
                const distance = 2 + Math.random() * 3;
                const x = player[0] + distance * Math.cos(direction);
                const z = player[2] + distance * Math.sin(direction);
                if (!collisions.canOccupy(x, z)) continue;
                const candidate = vec3.fromValues(x, getGroundHeight(x, z), z);
                if (landed.some(other => vec3.distance(other, candidate) < 1.2)) continue;
                end = candidate;
                break;
            }
            landed.push(end);
            const start = vec3.fromValues(player[0], player[1] + 1, player[2]);
            item.transform.location = start;
            item.drop = { start, end, elapsed: 0 };
            item.pickedUp = false;
            // Reuse the original entities and their initialized GPU buffers.
            for (const entity of item.entities) this.scene.addEntity(entity);
        }
    }

    updateDrops(dt: number): void {
        for (const item of this.collectibles) {
            const drop = item.drop;
            if (!drop) continue;
            drop.elapsed += dt;
            const t = Math.min(1, drop.elapsed / 0.75);
            const position = vec3.lerp(vec3.create(), drop.start, drop.end, t);
            position[1] += 6 * t * (1 - t);
            item.transform.location = position;
            if (t === 1) item.drop = undefined;
        }
    }

    tryPickup(playerTransform: Transform): boolean {
        for (const collectible of this.collectibles) {
            if (collectible.pickedUp || collectible.drop) {
                continue;
            }

            const distance = vec3.distance(
                playerTransform.location,
                collectible.transform.location
            );

            if (distance > 1.0) {
                continue;
            }

            // Remove all entities belonging to this mushroom.
            for (const entity of collectible.entities) {
                this.scene.removeEntity(entity);
            }

            collectible.pickedUp = true;

            return true;
        }

        return false;
    }
}
