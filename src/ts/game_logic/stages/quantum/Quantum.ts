import Decimal from "break_eternity.js";
import { Stage } from "game_logic/Game";
import { QuantumFluctuator } from "./Fluctuator";
import { FluctuatorElement } from "ui/elements/quantum/FluctuatorElement";
import { QuantumField } from "./Field";
import { FIELD_DATA } from "./field_data";
import { useSave } from "SaveHandler/SaveHandler";
import { useStat } from "game_logic/StatHandler";
import { ConverterElement } from "ui/elements/quantum/ConverterElement";
import { ParticleConverter } from "./Converter";
import { QuantumUI } from "ui/stages/Quantum";
import { Numbers } from "numbers/numbers";
import { Energy } from "game_logic/currencies/inferred/Energy";
import { useInferredCurrency } from "game_logic/currencies/Currencies";
import { QuarkAggregate } from "game_logic/currencies/inferred/QuarkAggregate";
import { UpgradeElement } from "ui/elements/UpgradeElement";
import { useNotif } from "ui/NotificationManager";
import { useTranslation } from "i18n/i18n";
import { UI } from "ui/UI";
import { ForceTreeElement } from "ui/elements/quantum/ForceTreeElement";
import { UpgradeNodeElement } from "ui/elements/quantum/UpgradeNodeElement";
import { requireChild, requireElement } from "utils/dom";
import constants from "game_logic/data/constants.json";
import { Logger } from "utils/Logger";

export interface QuantumStageUnlocks {
    forces: boolean;
    hadrons: boolean;
    mass: boolean;
}

interface NewDots {
    energy: boolean;
    forces: boolean;
    hadrons: boolean;
    mass: boolean;
}

export class QuantumStage implements Stage {
    public identifier = "quantum";
    private fluctuators: QuantumFluctuator[] = [];
    private fields: QuantumField[] = [];
    private converters: ParticleConverter[] = [];
    private activeConverters: number[] = [];
    private conversionInput: Decimal = new Decimal(1);
    private inputElement: HTMLElement;
    private costElement: HTMLElement;
    private energyCostText: string = "";
    private unlocks: QuantumStageUnlocks = {
        forces: false,
        hadrons: false,
        mass: false,
    };
    private newDots: NewDots = {
        energy: false,
        forces: false,
        hadrons: false,
        mass: false,
    };

    private energyUpgrades: UpgradeElement[];
    private forceUpgrades: UpgradeNodeElement[];

    constructor() {
        customElements.define("fluctuator-block", FluctuatorElement);
        customElements.define("particle-converter", ConverterElement);
        customElements.define("upgrade-node", UpgradeNodeElement);
        customElements.define("force-tree", ForceTreeElement);
        this.initializeFields();

        const converters = useSave((s) => s.stages.quantum.converters);
        for (let i = 0; i < 4; i++) {
            const saved = converters[i] ?? { enabled: false, locked: true, acc: 0 };
            const element = requireChild<ConverterElement>(document, `particle-converter:nth-of-type(${i + 1})`);
            const c = new ParticleConverter(i, element, this.enableConverter, this.getEnergyCost, saved.acc);
            c.toggleLock(saved.locked);
            if (saved.enabled) this.activeConverters.push(i);
            this.converters.push(c);
        }

        this.conversionInput = useSave((s) => s.stages.quantum.conversionInput);
        this.inputElement = requireChild(document, "#quark-conversion-input .input > span");
        this.costElement = requireChild(document, "#quark-conversion-input .energy-cost > span");

        requireElement("conversion-decrease").addEventListener("click", () => {
            this.conversionInput = this.conversionInput.divide(10).clampMin(1);
            this.updateConversionInput();
        });

        requireElement("conversion-increase").addEventListener("click", () => {
            this.conversionInput = this.conversionInput.multiply(10).clampMax(useStat("max_conversion_input").total ?? 1e9);
            this.updateConversionInput();
        });

        this.energyUpgrades = Array.from(document.querySelectorAll("#quantum-energy-upgrades stat-upgrade")).map(e => e as UpgradeElement);
        this.forceUpgrades = Array.from(document.querySelectorAll("[data-tab='forces'] upgrade-node")).map(e => e as UpgradeNodeElement);
        this.updateConversionInput();
        this.updateConverters();
    }

    public initializeFields() {
        this.fields = [];
        this.fluctuators = [];
        for (let i = 0; i < 6; i++) {
            const saved = useSave((s) => s.stages.quantum.fields[i]?.selected);
            const fallback = Object.keys(FIELD_DATA)[i];

            if (saved && !FIELD_DATA[saved]) {
                Logger.warning("QuantumStage", `Unknown field ${saved} saved in slot ${i}. Using ${fallback} instead`);
            }

            const key = saved && FIELD_DATA[saved] ? saved : fallback;
            this.fields.push(
                new QuantumField(FIELD_DATA[key], i, key)
            );

            const element = document.querySelector<FluctuatorElement>(`fluctuator-block:nth-of-type(${i + 1})`);

            if (element) {
                this.fluctuators.push(new QuantumFluctuator(i, element, this.fields[i]));
            }
        }
    }

