import { RenderState } from "./RenderState.ts";
import { updateBuffers } from "./systems/BufferUpdateSystem.ts";
import { prepareRendering } from "./systems/PrepareRenderSystem.ts";
import { render } from "./systems/RenderSystem.ts";
import { computeTransforms } from "./systems/TransformSystem.ts";
import { animate as animateScene, playAnimation, pauseAnimation, resetAnimation} from "./systems/AnimationSystem.ts";
import { createBuffers } from "./systems/BufferInitSystem.ts";
import { GLTFParser } from "./parsers/GLTFParser.ts"; // probably can delete
import { Camera } from "./components/Camera.ts";
import { computeSkins } from "./systems/SkinningSystem.ts";
import { KeyframeAnimations } from "./components/KeyframeAnimation.ts";

import { Transform, TransformType } from "./components/Transform.ts";
import { vec3, quat } from "gl-matrix";
import { Mesh } from "./components/Mesh.ts";
import { Entity } from "./Entity.js";

//added na novo
import { loadScene } from "./game/LoadScene.ts";
import { PlayerMovement } from "./game/logic/PlayerMovement.ts";
import { CollectibleSystem } from "./game/logic/CollectibleSystem.ts";
import { GameFlow, GameState, maxMushrooms } from "./game/GameFlow.ts";
import { CollisionSystem } from "./game/logic/CollisionSystem.ts";
import { buildSceneColliders } from "./game/logic/SceneColliders.ts";
import { RavenSystem } from "./game/logic/RavenSystem.ts";
import { MenuRenderer } from "./game/ui/MenuRenderer.ts";
import { MenuSystem } from "./game/ui/MenuSystem.ts";
import { HUDRenderer } from "./game/ui/HUDRenderer.ts";
import { soundSystem } from "./game/audio/SoundSystem.ts";
import { TriggerSystem } from "./game/logic/TriggerSystem.ts";
import { RockPhysicsSystem } from "./game/logic/RockPhysicsSystem.ts";

// LOAD SCENE
const { scene, collectibleMushroomContent, ravenTransform, raven, perches } = await loadScene();
// background music

const soundtrack = new Audio("data/soundtrack.mp3");

soundtrack.loop = true;
soundtrack.volume = 0.6; 
soundtrack.preload = "auto";

function playMusic(): void {
    if (soundtrack.paused) {
        soundtrack.play().catch((error) => {
            if (error.name !== "NotAllowedError") {
                console.error("Music playback failed:", error);
            }
        });
    }
}

// for picking up mushrooms
const collectibleSystem = new CollectibleSystem(scene, collectibleMushroomContent);

await collectibleSystem.initialize(maxMushrooms);

// find the mushroom player
const mushroom = scene.getEntityByName("Armature")!;
const mushroomTransform = mushroom.getComponent(Transform)!;
mushroomTransform.scale = vec3.fromValues(1.5, 1.5, 1.5);
playAnimation(scene, mushroom, "standing");

// store the players initial poision and rotation
const startingPosition = vec3.clone(mushroomTransform.location);
const startingRotation = quat.clone(mushroomTransform.rotation);

// store the ravens initial rotation
const ravenStartingRotation = quat.clone(ravenTransform.rotation);

const orb = scene.getEntityByName("Orb")!;
const orbTransform = orb.getComponent(Transform)!;
orbTransform.scale = vec3.fromValues(0.3, 0.3, 0.3);
orbTransform.location = vec3.fromValues(-4.5, 0.5, 4.5);
// two more orbs, they share the mesh of the first one
const orbPositions = [
    vec3.fromValues(6, 0.5, -7), 
    vec3.fromValues(-10, 0.5, -8),
    vec3.fromValues(15, 0.5, 15),
    vec3.fromValues(-15, 0.5, -15),
    vec3.fromValues(12, 0.5, -12),
    vec3.fromValues(-12, 0.5, 12)
    //vec3.fromValues(20, 0.5, 10)  at the lake  
];
const orbTransforms = [orbTransform];
for (const position of orbPositions) {
    const copy = new Entity();
    const transform = new Transform(TransformType.Free);
    transform.scale = vec3.fromValues(0.3, 0.3, 0.3);
    transform.location = position;
    copy.addComponent(transform);
    copy.addComponent(orb.getComponent(Mesh)!);
    scene.addEntity(copy);
    orbTransforms.push(transform);
}

// camera thingies
const cameraEntity = scene.getEntitiesByComponent(Camera)[0];
const cameraTransform = cameraEntity.getComponent(Transform)!;
const camera = cameraEntity.getComponent(Camera)!;
let cameraHorizontalRotation = 0;
let cameraVerticalRotation = -15;
const cameraDistance = 7; //8
const cameraHeight = 2.5; //3
const cameraSensitivity = 0.10;
let isMouseLocked = false;


// ------ Game State & Objective Logic ------ //

let collected = 0;
let remainingTime = 0;


// UI elements
const dialogueBox = document.getElementById("dialogue-box")!;
const dialogueText = document.getElementById("dialogue-text")!;
const returnMessage = document.getElementById("return-message")!;

