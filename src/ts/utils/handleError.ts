import { SAVE_FILE_NAME } from "SaveHandler/SaveHandler";
import { Logger } from "./Logger";
import { resolveStack } from "./sourceMap";

let crashed = false;

export const handleError = (e: unknown) => {
    if (crashed) {
        console.error("Additional error after crash:", e);
        return;
    }
    crashed = true;
    console.error(e);

    const stack = e instanceof Error ? e.stack ?? String(e) : String(e);
    const details = `\n\n ======== LOGS ======== \n\n` + Logger.getHistory() +
        `\n\n ======== SAVE ======== \n\n` + localStorage.getItem(SAVE_FILE_NAME);

    let report = stack + details;

    document.body.classList.add("error");
    const stackTrace = document.getElementById("stack-trace");
    if (stackTrace) stackTrace.textContent = report;
    else console.error(report);

    resolveStack(stack).then((resolved) => {
        report = resolved + details;
        if (stackTrace) stackTrace.textContent = report;
    }).catch((error) => console.error("Couldn't resolve stack trace:", error));

    const copyButton = document.getElementById("error-screen-copy-button");
    copyButton?.addEventListener("click", function () {
        copyButton.textContent = "Copied!";
        navigator.clipboard.writeText(report);
        setTimeout(() => copyButton.textContent = "Copy to clipboard", 1000);
    });

    document.getElementById("error-screen-reset-button")?.addEventListener("click", function() {
        if (window.confirm("Are you sure you want to reset? If the error is persistent, this will most likely fix it, but your progress will be gone. MAKE SURE TO HAVE A BACKUP!")) {
            localStorage.removeItem(SAVE_FILE_NAME);
            localStorage.removeItem(`${SAVE_FILE_NAME}_bak`);
            localStorage.removeItem("idledynamics_settings");
            location.reload();
        }
    });
}
