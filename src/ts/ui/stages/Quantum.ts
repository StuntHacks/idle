import { useStat } from "game_logic/StatHandler";
import { EnergyUI } from "./quantum/Energy";
import { FieldsTabUI } from "./quantum/FieldsTab";
import { FooterUI } from "../Footer";
import { useTranslation } from "i18n/i18n";
import { requireElement } from "utils/dom";
import { useFlag, useSaveHandler } from "SaveHandler/SaveHandler";

export class QuantumUI {
    public static initialize() {
        EnergyUI.initialize();
        FieldsTabUI.initialize();

        if (useFlag("quantum.gluons_unlocked")) {
            QuantumUI.unlockGluons();
        }

        useSaveHandler().registerFlagCallback("quantum.gluons_unlocked", (_, value) => {
            if (value) {
                QuantumUI.unlockGluons();
                FooterUI.highlight("bosons");
            }
        })
    }

    private static unlockGluons() {
        requireElement("footer-bosons").classList.remove("hidden");
        requireElement("footer-gluons").classList.remove("hidden");
    }

    public static updateActiveConverters(num: number) {
        const container = requireElement("active-converters");
        container.textContent = `${useTranslation("stages.quantum.energy.conversion.active")} ${num}/${useStat("max_converters").total.toNumber()}`;
    }
}
