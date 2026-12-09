import { vec3, quat } from "gl-matrix";
import type { Entity } from "../../Entity.ts";
import type { Scene } from "../../Scene.ts";
import { Transform } from "../../components/Transform.ts";
import {playAnimation,pauseAnimation} from "../../systems/AnimationSystem.ts";

export class PlayerMovement{
    private mushroom: Entity;
    private scene: Scene;
    private mushroomTransform: Transform;
    private keysPressed: Set<string>
    private isWalking = false;
    private isJumping =  false;
    private verticalVelocity = 0;
    private groundLevel: number;
    private jumpForce = 7.0

    constructor(scene: Scene, mushroom: Entity, keysPressed: Set<string>) {
        this.scene = scene;
        this.mushroom = mushroom;
        this.keysPressed = keysPressed;
        this.mushroomTransform = mushroom.getComponent(Transform)!;
        this.groundLevel = this.mushroomTransform.location[1];
    }

    jump() {
        if(this.isJumping) {
            return;
        }
        this.isJumping = true;
        this.verticalVelocity = this.jumpForce;
    }

    stop() {
        this.keysPressed.clear();
        if(this.isWalking) {
            pauseAnimation(this.scene, this.mushroom, "Walk");
            this.isWalking = false;
        }
    }

    update(dt: number) {
        const speed = 5.0;
        const gravity = 18.0;

        let movementX = 0;
        let movementZ = 0;
    
        if (this.keysPressed.has("w")) { //camera looks toward -z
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
    
        const length = Math.sqrt( movementX * movementX + movementZ * movementZ);
    
        
        if (length > 0) { // so it doesnt move faster diagonally
            movementX /= length;
            movementZ /= length;
        }
    
        const moving = length > 0;
    
        // jump
        const position = this.mushroomTransform.location;
        let newHeight = position[1];
    
        if (this.isJumping) {
            // here could add a jump animation
            this.verticalVelocity -= gravity * dt;
            newHeight += this.verticalVelocity * dt;
    
            if (newHeight <= this.groundLevel) {
                newHeight = this.groundLevel;
                this.verticalVelocity = 0;
                this.isJumping = false;
            }
        }
    
        // apply the vertical movement
        this.mushroomTransform.location = vec3.fromValues(position[0], newHeight, position[2]);
    
        if (moving && !this.isWalking) {
            playAnimation(this.scene, this.mushroom, "Walk");
            this.isWalking = true;
        }
    
        if (!moving && this.isWalking) {
            pauseAnimation(this.scene, this.mushroom, "Walk");
            this.isWalking = false;
        }
    
        // Move and rotate the mushroom
        if (moving) {
            const position = this.mushroomTransform.location;
    
            this.mushroomTransform.location = vec3.fromValues(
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
    
            this.mushroomTransform.rotation = rotation;
        }
    }
}