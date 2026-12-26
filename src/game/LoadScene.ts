import { GLTFParser } from "../parsers/GLTFParser.ts";
import { Transform } from "../components/Transform.ts";
import type { vec3 } from "gl-matrix";

export async function loadScene() {

    // LOAD PLAYER MUSHROOM
    const playerParser = new GLTFParser();
    const playerContent = await fetch("data/mushroom_player.gltf").then((r) => r.text());
    playerParser.setJson(playerContent, "data/");
    const playerScene = await playerParser.parseScene(0);

    // LOAD PICKUP MUSHROOM CONTENT
    // We don't add this model to the main scene here.
    // CollectibleSystem will load copies of it independently.
    const collectibleMushroomContent = await fetch("data/mushroom.gltf").then((r) => r.text());

    const ravenParser = new GLTFParser();
    const ravenContent = await fetch("data/raven.gltf").then((r) => r.text());
    ravenParser.setJson(ravenContent, 'data/');
    const ravenScene = await ravenParser.parseScene(0);

    const groundParser = new GLTFParser();
    const forestJson = await fetch("data/forest.gltf").then((r) => r.text());

    groundParser.setJson(forestJson, "data/");
    const groundScene = await groundParser.parseScene(0);

    const response = await fetch("data/forest.json");

    /*
    const rockParser = new GLTFParser();
    const rockContent = await fetch("data/rock.gltf").then((r) => r.text());
    rockParser.setJson(rockContent, "data/");
    const rockScene = await rockParser.parseScene(0);*/

    const orbParser = new GLTFParser();
    const orbContent = await fetch("data/glowing_orb.gltf").then((r) => r.text());
    orbParser.setJson(orbContent, "data/");
    const orbScene = await orbParser.parseScene(0);

    // positiojn where the mushroom has to put the collected mushrooms after findin ghtem all

    const { treePositions, perches, playerSpawn }: {
        treePositions: vec3[];
        perches: vec3[];
        playerSpawn: vec3;
    } = await response.json();

    //raven trans
    const raven = ravenScene.getEntityByName("Cube.001")!;
    const ravenTransform = raven.getComponent(Transform)!;

    const scene = playerScene;
    const player = scene.getEntityByName("Armature");
    const playerTransform = player.getComponent(Transform);
    playerTransform.location = playerSpawn;

    for (const entity of groundScene.entities) {
        scene.addEntity(entity);
    }

    for(const entity of ravenScene.entities) {
        scene.addEntity(entity);
    }

    /*
    for(const entity of rockScene.entities) {
        scene.addEntity(entity);
    }*/

    for (const entity of orbScene.entities) {
        scene.addEntity(entity);
    }

    return {scene, collectibleMushroomContent, ravenTransform, raven, treePositions, perches};
}
