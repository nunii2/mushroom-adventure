import { RenderState } from "./RenderState.ts";
import { updateBuffers } from "./systems/BufferUpdateSystem.ts";
import { prepareRendering } from "./systems/PrepareRenderSystem.ts";
import { render } from "./systems/RenderSystem.ts";
import { computeTransforms } from "./systems/TransformSystem.ts";
import { animate as animateScene} from "./systems/AnimationSystem.ts";
import { createBuffers } from "./systems/BufferInitSystem.ts";
import { GLTFParser } from "./parsers/GLTFParser.ts"; // probably can delete
import { Camera } from "./components/Camera.ts";
import { computeSkins } from "./systems/SkinningSystem.ts";
import { KeyframeAnimations } from "./components/KeyframeAnimation.ts";

import { Transform, TransformType } from "./components/Transform.ts";
import { vec3, } from "gl-matrix";
import { Mesh } from "./components/Mesh.ts";
import type { Entity } from "./Entity.ts";

//added na novo
import { loadScene } from "./game/LoadScene.ts";
import { PlayerMovement } from "./game/logic/PlayerMovement.ts";
import { CollectibleSystem } from "./game/logic/CollectibleSystem.ts";
import { GameFlow, GameState } from "./game/GameFlow.ts";
import { CollisionSystem } from "./game/logic/CollisionSystem.ts";

// LOAD SCENE
const { scene, mushroomContent } = await loadScene();

// background music

const soundtrack = new Audio("data/soundtrack.mp3");

soundtrack.loop = true;
soundtrack.volume = 0.6; 
soundtrack.preload = "auto";

// for picking up mushrooms
const collectibleSystem = new CollectibleSystem(scene, mushroomContent);

await collectibleSystem.initialize();

// find the mushroom player
const mushroom = scene.getEntityByName("MushroomRig")!;
const mushroomTransform = mushroom.getComponent(Transform)!;
mushroomTransform.scale = vec3.fromValues(0.6, 0.6, 0.6);

// Get the camera
const cameraEntity = scene.getEntitiesByComponent(Camera)[0];
const cameraTransform = cameraEntity.getComponent(Transform)!;
const cameraOffset = vec3.fromValues(0, 5, 15)


// ------ Game State & Objective Logic ------ //

let collected = 0;
const timeLimit = 120;
let remainingTime = timeLimit;

// UI elements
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

// Game state and dialogue are now managed by GameFlow.
const gameFlow = new GameFlow({
    dialogueBox,
    dialogueText,
    counter: Counter,
    timerDisplay
});

// PLAYER MOVEMENT
const keysPressed = new Set<string>();
const collisionSystem = new CollisionSystem();
const playerMovement = new PlayerMovement(scene, mushroom, keysPressed, collisionSystem);

window.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();

    // Handle dialogue.
    if (gameFlow.state === GameState.DIALOGUE) {
        if (event.code === "Space") {
            event.preventDefault();

            if (!event.repeat) {
                const enteredNextLevel = gameFlow.advanceDialogue();

                // Reset the objective and timer when entering a new level.
                if (enteredNextLevel) {
                    collected = 0;
                    remainingTime = timeLimit;
                    updateTimerDisplay();
                }
            }
        }

        return;
    }

    // Start the game from the intro screen.
    if (gameFlow.state === GameState.INTRO) {
        if (event.code === "Space") {
            event.preventDefault();

            gameFlow.startGame();

            soundtrack.play();

            collected = 0;
            remainingTime = timeLimit;
            updateTimerDisplay();
        }

        return;
    }

    // Do not allow movement after winning or losing.
    if (
        gameFlow.state === GameState.WIN ||
        gameFlow.state === GameState.LOSE
    ) {
        return;
    }

    // Normal gameplay input.
    keysPressed.add(key);

    if (event.code === "Space") {
        event.preventDefault();
        playerMovement.jump();
    }
});

window.addEventListener("keyup", (event) => {
    keysPressed.delete(event.key.toLowerCase());
});


function updateCamera(dt: number) {
    // cam position
    const targetPosition = vec3.add(
        vec3.create(),
        mushroomTransform.location,
        cameraOffset
    );

    const newPosition = vec3.lerp(
        vec3.create(),
        cameraTransform.location,
        targetPosition,
        1
    );

    cameraTransform.location = newPosition;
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

    const insideLevel = gameFlow.isGameplay;

    if (insideLevel) {
        remainingTime = Math.max(0, remainingTime - dt);
        updateTimerDisplay();

        if (remainingTime === 0) {
            gameFlow.lose();
            playerMovement.stop();
        }
    }

    // Handle the current game state.
    

    if (gameFlow.state === GameState.INTRO) {
        // Keep the player visible in the correct starting position.
        const mushroom = scene.getEntityByName("Mushroom");

        mushroomTransform.location = vec3.fromValues(
            mushroomTransform.location[0],
            0,
            mushroomTransform.location[2]
        );
    }

    else if (gameFlow.state === GameState.WIN) {
        soundtrack.pause();
        gameFlow.showWin();
    }

    else if (gameFlow.state === GameState.LOSE) {
        soundtrack.pause();
        gameFlow.showLose();
    }

    else if (gameFlow.isGameplay) {
        
        // Player movement.
        playerMovement.update(dt);

        // Check whether the player collected a mushroom.
        if (collectibleSystem.tryPickup(mushroomTransform)) {
            collected++;
        }

        // Update the counter and check level completion.
        if (gameFlow.state === GameState.LEVEL_1) {
            Counter.textContent = `Level 1 - Mushrooms: ${collected} / 3`;

            if (collected >= 3) {
                gameFlow.completeLevel(1);
                playerMovement.stop();
            }
        }

        else if (gameFlow.state === GameState.LEVEL_2) {
            Counter.textContent = `Level 2 - Mushrooms: ${collected} / 5`;

            if (collected >= 5) {
                gameFlow.completeLevel(2);
                playerMovement.stop();
            }
        }

        else if (gameFlow.state === GameState.LEVEL_3) {
            Counter.textContent = `Level 3 - Mushrooms: ${collected} / 8`;

            if (collected >= 8) {
                gameFlow.completeLevel(3);
                playerMovement.stop();
            }
        }
    }

    animateScene(scene, dt);
    updateCamera(dt);
    computeTransforms(scene);
    computeSkins(scene);
    updateBuffers(renderState, scene);

    render(renderState, scene);

    requestAnimationFrame(update);
}

requestAnimationFrame(update);