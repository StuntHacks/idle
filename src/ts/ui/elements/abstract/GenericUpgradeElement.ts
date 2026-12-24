import Decimal from "break_eternity.js";
import { useStatHandler } from "game_logic/StatHandler";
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

    public abstract buy(amount: number): void;
}
