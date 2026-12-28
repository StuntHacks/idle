import Decimal from "break_eternity.js";
import { SaveCurrency, SavedContinuousUpgrade, SavedUpgrade, SaveFile } from "types/SaveFile";

export const getDefaultSave = (): Omit<SaveFile, "version" | "startTime" | "runTime" | "timestamp"> => ({
    currencies: {
        normal: [] as SaveCurrency[],
        inferred: [] as SaveCurrency[],
    },
    upgrades: [] as SavedUpgrade[],
    continuousUpgrades: [] as SavedContinuousUpgrade[],
    flags: {
        tutorial: {},
        quantum: {}
    },
    stages: {
        quantum: {
            hideCompletedUpgrades: {
                energy: true,
            },
            autoRepeatConverters: false,
            unlocks: {
                forces: false,
                hadrons: false,
                mass: false,
            },
            converters: [
                {
                    enabled: false,
                    locked: true,
                    acc: 0,
                    committed: new Decimal(0)
                },
                {
                    enabled: false,
                    locked: true,
                    acc: 0,
                    committed: new Decimal(0)
                },
                {
                    enabled: false,
                    locked: true,
                    acc: 0,
                    committed: new Decimal(0)
                },
                {
                    enabled: false,
                    locked: true,
                    acc: 0,
                    committed: new Decimal(0)
                },
            ],
            conversionInput: new Decimal(1),
            fluctuators: [true, true, true, true, true, true],
            fields: [
                { selected: "lepton" },
                { selected: "quark" },
                { selected: "gluon" },
                { selected: "higgs" },
                { selected: "electroweak" },
                { selected: "neutrino" },
            ]
        }
    }
});
