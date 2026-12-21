
import type { vec3 } from "gl-matrix";

type SphereTrigger = {
    center: vec3;
    radius: number;
    condition: () => boolean;
    onEnter: () => void;
    wasInside: boolean;
    triggered: boolean;
};

export class TriggerSystem {
    private triggers: SphereTrigger[] = [];

    addSphereTrigger(
        center: vec3,
        radius: number,
        condition: () => boolean,
        onEnter: () => void
    ): void {
        this.triggers.push({
            center,
            radius,
            condition,
            onEnter,
            wasInside: false,
            triggered: false
        });
    }

    update(playerPosition: vec3): void {
        for (const trigger of this.triggers) {

            const dx = playerPosition[0] - trigger.center[0];
            const dz = playerPosition[2] - trigger.center[2];

            const distanceSquared = dx * dx + dz * dz;

            const inside = distanceSquared <= trigger.radius * trigger.radius;

            const entered = inside && !trigger.wasInside;

            if (entered && !trigger.triggered &&trigger.condition()) {
                trigger.triggered = true;
                trigger.onEnter();
            }

            trigger.wasInside = inside;
        }
    }

    reset(): void {
        for (const trigger of this.triggers) {
            trigger.wasInside = false;
            trigger.triggered = false;
        }
    }
}
