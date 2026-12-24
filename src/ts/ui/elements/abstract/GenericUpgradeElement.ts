import Decimal from "break_eternity.js";
import { useStat, useStatHandler } from "game_logic/StatHandler";
import { useTranslation } from "i18n/i18n";
import { Numbers } from "numbers/numbers";
import { useFlag } from "SaveHandler/SaveHandler";
import { UpgradeDef } from "types/SaveFile";

export abstract class GenericUpgradeElement extends HTMLElement {
    protected upgrade!: UpgradeDef;
    protected affordable: boolean = false;

    public getCurrentLevel(): number {
        return useStatHandler().getUpgradeLevel(this.upgrade.id);
    }

    public isCompleted(): boolean {
        if (this.upgrade.type === "flag") {
            return useFlag(this.upgrade.target);
        }

        return useStatHandler().getRemainingLevels(this.upgrade, this.getCurrentLevel()) === 0;
    }

    public canAfford(): boolean {
        return this.affordable;
    }

    public getCost(amount: number = 1): Decimal {
        return useStatHandler().calculateCost(this.upgrade, this.getCurrentLevel(), amount)[0].amount;
    }

    protected getEffectText(effect: Decimal, precision: number): string {
        const { target, type } = this.upgrade;
        const title = useTranslation(useStat(target)?.title ?? target);
        const inverse = target === "conversion_speed" && type === "multiplicative";
        const amount = Numbers.getFormatted(inverse ? new Decimal(1).div(effect) : effect, precision);

        return `${title} ${type === "additive" ? "+" : "x"}${amount}`;
    }

    protected getCurrentEffect(): string[] {
        const effect = useStatHandler().getUpgradeEffect(this.upgrade, this.getCurrentLevel());
        return effect ? [this.getEffectText(effect, 2)] : [];
    }

    public abstract buy(amount: number): void;
}
