import { useSave } from "SaveHandler/SaveHandler";
import { ConverterElement } from "ui/elements/quantum/ConverterElement";
import { useStat, useStatHandler } from "game_logic/StatHandler";
import Decimal from "break_eternity.js";
import { useTranslation } from "i18n/i18n";
import { Numbers } from "numbers/numbers";
import { TICK_LENGTH } from "game_logic/Game";
import { useInferredCurrency, useQuarkPool } from "game_logic/currencies/Currencies";
import { QuarkCost, QuarkPool } from "game_logic/currencies/QuarkPool";
import { QuarkAggregate } from "game_logic/currencies/inferred/QuarkAggregate";
import { Energy } from "game_logic/currencies/inferred/Energy";
import { useNotif } from "ui/NotificationManager";
import { UI } from "ui/UI";
import { requireAttribute } from "utils/dom";
import constants from "game_logic/data/constants.json";

export class ParticleConverter {
    private baseInterval: number;
    private input: Decimal = new Decimal(1);
    private committed: Decimal = new Decimal(0);
    private getEnergyCost: () => Decimal;
    private enabled: boolean = false;
    private locked: boolean = true;
    private running: boolean = false;
    private element: ConverterElement;
    private index: number = -1;
    private acc: number = 0;
    private target: string;
    private color: string;
    private title: string = "";
    private required: Decimal;
    private callback: (index: number) => void;

    public toggleLock(force?: boolean) {
        if (force === this.locked && !this.locked) return;
        this.locked = typeof force === "boolean" ? force : !this.locked;
        useSave((s) => s.stages.quantum.converters[this.index].locked = this.locked);
        this.element.setLocked(this.locked);
    }

    public toggle(force?: boolean) {
        this.enabled = typeof force === "boolean" ? force : !this.enabled;
        useSave((s) => s.stages.quantum.converters[this.index].enabled = this.enabled);
        this.element.setEnabled(this.enabled);
        this.element.setProgress(this.acc, this.getInterval(), TICK_LENGTH);
    }

    public isLocked(): boolean {
        return this.locked;
    }

    public isBlocked(): boolean {
        return this.enabled && !this.running;
    }

    private getInterval() {
        return Math.max(50, new Decimal(this.baseInterval).multiply(useStatHandler().get("conversion_speed")?.total ?? 1).toNumber());
    }

    private checkUnlock(): boolean {
        const hash = this.color === "rgb" ? "quarks-total" : `quarks-${this.color}`;
        return useInferredCurrency<QuarkAggregate>(hash).getAmount().gte(this.required);
    }

    public update(tickLength: number, catchingUp: boolean) {
        if (this.locked) {
            if (this.checkUnlock()) {
                this.toggleLock(false);
                useNotif({
                    title: useTranslation(`notifications.quantum.unlocks.converters.${this.color}`),
                    icon: "lock_open",
                    onClick: () => UI.switchSubTab("quantum-tab-energy")
                });
            }
            if (this.locked) return;
        }

        if (!catchingUp) {
            this.updateEffect();
            this.updateCost();
            this.element.setInterval(this.getInterval());
        }

        if (!this.enabled) return;

        const repeat = useSave((s) => s.stages.quantum.autoRepeatConverters);
        const interval = this.getInterval();
        const quarks = useQuarkPool();
        const energy = useInferredCurrency<Energy>("energy");
        const input = this.getCost();
        const quarkCost = this.getQuarkCosts();
        let amount = new Decimal(0);

        const start = (): boolean => {
            const energyCost = this.getEnergyCost();

            if (!quarks.canAfford(quarkCost) || !energy.canSpend(energyCost)) return false;

            quarks.spend(quarkCost);
            energy.spend(energyCost);
            this.committed = input;
            return true;
        };

        if (!this.running) {
            this.running = start();
            if (!this.running) this.acc = 0;
        }

        if (this.running) {
            this.acc += tickLength;

            while (this.acc >= interval) {
                this.acc -= interval;
                amount = amount.plus(this.committed.multiply(useStat("converter_yield").total));

                if (!repeat || !start()) {
                    this.running = false;
                    this.acc = 0;
                    this.committed = new Decimal(0);
                    break;
                }
            }
        }

        this.element.setRunning(this.running);

        if (amount.gt(0)) {
            useStatHandler().feed(this.target, amount);

            if (!repeat) this.callback(this.index);
        }

        useSave((s) => {
            s.stages.quantum.converters[this.index].acc = this.acc;
            s.stages.quantum.converters[this.index].committed = this.committed;
        });

        if (!catchingUp) {
            if (!this.running) {
                this.element.setProgress(0, 1, tickLength);
            } else if (interval < 250) {
                this.element.setProgress(1, 1, tickLength);
            } else {
                this.element.setProgress(this.acc, interval, tickLength);
            }
        }
    }
    private getCost(): Decimal {
        return new Decimal(this.color === "rgb" ? 1 : 3).multiply(this.input);
    }

