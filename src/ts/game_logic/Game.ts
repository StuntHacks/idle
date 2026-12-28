import { QuantumStage } from "./stages/quantum/Quantum";
import { OfflineProgressUI } from "ui/OfflineProgress";
import { Utils } from "utils/utils";
import { Logger } from "utils/Logger";
import { handleError } from "utils/handleError";
import { initTranslator } from "i18n/i18n";
import { UI } from "ui/UI";
import { initSettings, useSettings } from "utils/SettingsHandler";
import { initSaveHandler, useSave, useSaveHandler } from "SaveHandler/SaveHandler";
import { initStatHandler } from "./StatHandler";
import { initCurrencyHandler, useCurrencyHandler } from "./currencies/Currencies";
import Decimal from "break_eternity.js";
import { RenderClock } from "ui/RenderClock";
import { initNotifications } from "ui/NotificationManager";
import { initTutorials } from "ui/TutorialManager";

export interface Stage {
    update(tickLength: number, catchingUp: boolean): void;
    identifier: string;
}

const TICK_RATE = 20;
export const TICK_LENGTH = 1000 / TICK_RATE;
const AUTOSAVE_INTERVAL = 30000;

class Game {
    private lastTimestamp: number | undefined = undefined;
    private delta: number = 0;
    private stages: Stage[];
    private catchingUp: boolean = false;
    private stopped: boolean = false;
    private offline?: { time: number, ticks: number };

    constructor() {
        initSettings();
        initSaveHandler();
        initCurrencyHandler();
        initStatHandler();
        initTranslator();
        initNotifications();
        initTutorials();
        UI.initialize();

        this.stages = [new QuantumStage()];

        UI.enableTransitions();
    }

    private autoSave = () => {
        if (this.catchingUp || this.stopped) return;
        if (!useSettings().general.settings.autoSave.value) return;
        useSaveHandler().saveData();
    }

    public timeskip(seconds: number) {
        if (this.lastTimestamp === undefined) return;
        this.lastTimestamp -= seconds * 1000;
    }

    public async start() {
        const now = Date.now();
        const offlineGap = Math.max(0, now - (useSave().timestamp ?? now));
        const noOfflineTime = useSettings().gameplay.settings.noOfflineTime?.value;

        if (!noOfflineTime && offlineGap > 5000) {
            await this.calculateOfflineProgress(offlineGap);
        } else {
            OfflineProgressUI.dismiss();
        }

        this.autoSave();
        setInterval(this.autoSave, AUTOSAVE_INTERVAL);
        document.addEventListener("visibilitychange", () => {
            if (document.hidden) this.autoSave();
        });

        window.requestAnimationFrame(this.loop);
    }

    public stop() {
        this.stopped = true;
    }

    private loop = (timestamp: number) => {
        if (this.stopped) return;
        window.requestAnimationFrame(this.loop);

        if (this.lastTimestamp === undefined) {
            this.lastTimestamp = timestamp;
            this.delta = 0;
            return;
        }

        if (this.catchingUp) {
            this.lastTimestamp = timestamp;
            return;
        }

        const elapsed = timestamp - this.lastTimestamp;
        this.lastTimestamp = timestamp;

        if (elapsed > 5000) {
            this.delta = 0;
            OfflineProgressUI.startCatchUp();

            this.calculateOfflineProgress(elapsed, true).then(() => {
                this.lastTimestamp = undefined;
                OfflineProgressUI.endCatchUp();
            }).catch((e) => {
                this.stop();
                handleError(e);
            });

            return;
        }

        this.delta += elapsed;
        if (this.delta > TICK_LENGTH * 10) {
            Logger.debug("Game", `High delta: ${this.delta.toFixed(1)}ms (${(this.delta / TICK_LENGTH).toFixed(1)} ticks)`);
        }

        while (this.delta >= TICK_LENGTH) {
            this.tick(TICK_LENGTH);
            this.delta -= TICK_LENGTH;
        }

        RenderClock.alpha = this.delta / TICK_LENGTH;
    }

    private tick(tickLength: number) {
        useSave((save) => save.runTime += tickLength);
        for (const stage of this.stages) {
            stage.update(tickLength, this.catchingUp);
        }
    }

    public speedUpOffline() {
        if (this.offline && this.offline.ticks > 500) {
            this.offline.ticks = Math.max(Math.ceil(this.offline.ticks / 2), 500);
        }
    }

    public skipOffline() {
        if (this.offline) {
            this.offline.ticks = Math.min(this.offline.ticks, 10);
        }
    }

    private calculateOfflineProgress(time: number, catchUp: boolean = false): Promise<void> {
        Logger.log("Game", `Calculating progress for ${Utils.getTimeString(time)} of offline time...`);
        this.offline = { time, ticks: Math.floor(time / TICK_LENGTH) };
        this.catchingUp = true;
        useSaveHandler().disableSaving();

        if (!catchUp) {
            OfflineProgressUI.prepare();
            OfflineProgressUI.setDuration(Utils.getTimeString(time));
        }

        const snapshot = useCurrencyHandler().snapshot();

        return new Promise((resolve, reject) => {
            const processChunk = () => {
                try {
                    if (!this.offline) {
                        resolve();
                        return;
                    }

                    const chunkStart = performance.now();

                    while (this.offline.ticks > 0) {
                        const tickLength = this.offline.time / this.offline.ticks;
                        this.tick(tickLength);
                        this.offline.time -= tickLength;
                        this.offline.ticks--;
                        if (performance.now() - chunkStart >= 16) break;
                    }

                    if (this.offline.ticks > 0) {
                        OfflineProgressUI.setProgress((1 - this.offline.time / time) * 100, this.offline.ticks, catchUp);
                        setTimeout(processChunk, 0);
                    } else {
                        this.catchingUp = false;
                        useSaveHandler().enableSaving();
                        const results: OfflineResults = useCurrencyHandler().diff(snapshot);
                        this.offline = undefined;

                        if (!catchUp) {
                            if (time > 60 * 1000) {
                                OfflineProgressUI.renderProgress(results);
                            } else {
                                OfflineProgressUI.dismiss();
                            }
                        }

                        resolve();
                    }
                } catch (e) {
                    reject(e);
                }
            };

            processChunk();
        });
    }
}

export type OfflineResults = {
    [stage: string]: {
        [group: string]: OfflineGain[];
    };
};
 
export interface OfflineGain {
    hash: string;
    amount: Decimal;
}

let _instance: Game;
export const useGame = (): Game => {
    if (!_instance) throw new Error("Call initGame() first");
    return _instance;
};
export const stopGame = () => {
    _instance?.stop();
};
export const initGame = (): Game => {
    _instance = new Game();
    return _instance;
};
