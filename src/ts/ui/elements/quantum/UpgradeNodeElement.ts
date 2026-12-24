import { UpgradeDef } from "types/SaveFile";
import { IconElement } from "../IconElement";
import { useStat, useStatHandler } from "game_logic/StatHandler";
import { useTranslation, useTranslator } from "i18n/i18n";
import { Numbers } from "numbers/numbers";
import Decimal from "break_eternity.js";
import { Cost, CostCurrency, useCurrency, useCurrencyHandler } from "game_logic/currencies/Currencies";
import { QuarkFilter, QuarkPool } from "game_logic/currencies/QuarkPool";
import { ToolTip } from "../ToolTip";
import { GenericUpgradeElement } from "../abstract/GenericUpgradeElement";

export class UpgradeNodeElement extends GenericUpgradeElement {
    private tooltip?: ToolTip;
    private levelElement?: HTMLSpanElement;
    private effectElement?: HTMLSpanElement;
    private requirementsElement?: HTMLDivElement;
    private costListElement?: HTMLDivElement;
    private lastRendered?: string;
    private requirementsMet: boolean = false;
    private tapped: boolean = false;

    constructor(upgrade: UpgradeDef) {
        super();
        this.upgrade = upgrade;
    }

    public canAfford(): boolean {
        return this.affordable && this.requirementsMet;
    }

    public buy = (amount: number = 1) => {
        if (this.isCompleted() || !this.requirementsMet) return;

        const result = useStatHandler().gainUpgrade(this.upgrade.id, true, amount);
        if (!result) return;

        this.checkAffordable();
        this.updateFill();
        this.updateTooltip();
    }

    private updateFill() {
        const levels = this.upgrade.levels ?? 1;
        const leveled = this.upgrade.type !== "flag" && levels > 1;

        this.classList.toggle("bought", this.isCompleted());
        this.classList.toggle("leveled", leveled);

        if (leveled) {
            const progress = Math.min(this.getCurrentLevel() / levels, 1);
            this.style.setProperty("--level-progress", `${progress * 100}%`);
        }
    }

    public updateTooltip() {
        if (!this.tooltip || !this.levelElement || !this.requirementsElement || !this.costListElement) return;

        const renderCost = (costs: Cost[]) => {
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
        };

        const getRequirements = () => {
            const handler = useStatHandler();
            if (handler.checkRequirements(this.upgrade)) return [];

            const mode = this.upgrade.requirementMode ?? "allFull";
            const any = mode === "any" || mode === "anyFull";
            const full = mode === "allFull" || mode === "anyFull";

            const lines = handler.getUnmetRequirements(this.upgrade).map((id) => {
                const def = handler.getUpgradeDef(id);
                const title = def ? useTranslation(def.title) : id;
                const levels = full && def && !def.continuous ? def.levels : undefined;
                return levels ? `${title} ${handler.getUpgradeLevel(id)} / ${levels}` : title;
            });

            return [useTranslation(any && lines.length > 1 ? "misc.requiresAny" : "misc.requires"), ...lines];
        };

        const getEffect = () => {
            if (!this.upgrade.effect) return "";
            const amount = this.upgrade.source !== undefined ? useStatHandler().getUpgradeAmount(this.upgrade) : null;
            return useTranslator().interpolate(
                useTranslation(this.upgrade.effect),
                amount ? [Numbers.getFormatted(amount, 3)] : []
            );
        };

        const level = this.getCurrentLevel();
        const completed = this.isCompleted();
        const requirements = completed ? [] : getRequirements();
        const effect = getEffect();
        const state = `${level}:${completed}:${requirements.join()}:${effect}`;
        if (state === this.lastRendered) return;
        this.lastRendered = state;

        this.levelElement.hidden = !this.upgrade.levels;
        if (this.upgrade.levels) {
            this.levelElement.innerText = `${level} / ${String(this.upgrade.levels)}`;
        }

        if (this.effectElement) {
            this.effectElement.innerText = effect;
        }

        this.requirementsElement.hidden = requirements.length === 0;
        this.requirementsElement.replaceChildren(...requirements.map((text, i) => {
            const line = document.createElement("span");
            line.classList.toggle("flavor-text", i > 0);
            line.innerText = text;
            return line;
        }));

        if (completed) {
            this.costListElement.hidden = true;
        } else {
            renderCost(useStatHandler().calculateCost(this.upgrade, level, 1));
            this.costListElement.hidden = false;
        }
    }

    private checkAffordable = () => {
        if (!this.upgrade?.cost) return;

        const cost = useStatHandler().calculateCost(this.upgrade, this.getCurrentLevel(), 1);
        this.requirementsMet = useStatHandler().checkRequirements(this.upgrade);
        this.affordable = useCurrencyHandler().canAfford(cost);

        this.classList.toggle("affordable", this.canAfford());
    }

    connectedCallback() {
        if (!this.upgrade) return;

        this.dataset.id = this.upgrade.id;
        this.appendChild(new IconElement(
            this.upgrade.icon ?? useStat(this.upgrade.target)?.icon
        ));

        this.addEventListener("mouseenter", () => this.updateTooltip());
        this.addEventListener("touchstart", () => {
            this.tapped = !this.tooltip?.isOpen();
            this.updateTooltip();
        }, { passive: true });

        const createTooltip = () => {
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

            if (this.upgrade.effect) {
                this.effectElement = document.createElement("span");
                this.effectElement.classList.add("flavor-text");
                tooltip.appendChild(this.effectElement);
            }

            const lines: string[] = [];
            if (this.upgrade.type !== "flag" && this.upgrade.source === undefined) {
                const statTitle = useTranslation(useStat(this.upgrade.target)?.title ?? this.upgrade.target);
                const value = new Decimal(this.upgrade.amount);
                const inverse = this.upgrade.target === "conversion_speed" && this.upgrade.type === "multiplicative";
                const amount = Numbers.getFormatted(inverse ? new Decimal(1).div(value) : value, 3);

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

            this.requirementsElement = document.createElement("div");
            this.requirementsElement.classList.add("requirements");
            tooltip.appendChild(this.requirementsElement);

            this.costListElement = document.createElement("div");
            this.costListElement.classList.add("cost-list");
            tooltip.appendChild(this.costListElement);

            this.tooltip = tooltip;
            this.updateTooltip();
            this.appendChild(tooltip);
        };

        createTooltip();

        this.updateFill();
        this.checkAffordable();
        this.addEventListener("click", (e) => {
            const ignore = this.tapped && (e as PointerEvent).pointerType !== "mouse";
            this.tapped = false;
            if (!ignore) this.buy(e.shiftKey ? -1 : 1);
        });

        for (const cost of this.upgrade.cost) {
            useCurrencyHandler().registerCallback(this.checkAffordable, cost.currency);
        }

        if (this.upgrade.source !== undefined) {
            useCurrencyHandler().registerCallback(() => {
                if (this.tooltip?.isOpen()) this.updateTooltip();
            }, this.upgrade.source);
        }

        for (const requirement of this.upgrade.requirements ?? []) {
            useStatHandler().registerUpgradeCallback(requirement, this.checkAffordable);
        }
    }
}
