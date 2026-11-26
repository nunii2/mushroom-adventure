import { RenderState } from "./RenderState.ts";
import { updateBuffers } from "./systems/BufferUpdateSystem.ts";
import { prepareRendering } from "./systems/PrepareRenderSystem.ts";
import { render } from "./systems/RenderSystem.ts";
import { computeTransforms } from "./systems/TransformSystem.ts";
import { animate as animateScene, playAnimation, pauseAnimation } from "./systems/AnimationSystem.ts";
import { createBuffers } from "./systems/BufferInitSystem.ts";
import { GLTFParser } from "./parsers/GLTFParser.ts";
import { Camera } from "./components/Camera.ts";
import { computeSkins } from "./systems/SkinningSystem.ts";
import { KeyframeAnimations } from "./components/KeyframeAnimation.ts";

import { Transform } from "./components/Transform.ts";
import { quat, vec3 } from "gl-matrix";


// ------ Create sample scene ------ //


/* const gltfContent = await fetch("data/demo_scene.gltf").then((r) => r.text());
gltfParser.setJson(gltfContent, 'data/');

const scene = await gltfParser.parseScene(0);
if (!scene) {
    throw Error("Could not get GLTF scene!");
}
console.log(scene);
const icosphere = scene.getEntityByName('Icosphere');
if (icosphere) {
    playAnimation(scene, icosphere, 'IkosferaAkcija');
}

const cylinder = scene.getEntityByName('Okostje');
if (cylinder) {
    playAnimation(scene, cylinder, 'OkostjeAkcija')
}*/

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

/* I dont think this is relevant tbh
if (!scene) {
    throw Error("Could not get GLTF scene!");
}
console.log(scene);

const player = scene.getEntityByName('Okostje');
if (player) {
    playAnimation(scene, player, 'walk');
}
*/ 


// add the ground and the mushroom to the scene
const scene = mushroomScene;
for (const entity of groundScene.entities) {
    scene.addEntity(entity);
}

// find the mushroom player
const mushroom = scene.getEntityByName("MushroomRig");
const mushroomTransform = mushroom.getComponent(Transform);


// Keyboard input
const keysPressed = new Set<string>();
let isWalking = false;

//for jumping
const groundLevel = mushroomTransform.location[1];
let isJumping = false;
let verticalVelocity = 0;

const jumpForce = 6.5;
const gravity = 18.0;


window.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();

    keysPressed.add(key);

    if (event.code === "Space" && !isJumping) {
        event.preventDefault();

        isJumping = true;
        verticalVelocity = jumpForce;
    }
});

window.addEventListener("keyup", (event) => {
    keysPressed.delete(event.key.toLowerCase());
});



function movePlayer(dt: number) {
    const speed = 3.0;

    let movementX = 0;
    let movementZ = 0;

    if (keysPressed.has("w")) movementZ -= 1;
    if (keysPressed.has("s")) movementZ += 1;
    if (keysPressed.has("a")) movementX -= 1;
    if (keysPressed.has("d")) movementX += 1;

    // Calculate movement length
    const length = Math.sqrt(
        movementX * movementX +
        movementZ * movementZ
    );

    // Normalize diagonal movement
    if (length > 0) {
        movementX /= length;
        movementZ /= length;
    }

    // Update walking animation only when state changes
    const moving = length > 0;

    // jump
    const position = mushroomTransform.location;
    let newHeight = position[1];

    if(isJumping) {
        //playAnimation(scene, mushroom, "Jump");
        // gravity reduces upward velocity
        verticalVelocity -= gravity * dt;
        //update vretical position
        newHeight += verticalVelocity * dt;

        if (newHeight <= groundLevel) {
            newHeight = groundLevel;
            verticalVelocity = 0;
            isJumping = false;
            //pauseAnimation(scene, mushroom, "Jump");
        }
    }
    

    //apply the vertical movement
    mushroomTransform.location = vec3.fromValues(position[0], newHeight, position[2]);


    if (moving && !isWalking) {
        playAnimation(scene, mushroom, "Walk");
        isWalking = true;
    }

    if (!moving && isWalking) {
        pauseAnimation(scene, mushroom, "Walk");
        isWalking = false;
    }

    // Move and rotate the mushroom
    if (moving) {
        const position = mushroomTransform.location;

        mushroomTransform.location = vec3.fromValues(
            position[0] + movementX * speed * dt,
            position[1],
            position[2] + movementZ * speed * dt
        );

        // Calculate the direction the mushroom should face
        const angle = Math.atan2(movementX, movementZ);

        // Rotate around the vertical Y axis
        const rotation = quat.setAxisAngle(
            quat.create(),
            vec3.fromValues(0, 1, 0),
            angle
        );

        mushroomTransform.rotation = rotation;
    }
}



// ------ Initalize GPU/Rendering specific interfaces ------ //

if (!navigator.gpu) {
    throw Error("WebGPU not supported in this browser!");
}
const gpuAdapter = await navigator.gpu.requestAdapter();
if (!gpuAdapter) {
    throw Error("Could not get WebGPU adapter!");
}
const gpuDevice = await gpuAdapter.requestDevice();
gpuDevice.addEventListener('uncapturederror', (e) => console.error(e.error.message));
gpuDevice.lost.then((v) => {
    console.error(`GPU device lost: ${v.message} (${v.reason})`);
});

const canvas = document.querySelector('canvas');
if (!canvas) {
    throw Error("Could not find a canvas!");
}
const renderState = new RenderState(gpuDevice, canvas);


// ------ Create and write all buffers ------ //

createBuffers(renderState, scene);


// ------ Prepare pipelines ------ //

await prepareRendering(renderState, scene);


// ------ Events ------ //

function resize() {
    if (!canvas) {
        return;
    }
    let width = canvas.clientWidth;
    let height = canvas.clientHeight;
    if (width === 0 || height === 0) {
        width = 1;
        height = 1;
    }

    let aspect = width / height;

    // Update the camera
    const cameraEntities = scene?.getEntitiesByComponent(Camera) ?? [];
    for (const cameraEntity of cameraEntities) {
        const camera = cameraEntity.getComponent(Camera)!;
        camera.aspect = aspect;
    }
    // Update the rendering textures
    renderState.updateRenderTextureSizes(width, height);
}

window.addEventListener('resize', (_) => resize());
resize();


// ------ Start game loop ------ //

let lastTime = performance.now();
function update(timestamp: number) {
    if (!scene) {
        return;
    }

    const dt = (timestamp - lastTime) / 1000;
    lastTime = timestamp;

    // DODANO
    movePlayer(dt);

    animateScene(scene, dt);
    computeTransforms(scene);
    computeSkins(scene);
    updateBuffers(renderState, scene);

    render(renderState, scene);

    requestAnimationFrame(update);
}

requestAnimationFrame(update);