    private getQuarkCosts(): QuarkCost[] {
        if (this.color === "rgb") return QuarkPool.getTripletCost(this.getCost());
        return [{ filter: { colors: [this.color] }, amount: this.getCost() }];
    }

    public setInput(input: Decimal) {
        this.input = input;
        this.updateCost();
    }

    private updateEffect() {
        const converterYield = useStat("converter_yield").total;
        const current = useStatHandler().getContinuousEffect(this.target);
        const simulated = useStatHandler().getContinuousEffect(this.target, this.committed.multiply(converterYield));
        const previewInput = this.running ? this.getCost().add(this.committed) : this.getCost();
        const preview = useStatHandler().getContinuousEffect(this.target, previewInput.multiply(converterYield));
        if (!current || !simulated || !preview) return;

        const format = (value: Decimal) => Numbers.getFormatted(
            this.target === "conversion_speed" ? new Decimal(1).div(value) : value, 2
        );

        if (this.getInterval() < 250) {
            this.element.setEffectText(
                `${this.title}<br />` +
                `<span class="effect">x${format(current)}</span><br />`
            );
        } else {
            this.element.setEffectText(
                `${this.title}<br />` +
                `<span class="effect">x${format(current)} ➜ x${format(simulated)}</span><br />` +
                `<span class="preview">` +
                    `➜ x${format(preview)}` +
                `</span>`
            );
        }
    }

    private updateCost() {
        const value = this.running ? this.committed : this.getCost();
        this.element.setCostText(Numbers.getFormatted(value, 0, { upper: "1e4" }));
    }

    constructor(index: number, element: ConverterElement, callback: (index: number) => void, getEnergyCost: () => Decimal, acc?: number) {
        this.element = element;
        this.getEnergyCost = getEnergyCost;
        this.element.setToggleCallback(() => this.callback(this.index));
        this.color = this.element.className;
        const config = constants.quantum.converters[this.color as keyof typeof constants.quantum.converters];

        if (!config) throw new Error(`Missing constants for ${this.color} converter`);

        this.baseInterval = config.interval;
        this.required = new Decimal(config.required);
        this.target = requireAttribute(this.element, "target");
        this.element.setInterval(this.getInterval());

        this.acc = acc ?? 0;
        this.callback = callback;
        this.index = index;
        this.element.setProgress(this.acc, this.getInterval(), TICK_LENGTH);

        this.title = useTranslation(useStat(this.target).title);

        const saved = useSave((s) => s.stages.quantum.converters[this.index]);
        const unlocked = (
            !saved.locked ||
            this.checkUnlock()
        );

        this.toggleLock(!unlocked);
        this.running = (this.acc > 0) && !this.locked;
        if (this.running) this.committed = saved.committed;
        this.element.setRunning(this.running);

        this.updateEffect();
        this.updateCost();
    }
}
