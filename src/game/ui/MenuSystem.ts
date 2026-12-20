import type { MenuRenderer } from "./MenuRenderer.ts";

export class MenuSystem {
    constructor(
        private readonly renderer: MenuRenderer,
        private readonly onSelect: (index: number) => void
    ) {
        this.renderer.canvas.addEventListener("mousemove", (event) => {
            const index = this.renderer.getOptionAt(
                event.offsetX,
                event.offsetY
            );

            if (index !== -1 && !this.renderer.isDisabled(index)) {
                this.renderer.setSelected(index);
                this.renderer.canvas.style.cursor = "pointer";
            } else {
                this.renderer.canvas.style.cursor = "default";
            }
        });

        this.renderer.canvas.addEventListener("click", (event) => {
            const index = this.renderer.getOptionAt(
                event.offsetX,
                event.offsetY
            );

            if (index !== -1 && !this.renderer.isDisabled(index)) {
                this.renderer.setSelected(index);
                this.onSelect(index);
            }
        });
    }

    handleKeyDown(event: KeyboardEvent): void {
        const key = event.key.toLowerCase();

        if (event.repeat) {
            return;
        }

        if (key === "w" || key === "arrowup") {
            event.preventDefault();
            this.moveSelection(-1);
        } else if (key === "s" || key === "arrowdown") {
            event.preventDefault();
            this.moveSelection(1);
        } else if (key === "enter" || event.code === "Space") {
            event.preventDefault();
            this.onSelect(this.renderer.selected);
        }
    }

    private moveSelection(direction: number): void {
        const count = this.renderer.options.length;
        let index = this.renderer.selected;

        do {
            index = (index + direction + count) % count;
        } while (this.renderer.isDisabled(index));

        this.renderer.setSelected(index);
    }
}