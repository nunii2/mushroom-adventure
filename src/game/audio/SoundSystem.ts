export class SoundSystem {
    private pickup = new Audio("data/sounds/pickup.wav");
    private raven = new Audio("data/sounds/raven.wav");
    private scatter = new Audio("data/sounds/scatter.wav");
    private click = new Audio("data/sounds/click.wav");

    playPickup(): void {
        this.pickup.currentTime = 0;
        this.pickup.play();
    }

    playRaven(): void {
        this.raven.currentTime = 0;
        this.raven.play();
    }

    playScatter(): void {
        this.scatter.currentTime = 0;
        this.scatter.play();
    }

    playClick(): void {
        this.click.currentTime = 0;
        this.click.play();
    }
}

export const soundSystem = new SoundSystem();