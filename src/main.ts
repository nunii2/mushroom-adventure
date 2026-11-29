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
import { Mesh } from "./components/Mesh.ts";
import type { Entity } from "./Entity.ts";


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

const grandmaParser = new GLTFParser();
const grandmaContent = await fetch("data/grandma.gltf").then((r) => r.text());
grandmaParser.setJson(grandmaContent, 'data/');
const grandmaScene = await grandmaParser.parseScene(0);

/*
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
for (const entity of grandmaScene.entities) {
    scene.addEntity(entity);
}

// find the mushroom player
const mushroom = scene.getEntityByName("MushroomRig")!;
const mushroomTransform = mushroom.getComponent(Transform)!;

const grandma = grandmaScene.getEntityByName("MushroomRig")!;
const grandmaTransform = grandma.getComponent(Transform)!;

grandmaTransform.location = vec3.fromValues(-4, 0, -4); //put grandma somewhere else, not at the starting position of the mushroom

// load the existing mushroom character as a collectible for now (each mushroom has its own model parts and pickup state)
type Collectible = {
    transform: Transform;
    entities: Entity[];
    pickedUp: boolean;
};

const collectibles: Collectible[] = [];

// we can change this later so that the locations are random every time
const collectiblePositions = [
    vec3.fromValues(10, 0, -7),
    vec3.fromValues(-6, 0, -3),
    vec3.fromValues(0, 0, 10)
];

const visibleParts = new Set(["Body", "Cap", "Cap underside"]);

for (const position of collectiblePositions) {
    const parser = new GLTFParser();
    await parser.setJson(mushroomContent, "data/");

    const collectibleScene = await parser.parseScene(0);

    const root = collectibleScene.getEntityByName("MushroomRig");

    const transform = root.getComponent(Transform);

    transform.location = vec3.clone(position);
    transform.scale = vec3.fromValues(0.35, 0.35, 0.35);

    const entities = collectibleScene.entities.filter(
        (entity) => !entity.getComponent(Camera)
    );

    for (const entity of entities) {
        if (!visibleParts.has(entity.name ?? "")) {
            entity.removeComponent(Mesh);
        }

        entity.removeComponent(KeyframeAnimations);
        scene.addEntity(entity);
    }

    collectibles.push({
        transform,
        entities,
        pickedUp: false
    });
}


// ------ Game State & Objective Logic ------ //

// From now we have three levels and one screen for the beggining and one for the end.
// added also a level for when you lose 
enum GameState {INTRO, LEVEL_1, LEVEL_2, LEVEL_3, DIALOGUE, WIN, LOSE}

let currentState = GameState.INTRO;
// We need a variable to count the mushrooms recollected that is the main objective of the game: RECOLLECT THE MuSHROOMS. 
let collected = 0;

const timeLimit = 300;
let remainingTime = timeLimit;

const introLines = ["some text to start, talk to the grandma"];
let currentLine = 0;

const dialogueBox = document.getElementById("dialogue-box")!;
const dialogueText = document.getElementById("dialogue-text")!;
const Counter = document.getElementById("counter")!;

const timerDisplay = document.getElementById("timer")!;

function updateTimerDisplay() {
    const totalSeconds = Math.ceil(remainingTime);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;

    timerDisplay.textContent =
        `Time: ${minutes}:${String(seconds).padStart(2, "0")}`;
}

dialogueText.textContent = introLines[0];
const afterLevel1 = [
    "Girl: I brought the mushrooms.",
    "Grandmother: Thank you. Tomorrow, I will need more."
];
const afterLevel2 = [
    "Girl: Here is another basket.",
    "Grandmother: There is still more to gather."
];
const afterLevel3 = [
    "Girl: I brought the last basket.",
    "Grandmother: Come and rest."
];

let dialogueLines: string[] = [];
let dialogueIndex = 0;
let stateAfterDialogue: GameState = GameState.LEVEL_2;


function pickupMushroom(): boolean {
    for (const collectible of collectibles) {
        if (collectible.pickedUp) {
            continue;
        }

        const distance = vec3.distance(
            mushroomTransform.location,
            collectible.transform.location
        );

        if (distance > 0.8) {
            continue;
        }

        for (const entity of collectible.entities) {
            scene.removeEntity(entity);
        }

        collectible.pickedUp = true;

        return true;
    }

    return false;
}

// PLAYER MOVEMENT

const keysPressed = new Set<string>();
let isWalking = false;
let isJumping = false;

// for jumping
const groundLevel = mushroomTransform.location[1];
let verticalVelocity = 0;
const jumpForce = 7.0;
const gravity = 18.0;

function startDialogue(lines: string[], nextState: GameState) {
    // Remember the conversation and its destination.
    dialogueLines = lines;
    dialogueIndex = 0;
    stateAfterDialogue = nextState;
    currentState = GameState.DIALOGUE;

    keysPressed.clear();
    pauseAnimation(scene, mushroom, "Walk");
    isWalking = false;

    dialogueBox.style.display = "block";
    dialogueText.textContent = dialogueLines[dialogueIndex];
    dialogueBox.querySelector("small")?.removeAttribute("hidden");

    Counter.style.display = "none";
    timerDisplay.style.display = "none";
}

function advanceDialogue() {
    dialogueIndex++;

    if (dialogueIndex < dialogueLines.length) {
        dialogueText.textContent = dialogueLines[dialogueIndex];
        return;
    }

    currentState = stateAfterDialogue;
    dialogueBox.style.display = "none";

    // Prepare a fresh counter and timer when entering another level.
    if (currentState === GameState.LEVEL_1 || currentState === GameState.LEVEL_2 || currentState === GameState.LEVEL_3) {
        collected = 0;
        remainingTime = timeLimit;
        updateTimerDisplay();

        Counter.textContent =
            currentState === GameState.LEVEL_1
                ? "Level 1 - Mushrooms: 0 / 3"
                : currentState === GameState.LEVEL_2
                    ? "Level 2 - Mushrooms: 0 / 5"
                    : "Level 3 - Mushrooms: 0 / 8";

        Counter.style.display = "block";
        timerDisplay.style.display = "block";
    }
}

window.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();

    if (currentState === GameState.DIALOGUE) {
        if (event.code === "Space") {
            event.preventDefault();

            if (!event.repeat) {
               advanceDialogue();
            }
        }

        return;
    }

    // The if is so that space moves on from the intro and allows the player to actually start the gameplay
    // It also preserves the fact that the player cant move in the intro or win screen
    if (currentState === GameState.INTRO) {
        if (event.code === "Space") {
            event.preventDefault();

            currentState = GameState.LEVEL_1;
            dialogueBox.style.display = "none";
            Counter.style.display = "block";
            remainingTime = timeLimit;
            updateTimerDisplay();
            timerDisplay.style.display = "block";
        }

        return;
    }

    if (currentState === GameState.WIN || currentState === GameState.LOSE) {
        return;
    }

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
    const speed = 5.0;

    let movementX = 0;
    let movementZ = 0;

    if (keysPressed.has("w")) { //camera looks toward -z
        movementZ -= 1;
    }
    if (keysPressed.has("s")) { 
        movementZ += 1;
    }
    if (keysPressed.has("a")) { 
        movementX -= 1;
    }
    if (keysPressed.has("d")) { 
        movementX += 1;
    }

    const length = Math.sqrt( movementX * movementX + movementZ * movementZ);

    
    if (length > 0) { // so it doesnt move faster diagonally
        movementX /= length;
        movementZ /= length;
    }

    const moving = length > 0;

    // jump
    const position = mushroomTransform.location;
    let newHeight = position[1];

    if (isJumping) {
        // here could add a jump animation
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

        const angle = Math.atan2(movementX, movementZ); // angle around the vertical axis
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

    const insideLevel = currentState === GameState.LEVEL_1 || currentState === GameState.LEVEL_2 || currentState === GameState.LEVEL_3;

    if (insideLevel) {
        remainingTime = Math.max(0, remainingTime - dt);
        updateTimerDisplay();

        if (remainingTime === 0) {
            currentState = GameState.LOSE;

            keysPressed.clear();
            pauseAnimation(scene, mushroom, "Walk");
            isWalking = false;
        }
    }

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
        timerDisplay.style.display = "none";
        dialogueBox.style.display = "block";
        dialogueText.textContent = "CONGRATULATIONS! Grandma won't get ill!";
        dialogueBox.querySelector("small")?.setAttribute("hidden", "");
    }

    else if (currentState === GameState.LOSE) {
        Counter.style.display = "none";
        dialogueBox.style.display = "block";
        dialogueText.textContent = "Time's up! Grandma won't be happy.";
        dialogueBox.querySelector("small")?.setAttribute("hidden", "");
    }
    
    else if (currentState === GameState.LEVEL_1 || currentState === GameState.LEVEL_2 || currentState === GameState.LEVEL_3) {
        // Allows the player to actually move in the game (run, jump, gravity)
        movePlayer(dt);

        const pickup = pickupMushroom();
        if (pickup == true) {
            collected++;
        }

        if (currentState === GameState.LEVEL_1) {
            Counter.textContent = `Level 1 - Mushrooms: ${collected} / 3`;

            if (collected >= 3) {
                startDialogue(afterLevel1, GameState.LEVEL_2);
            }
        } else if (currentState === GameState.LEVEL_2) {
            Counter.textContent = `Level 2 - Mushrooms: ${collected} / 5`;

            if (collected >= 5) {
                startDialogue(afterLevel2, GameState.LEVEL_3);
            }
        } else if (currentState === GameState.LEVEL_3) {
            Counter.textContent = `Level 3 - Mushrooms: ${collected} / 8`;

            if (collected >= 8) {
                startDialogue(afterLevel3, GameState.WIN);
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