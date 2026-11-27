import { getColorLevelString } from '../types/ColorLevel';
import type { OptimizerRuntime } from '../types/OptimizerRuntime';
import type { RenderContext } from '../types/RenderContext';
import type { Settings } from '../types/Settings';
import type {
    CustomKeybind,
    HideableState,
    Widget,
    WidgetEditorDisplay,
    WidgetItem
} from '../types/Widget';
import { getColorAnsiCode } from '../utils/colors';
import {
    getActivityLabel,
    getStrategyLabel
} from '../utils/optimizer-runtime';

import { makeModifierText } from './shared/editor-display';
import { isHidden } from './shared/hideable';
import { removeMetadataKeys } from './shared/metadata';
import {
    CATEGORY_OPTIMIZER,
    RUNTIME_KEYBIND,
    TOGGLE_RUNTIME_ACTION,
    getRuntimeModifier,
    isRuntimeAware,
    toggleRuntimeAware
} from './shared/optimizer-display';
import { formatRawOrLabeledValue } from './shared/raw-or-labeled';

const LABEL = 'Activity: ';
const STRATEGIES_KEY = 'strategies';
const CYCLE_STRATEGIES_ACTION = 'cycle-strategies';
const STRATEGY_MODES = ['off', 'active', 'all'] as const;
type StrategyMode = typeof STRATEGY_MODES[number];
const IDLE_HIDEABLE_STATE: HideableState = { key: 'idle', label: 'when idle', defaultEnabled: true };

// Normal work reads in the widget's neutral color. Only a failure is painted, and only while the
// item has no color of its own: a color the user set always wins.
const FAILURE_COLOR = 'red';
const VERIFICATION_FAILED = 'Verification failed';

function getStrategyMode(item: WidgetItem): StrategyMode {
    const value = item.metadata?.[STRATEGIES_KEY];
    return (STRATEGY_MODES as readonly string[]).includes(value ?? '') ? (value as StrategyMode) : 'off';
}

interface ActivityText { text: string; failed: boolean }

function describeActivity(runtime: OptimizerRuntime, item: WidgetItem, mode: StrategyMode): ActivityText | null {
    if (runtime.unsupported) {
        return null;
    }

    const verificationFailed = runtime.verification === 'failed' && runtime.workflow?.execution === 'optimizer';
    const stage = runtime.activity?.stage ?? null;
    if (stage === 'idle' || stage === null) {
        if (verificationFailed) {
            return { text: VERIFICATION_FAILED, failed: true };
        }
        return stage === 'idle' && !isHidden(item, IDLE_HIDEABLE_STATE.key, IDLE_HIDEABLE_STATE.defaultEnabled)
            ? { text: 'Idle', failed: false }
            : null;
    }

    const label = getActivityLabel(stage);
    if (!label) {
        return null;
    }

    const failed = stage === 'failed';
    const withVerification = (text: string): ActivityText => ({
        text: verificationFailed && !failed ? `${text}, ${VERIFICATION_FAILED.toLowerCase()}` : text,
        failed: failed || verificationFailed
    });

    if (mode === 'off') {
        return withVerification(label);
    }

    const strategies = runtime.composition?.strategies ?? [];
    const active = strategies.filter(strategy => strategy.state === 'active').map(strategy => getStrategyLabel(strategy.name));
    const allowed = mode === 'all'
        ? strategies.filter(strategy => strategy.state !== 'active').map(strategy => getStrategyLabel(strategy.name))
        : [];
    const parts = [
        ...(active.length > 0 ? [active.join(', ')] : []),
        ...(allowed.length > 0 ? [`allowed ${allowed.join(', ')}`] : [])
    ];

    return withVerification(parts.length > 0 ? `${label} (${parts.join('; ')})` : label);
}

export class OptimizerActivityWidget implements Widget {
    getDefaultColor(): string { return 'white'; }
    getDescription(): string { return 'cc-optimizer stage (Planning, Working, Reviewing, Verifying, ...), optionally with the active strategies, and the allowed ones: Working (Parallel; allowed TDD).\nNormal work is neutral; a failed turn or failed verification is red unless you set a color. Silent when idle (the (h)ide list shows Idle), under native execution and without cc-optimizer in this session.'; }
    getDisplayName(): string { return 'Activity'; }
    getCategory(): string { return CATEGORY_OPTIMIZER; }
    getLabelPrefix(): string { return LABEL; }
    getEditorDisplay(item: WidgetItem): WidgetEditorDisplay {
        const modifiers: string[] = [];
        const mode = getStrategyMode(item);
        if (mode !== 'off') {
            modifiers.push(mode === 'active' ? 'active strategies' : 'all strategies');
        }
        const runtimeModifier = getRuntimeModifier(item);
        if (runtimeModifier) {
            modifiers.push(runtimeModifier);
        }

        return { displayText: this.getDisplayName(), modifierText: makeModifierText(modifiers) };
    }

    getHideableStates(): HideableState[] {
        return [IDLE_HIDEABLE_STATE];
    }

    colorsOnlyItsRuns(item: WidgetItem): boolean {
        return item.color === undefined;
    }

    getCustomKeybinds(): CustomKeybind[] {
        return [
            { key: 's', label: '(s)trategies', action: CYCLE_STRATEGIES_ACTION },
            RUNTIME_KEYBIND
        ];
    }

    handleEditorAction(action: string, item: WidgetItem): WidgetItem | null {
        if (action === CYCLE_STRATEGIES_ACTION) {
            const next = STRATEGY_MODES[(STRATEGY_MODES.indexOf(getStrategyMode(item)) + 1) % STRATEGY_MODES.length] ?? 'off';
            return next === 'off'
                ? removeMetadataKeys(item, [STRATEGIES_KEY])
                : { ...item, metadata: { ...item.metadata, [STRATEGIES_KEY]: next } };
        }

        return action === TOGGLE_RUNTIME_ACTION ? toggleRuntimeAware(item) : null;
    }

    render(item: WidgetItem, context: RenderContext, settings: Settings): string | null {
        const mode = getStrategyMode(item);
        if (context.isPreview) {
            return formatRawOrLabeledValue(item, LABEL, mode === 'off' ? 'Working' : mode === 'active' ? 'Working (Parallel)' : 'Working (Parallel; allowed TDD)');
        }

        if (!isRuntimeAware(item) || !context.optimizerRuntime) {
            return null;
        }

        const activity = describeActivity(context.optimizerRuntime, item, mode);
        if (!activity) {
            return null;
        }

        const code = activity.failed && item.color === undefined && settings.colorLevel !== 0
            ? getColorAnsiCode(FAILURE_COLOR, getColorLevelString(settings.colorLevel))
            : '';
        const text = code ? `${code}${activity.text}\x1b[39m` : activity.text;

        return formatRawOrLabeledValue(item, LABEL, text);
    }

    supportsRawValue(): boolean { return true; }
    supportsColors(item: WidgetItem): boolean { return true; }
}
