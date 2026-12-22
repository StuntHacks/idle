/* eslint-disable @typescript-eslint/no-explicit-any */
type AnyFunction = (this: any, ...args: any[]) => any;

export const captureErrors = (onError: (e: unknown) => void) => {
    if (location.protocol !== "file:") return;

    const wrappers = new WeakMap<AnyFunction, AnyFunction>();
    const guard = <T>(callback: T): T => {
        if (typeof callback !== "function") return callback;
        const original = callback as unknown as AnyFunction;

        let wrapper = wrappers.get(original);
        if (!wrapper) {
            wrapper = function (this: any, ...args: any[]) {
                try {
                    return original.apply(this, args);
                } catch (e) {
                    onError(e);
                }
            };

            wrappers.set(original, wrapper);
        }

        return wrapper as unknown as T;
    };

    const { addEventListener, removeEventListener } = EventTarget.prototype;
    EventTarget.prototype.addEventListener = function (type, listener, options) {
        addEventListener.call(this ?? window, type, guard(listener), options);
    };
    EventTarget.prototype.removeEventListener = function (type, listener, options) {
        removeEventListener.call(this ?? window, type, guard(listener), options);
    };

    for (const name of ["setTimeout", "setInterval", "requestAnimationFrame"] as const) {
        const original = window[name] as AnyFunction;
        (window as any)[name] = (callback: unknown, ...args: unknown[]) => original.call(window, guard(callback), ...args);
    }

    window.ResizeObserver = class extends ResizeObserver {
        constructor(callback: ResizeObserverCallback) {
            super(guard(callback));
        }
    };

    const define = customElements.define;
    customElements.define = function (name, element, options) {
        for (const method of ["connectedCallback", "disconnectedCallback", "attributeChangedCallback"]) {
            if (element.prototype[method]) element.prototype[method] = guard(element.prototype[method]);
        }

        define.call(this, name, element, options);
    };
};
