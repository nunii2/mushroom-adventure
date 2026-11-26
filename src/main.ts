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

//I DIDN'T FIND MODELS FOR THE GRANDMA AND THE MuSHROOMS THAT NEED TO BE PICKED
// LOAD GRANDMA
/*
const grandmaParser = new GLTFParser();
const grandmaContent = await fetch("data/grandma.gltf").then((r) => r.text());
grandmaParser.setJson(grandmaContent, 'data/');
const grandmaScene = await grandmaParser.parseScene(0);
const grandmaTransform = grandma.getComponent(Transform)!;

//LOAD MASHROOM TO PICK UP
const mashPickUpParser = new GLTFParser();
const mashPickUpContent = await fetch("data/mushroomPickUp.gltf").then((r) => r.text());
mashPickUpParser.setJson(mashPickUpContent, 'data/');
const mashPickUpScene = await mashPickUpParser.parseScene(0);
const mashPickUpTransform = avia.getComponent(Transform)!;
*/

// add the ground and the mushroom to the scene
const scene = mushroomScene;
for (const entity of groundScene.entities) {
    scene.addEntity(entity);
}

// find the mushroom player
const mushroom = scene.getEntityByName("MushroomRig")!;
const mushroomTransform = mushroom.getComponent(Transform)!;


// ------ Game State & Objective Logic ------ //

// From now we have three levels and one screen for the beggining and one for the end. 
enum GameState {INTRO, LEVEL_1, LEVEL_2, LEVEL_3, WIN}

let currentState = GameState.INTRO;
// We need a variable to count the mushrooms recollected that is the main objective of the game: RECOLLECT THE MuSHROOMS. 
let collected = 0;

const introLines = ["some text to start, talk to the grandma"];
let currentLine = 0;

const dialogueBox = document.getElementById("dialogue-box")!;
const dialogueText = document.getElementById("dialogue-text")!;
const Counter = document.getElementById("counter")!;

dialogueText.textContent = introLines[0];



function pickupMushroom(): boolean {
    // TODO We need a funcion that detects collisions between the mushrooms and the player, and when there is a collsion then it should return true, and may be also, if it is possible, make the mushroom disapere. 
    return false;
}

// ------ Keyboard Input & Player Movement ------ //

const keysPressed = new Set<string>();
let isWalking = false;

// for jumping
const groundLevel = mushroomTransform.location[1];
let isJumping = false;
let verticalVelocity = 0;

const jumpForce = 6.5;
const gravity = 18.0;

window.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();

    // The if is so than when we are in the intro or win screen tha mushroom can't move. 
    if (currentState !== GameState.INTRO && currentState !== GameState.WIN) {
        keysPressed.add(key);

        if (event.code === "Space" && !isJumping) {
            event.preventDefault();
            isJumping = true;
            verticalVelocity = jumpForce;
        }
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

    const length = Math.sqrt(
        movementX * movementX +
        movementZ * movementZ
    );

    if (length > 0) {
        movementX /= length;
        movementZ /= length;
    }

    const moving = length > 0;

    // jump
    const position = mushroomTransform.location;
    let newHeight = position[1];

    if (isJumping) {
        verticalVelocity -= gravity * dt;
        newHeight += verticalVelocity * dt;

        if (newHeight <= groundLevel) {
            newHeight = groundLevel;
            verticalVelocity = 0;
            isJumping = false;
        }
    }

    // apply the vertical movement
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

        const angle = Math.atan2(movementX, movementZ);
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

    const cameraEntities = scene?.getEntitiesByComponent(Camera) ?? [];
    for (const cameraEntity of cameraEntities) {
        const camera = cameraEntity.getComponent(Camera)!;
        camera.aspect = aspect;
    }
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

    // And for each scene we just show the entities we want. 
    if (currentState === GameState.INTRO) {
        dialogueBox.style.display = "block";
        dialogueText.textContent = "The dialog betwen mushroom and grandma";
        // show the necessary entityes:
        /*
        const grandma = scene.getEntityByName("Grandma");
        grandmaTransform.location = vec3.fromValues(grandmaTransform.location[0], 0, grandmaTransform.location[2]); // Shown
        */

        const mushroom = scene.getEntityByName("Mushroom");
        mushroomTransform.location = vec3.fromValues(mushroomTransform.location[0], 0, mushroomTransform.location[2]); // La posem a la vista
    }

    else if (currentState === GameState.WIN) {
        Counter.style.display = "none";
        dialogueBox.style.display = "block";
        dialogueText.textContent = "CONGRATULATIONS! Grandma won't get ill!";
    }
    
    else {

        const pickup = pickupMushroom();
        if (pickup == true) {
            collected++;
        }

        if (currentState === GameState.LEVEL_1) {
            Counter.textContent = `Level 1- Mushrooms: ${collected} / 3`;
            if (collected >= 3) {
                collected = 0;
                currentState = GameState.LEVEL_2;
                // show the necessary entityes:
                /*
                const mushroomPickUp = scene.getEntityByName("mushroomPickUp");
                mashPickUpTransform.location = vec3.fromValues(mashPickUpTransform.location[0], 0, mashPickUpTransform.location[2]); // Shown
                */
                

            }
        } 
        else if (currentState === GameState.LEVEL_2) {
            Counter.textContent = `Level 2 - Mushrooms: ${collected} / 5`;
            if (collected >= 5) {
                collected = 0;
                currentState = GameState.LEVEL_3;
            }
        } 
        else if (currentState === GameState.LEVEL_3) {
            Counter.textContent = `Level 3 - Mushrooms: ${collected} / 8`;
            if (collected >= 8) {
                collected = 0;
                currentState = GameState.WIN;
            }
        }
    }


    animateScene(scene, dt);
    computeTransforms(scene);
    computeSkins(scene);
    updateBuffers(renderState, scene);

    render(renderState, scene);

    requestAnimationFrame(update);
}

requestAnimationFrame(update);