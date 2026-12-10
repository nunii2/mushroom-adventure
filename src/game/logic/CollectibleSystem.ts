
import { vec3 } from "gl-matrix";
import type { Scene } from "../../Scene.ts";
import type { Entity } from "../../Entity.ts";
import { Transform } from "../../components/Transform.ts";
import { Camera } from "../../components/Camera.ts";
import { Mesh } from "../../components/Mesh.ts";
import { KeyframeAnimations } from "../../components/KeyframeAnimation.ts";
import { GLTFParser } from "../../parsers/GLTFParser.ts";

type Collectible = {
    transform: Transform;
    entities: Entity[];
    pickedUp: boolean;
};

export class CollectibleSystem {
    private scene: Scene;
    private mushroomContent: string;
    private collectibles: Collectible[] = [];

    private readonly collectiblePositions = [
        vec3.fromValues(10, 0, -7),
        vec3.fromValues(-6, 0, -3),
        vec3.fromValues(0, 0, 10)
    ];

    private readonly visibleParts = new Set(["Body", "Cap", "Cap underside"]);

    constructor(scene: Scene, mushroomContent: string) {
        this.scene = scene;
        this.mushroomContent = mushroomContent;
    }

    async initialize() {
        for (const position of this.collectiblePositions) {
            const parser = new GLTFParser();

            await parser.setJson(this.mushroomContent, "data/");

            const collectibleScene = await parser.parseScene(0);

            const root = collectibleScene.getEntityByName("MushroomRig");

            const transform = root.getComponent(Transform);

            transform.location = vec3.clone(position);
            transform.scale = vec3.fromValues(0.35, 0.35, 0.35);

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

            this.collectibles.push({
                transform,
                entities,
                pickedUp: false
            });
        }
    }

    tryPickup(playerTransform: Transform): boolean {
        for (const collectible of this.collectibles) {
            if (collectible.pickedUp) {
                continue;
            }

            const distance = vec3.distance(
                playerTransform.location,
                collectible.transform.location
            );

            if (distance > 0.8) {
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
