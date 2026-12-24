import statsData from "./data/stats.json";
import upgradesData from "game_logic/data/upgrades.json";
import { AnyUpgradeDef, ContinuousUpgradeDef, UpgradeDef, SavedContinuousUpgrade } from "types/SaveFile";
import Decimal from "break_eternity.js";
import { useFlag, useSaveHandler } from "SaveHandler/SaveHandler";
import { Logger } from "utils/Logger";
import { Cost, CurrencyHandler, useCurrencyHandler } from "./currencies/Currencies";
import { curves } from "./CurveFunctions";

const stats = statsData as StatData;

export type UpgradeCallback = (id: string) => void;

class StatHandler {
    private stats: Stats = {};
    private upgradeDefs = new Map<string, AnyUpgradeDef>();
    private upgradeCallbacks = new Map<string, UpgradeCallback[]>();

    public getUpgradeDef(id: string): AnyUpgradeDef | null {
        return this.upgradeDefs.get(id) ?? null;
    }

    public getUpgradeLevel(id: string): number {
        return useSaveHandler().getUpgrades().find((u) => u.id === id)?.levels ?? 0;
    }

    public registerUpgradeCallback(id: string, callback: UpgradeCallback) {
        const callbacks = this.upgradeCallbacks.get(id);
        if (callbacks) {
            callbacks.push(callback);
        } else {
            this.upgradeCallbacks.set(id, [callback]);
        }
    }

    public checkRequirements(def: AnyUpgradeDef): boolean {
        const requirements = def.requirements ?? [];
        if (requirements.length === 0) return true;

        const unmet = this.getUnmetRequirements(def).length;
        return def.requirementMode === "any" || def.requirementMode === "anyFull"
            ? unmet < requirements.length
            : unmet === 0;
    }

    public getUnmetRequirements(def: AnyUpgradeDef): string[] {
        const full = def.requirementMode !== "all" && def.requirementMode !== "any";

        return (def.requirements ?? []).filter((id) => {
            const requirement = this.getUpgradeDef(id);
            if (!requirement || requirement.continuous) return true;
            if (requirement.type === "flag") return !useFlag(requirement.target);

            const level = this.getUpgradeLevel(id);
            return full ? this.getRemainingLevels(requirement, level) > 0 : level === 0;
        });
    }

    public getUpgradeAmount(def: UpgradeDef): Decimal | null {
        if (def.source === undefined) return def.amount == null ? null : new Decimal(def.amount);

        const curve = curves[def.curve ?? ""];
        if (!curve) return null;
        const value = curve(useCurrencyHandler().getAmount(def.source), def.scale ?? 1);

        return def.type === "multiplicative" ? value : value.minus(1);
    }

    public update(stat: string) {
        if (!this.stats[stat]) {
            Logger.error("StatHandler", `Unknown stat "${stat}"`);
            return;
        }

        const save = useSaveHandler();
        const savedUpgrades = save.getUpgrades();
        const savedContinuous = save.getContinuousUpgrades();

        const relevant = savedUpgrades.flatMap((saved) => {
            const def = this.getUpgradeDef(saved.id);
            return def?.target === stat && !def.continuous ? [{ saved, def: def as UpgradeDef }] : [];
        });

        const relevantContinuous = savedContinuous.flatMap((saved) => {
            const def = this.getUpgradeDef(saved.id);
            return def?.target === stat && def.continuous ? [{ saved: saved as SavedContinuousUpgrade, def: def as ContinuousUpgradeDef }] : [];
        });

        let additive = new Decimal(0);
        let multiplicative = new Decimal(1);
        let additiveMultiplicativeSum = new Decimal(0);
        let continuousAdditive = new Decimal(0);
        let continuousMultiplicative = new Decimal(1);
        let continuousAdditiveMultiplicativeSum = new Decimal(0);

        for (const { saved, def } of relevant) {
            const amount = this.getUpgradeAmount(def);
            if (!amount) {
                Logger.warning("StatHandler", `Upgrade "${def.id}" has no amount!`);
                continue;
            }

            switch (def.type) {
                case "additive":
                    additive = additive.plus(amount.multiply(saved.levels));
                    break;
                case "multiplicative":
                    multiplicative = multiplicative.multiply(amount.pow(saved.levels));
                    break;
                case "additive_multiplicative":
                    additiveMultiplicativeSum = additiveMultiplicativeSum.plus(amount.multiply(saved.levels));
                    break;
            }
        }

        for (const { saved, def } of relevantContinuous) {
            const curveFn = curves[def.curve];
            if (!curveFn) {
                Logger.warning("StatHandler", `Unknown curve "${def.curve}" on "${def.id}"`);
                continue;
            }

            const bonus = curveFn(saved.spent, def.scale);

            switch (def.type) {
                case "additive":
                    continuousAdditive = continuousAdditive.plus(bonus);
                    break;
                case "multiplicative":
                    continuousMultiplicative = continuousMultiplicative.multiply(bonus);
                    break;
                case "additive_multiplicative":
                    continuousAdditiveMultiplicativeSum = continuousAdditiveMultiplicativeSum.plus(bonus.minus(1));
                    break;
            }
        }

        const additiveMultiplicative = new Decimal(1).plus(additiveMultiplicativeSum);
        const continuousAdditiveMultiplicative = new Decimal(1).plus(continuousAdditiveMultiplicativeSum);

        const def = stats[stat];
        this.stats[stat] = {
            base: def.base,
            title: def.title,
            additive,
            multiplicative,
            additiveMultiplicative,
            continuousMultiplicative,
            total: new Decimal(def.base)
                .plus(additive)
                .plus(continuousAdditive)
                .multiply(multiplicative)
                .multiply(additiveMultiplicative)
                .multiply(continuousMultiplicative)
                .multiply(continuousAdditiveMultiplicative),
            icon: def.icon,
        };
    }

