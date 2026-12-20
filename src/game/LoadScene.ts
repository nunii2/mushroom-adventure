import { GLTFParser } from "../parsers/GLTFParser.ts";
import { Transform } from "../components/Transform.ts";
import { vec3, quat } from "gl-matrix";
import { Mesh } from "../components/Mesh.ts";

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
    const forestMeshes = groundScene.entities.filter(
        entity => entity.getComponent(Mesh)
    );

    for (const entity of forestMeshes.slice(0, 10)) {
        const mesh = entity.getComponent(Mesh)!;
    }

    const roots = groundScene.entities.filter((entity) => !entity.parent);
    const targets = roots.length > 0 ? roots : groundScene.entities;

    //raven trans
    const raven = ravenScene.getEntityByName("Cube.001");
    const ravenTransform = raven.getComponent(Transform);
    ravenTransform.location = vec3.fromValues(8, 0, 8);
    ravenTransform.scale = vec3.fromValues(2, 2, 2);

    const scene = mushroomScene;


    for (const entity of groundScene.entities) {
        scene.addEntity(entity);
    }

    for(const entity of ravenScene.entities) {
        scene.addEntity(entity);
    }

    return {scene, mushroomContent};
}