// Game state and dialogue are now managed by GameFlow.
const gameFlow = new GameFlow({
    dialogueBox,
    dialogueText,
});

// HOUSE DELIVERY TRIGGER
const triggerSystem = new TriggerSystem();
const housePosition = vec3.fromValues(0, 0, 0);

triggerSystem.addSphereTrigger(
    housePosition,
    4.5,
    () => collected >= gameFlow.level.mushrooms,
    () => {
        playerMovement.stop();
        gameFlow.deliverMushrooms(collected);
    }
);


// PLAYER MOVEMENT
const keysPressed = new Set<string>();
const collisionSystem = new CollisionSystem(buildSceneColliders(scene));
//const orbPhysics = new RockPhysicsSystem(orbTransform, collisionSystem);
const orbPhysics = orbTransforms.map((t) => new RockPhysicsSystem(t, collisionSystem));

let ravenSystem = new RavenSystem(scene, raven, ravenTransform, perches, collisionSystem);
let playerMovement = new PlayerMovement(scene, mushroom, keysPressed, collisionSystem, () => cameraHorizontalRotation);

function resetGameplay(): void {
    playerMovement.stop();
    mushroomTransform.location = vec3.clone(startingPosition);
    mushroomTransform.rotation = quat.clone(startingRotation);
    ravenTransform.rotation = quat.clone(ravenStartingRotation);
    cameraHorizontalRotation = 0;
    cameraVerticalRotation = -15;
    orbPhysics.forEach((orb) => orb.reset());

    playerMovement = new PlayerMovement(
        scene,
        mushroom,
        keysPressed,
        collisionSystem,
        () => cameraHorizontalRotation
    );

    ravenSystem = new RavenSystem(
        scene,
        raven,
        ravenTransform,
        perches,
        collisionSystem
    );
}

function resumeGame(): void {
    gameFlow.resumeGame();
    menuRenderer.hide();
    playMusic();
    lastTime = performance.now();
}

function startLevel() {
    collectibleSystem.startLevel(
        gameFlow.level.mushrooms,
        mushroomTransform.location,
        collisionSystem
    );

    collected = 0;

    remainingTime = gameFlow.level.time;

    triggerSystem.reset();
}

function updateCamera(dt: number) {

    const yaw = cameraHorizontalRotation * Math.PI / 180;

    const offsetX = Math.sin(yaw) * cameraDistance;
    const offsetZ = Math.cos(yaw) * cameraDistance;
    const targetPosition = vec3.fromValues(mushroomTransform.location[0] + offsetX,mushroomTransform.location[1] + cameraHeight, mushroomTransform.location[2] + offsetZ);

    const smoothness = 8.0;
    const alpha = 1.0 - Math.exp(-smoothness * dt);

    const newPosition = vec3.lerp(vec3.create(),cameraTransform.location,targetPosition,alpha);
    cameraTransform.location = newPosition;

    const targetRotation = quat.fromEuler(quat.create(),cameraVerticalRotation,cameraHorizontalRotation,0);
    const newRotation = quat.slerp(quat.create(),cameraTransform.rotation,targetRotation,alpha);
    cameraTransform.rotation = newRotation;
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

// CAMERA THINGIES
canvas.addEventListener("click", () => {
    if (gameFlow.isGameplay) {
        canvas.requestPointerLock();
    }
});

// detect whether mouse is locked
document.addEventListener("pointerlockchange", () => {
    isMouseLocked = document.pointerLockElement === canvas;
});

document.addEventListener("mousemove", (event) => {
    if (!isMouseLocked || !gameFlow.isGameplay) {
        return;
    }

    cameraHorizontalRotation -= event.movementX * cameraSensitivity;
    cameraVerticalRotation -= event.movementY * cameraSensitivity;

    cameraVerticalRotation = Math.max(-65,Math.min(20, cameraVerticalRotation));
});

const renderState = new RenderState(gpuDevice, canvas);
const menuRenderer = new MenuRenderer();
const hudRenderer = new HUDRenderer();


// ------ Create and write all buffers ------ //

createBuffers(renderState, scene);


// ------ Prepare pipelines ------ //

await prepareRendering(renderState, scene);

collectibleSystem.clear();
menuRenderer.showMainMenu(gameFlow.hasSavedProgress);
playMusic();

function startMenuMusic(): void {
    if (gameFlow.state === GameState.MAIN_MENU) {
        playMusic();
    }
}

window.addEventListener("click", startMenuMusic);
window.addEventListener("keydown", startMenuMusic);

const menuSystem = new MenuSystem(menuRenderer, (index) => {
    soundSystem.playClick();
    if (gameFlow.state === GameState.LOSE) {
        gameFlow.returnAfterDefeat();

        if (index === 0) {
            resetGameplay();
            gameFlow.startGame(true);
            menuRenderer.hide();
            startLevel();
            lastTime = performance.now();
        } else {
            collectibleSystem.clear();
            menuRenderer.showMainMenu(false);
        }

        playMusic();
        return;
    }
if (gameFlow.state === GameState.EXIT_CONFIRMATION) {
        switch (index) {
            case 0:
                resumeGame();
                break;

            case 1:
                gameFlow.exitToMenu();
                collectibleSystem.clear();
                playMusic();
                menuRenderer.showMainMenu(gameFlow.hasSavedProgress);
                break;
        }

        return;
    }

    if (gameFlow.state !== GameState.MAIN_MENU) {
        return;
    }

    if (index === 0 && !gameFlow.hasSavedProgress) {
        return;
    }

    const newGame = index === 1;

    resetGameplay();
    gameFlow.startGame(newGame);
    menuRenderer.hide();
    playMusic();
    startLevel();
    lastTime = performance.now();
});

// ------ Events ------ //

window.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();

    if (event.code === "Escape") {
        event.preventDefault();

        // pointer for mouse
        if (document.pointerLockElement) {
            document.exitPointerLock();
        }

        if (event.repeat) {
            return;
        }

        if (gameFlow.isGameplay) {
            gameFlow.pauseGame();
            playerMovement.stop();
            soundtrack.pause();
            hudRenderer.hide();
            menuRenderer.showExitConfirmation();
        } else if (gameFlow.state === GameState.EXIT_CONFIRMATION) {
            resumeGame();
        }

        return;
    }

    if (gameFlow.state === GameState.DIALOGUE) {
        if (event.code === "Space") {
            event.preventDefault();

            if (!event.repeat) {
                const enteredNextLevel = gameFlow.advanceDialogue();

                // Reset the objective and timer when entering a new level.
                if (enteredNextLevel) {
                    startLevel();
                }
            }
        }

        return;
    }

    // Allow keyboard navigation in menus
    if (gameFlow.state === GameState.MAIN_MENU || gameFlow.state === GameState.EXIT_CONFIRMATION || gameFlow.state === GameState.LOSE) {
        menuSystem.handleKeyDown(event);
        return;
    }

    // Do not allow movement after winning or losing.
    if (!gameFlow.isGameplay) {
        return;
    }

    keysPressed.add(key);

    if (event.code === "Space" && !event.repeat) {
        event.preventDefault();
        playerMovement.jump();
    }
});

