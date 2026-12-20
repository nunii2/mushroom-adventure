export class ProgressSystem {

    private readonly storageKey = "theLastBasket_currentLevel";

    saveProgress(level: number): void {
        localStorage.setItem(this.storageKey, level.toString());
    }

    loadProgress(): number | null {
        const savedLevel = localStorage.getItem(this.storageKey);

        if (savedLevel === "1" || savedLevel === "2" || savedLevel === "3") {
            return Number(savedLevel);
        }

        return null;
    }

    clearProgress(): void {
        localStorage.removeItem(this.storageKey);
    }
}