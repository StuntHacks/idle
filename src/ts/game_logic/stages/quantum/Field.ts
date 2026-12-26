import { QuantumFieldElement } from "ui/elements/quantum/QuantumFieldElement";
import { ParticleModel, ParticleType, QuantumStage } from "./Quantum";
import { useSettings } from "utils/SettingsHandler";
import { useFlag, useSaveHandler } from "SaveHandler/SaveHandler";
import { useStat } from "game_logic/StatHandler";
import { useCurrencyHandler } from "game_logic/currencies/Currencies";
import { UI } from "ui/UI";
import { requireElement } from "utils/dom";
import { Utils } from "utils/utils";

interface FieldColor {
    start: string;
    end: string;
    glow: string;
}

export interface FieldModel {
    gradient: string;
    clickDelay: number;
    name: string;
    triple?: boolean;
    thick?: boolean;
    multi?: {
        type: ParticleType;
        flavors: string[];
        color?: string;
        chance?: number;
        chanceOverride?: {
            requirement: string;
            chance: number;
        };
    };
    subFields: {
        type: ParticleType;
        flavors: string[];
        color?: string;
        fieldColor: FieldColor;
        requirement?: string;
    }[];
}

export class QuantumField {
    private locked: boolean = false;
    private data: FieldModel;
    private fieldElement: QuantumFieldElement;
    private fieldPosition: DOMRect = new DOMRect();

    private clickDelay: number;
    private lastClick: number = 0;

    private particles: ParticleModel[] = []
    private multiParticle?: ParticleModel;
    private multiChance: number = 0;

    public getPosition(): DOMRect {
        return this.fieldPosition;
    }

    private getHashFromParticle(particle: ParticleModel, flavor: string): string {
        let hash = `${particle.type}s-${flavor}`;

        if (particle.color) {
            hash += `-${particle.color}`;
        }

        return hash;
    }

    public gainParticles(totalCount: number, position: number, catchingUp: boolean = false, click: boolean = false) {
        if (this.locked || !this.particles.length) return;

        const handleParticle = (count: number, particle: ParticleModel, index: number) => {
            Utils.splitEvenly(count, particle.flavors.length).forEach((flavorCount, flavorIndex) => {
                if (!flavorCount) return;

                const flavor = particle.flavors[flavorIndex];
                const hash = this.getHashFromParticle(particle, flavor);
                const amount = QuantumStage.getParticleAmount(particle).multiply(useStat("field_gain").total).floor().multiply(flavorCount);

                if (index === -1 && particle.type === "quark") {
                    const colors = ["red", "green", "blue"];
                    for (const color of colors) {
                        useCurrencyHandler().gain(`${hash}-${color}`, amount);
                    }

                    if (!catchingUp) {
                        UI.spawnGainElement(
                            "quantum-resource-gain-container",
                            hash,
                            amount,
                            position - (click ? 11 : 0),
                            this.fieldPosition.y + (this.fieldPosition.height / 2) - 20,
                            false,
                            `particle quark ${hash.split("-")[1]} rgb`
                        );
                    }
                } else {
                    useCurrencyHandler().gain(hash, amount);
                    if (!catchingUp) {
                        UI.spawnGainElement("quantum-resource-gain-container", hash, amount, position - (click ? 11 : 0), this.fieldPosition.y + (this.fieldPosition.height / 2) - 20);
                    }
                }

                if (!catchingUp && (click || !useSettings().display.settings.stillFields.value)) {
                    const down = hash.includes("down") || hash.includes("bottom") || hash.includes("minus");
                    this.fieldElement.ripple(position, index, down);
                }
            });
        }

        const multi = this.multiParticle ? Utils.randomRound(totalCount * this.multiChance) : 0;
        const singles = Utils.splitEvenly(totalCount - multi, this.particles.length);

        if (this.multiParticle) handleParticle(multi, this.multiParticle, -1);
        singles.forEach((count, index) => {
            handleParticle(count, this.particles[index], index);
        });
    }

    private updatePosition() {
        this.fieldPosition = this.fieldElement.getBoundingClientRect();
        this.fieldElement.updatePosition();
    }

    private updateSubFields() {
        const subFields = this.data.subFields.filter((sub) => !sub.requirement || useFlag(sub.requirement));
        this.particles = subFields.map((sub) => ({
            type: sub.type,
            flavors: sub.flavors,
            color: sub.color
        }));
        this.fieldElement.setSubFields(subFields);
    }

    private updateMultiChance() {
        const multi = this.data.multi;
        if (!multi) return;
        const override = multi.chanceOverride;
        this.multiChance = override && useFlag(override.requirement) ? override.chance : (multi.chance ?? 0.1);
    }

    constructor(field: FieldModel, index: number, key?: string, container?: HTMLElement, visualOnly = false, noLabel = false) {
        this.data = field;
        this.clickDelay = field.clickDelay;
        this.fieldElement = new QuantumFieldElement(field, visualOnly, noLabel);
        this.updateSubFields();

        const requirements = new Set(field.subFields.map((sub) => sub.requirement).filter((r): r is string => !!r));
        for (const requirement of requirements) {
            useSaveHandler().registerFlagCallback(requirement, () => this.updateSubFields());
        }

        if (key) this.fieldElement.id = `${key}-field`;

        if (!visualOnly && index > 1 && !useFlag(`quantum.fields.extra${index}`)) {
            this.fieldElement.classList.add("hidden");
            this.fieldElement.style.display = "none";
            this.locked = true;
        }

        if (field.multi) {
            this.multiParticle = {
                type: field.multi.type,
                flavors: field.multi.flavors,
                color: field.multi.color
            };
            this.updateMultiChance();

            if (field.multi.chanceOverride) {
                useSaveHandler().registerFlagCallback(field.multi.chanceOverride.requirement, () => this.updateMultiChance());
            }
        }

        if (!visualOnly) {
            this.fieldElement.setClickCallback((position: number) => {
                if (this.clickDelay < 1) return;
                let now = performance.now();
                if ((now - this.lastClick) < this.clickDelay) return;
                this.lastClick = now;
                this.gainParticles(1, position, false, true);
            });
        }

        (container ?? requireElement("quantum-fields-container")).appendChild(this.fieldElement);
        window.addEventListener("resize", this.updatePosition.bind(this));
        setTimeout(this.updatePosition.bind(this), 100);
    }
}
