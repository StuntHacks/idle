// eslint-disable-next-line @typescript-eslint/no-namespace
export namespace Utils {
    export const hexToRGB = (hex: string, alpha?: number) => {
        let noHash = hex.replace("#", "");
        let r = parseInt(noHash.slice(0, 2), 16),
            g = parseInt(noHash.slice(2, 4), 16),
            b = parseInt(noHash.slice(4, 6), 16);

        if (alpha) {
            return "rgba(" + r + ", " + g + ", " + b + ", " + alpha + ")";
        } else {
            return "rgb(" + r + ", " + g + ", " + b + ")";
        }
    }

    export const getTimeString = (timestamp: number): string => {
        const secondsInYear = 365 * 24 * 60 * 60;
        const secondsInDay = 24 * 60 * 60;

        let totalSeconds = Math.floor(timestamp / 1000);
        const years = Math.floor(totalSeconds / secondsInYear);
        totalSeconds %= secondsInYear;
        const days = Math.floor(totalSeconds / secondsInDay);
        totalSeconds %= secondsInDay;
        const hours = Math.floor(totalSeconds / 3600);
        totalSeconds %= 3600;
        const minutes = Math.floor(totalSeconds / 60);
        const seconds = totalSeconds % 60;

        const pad = (n: number) => String(n).padStart(2, "0");
        const parts = [];
        if (years) parts.push(`${years} Year${years !== 1 ? "s" : ""}`);
        if (days || years) parts.push(`${days} Day${days !== 1 ? "s" : ""}`);
        parts.push(`${pad(hours)}:${pad(minutes)}:${pad(seconds)}`);

        return parts.join(" ");
    }

    export const getVersionString = (): string => {
        return __VERSION__;
    }

    export const compareVersions = (a: string, b: string): -1 | 0 | 1 => {
        if (!a && !b) return 0;
        if (!a) return -1;
        if (!b) return 1;
        const partsA = a.split('.').map(Number);
        const partsB = b.split('.').map(Number);

        for (let i = 0; i < 3; i++) {
            const diff = (partsA[i] || 0) - (partsB[i] || 0);
            if (diff !== 0) {
                return diff > 0 ? 1 : -1;
            }
        }

        return 0;
    }

    export const splitEvenly = (amount: number, parts: number): number[] => {
        const split = Math.floor(amount / parts);
        const remainder = amount % parts;
        const result = Array(parts).fill(split);

        const start = Math.floor(Math.random() * parts);
        for (let i = 0; i < remainder; i++) {
            result[(start + i) % parts]++;
        }

        return result;
    }

    export const randomRound = (value: number): number => {
        return Math.floor(value + Math.random());
    }
}
