    import { vec3, quat } from "gl-matrix";
    import type { Transform } from "../../components/Transform.ts";
    import type { CollisionSystem } from "./CollisionSystem.ts";

    export class RockPhysicsSystem {
        private readonly rock: Transform;
        private readonly collisions: CollisionSystem;
        private readonly rockRadius = 0.4;
        private readonly playerRadius = 0.0;
        private readonly rockMass = 5.0;
        private readonly playerMass = 3.0;
        private readonly restitution = 0.25; // from 0 to 1, 1 very bouncy
        private readonly friction = 8.0;

        private velocity = vec3.create();
        private angularVelocity = 0;

        private readonly initialPosition: vec3;
        private readonly initialRotation: quat;

        constructor(rock: Transform, collisions: CollisionSystem) {
            this.rock = rock;
            this.collisions = collisions;

            this.initialPosition = vec3.clone(rock.location);
            this.initialRotation = quat.clone(rock.rotation);
        }

        update(dt: number, player: Transform, previousPlayerPosition: vec3): void {
            // Avoid unstable physics steps if the game briefly freezes.
            dt = Math.min(dt, 1 / 30);

            this.handlePlayerCollision(player, previousPlayerPosition, dt);
            this.integrate(dt);
            this.handleStaticCollisions();
            this.applyFriction(dt);
            this.applyRotation(dt);
        }

        private handlePlayerCollision(
            player: Transform,
            previousPlayerPosition: vec3,
            dt: number
        ): void {
            const px = player.location[0];
            const pz = player.location[2];

            let dx = this.rock.location[0] - px;
            let dz = this.rock.location[2] - pz;

            let distance = Math.sqrt(dx * dx + dz * dz);

            const minimumDistance = this.playerRadius + this.rockRadius;

            if (distance >= minimumDistance) return;

            // Direction from player towards rock.
            if (distance < 0.0001) {
                dx = 1;
                dz = 0;
                distance = 1;
            }

            const nx = dx / distance;
            const nz = dz / distance;

            // Calculate how fast the player is moving towards the rock.
            const playerVelocityX =
                (player.location[0] - previousPlayerPosition[0]) / dt;

            const playerVelocityZ =
                (player.location[2] - previousPlayerPosition[2]) / dt;

            const relativeSpeed =
                playerVelocityX * nx + playerVelocityZ * nz;

            // Move the player outside the rock instead of allowing overlap.
            const correction = minimumDistance - distance;

            player.location = vec3.fromValues(
                px - nx * correction,
                player.location[1],
                pz - nz * correction
            );

            // Only transfer momentum if the player is moving towards the rock.
            if (relativeSpeed > 0) {
                const impulse =
                    (1 + this.restitution) *
                    relativeSpeed *
                    this.playerMass *
                    this.rockMass /
                    (this.playerMass + this.rockMass);

                this.velocity[0] += nx * impulse / this.rockMass;
                this.velocity[2] += nz * impulse / this.rockMass;

                // Approximate torque: off-centre pushes make the rock spin.
                const tangentialSpeed =
                    nx * playerVelocityZ - nz * playerVelocityX;

                this.angularVelocity += tangentialSpeed * 0.35;
            }
        }

        private integrate(dt: number): void {
            this.rock.location = vec3.fromValues(
                this.rock.location[0] + this.velocity[0] * dt,
                this.rock.location[1],
                this.rock.location[2] + this.velocity[2] * dt
            );
        }

        private handleStaticCollisions(): void {
            const position = this.rock.location;
            const bounds = this.collisions.bounds;

            // Keep the rock inside the world.
            if (position[0] - this.rockRadius < bounds.minX) {
                position[0] = bounds.minX + this.rockRadius;
                this.velocity[0] = Math.abs(this.velocity[0]) * this.restitution;
            }

            if (position[0] + this.rockRadius > bounds.maxX) {
                position[0] = bounds.maxX - this.rockRadius;
                this.velocity[0] = -Math.abs(this.velocity[0]) * this.restitution;
            }

            if (position[2] - this.rockRadius < bounds.minZ) {
                position[2] = bounds.minZ + this.rockRadius;
                this.velocity[2] = Math.abs(this.velocity[2]) * this.restitution;
            }

            if (position[2] + this.rockRadius > bounds.maxZ) {
                position[2] = bounds.maxZ - this.rockRadius;
                this.velocity[2] = -Math.abs(this.velocity[2]) * this.restitution;
            }

            // Collide with trees and other static circular obstacles.
            for (const obstacle of this.collisions.obstacles) {
                let dx = position[0] - obstacle.x;
                let dz = position[2] - obstacle.z;

                const distance = Math.sqrt(dx * dx + dz * dz);
                const minimumDistance = this.rockRadius + obstacle.radius;

                if (distance >= minimumDistance) continue;

                const nx = distance > 0.0001 ? dx / distance : 1;
                const nz = distance > 0.0001 ? dz / distance : 0;

                // Separate the rock from the obstacle.
                const correction = minimumDistance - distance;

                position[0] += nx * correction;
                position[2] += nz * correction;

                // Reflect velocity only if moving into the obstacle.
                const normalVelocity =
                    this.velocity[0] * nx + this.velocity[2] * nz;

                if (normalVelocity < 0) {
                    this.velocity[0] -=
                        (1 + this.restitution) * normalVelocity * nx;

                    this.velocity[2] -=
                        (1 + this.restitution) * normalVelocity * nz;
                }
            }

            this.rock.location = vec3.clone(position);
        }

        private applyFriction(dt: number): void {
            // Exponential damping makes the result less dependent on frame rate.
            const damping = Math.exp(-this.friction * dt);

            this.velocity[0] *= damping;
            this.velocity[2] *= damping;
            this.angularVelocity *= damping;

            // Stop tiny movements to avoid endless sliding.
            if (Math.hypot(this.velocity[0], this.velocity[2]) < 0.03) {
                this.velocity[0] = 0;
                this.velocity[2] = 0;
            }

            if (Math.abs(this.angularVelocity) < 0.03) {
                this.angularVelocity = 0;
            }
        }

        private applyRotation(dt: number): void {
            const newRotation = quat.rotateY(
                quat.create(),
                this.rock.rotation,
                this.angularVelocity * dt
            );

            this.rock.rotation = newRotation;
        }

        reset(): void {
            this.rock.location = vec3.clone(this.initialPosition);
            this.rock.rotation = quat.clone(this.initialRotation);

            this.velocity = vec3.create();
            this.angularVelocity = 0;
        }
    }