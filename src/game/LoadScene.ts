import { GLTFParser } from "../parsers/GLTFParser.ts";
import { Transform } from "../components/Transform.ts";
import type { vec3 } from "gl-matrix";

export async function loadScene() {
    // LOAD MUSHROOM
    const mushroomParser = new GLTFParser();
    const mushroomContent = await fetch("data/mushroom.gltf").then((r) => r.text());
    mushroomParser.setJson(mushroomContent, 'data/');
    const mushroomScene = await mushroomParser.parseScene(0);

    const ravenParser = new GLTFParser();
    const ravenContent = await fetch("data/raven.gltf").then((r) => r.text());
    ravenParser.setJson(ravenContent, 'data/');
    const ravenScene = await ravenParser.parseScene(0);

    const groundParser = new GLTFParser();
    const forestJson = await fetch("data/forest.gltf").then((r) => {
        if (!r.ok) throw new Error(`Failed to fetch forest.gltf: ${r.status}`);
        return r.text();
    });

    groundParser.setJson(forestJson, "data/");
    const groundScene = await groundParser.parseScene(0);

    const response = await fetch("data/forest.json");
    if (!response.ok) {
        throw new Error("Could not load forest.json");
    }

    // positiojn where the mushroom has to put the collected mushrooms after findin ghtem all

    const { treePositions, perches, playerSpawn }: {
        treePositions: vec3[];
        perches: vec3[];
        playerSpawn: vec3;
        housePosition: vec3;
    } = await response.json();

    //raven trans
    const raven = ravenScene.getEntityByName("Cube.001");
    const ravenTransform = raven.getComponent(Transform);

    const scene = mushroomScene;
    const player = scene.getEntityByName("MushroomRig")!;
    player.getComponent(Transform)!.location = playerSpawn;

    for (const entity of groundScene.entities) {
        scene.addEntity(entity);
    }

    for(const entity of ravenScene.entities) {
        scene.addEntity(entity);
    }

    return {scene, mushroomContent, ravenTransform, treePositions, perches};
}
