import { requireChild, requireElement } from "utils/dom";

export class FooterUI {
    public static initialize() {
        for (const group of ["fermions", "bosons"]) {
            FooterUI.getToggle(group).addEventListener("click", () => FooterUI.open(group));
        }
    }

    public static open(group: string) {
        FooterUI.getToggle(group).classList.remove("pulse");
        requireElement("footer-currencies").dataset.group = group;
    }

    public static highlight(group: string) {
        if (requireElement("footer-currencies").dataset.group === group) return;
        FooterUI.getToggle(group).classList.add("pulse");
    }

    private static getToggle(group: string) {
        return requireChild(requireElement("footer-currencies"), `.group-toggle.${group}`);
    }
}
