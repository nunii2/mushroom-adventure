export class MenuRenderer {
    readonly canvas: HTMLCanvasElement;
    private readonly ctx: CanvasRenderingContext2D;
    private readonly background = new Image();

    private readonly mainOptions = [
        "Continue",
        "New Game"
    ];

    private readonly exitOptions = [
        "Resume",
        "Exit"
    ];
    private readonly defeatOptions = [
        "Try Again",
        "Main Menu"
    ];

    private menu: "main" | "exit" | "defeat" = "main";

    get options(): readonly string[] {
        if (this.menu === "exit") {
            return this.exitOptions;
        }

        if (this.menu === "defeat") {
            return this.defeatOptions;
        }

        return this.mainOptions;
    }

    private selectedIndex = 1;

    private canContinue = false;

    constructor() {
        this.canvas = document.createElement("canvas");

        this.ctx = this.canvas.getContext("2d")!;

        this.canvas.style.position = "fixed";
        this.canvas.style.top = "0";
        this.canvas.style.left = "0";
        this.canvas.style.zIndex = "20";

        document.body.appendChild(this.canvas);

        this.resize();

        window.addEventListener("resize", () => {
            this.resize();
        });

        this.background.onload = () => {
            this.draw();
        };

        this.background.src = "data/menu-background.png";
    }

    private resize(): void {
        this.canvas.width = window.innerWidth;
        this.canvas.height = window.innerHeight;

        this.draw();
    }

    draw(): void {
        const width = this.canvas.width;
        const height = this.canvas.height;

        this.ctx.clearRect(0, 0, width, height);

        if (this.menu !== "main") {
            this.drawOverlay();
            return;
        }

        this.ctx.fillStyle = "#0b1924";
        this.ctx.fillRect(0, 0, width, height);

        if (this.background.naturalWidth > 0) {
            const scale = Math.max(
                width / this.background.naturalWidth,
                height / this.background.naturalHeight
            );

            const imageWidth = this.background.naturalWidth * scale;
            const imageHeight = this.background.naturalHeight * scale;

            this.ctx.drawImage(
                this.background,
                (width - imageWidth) / 2,
                (height - imageHeight) / 2,
                imageWidth,
                imageHeight
            );
        }

        this.ctx.textAlign = "center";
        this.ctx.textBaseline = "middle";
        this.ctx.fillStyle = "#f4d58d";

        const fontSize = Math.min(width * 0.065, height * 0.12);

        this.ctx.font = `italic ${fontSize}px Georgia`;

        this.ctx.shadowColor = "rgba(0, 0, 0, 0.8)";
        this.ctx.shadowBlur = 12;

        this.ctx.fillText(
            "The Last Basket",
            width / 2,
            height * 0.25
        );

        this.ctx.shadowBlur = 0;
        this.drawOptions();

        // Game instructions
        const instructionSize = Math.min(width * 0.018, height * 0.03);

        this.ctx.font = `${instructionSize}px Georgia`;
        this.ctx.fillStyle = "#f2e6ce";
        this.ctx.textAlign = "center";
        this.ctx.shadowColor = "black";
        this.ctx.shadowBlur = 8;

        this.ctx.fillText(
            "Gather the mushrooms before time runs out.",
             width / 2, height * 0.72
        );

        this.ctx.fillText(
            "Beware of the raven — it can scatter your mushrooms.",
            width / 2, height * 0.76
        );

        // Controls
        this.ctx.fillStyle = "#f4d58d";

        this.ctx.fillText(
            "WASD – Move     SHIFT – Sprint",
            width / 2, height * 0.82
        );

        this.ctx.fillText(
            "SPACE – Jump     ESC – Pause",
            width / 2, height * 0.86
        );

        this.ctx.shadowBlur = 0;
    }

    private drawOverlay(): void {
        const width = this.canvas.width;
        const height = this.canvas.height;

        this.ctx.fillStyle = "rgba(5, 12, 20, 0.78)";
        this.ctx.fillRect(0, 0, width, height);

        this.ctx.textAlign = "center";
        this.ctx.textBaseline = "middle";

        const titleSize = Math.min(width * 0.045, height * 0.075);

        this.ctx.font = `italic ${titleSize}px Georgia`;
        this.ctx.fillStyle = "#f4d58d";

        if (this.menu === "defeat") {
            this.ctx.fillText(
                "Time Has Run Out",
                width / 2, height * 0.30
            );

            this.ctx.font = `${titleSize * 0.5}px Georgia`;
            this.ctx.fillStyle = "#f2e6ce";

            this.ctx.fillText(
                "The forest grows silent...",
                width / 2, height * 0.39
            );} else {
                this.ctx.fillText(
                    "Return to Main Menu?",
                    width / 2, height * 0.36
                );
            }

    this.drawOptions();
}

    private drawOptions(): void {
        const width = this.canvas.width;
        const height = this.canvas.height;

        const startY = height * (this.menu === "main" ? 0.45 : 0.50);
        const spacing = height * 0.085;

        const fontSize = Math.min(width * 0.025, height * 0.045);

        this.ctx.textAlign = "center";
        this.ctx.textBaseline = "middle";

        for (let i = 0; i < this.options.length; i++) {
            const y = startY + i * spacing;
            const selected = i === this.selectedIndex;

            const disabled = this.isDisabled(i);

            if (disabled) {
                this.ctx.fillStyle = "#777777";
            } else if (selected) {
                this.ctx.fillStyle = "#ffd780";
            } else {
                this.ctx.fillStyle = "#f2e6ce";
            }

            const size = selected && !disabled ? fontSize * 1.15 : fontSize;

            this.ctx.font = `${size}px Georgia`;

            if (selected && !disabled) {
                this.ctx.shadowColor = "#e8ac45";
                this.ctx.shadowBlur = 12;
            }

            const text = selected && !disabled ? `◆  ${this.options[i]}  ◆` : this.options[i];

            this.ctx.fillText(text, width / 2, y);
            this.ctx.shadowBlur = 0;
        }
    }

    get selected(): number {
        return this.selectedIndex;
    }

    isDisabled(index: number): boolean {
        if (this.menu !== "main") {
            return false;
        }

        return index === 0 && !this.canContinue;
    }

    setSelected(index: number): void {
        if (index < 0 || index >= this.options.length || this.isDisabled(index) || index === this.selectedIndex) {
            return;
        }

        this.selectedIndex = index;
        this.draw();
    }

    getOptionAt(x: number, y: number): number {
        const width = this.canvas.width;
        const height = this.canvas.height;

        const startY = height * (this.menu === "main" ? 0.45 : 0.50);
        const spacing = height * 0.085;
        const fontSize = Math.min(width * 0.025, height * 0.045);

        for (let i = 0; i < this.options.length; i++) {
            const optionY = startY + i * spacing;

            const halfWidth = fontSize * 4;
            const halfHeight = spacing * 0.4;

            if (x >= width / 2 - halfWidth && x <= width / 2 + halfWidth && y >= optionY - halfHeight && y <= optionY + halfHeight) {
                return i;
            }
        }

        return -1;
    }

    hide(): void {
        this.canvas.style.display = "none";
    }

    showMainMenu(hasSavedProgress: boolean): void {
        this.menu = "main";
        this.canContinue = hasSavedProgress;
        this.selectedIndex = hasSavedProgress ? 0 : 1;
        this.canvas.style.cursor = "default";
        this.canvas.style.display = "block";

        this.draw();
    }

    showExitConfirmation(): void {
        this.menu = "exit";
        this.selectedIndex = 0;
        this.canvas.style.cursor = "default";
        this.canvas.style.display = "block";

        this.draw();
    }

    showDefeat(): void {
        this.menu = "defeat";
        this.selectedIndex = 0;
        this.canvas.style.cursor = "default";
        this.canvas.style.display = "block";

        this.draw();
    }
}