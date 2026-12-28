import { SAVE_FILE_VERSION } from "SaveHandler/SaveHandler";
import Decimal from "break_eternity.js";
import { QuantumStageUnlocks } from "game_logic/stages/quantum/Quantum";
import { Cost, CostCurrency } from "game_logic/currencies/Currencies";

export interface SaveFile {
    version: typeof SAVE_FILE_VERSION;
    gameVersion?: string;
    startTime: number;
    runTime: number;
    timestamp: number;
    currencies: {
        normal: SaveCurrency[];
        inferred: SaveCurrency[];
    };
    upgrades: SavedUpgrade[];
    continuousUpgrades: SavedContinuousUpgrade[];
    flags: Flags;
    stages: {
        quantum: {
            hideCompletedUpgrades: {
                energy: boolean;
            },
            autoRepeatConverters: boolean;
            unlocks: QuantumStageUnlocks,
            converters: {
                enabled: boolean;
                locked: boolean;
                acc: number;
                committed: Decimal;
            }[];
            conversionInput: Decimal;
            fluctuators: boolean[];
            fields: {
                selected: QuantumFieldType;
                next?: QuantumFieldType;
            }[];
        }
    }
}

export type Flags = { [key: string]: boolean | Flags };
export type QuantumFieldType = "lepton" | "quark" | "gluon" | "higgs" | "electroweak" | "neutrino";
export type UpgradeType = "flag" | "additive" | "multiplicative" | "additive_multiplicative";
export type RequirementMode = "all" | "any" | "allFull" | "anyFull";

export interface UpgradeDef {
    id: string;
    title: string;
    effect?: string;
    target: string;
    type: UpgradeType;
    amount?: number;
    source?: CostCurrency;
    curve?: string;
    scale?: number;
    cost: Cost[];
    costScaling?: number;
    levels?: number;
    continuous?: false;
    icon?: string;
    requirements?: string[];
    requirementMode?: RequirementMode;
}

export interface ContinuousUpgradeDef {
    id: string;
    title: string;
    effect?: string;
    target: string;
    type: Exclude<UpgradeType, "flag">;
    amount?: number;
    continuous: true;
    curve: string;
    scale: number;
    icon?: string;
    requirements?: string[];
    requirementMode?: RequirementMode;
}

export type AnyUpgradeDef = UpgradeDef | ContinuousUpgradeDef;

export interface SavedUpgrade {
    id: string;
    levels: number;
}

export interface SavedContinuousUpgrade {
    id: string;
    spent: Decimal;
}

export interface SaveCurrency {
    amount: Decimal;
    className?: string;
    hash: string;
}