    public calculateCost(def: UpgradeDef, currentLevel: number, levels: number): Cost[] {
        const scaling = new Decimal(def.costScaling ?? 1);
        const factor = scaling.eq(1)
            ? new Decimal(levels)
            : scaling.pow(currentLevel)
                .multiply(scaling.pow(levels).minus(1))
                .divide(scaling.minus(1));

        const getWhole = (base: Decimal) => {
            let total = new Decimal(0);

            for (let level = currentLevel; level < currentLevel + levels; level++) {
                total = total.plus(scaling.pow(level).multiply(base).round());
            }

            return total;
        };

        return def.cost.map(({ currency, amount }) => ({
            currency,
            amount: useCurrencyHandler().isFractional(currency) ? factor.multiply(amount) : getWhole(amount)
        }));
    }

    public getRemainingLevels(def: UpgradeDef, currentLevel: number): number {
        if (def.levels) return Math.max(def.levels - currentLevel, 0);
        return currentLevel > 0 ? 0 : 1;
    }

    public getAffordableLevels(def: UpgradeDef, currentLevel: number): number {
        const max = this.getRemainingLevels(def, currentLevel);
        let amount = 0;

        while (
            amount < max &&
            useCurrencyHandler().canAfford(this.calculateCost(def, currentLevel, amount + 1))
        ) {
            amount++;
        }

        return amount;
    }

    private parseUpgrades(data: unknown) {
        if (Array.isArray(data)) {
            for (const entry of data) {
                this.parseUpgrades(entry);
            }
            return;
        }

        if (typeof data !== "object" || data === null) return;

        const def = data as Partial<UpgradeDef>;
        if (typeof def.id === "string") {
            if (this.upgradeDefs.has(def.id)) {
                throw new Error(`Duplicate upgrade id ${def.id}`);
            }

            this.upgradeDefs.set(def.id, data as AnyUpgradeDef);
        }

        if (!Array.isArray(def.cost)) {
            for (const value of Object.values(data)) {
                this.parseUpgrades(value);
            }
            return;
        }

        const costs = def.cost.map(({ currency, amount }) => ({ currency, amount: new Decimal(amount) }));
        def.cost = CurrencyHandler.mergeCosts(costs);
        if (def.cost.length !== costs.length) {
            Logger.warning("StatHandler", `Double currency in "${def.id}"`);
        }
    }

    public getUpgradeEffect(def: UpgradeDef, currentLevel: number): Decimal | null {
        const amount = this.getUpgradeAmount(def);
        if (!amount || currentLevel === 0) return null;

        switch (def.type) {
            case "additive":
                return amount.multiply(currentLevel);
            case "multiplicative":
                return amount.pow(currentLevel);
            case "additive_multiplicative":
                return amount.multiply(currentLevel).plus(1);
            case "flag":
                return null;
        }
    }

    public feed(id: string, amount: Decimal): void {
        const def = this.getUpgradeDef(id);
        if (!def?.continuous) {
            Logger.error("StatHandler", `"${id}" is not a continuous upgrade`);
            return;
        }

        const saved = useSaveHandler().getContinuousUpgrades();
        const index = saved.findIndex((u) => u.id === id);

        if (index === -1) {
            saved.push({ id, spent: amount });
        } else {
            saved[index].spent = saved[index].spent.plus(amount);
        }

        this.update(def.target);
    }

