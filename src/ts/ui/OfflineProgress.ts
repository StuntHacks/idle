import { OfflineResults, useGame } from "game_logic/Game";
import { TranslatedElement } from "./elements/TranslatedElement";
import { UI } from "./UI";
import { useSettings } from "utils/SettingsHandler";
import { Numbers } from "numbers/numbers";
import { Energy } from "game_logic/currencies/inferred/Energy";
import { Currency, useCurrency } from "game_logic/currencies/Currencies";
import { requireElement } from "utils/dom";
import { useTranslation, useTranslator } from "i18n/i18n";

export class OfflineProgressUI {
    private static progressBarContainer: HTMLElement;
    private static progressBar: HTMLElement;
    private static speedupButton: HTMLElement;
    private static skipButton: HTMLElement;

    public static prepare() {
        requireElement("offline-progress").classList.add("calculating");
    }

    public static initialize() {
        OfflineProgressUI.progressBar = requireElement("offline-progress-bar");
        OfflineProgressUI.progressBarContainer = OfflineProgressUI.progressBar.parentElement!;
        requireElement("offline-progress-accept").addEventListener("click", () => OfflineProgressUI.dismiss());
        OfflineProgressUI.speedupButton = requireElement("offline-progress-speedup");
        OfflineProgressUI.speedupButton.addEventListener("click", () => useGame().speedUpOffline());
        OfflineProgressUI.skipButton = requireElement("offline-progress-skip");
        OfflineProgressUI.skipButton.addEventListener("click", () => useGame().skipOffline());
    }

    public static dismiss() {
        UI.selectStartingTab();
        requireElement("offline-progress").classList.add("dismissed");
    }

    public static setProgress(percentage: number, ticks: number) {
        OfflineProgressUI.progressBar.style.width = `${Math.min(Math.max(percentage, 0), 100)}%`;
        OfflineProgressUI.progressBarContainer.dataset.label = useTranslator().interpolate(
            useTranslation("misc.ticksLeft"),
            [(ticks).toLocaleString(useSettings().general.settings.language?.value ?? "en")]
        );

        if (ticks <= 500) {
            OfflineProgressUI.speedupButton.classList.add("disabled");
        }
    }

    public static setDuration(duration: string) {
        requireElement("offline-duration").textContent = duration;
    }

    public static renderProgress(progress: OfflineResults) {
        if (useSettings().gameplay.settings.autoAcceptOfflineTime?.value) {
            OfflineProgressUI.dismiss();
        } else {
            const screen = requireElement("offline-progress");
            screen.classList.remove("calculating");
            screen.classList.add("displaying");
            const title = requireElement<TranslatedElement>("offline-progress-title");
            title.refresh("misc.offlineProgress");

            const results = requireElement("offline-results");
            results.classList.remove("hidden");

            for (const stage in progress) {
                const container = document.createElement("div");
                container.classList.add("stage");
                results.appendChild(container);

                for (const group in progress[stage]) {
                    const groupContainer = document.createElement("div");
                    groupContainer.classList.add("group", group);
                    container.appendChild(groupContainer);

                    for (const gain of progress[stage][group]) {
                        const currency = useCurrency(gain.hash) as Currency;
                        if (!currency) continue;
                        const element = document.createElement("div");
                        groupContainer.appendChild(element);

                        const negative = gain.amount.lt(0);
                        const absolute = gain.amount.abs();
                        let amount = "";
                        switch (gain.hash) {
                            case "energy":
                                amount = Energy.getFormatted(absolute);
                                break;
                            default:
                                amount = Numbers.getFormatted(absolute);
                        }

                        const label = document.createElement("span");
                        label.textContent = `${negative ? "-" : "+"}${amount}`;
                        element.appendChild(label);

                        element.classList.add("gain", gain.hash);
                        element.classList.toggle("negative", negative);

                        const particle = document.createElement("div");
                        particle.className = `resource ${currency.className || ""}`;
                        element.prepend(particle);
                    }
                }
            }
        }
    }
}
