import { GLTFParser } from "../parsers/GLTFParser.ts";
import { Transform } from "../components/Transform.ts";
import { vec3, quat } from "gl-matrix";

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

    // load a spruce tree
    const spruceContent = await fetch("data/spruce.gltf").then((r) => r.text());

    const crystalParser = new GLTFParser();
    const crystalContent = await fetch("data/crystal.gltf").then((r) => r.text());
    crystalParser.setJson(crystalContent, 'data/');
    const crystalScene = await crystalParser.parseScene(0);

    // TRANSFORMATIONS ---------------------------------------------------------------
    const ground = groundScene.getEntityByName("Plane");
    const groundTransform = ground.getComponent(Transform);
    groundTransform.scale = vec3.fromValues(50, 50, 50);

    //crystal trans
    const crystal = crystalScene.getEntityByName("Icosphere");
    const crystalTransform = crystal.getComponent(Transform);
    crystalTransform.location = vec3.fromValues(8, 0, 8);

    // spruce translations
    const treePositions = [
        vec3.fromValues(5, 0, -17), // (x, y, z) (x: positive - right, negative - left, z: positive - front, negative - back)
        vec3.fromValues(-15, 0, -9),
        vec3.fromValues(16, 0, 10)
    ];

    const rotations = [
        (quat.setAxisAngle(quat.create(), vec3.fromValues(0, 1, 0), Math.PI / 6)),
        (quat.setAxisAngle(quat.create(), vec3.fromValues(0, 1, 0), Math.PI / 6)),
        (quat.setAxisAngle(quat.create(), vec3.fromValues(0, 1, 0), Math.PI / 6)),
    ];
    

    const scene = mushroomScene;

    for (var i in treePositions) {
        
        const spruceParser = new GLTFParser();
        await spruceParser.setJson(spruceContent, "data/");
        const spruceScene = await spruceParser.parseScene(0);

        const tree = spruceScene.getEntityByName("Spruce");
        const spruceTransform = tree.getComponent(Transform);

        spruceTransform.location = vec3.fromValues(treePositions[i][0], treePositions[i][1] + 4.82, treePositions[i][2]);
        spruceTransform.scale = vec3.fromValues(2.5 , 2.5, 2.5);
        //spruceTransform.rotation = rotations[i];

        for (const entity of spruceScene.entities) {
            scene.addEntity(entity);
        }
    }

    for (const entity of groundScene.entities) {
        scene.addEntity(entity);
    }

    for(const entity of crystalScene.entities) {
        scene.addEntity(entity);
    }

    return {scene, mushroomContent};
}