    public getContinuousEffect(id: string, additional: Decimal = new Decimal(0)): Decimal | null {
        const def = this.getUpgradeDef(id);
        if (!def?.continuous) return null;

        const curveFn = curves[def.curve];
        if (!curveFn) return null;

        const saved = useSaveHandler().getContinuousUpgrades().find((u) => u.id === id);
        const spent = saved?.spent ?? new Decimal(0);
        return curveFn(spent.plus(additional), def.scale);
    }

    public gainUpgrade(
        id: string,
        purchase: boolean = false,
        amount: number = 1
    ): boolean {
        const def = this.getUpgradeDef(id);
        if (!def) {
            Logger.error("StatHandler", `Upgrade "${id}" not found`);
            return false;
        }

        if (def.continuous) {
            Logger.error("StatHandler", `"${id}" is continuous`);
            return false;
        }

        const normalDef = def as UpgradeDef;

        if (purchase && !this.checkRequirements(normalDef)) return false;

        if (normalDef.type === "flag") {
            if (purchase && !useCurrencyHandler().spend(this.calculateCost(normalDef, 0, 1))) {
                return false;
            }

            useFlag(normalDef.target, true);
            for (const callback of this.upgradeCallbacks.get(id) ?? []) {
                callback(normalDef.id);
            }

            return true;
        }

        const saveHandler = useSaveHandler();
        const savedUpgrades = saveHandler.getUpgrades();
        const index = savedUpgrades.findIndex((u) => u.id === id);
        const existing = index > -1 ? savedUpgrades[index] : null;

        if (existing && !normalDef.levels) return false;

        const currentLevel = existing ? existing.levels : 0;

        if (normalDef.levels && currentLevel >= normalDef.levels) return false;

        if (amount < 0) {
            amount = purchase
                ? this.getAffordableLevels(normalDef, currentLevel)
                : this.getRemainingLevels(normalDef, currentLevel);

            if (amount === 0) return false;
        }

        const levelsRemaining = normalDef.levels ? normalDef.levels - currentLevel : amount;
        const actualAmount = Math.min(amount, levelsRemaining);
        const cost = this.calculateCost(normalDef, currentLevel, actualAmount);

        if (purchase && !useCurrencyHandler().spend(cost)) return false;

        if (!existing) {
            savedUpgrades.push({ id: normalDef.id, levels: actualAmount });
        } else {
            savedUpgrades[index].levels = currentLevel + actualAmount;
        }

        this.update(normalDef.target);
        for (const callback of this.upgradeCallbacks.get(id) ?? []) {
            callback(normalDef.id);
        }

        return true;
    }

    constructor() {
        this.parseUpgrades(upgradesData);

        for (const def of this.upgradeDefs.values()) {
            for (const requirement of def.requirements ?? []) {
                if (!this.upgradeDefs.has(requirement)) {
                    Logger.warning("StatHandler", `Unknown requirement ${requirement} on ${def.id}`);
                }
            }

            if (def.continuous || def.source === undefined) continue;
            if (!curves[def.curve ?? ""]) {
                Logger.warning("StatHandler", `Unknown curve ${def.curve} on ${def.id}`);
                continue;
            }

            useCurrencyHandler().registerCallback(() => {
                if (this.getUpgradeLevel(def.id) > 0) this.update(def.target);
            }, def.source);
        }

        for (const stat in stats) {
            const def = stats[stat];
            this.stats[stat] = {
                base: def.base,
                title: def.title,
                additive: new Decimal(0),
                multiplicative: new Decimal(1),
                additiveMultiplicative: new Decimal(1),
                continuousMultiplicative: new Decimal(1),
                total: new Decimal(def.base),
                icon: def.icon,
            };
            this.update(stat);
        }
    }

    public get(stat: string): Stat {
        return this.stats[stat];
    }
}

let _instance: StatHandler;
export const useStat = (stat: string): Stat => {
    if (!_instance) throw new Error("Call initStatHandler() first");
    return _instance.get(stat);
};
export const useStatHandler = (): StatHandler => {
    if (!_instance) throw new Error("Call initStatHandler() first");
    return _instance;
};
export const initStatHandler = (): StatHandler => {
    _instance = new StatHandler();
    return _instance;
};

export interface Stats {
    [key: string]: Stat;
}

export interface Stat {
    base: number;
    title: string;
    additive: Decimal;
    multiplicative: Decimal;
    additiveMultiplicative: Decimal;
    continuousMultiplicative: Decimal;
    total: Decimal;
    icon?: string;
}

interface StatData {
    [key: string]: StatDef;
}

interface StatDef {
    base: number;
    title: string;
    icon?: string;
}
