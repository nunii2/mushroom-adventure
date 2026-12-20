import { ProgressSystem } from "./logic/ProgressSystem.ts";

export enum GameState {
    MAIN_MENU,
    INTRO,
    LEVEL_1,
    LEVEL_2,
    LEVEL_3,
    DIALOGUE,
    EXIT_CONFIRMATION,
    WIN,
    LOSE
}

// Defines the structure of each level in the JSON file (so the progress is saved if the player exits the game and comes back later)
type Level = {
    number: 1 | 2 | 3;
    mushrooms: number;
    time: number;
};

const response = await fetch("data/levels.json");

if (!response.ok) {
    throw new Error("Could not load levels.json");
}

const levelData: Level[] = await response.json();

const levels = {
    [GameState.LEVEL_1]: levelData[0],
    [GameState.LEVEL_2]: levelData[1],
    [GameState.LEVEL_3]: levelData[2]
};

export const maxMushrooms = Math.max(...levelData.map(level => level.mushrooms));

type GameFlowUI = {
    dialogueBox: HTMLElement;
    dialogueText: HTMLElement;
    counter: HTMLElement;
    timerDisplay: HTMLElement;
};

export class GameFlow {
    private currentState: GameState = GameState.MAIN_MENU;
    private dialogueLines: string[] = [];
    private dialogueIndex = 0;
    private stateAfterDialogue: GameState = GameState.LEVEL_2;
    private readonly progressSystem = new ProgressSystem();
    private stateBeforePause: GameState = GameState.LEVEL_1;

    constructor(private readonly ui: GameFlowUI) {
        this.ui.dialogueBox.style.display = "none";
        this.ui.counter.style.display = "none";
        this.ui.timerDisplay.style.display = "none";
    }

    get state(): GameState {
        return this.currentState;
    }

    get level() {
        return levels[this.currentState as keyof typeof levels];
    }

    get isGameplay(): boolean {
        return this.level !== undefined;
    }

    get hasSavedProgress(): boolean {
        return this.progressSystem.loadProgress() !== null;
    }

    updateCounter(collected: number): boolean {
        const required = this.level.mushrooms;
        this.ui.counter.textContent = `Level ${this.level.number} - Mushrooms: ${collected} / ${required}`;
        if (collected < required) return false;
        this.completeLevel(this.level.number);
        return true;
    }

    startGame(newGame: boolean): void {
        if (this.currentState !== GameState.MAIN_MENU) {
            return;
        }

        if (newGame) {
            this.progressSystem.clearProgress();
        }

        const savedLevel = this.progressSystem.loadProgress() ?? 1;

        switch (savedLevel) {
            case 2:
                this.currentState = GameState.LEVEL_2;
                break;

            case 3:
                this.currentState = GameState.LEVEL_3;
                break;

            default:
                this.currentState = GameState.LEVEL_1;
                break;
        }

        this.ui.dialogueBox.style.display = "none";

        this.updateCounter(0);
        this.ui.counter.style.display = "block";
        this.ui.timerDisplay.style.display = "block";
    }

    pauseGame(): void {
        if (!this.isGameplay) {
            return;
        }

        this.stateBeforePause = this.currentState;
        this.currentState = GameState.EXIT_CONFIRMATION;
    }

    resumeGame(): void {
        if (this.currentState !== GameState.EXIT_CONFIRMATION) {
            return;
        }

        this.currentState = this.stateBeforePause;
    }

    exitToMenu(): void {
        if (this.currentState !== GameState.EXIT_CONFIRMATION) {
        return;
        }

        const pausedLevel = levels[
            this.stateBeforePause as keyof typeof levels
        ];

        this.progressSystem.saveProgress(pausedLevel.number);

        this.currentState = GameState.MAIN_MENU;

        this.ui.counter.style.display = "none";
        this.ui.timerDisplay.style.display = "none";
        this.ui.dialogueBox.style.display = "none";
    }

    private completeLevel(level: 1 | 2 | 3): void {
        switch (level) {
            case 1:
                this.progressSystem.saveProgress(2);
                this.beginDialogue(
                    [
                        "Girl: I brought the mushrooms.",
                        "Grandmother: Thank you. Tomorrow, I will need more."
                    ],
                    GameState.LEVEL_2
                );
                break;

            case 2:
                this.progressSystem.saveProgress(3);
                this.beginDialogue(
                    [
                        "Girl: Here is another basket.",
                        "Grandmother: There is still more to gather."
                    ],
                    GameState.LEVEL_3
                );
                break;

            case 3:
                this.progressSystem.clearProgress();
                this.beginDialogue(
                    [
                        "Girl: I brought the last basket.",
                        "Grandmother: Come and rest."
                    ],
                    GameState.WIN
                );
                break;
        }
    }

    advanceDialogue(): boolean {
        if (this.currentState !== GameState.DIALOGUE) {
            return false;
        }

        this.dialogueIndex++;

        if (this.dialogueIndex < this.dialogueLines.length) {
            this.ui.dialogueText.textContent = this.dialogueLines[this.dialogueIndex];

            return false;
        }

        this.currentState = this.stateAfterDialogue;
        this.ui.dialogueBox.style.display = "none";

        if (this.isGameplay) {
            this.updateCounter(0);
            this.ui.counter.style.display = "block";
            this.ui.timerDisplay.style.display = "block";

            return true;
        }

        return false;
    }

    lose(): void {
        this.progressSystem.clearProgress();
        this.currentState = GameState.LOSE;
    }

    showWin(): void {
        this.ui.counter.style.display = "none";
        this.ui.timerDisplay.style.display = "none";

        this.ui.dialogueBox.style.display = "block";
        this.ui.dialogueText.textContent =
            "CONGRATULATIONS! You saved the grandma!";

        this.ui.dialogueBox.querySelector("small")?.setAttribute("hidden", "");
    }

    showLose(): void {
        this.ui.counter.style.display = "none";
        this.ui.timerDisplay.style.display = "none";

        this.ui.dialogueBox.style.display = "block";
        this.ui.dialogueText.textContent =
            "Time's up! Grandma won't be happy.";

        this.ui.dialogueBox.querySelector("small")?.setAttribute("hidden", "");
    }

    private beginDialogue(
        lines: string[],
        nextState: GameState
    ): void {
        this.dialogueLines = lines;
        this.dialogueIndex = 0;
        this.stateAfterDialogue = nextState;

        this.currentState = GameState.DIALOGUE;

        this.ui.dialogueBox.style.display = "block";
        this.ui.dialogueText.textContent = this.dialogueLines[0];

        this.ui.dialogueBox.querySelector("small")?.removeAttribute("hidden");

        this.ui.counter.style.display = "none";
        this.ui.timerDisplay.style.display = "none";
    }
}
