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

    const ravenParser = new GLTFParser();
    const ravenContent = await fetch("data/raven.gltf").then((r) => r.text());
    ravenParser.setJson(ravenContent, 'data/');
    const ravenScene = await ravenParser.parseScene(0);

    // TRANSFORMATIONS ---------------------------------------------------------------
    const ground = groundScene.getEntityByName("Plane");
    const groundTransform = ground.getComponent(Transform);
    groundTransform.scale = vec3.fromValues(50, 50, 50);

    //raven trans
    const raven = ravenScene.getEntityByName("Cube.001")!;
    const ravenTransform = raven.getComponent(Transform)!;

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

    for(const entity of ravenScene.entities) {
        scene.addEntity(entity);
    }

    // Outer branch tip of the scaled Spruce model, relative to its ground position.
    const perches = treePositions.map(position =>
        vec3.add(vec3.create(), position, vec3.fromValues(0.53, 5.63, 3.06))
    );
    return { scene, mushroomContent, ravenTransform, treePositions, perches };
}
