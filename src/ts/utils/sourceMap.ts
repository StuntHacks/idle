interface SourceMap {
    hash: string;
    sources: string[];
    mappings: string;
}

interface Position {
    source: string;
    line: number;
    column: number;
}

declare global {
    interface Window {
        __sourceMap?: SourceMap;
    }
}

const BASE64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

const loadSourceMap = (): Promise<SourceMap | undefined> => new Promise((resolve) => {
    const script = document.createElement("script");
    script.src = "./index.map.js";
    script.onload = () => resolve(window.__sourceMap);
    script.onerror = () => resolve(undefined);
    document.head.appendChild(script);
});

export const resolveStack = async (stack: string): Promise<string> => {
    const map = await loadSourceMap();
    if (!map || map.hash !== __webpack_hash__) return stack;
    let source = 0, line = 0, column = 0;

    const lines = map.mappings.split(";").map((mappings) => {
        const segments: { start: number, position?: Position }[] = [];
        let start = 0;

        for (const segment of mappings ? mappings.split(",") : []) {
            const values: number[] = [];
            let value = 0;
            let shift = 0;

            for (const char of segment) {
                const digit = BASE64.indexOf(char);
                value |= (digit & 31) << shift;
                shift += 5;

                if (digit & 32) continue;

                values.push(value & 1 ? -(value >> 1) : value >> 1);
                value = 0;
                shift = 0;
            }

            start += values[0];

            if (values.length < 4) {
                segments.push({ start });
                continue;
            }

            source += values[1];
            line += values[2];
            column += values[3];
            segments.push({ start, position: { source: map.sources[source], line, column } });
        }

        return segments;
    });

    const resolve = (generatedLine: number, generatedColumn: number): Position | undefined =>
        lines[generatedLine]?.filter(({ start }) => start <= generatedColumn).pop()?.position;

    return stack.replace(/(?:file|https?):\/\/[^\s()]*?\/index\.js(?:\?[^\s():]*)?:(\d+):(\d+)/g, (match, line, column) => {
        const position = resolve(Number(line) - 1, Number(column) - 1);
        if (!position) return match;
        const file = position.source.replace(/^webpack:\/\/[^/]*\/(\.\/)?/, "");

        return `${file}:${position.line + 1}:${position.column + 1}`;
    });
};
