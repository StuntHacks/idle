import { useTranslation } from "i18n/i18n";
import { Energy } from "game_logic/currencies/inferred/Energy";
import { UpgradeDef } from "types/SaveFile";
import Decimal from "break_eternity.js";
import { useCurrencyHandler } from "game_logic/currencies/Currencies";
import { Numbers } from "numbers/numbers";
import { useFlag } from "SaveHandler/SaveHandler";
import { useStat, useStatHandler } from "game_logic/StatHandler";
import { requireAttribute } from "utils/dom";
import { UI } from "ui/UI";

export class UpgradeElement extends HTMLElement {
    private def!: UpgradeDef;
    private namespace!: string;
    private affordable: boolean = false;

    private detailsElement!: HTMLDivElement;
    private costElement!: HTMLSpanElement;
    private costText!: Text;
    private amountLabelElement!: HTMLSpanElement;
    private levelsElement?: HTMLSpanElement;
    private currentEffectElement?: HTMLSpanElement;
    private tooltip?: HTMLElement;

    constructor() {
        super();
    }

    private getCurrentLevel(): number {
        return useStatHandler().getUpgradeLevel(this.def.id);
    }

    public isCompleted(): boolean {
        if (this.def.type === "flag") {
            return useFlag(this.def.target);
        }
        return this.def.levels != null && this.getCurrentLevel() >= this.def.levels;
    }

    public canAfford(): boolean {
        return this.affordable;
    }

    private getCost(amount: number = 1): Decimal {
        return useStatHandler().calculateCost(this.def, this.getCurrentLevel(), amount)[0].amount;
    }

    private updateCost() {
        let amount = 1;
        if (UI.shiftDown && !this.isCompleted()) {
            amount = Math.max(useStatHandler().getAffordableLevels(this.def, this.getCurrentLevel()), 1);
        }

        const cost = this.getCost(amount);
        const text = this.def.cost[0].currency === "energy"
            ? Energy.getFormatted(cost, undefined, "ceil")
            : Numbers.getFormatted(cost, undefined, undefined, "ceil");

        if (this.costText.data !== text) {
            this.costText.data = text;
        }

        const showLabel = amount > 1;
        const label = `(${amount})`;

        if (showLabel && this.amountLabelElement.innerText !== label) {
            this.amountLabelElement.innerText = label;
        }

        this.amountLabelElement.hidden = !showLabel;
    }

    private updateCurrentEffect() {
        if (!this.currentEffectElement || !this.tooltip) return;
        this.tooltip.hidden = this.getCurrentLevel() === 0;

        const level = this.getCurrentLevel();
        const effect = useStatHandler().getUpgradeEffect(this.def, level);
        const label = useTranslation(useStat(this.def.target)?.title);

        if (effect === null) {
            this.currentEffectElement.innerText = useTranslation("misc.noEffect");
            return;
        }

        switch (this.def.type) {
            case "additive":
                this.currentEffectElement.innerText = `${label} +${Numbers.getFormatted(effect, 2)}`;
                break;
            case "multiplicative":
            case "additive_multiplicative":
                this.currentEffectElement.innerText = `${label} x${Numbers.getFormatted(effect, 2)}`;
                break;
        }
    }

    private updateLevels() {
        if (this.levelsElement) {
            this.levelsElement.innerText = `${this.getCurrentLevel()}/${this.def.levels}`;
        }
    }

    private checkCost = () => {
        this.affordable = useCurrencyHandler().canAfford({
            currency: this.def.cost[0].currency,
            amount: this.getCost()
        });

        this.classList.toggle("disabled", !this.affordable);
        if (UI.shiftDown) this.updateCost();
    };

    private onShiftChange = () => {
        this.updateCost();
    };

    public buy = (amount: number = 1) => {
        if (this.isCompleted()) return;

        const result = useStatHandler().gainUpgrade(this.namespace, this.def.id, true, amount);
        if (!result) return;

        this.updateCost();
        this.updateLevels();
        this.updateCurrentEffect();
        this.checkCost();

        if (this.isCompleted()) {
            this.classList.add("completed-transition");
            this.addEventListener("animationend", () => {
                this.classList.remove("completed-transition");
                this.classList.add("completed");
            }, { once: true });
        }
    }

    connectedCallback() {
        const id = requireAttribute(this, "upgrade");
        this.namespace = requireAttribute(this, "namespace");
        this.def = useStatHandler().getUpgradeDef(this.namespace, id) as UpgradeDef;

        this.detailsElement = document.createElement("div");
        this.detailsElement.classList.add("details");

        const title = document.createElement("span");
        title.innerText = useTranslation(this.def.title);
        this.detailsElement.appendChild(title);

        const effect = document.createElement("span");
        effect.classList.add("effect");

        if (this.def.effect) {
            effect.innerText = useTranslation(this.def.effect);
        }

        if (this.def.type !== "flag") {
            if (this.def.effect) {
                effect.insertAdjacentHTML("beforeend", "<br />");
            }

            const statTitle = useStat(this.def.target)?.title ?? this.def.target;
            effect.insertAdjacentText("beforeend", useTranslation(statTitle));

            switch (this.def.type) {
                case "additive":
                    effect.insertAdjacentText("beforeend", ` +${Numbers.getFormatted(new Decimal(this.def.amount), 3)}`);
                    break;
                case "multiplicative":
                    effect.insertAdjacentText("beforeend", ` x${Numbers.getFormatted(new Decimal(this.def.amount), 3)}`);
                    break;
                case "additive_multiplicative":
                    effect.insertAdjacentText("beforeend", ` x${Numbers.getFormatted(new Decimal(this.def.amount), 3)} (${useTranslation("misc.additive")})`);
                    break;
            }
        }

        this.detailsElement.appendChild(effect);

        if (this.def.levels) {
            this.levelsElement = document.createElement("span");
            this.levelsElement.classList.add("amount");
            this.detailsElement.appendChild(this.levelsElement);
            this.updateLevels();
        }

        if (this.def.type !== "flag") {
            this.tooltip = document.createElement("tool-tip");
            this.tooltip.setAttribute("center", "");
            this.tooltip.setAttribute("orientation", "bottom");
            const label = document.createElement("translated-string");
            this.currentEffectElement = document.createElement("span");
            this.currentEffectElement.classList.add("flavor-text");
            this.currentEffectElement.classList.add("current-amount");
            label.innerText = "misc.currentEffect";
            this.tooltip.appendChild(label);
            this.tooltip.appendChild(this.currentEffectElement);
            this.appendChild(this.tooltip);
            this.updateCurrentEffect();
        }

        this.costElement = document.createElement("span");
        this.costElement.classList.add("cost");
        this.costText = document.createTextNode("");
        this.amountLabelElement = document.createElement("span");
        this.amountLabelElement.classList.add("amount-label");
        this.costElement.append(this.costText, this.amountLabelElement);
        this.updateCost();

        if (this.isCompleted()) {
            this.classList.add("completed");
        }

        useCurrencyHandler().registerCallback(this.checkCost, this.def.cost[0].currency);

        this.appendChild(this.detailsElement);
        this.appendChild(this.costElement);
        this.checkCost();

        this.costElement.addEventListener("click", (e) => this.buy(e.shiftKey ? -1 : 1));
        this.costElement.addEventListener("contextmenu", (e) => {
            e.preventDefault();
            this.buy(-1);
        });

        UI.registerCallback("shift", this.onShiftChange);
    }

    disconnectedCallback() {
        UI.unregisterCallback("shift", this.onShiftChange);
    }
}