window.addEventListener("keyup", (event) => {
    keysPressed.delete(event.key.toLowerCase());
});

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

    // tell the player to go back when all mushrooms are collected
    const allCollected = gameFlow.isGameplay && collected >= gameFlow.level.mushrooms;
    returnMessage.style.display = allCollected ? "block" : "none";

    // Freeze the game when game is paused on you lose
    if (gameFlow.state === GameState.EXIT_CONFIRMATION || gameFlow.state === GameState.LOSE) {
        renderState.fireflyRenderer?.update(0, mushroomTransform.location);
        render(renderState, scene);
        requestAnimationFrame(update);

        return;
    }

    const insideLevel = gameFlow.isGameplay;

    if (insideLevel) {
        remainingTime = Math.max(0, remainingTime - dt);

        if (remainingTime === 0) {
            gameFlow.lose();
            playerMovement.stop();
            soundtrack.pause();
            menuRenderer.showDefeat();
        }
    }

    // Handle the current game state
    if (gameFlow.state === GameState.WIN) {
        soundtrack.pause();
        gameFlow.showWin();
    }

    else if (gameFlow.isGameplay) {
        
        // Player movement.
        // Remember where the player was before this frame's movement.
        const previousPlayerPosition = vec3.clone(mushroomTransform.location);

        // Move the player.
        playerMovement.update(dt);

        // Resolve player-rock collision and update the rock.
        orbPhysics.forEach((orb) => orb.update(dt, mushroomTransform, previousPlayerPosition));
        updateCamera(dt);
        collectibleSystem.updateDrops(dt);
        if (ravenSystem.update(dt, mushroomTransform.location, collected > 0, cameraTransform, camera.perspectiveProjection)) {
            collectibleSystem.scatter(mushroomTransform.location, collisionSystem);
            soundSystem.playScatter();
            collected = 0;
        }

        // Check whether the player collected a mushroom.
        if (collectibleSystem.tryPickup(mushroomTransform)) {
            collected++;
            soundSystem.playPickup();

            pauseAnimation(scene, mushroom, "standing");
            pauseAnimation(scene, mushroom, "walking");

            resetAnimation(scene, mushroom, "pick_up");
            playAnimation(scene, mushroom, "pick_up");

        }

        triggerSystem.update(mushroomTransform.location);
    }

    if (gameFlow.isGameplay) {
        hudRenderer.draw(
            gameFlow.level.number,
            collected,
            gameFlow.level.mushrooms,
            remainingTime
        );
    } else {
        hudRenderer.hide();
    }

    animateScene(scene, dt);
    if (!gameFlow.isGameplay) updateCamera(dt);
    computeTransforms(scene);
    computeSkins(scene);
    updateBuffers(renderState, scene, timestamp / 1000);
    
    renderState.fireflyRenderer?.update(dt, mushroomTransform.location);

    render(renderState, scene);

    requestAnimationFrame(update);
}

requestAnimationFrame(update);
