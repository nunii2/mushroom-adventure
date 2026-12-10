export enum GameState {
    INTRO,
    LEVEL_1,
    LEVEL_2,
    LEVEL_3,
    DIALOGUE,
    WIN,
    LOSE
}

type GameFlowUI = {
    dialogueBox: HTMLElement;
    dialogueText: HTMLElement;
    counter: HTMLElement;
    timerDisplay: HTMLElement;
};

export class GameFlow {
    private currentState: GameState = GameState.INTRO;
    private dialogueLines: string[] = [];
    private dialogueIndex = 0;
    private stateAfterDialogue: GameState = GameState.LEVEL_2;

    constructor(private readonly ui: GameFlowUI) {
        // set up the introductory screen.
        this.ui.dialogueBox.style.display = "block";
        this.ui.dialogueText.textContent =
            "The dialog betwen mushroom and grandma";
    }

    get state(): GameState {
        return this.currentState;
    }

    get isGameplay(): boolean {
        return (
            this.currentState === GameState.LEVEL_1 ||
            this.currentState === GameState.LEVEL_2 ||
            this.currentState === GameState.LEVEL_3
        );
    }

    startGame(): void {
        if (this.currentState !== GameState.INTRO) {
            return;
        }

        this.currentState = GameState.LEVEL_1;

        this.ui.dialogueBox.style.display = "none";

        this.setCounterForLevel(GameState.LEVEL_1);
        this.ui.counter.style.display = "block";
        this.ui.timerDisplay.style.display = "block";
    }

    completeLevel(level: 1 | 2 | 3): void {
        switch (level) {
            case 1:
                this.beginDialogue(
                    [
                        "Girl: I brought the mushrooms.",
                        "Grandmother: Thank you. Tomorrow, I will need more."
                    ],
                    GameState.LEVEL_2
                );
                break;

            case 2:
                this.beginDialogue(
                    [
                        "Girl: Here is another basket.",
                        "Grandmother: There is still more to gather."
                    ],
                    GameState.LEVEL_3
                );
                break;

            case 3:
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
            this.setCounterForLevel(this.currentState);
            this.ui.counter.style.display = "block";
            this.ui.timerDisplay.style.display = "block";

            return true;
        }

        return false;
    }

    lose(): void {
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

    private setCounterForLevel(state: GameState): void {
        switch (state) {
            case GameState.LEVEL_1:
                this.ui.counter.textContent = "Level 1 - Mushrooms: 0 / 3";
                break;

            case GameState.LEVEL_2:
                this.ui.counter.textContent = "Level 2 - Mushrooms: 0 / 5";
                break;

            case GameState.LEVEL_3:
                this.ui.counter.textContent = "Level 3 - Mushrooms: 0 / 8";
                break;
        }
    }
}