    private enableConverter = (index: number) => {
        const max = useStat("max_converters").total.toNumber();

        if (this.activeConverters.includes(index)) {
            this.activeConverters = this.activeConverters.filter(i => i !== index);
        } else {
            this.activeConverters.push(index);
        }
        while (this.activeConverters.length > max) {
            this.activeConverters.shift();
        }

        this.updateConverters();
    }

    private updateConverters() {
        for (let i = 0; i < this.converters.length; i++) {
            this.converters[i].toggle(this.activeConverters.includes(i));
        }

        QuantumUI.updateActiveConverters(this.activeConverters.length);
    }

    private getEnergyCost = (): Decimal => {
        return new Decimal(useStat("conversion_energy_cost").total).multiply(
            useStat("conversion_energy_scaling").total.pow(this.conversionInput.log10())
        );
    }

    private updateConversionInput() {
        useSave((s) => s.stages.quantum.conversionInput = this.conversionInput);
        this.inputElement.textContent = Numbers.getFormatted(this.conversionInput, 0, { upper: "1e4" });

        for (const converter of this.converters) {
            converter.setInput(this.conversionInput);
        }
    }

    private updateEnergyCost() {
        const text = Energy.getFormatted(this.getEnergyCost(), undefined, "ceil");
        if (text === this.energyCostText) return;
        this.costElement.textContent = text;
        this.energyCostText = text;
    }

    public static getParticleAmount(particle: ParticleModel): Decimal {
        if (particle.type === "quark") {
            return useStat("quark_gain").total
                    .multiply(useStat("fermion_gain").total);
        } else if (particle.type === "boson") {
            switch (particle.flavors[0]) {
                case "gluon":
                    return useStat("gluon_gain").total
                        .multiply(useStat("boson_gain").total);
            }
        } else if (particle.type === "lepton") {
            switch (particle.flavors[0]) {
                case "electron":
                    return useStat("electron_gain").total
                        .multiply(useStat("fermion_gain").total);
            }
        }

        return new Decimal(0);
    }

    private updateUnlocks() {
        if (this.unlocks.forces && this.unlocks.hadrons && this.unlocks.mass) return;

        const saved = useSave((s) => s.stages.quantum.unlocks);
        if (!this.unlocks.forces) {
            if (saved.forces || useInferredCurrency<QuarkAggregate>("quarks-total").getAmount().gte(constants.quantum.unlocks.forces)) {
                if (!saved.forces) {
                    useNotif({
                        title: useTranslation("notifications.quantum.unlocks.forces"),
                        icon: "lock_open",
                        onClick: () => UI.openSubTab("quantum-tab-forces")
                    });
                }
                this.unlocks.forces = true;
                useSave((s) => s.stages.quantum.unlocks.forces = true);
                requireElement("quantum-tab-forces").classList.remove("disabled");
                document.getElementById("forces-subtab-tooltip")?.remove();
            }
        }
    }

    private updateNewDots() {
        let energy = false, forces = false;

        for (const upgrade of this.energyUpgrades) {
            if (upgrade.canAfford() && !upgrade.isCompleted()) {
                energy = true;
                break;
            }
        }

        for (const fluctuator of this.fluctuators) {
            if (fluctuator.canUpgrade() && !fluctuator.isMaxed()) {
                energy = true;
                break;
            }
        }

        // let unlockedConverters = false;
        for (const converter of this.converters) {
            if (converter.isBlocked()) {
                energy = true;
                break;
            }
            // if (!converter.isLocked()) {
            //     unlockedConverters = true;
            //     break;
            // }
        }

        // if (unlockedConverters && this.activeConverters.length < useStat("max_converters").total.toNumber()) {
        //     energy = true;
        // }

        if (this.unlocks.forces) {
            for (const upgrade of this.forceUpgrades) {
                if (upgrade.canAfford() && !upgrade.isCompleted()) {
                    forces = true;
                    break;
                }
            }
        }

        if (energy !== this.newDots.energy) {
            this.newDots.energy = energy;
            requireElement("quantum-tab-energy").classList.toggle("new", energy);
        }

        if (forces !== this.newDots.forces) {
            this.newDots.forces = forces;
            requireElement("quantum-tab-forces").classList.toggle("new", forces);
        }
    }

    public update(tickLength: number, catchingUp: boolean) {
        this.updateUnlocks();
        if (!catchingUp) {
            this.updateEnergyCost();
            this.updateNewDots();
        }

        for (const fluctuator of this.fluctuators) {
            fluctuator.update(tickLength, catchingUp);
        }

        for (const converter of this.converters) {
            converter.update(tickLength, catchingUp);
        }
    }
}

export type ParticleType = "lepton" | "quark" | "boson";
export interface ParticleModel {
    type: string;
    flavors: string[];
    color?: string;
    multi?: boolean;
}
