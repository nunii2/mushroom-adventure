    import { vec3, quat } from "gl-matrix";
    import type { Entity } from "../../Entity.ts";
    import type { Scene } from "../../Scene.ts";
    import { Transform } from "../../components/Transform.ts";
    import {playAnimation,resetAnimation, pauseAnimation} from "../../systems/AnimationSystem.ts";
    import { CollisionSystem, getGroundHeight } from "./CollisionSystem.ts";

    export class PlayerMovement {
        private mushroom: Entity;
        private scene: Scene;
        private mushroomTransform: Transform;
        private keysPressed: Set<string>;
        private isWalking = false;

        private jumpCount = 0;
        private maxJumps = 2;
        private verticalVelocity = 0;
        private groundLevel: number;
        private jumpForce = 7.0;

        private collisionSystem: CollisionSystem;
        private getCameraYaw: () => number;

        private sprintDuration = 0.5; 
        private sprintTimer = 0;
        private sprintUsed = false;

        constructor(scene: Scene, mushroom: Entity, keysPressed: Set<string>, collisionSystem: CollisionSystem, getCameraYaw: () => number) {
            this.scene = scene;
            this.mushroom = mushroom;
            this.keysPressed = keysPressed;
            this.mushroomTransform = mushroom.getComponent(Transform)!;
            this.groundLevel = this.mushroomTransform.location[1];
            this.collisionSystem = collisionSystem;
            this.getCameraYaw = getCameraYaw;
        }

        jump() {
            if (this.jumpCount >= this.maxJumps) {
                return;
            }

            if (this.jumpCount === 1 && this.mushroomTransform.location[1] <= this.groundLevel) {
                return;
            }

            this.jumpCount++;
            this.verticalVelocity = this.jumpForce;
        }

        stop() {
            this.keysPressed.clear();

            if (this.isWalking) {
                pauseAnimation(this.scene, this.mushroom, "walking");
                this.isWalking = false;
            }
        }

        update(dt: number) {
            const walkSpeed = 4.0;
            const gravity = 18.0;
            const sprintMultiplier = 2.5;

            let movementX = 0;
            let movementZ = 0;

            if (this.keysPressed.has("w")) {
                movementZ -= 1;
            }

            if (this.keysPressed.has("s")) {
                movementZ += 1;
            }

            if (this.keysPressed.has("a")) {
                movementX -= 1;
            }

            if (this.keysPressed.has("d")) {
                movementX += 1;
            }

            const length = Math.sqrt(movementX * movementX + movementZ * movementZ);

            if (length > 0) {
                movementX /= length;
                movementZ /= length;
            }

            const yaw = this.getCameraYaw() * Math.PI / 180; // camera coords

            const forwardX = -Math.sin(yaw);
            const forwardZ = -Math.cos(yaw);

            const rightX = Math.cos(yaw);
            const rightZ = -Math.sin(yaw);

            const worldX = rightX * movementX + forwardX * (-movementZ);

            const worldZ = rightZ * movementX + forwardZ * (-movementZ);

            /*
            const moving = length > 0;
            const sprinting = moving && this.keysPressed.has("shift");
            const speed = sprinting ? walkSpeed * sprintMultiplier : walkSpeed;*/
            const moving = length > 0;
            const sprintKeyPressed = this.keysPressed.has("shift");

            // Reset sprint when Shift is released.
            if (!sprintKeyPressed) {
                this.sprintTimer = 0;
                this.sprintUsed = false;
            }

            // Count sprint duration.
            if (moving && sprintKeyPressed && !this.sprintUsed) {
                this.sprintTimer += dt;

                if (this.sprintTimer >= this.sprintDuration) {
                    this.sprintTimer = this.sprintDuration;
                    this.sprintUsed = true;
                }
            }

            const sprinting = moving && sprintKeyPressed && !this.sprintUsed;

            const speed = sprinting
                ? walkSpeed * sprintMultiplier
                : walkSpeed;

            const position = this.mushroomTransform.location;
            this.groundLevel = getGroundHeight(position[0], position[2]);
            let newHeight = position[1];

            if (this.jumpCount > 0) {
                this.verticalVelocity -= gravity * dt;
                newHeight += this.verticalVelocity * dt;

                if (newHeight <= this.groundLevel) {
                    newHeight = this.groundLevel;
                    this.verticalVelocity = 0;
                    this.jumpCount = 0;
                }
            } else {
                // not jumping, so just stand on the ground
                newHeight = this.groundLevel;
            }

            this.mushroomTransform.location = vec3.fromValues( position[0], newHeight, position[2]);

            // start or stop walking animation
            if (moving && !this.isWalking) {
                playAnimation(this.scene, this.mushroom, "walking");
                this.isWalking = true;
            }

            if (!moving && this.isWalking) {
                pauseAnimation(this.scene, this.mushroom, "walking");
                this.isWalking = false;
            }

            if (moving) {

                const position = this.mushroomTransform.location;

                const dx = worldX * speed * dt;
                const dz = worldZ * speed * dt;

                const newPosition = this.collisionSystem.move(position, dx, dz);

                this.mushroomTransform.location = newPosition;

                const angle = Math.atan2(worldX, worldZ);
                
                const rotation = quat.setAxisAngle(
                    quat.create(),
                    vec3.fromValues(0, 1, 0),
                    angle
                );

                this.mushroomTransform.rotation = rotation;
            }
        }
    }
