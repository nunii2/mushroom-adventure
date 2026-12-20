export class HUDRenderer {
    private readonly canvas: HTMLCanvasElement;
    private readonly ctx: CanvasRenderingContext2D;

    constructor() {
        this.canvas = document.createElement("canvas");
        this.ctx = this.canvas.getContext("2d")!;

        this.canvas.style.position = "fixed";
        this.canvas.style.top = "0";
        this.canvas.style.left = "0";
        this.canvas.style.pointerEvents = "none";
        this.canvas.style.zIndex = "10";

        document.body.appendChild(this.canvas);

        this.resize();

        window.addEventListener("resize", () => this.resize());
    }

    private resize(): void {
        this.canvas.width = window.innerWidth;
        this.canvas.height = window.innerHeight;
    }

    draw(level: number, collected: number, required: number, time: number): void {
        this.hide();

        const width = this.canvas.width;

        this.ctx.font = "bold 28px Georgia";
        this.ctx.textBaseline = "middle";

        const counter = `Night ${level}  |  Mushrooms: ${collected} / ${required}`;

        const totalSeconds = Math.ceil(time);
        const minutes = Math.floor(totalSeconds / 60);
        const seconds = totalSeconds % 60;
        const timer = `${minutes}:${String(seconds).padStart(2, "0")}`;

        const counterWidth = this.ctx.measureText(counter).width + 30;
        const timerWidth = this.ctx.measureText(timer).width + 30;

        this.ctx.fillStyle = "rgba(5, 12, 20, 0.85)";

        this.ctx.beginPath();
        this.ctx.roundRect(15, 15, counterWidth, 55, 12);
        this.ctx.roundRect(width - timerWidth - 15, 15, timerWidth, 55, 12);
        this.ctx.fill();

        this.ctx.fillStyle = "#f4d58d";
        this.ctx.textAlign = "left";
        this.ctx.fillText(counter, 30, 42.5);

        if (time <= 15) {
            this.ctx.fillStyle = "#ff6868";
        }

        this.ctx.textAlign = "right";
        this.ctx.fillText(timer, width - 30, 42.5);
    }

    hide(): void {
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }
}