import { GLTFParser } from "../../parsers/GLTFParser.ts";

export async function loadScene() {
    // LOAD MUSHROOM
    const mushroomParser = new GLTFParser();
    const mushroomContent = await fetch("data/mushroom.gltf").then((r) => r.text());
    mushroomParser.setJson(mushroomContent, 'data/');
    const mushroomScene = await mushroomParser.parseScene(0);

    // LOAD GROUND
    const groundParser = new GLTFParser();
    const groundContent = await fetch("data/ground.gltf").then((r) => r.text());
    groundParser.setJson(groundContent, 'data/');
    const groundScene = await groundParser.parseScene(0);

    const scene = mushroomScene;
    for (const entity of groundScene.entities) {
        scene.addEntity(entity);
    }

    return {scene, mushroomContent};
}
