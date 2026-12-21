import { UpgradeDef } from "types/SaveFile";
import { IconElement } from "../IconElement";
import { useStat, useStatHandler } from "game_logic/StatHandler";
import { useTranslation, useTranslator } from "i18n/i18n";
import { Numbers } from "numbers/numbers";
import Decimal from "break_eternity.js";
import { Cost, CostCurrency, useCurrency } from "game_logic/currencies/Currencies";
import { Energy } from "game_logic/currencies/inferred/Energy";
import { QuarkFilter, QuarkPool } from "game_logic/currencies/QuarkPool";
import { useFlag } from "SaveHandler/SaveHandler";
import { ToolTip } from "../ToolTip";

export class UpgradeNodeElement extends HTMLElement {
    private upgrade: UpgradeDef;
    private tooltip?: ToolTip;
    private levelElement?: HTMLSpanElement;
    private costListElement?: HTMLDivElement;
    private lastRendered?: string;

    constructor(upgrade: UpgradeDef) {
        super();
        this.upgrade = upgrade;
    }

    public getCurrentLevel(): number {
        return useStatHandler().getUpgradeLevel(this.upgrade.id);
    }

    public isCompleted(level: number): boolean {
        if (this.upgrade.type === "flag") {
            return useFlag(this.upgrade.target);
        }

        return useStatHandler().getRemainingLevels(this.upgrade, level) === 0;
    }

    private renderCost(costs: Cost[]) {
        if (!this.costListElement) return;
        this.costListElement.replaceChildren();

        const getRows = (costs: Cost[]) => {
            const rows = [];

            const getQuarkIcons = (filter: QuarkFilter): string[] => {
                const classes = ["particle", "quark"];
                classes.push(filter.flavors?.length === 1 ? filter.flavors[0] : "main");

                if (filter.colors?.length === 1 && QuarkPool.COLORS.includes(filter.colors[0])) {
                    classes.push(filter.colors[0]);
                }

                return classes;
            };

            const getRow = (currency: CostCurrency, amount: Decimal) => {
                if (typeof currency !== "string") {
                    return {
                        icons: currency.quarks.map((filter) => getQuarkIcons(filter)),
                        text: Numbers.getFormatted(amount, undefined, undefined, "ceil"),
                        quarks: true
                    };
                }

                const found = useCurrency(currency);
                return {
                    icons: found && !found.inferred ? [found.className.split(" ")] : [],
                    text: Numbers.getFormatted(amount, undefined, undefined, "ceil"),
                    quarks: false
                };
            };

            for (const { currency, amount } of costs) {
                const row = getRow(currency, amount);
                const match = row.quarks ? rows.find((r) => r.quarks && r.text === row.text) : undefined;

                if (match) {
                    match.icons.push(...row.icons);
                } else {
                    rows.push(row);
                }
            }

            return rows;
        };

        for (const row of getRows(costs)) {
            const line = document.createElement("div");
            line.classList.add("cost");

            if (row.icons.length > 0) {
                const icons = document.createElement("div");
                icons.classList.add("icons");

                for (const classes of row.icons) {
                    const icon = document.createElement("div");
                    icon.classList.add("resource", ...classes);
                    icons.appendChild(icon);
                }

                line.appendChild(icons);
            }

            const text = document.createElement("span");
            text.innerText = row.text;
            line.appendChild(text);

            this.costListElement.appendChild(line);
        }
    }

    public updateTooltip() {
        if (!this.tooltip || !this.levelElement || !this.costListElement) return;

        const level = this.getCurrentLevel();
        const completed = this.isCompleted(level);
        const state = `${level}:${completed}`;
        if (state === this.lastRendered) return;
        this.lastRendered = state;

        this.levelElement.hidden = !this.upgrade.levels;
        if (this.upgrade.levels) {
            this.levelElement.innerText = `${level} / ${String(this.upgrade.levels)}`;
        }

        if (completed) {
            this.costListElement.hidden = true;
        } else {
            this.renderCost(useStatHandler().calculateCost(this.upgrade, level, 1));
            this.costListElement.hidden = false;
        }
    }

    connectedCallback() {
        if (!this.upgrade) return;

        this.dataset.id = this.upgrade.id;
        this.appendChild(new IconElement(
            this.upgrade.icon ?? useStat(this.upgrade.target)?.icon
        ));

        this.addEventListener("mouseenter", () => this.updateTooltip());
        this.addEventListener("touchstart", () => this.updateTooltip(), { passive: true });

        const tooltip = document.createElement("tool-tip") as ToolTip;
        tooltip.setAttribute("center", "");
        tooltip.classList.add("upgrade-node");

        const title = document.createElement("span");
        title.classList.add("title");
        title.innerText = useTranslation(this.upgrade.title);

        this.levelElement = document.createElement("span");
        this.levelElement.classList.add("flavor-text");
        this.levelElement.classList.add("level");
        title.appendChild(this.levelElement);

        tooltip.appendChild(title);

        const lines: string[] = [];
        if (this.upgrade.effect) {
            lines.push(useTranslation(this.upgrade.effect));
        }

        if (this.upgrade.type !== "flag") {
            const statTitle = useTranslation(useStat(this.upgrade.target)?.title ?? this.upgrade.target);
            const amount = Numbers.getFormatted(new Decimal(this.upgrade.amount), 3);

            switch (this.upgrade.type) {
                case "additive":
                    lines.push(`${statTitle} +${amount}`);
                    break;
                case "multiplicative":
                    lines.push(`${statTitle} x${amount}`);
                    break;
                case "additive_multiplicative":
                    lines.push(`${statTitle} x${amount} (${useTranslation("misc.additive")})`);
                    break;
            }
        }

        for (const line of lines) {
            const effect = document.createElement("span");
            effect.classList.add("flavor-text");
            effect.innerText = line;
            tooltip.appendChild(effect);
        }

        this.costListElement = document.createElement("div");
        this.costListElement.classList.add("cost-list");
        tooltip.appendChild(this.costListElement);

        this.tooltip = tooltip;
        this.updateTooltip();
        this.appendChild(tooltip);
    }
}
