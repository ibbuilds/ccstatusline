export interface RuntimeSetting {
    model: string | null;
    effort: string | null;
}

export interface RuntimeStep {
    state: 'pending' | 'answered' | 'failed';
    requested: RuntimeSetting;
    observedModel: string | null;
}

// What one loop (the main conversation or one agent) runs on, as the status
// line needs it: Claude Code's own setting, what the configuration authorizes
// and the latest request.
export interface RuntimeSnapshot {
    claudeCode: RuntimeSetting;
    authorized: RuntimeSetting | null;
    step: RuntimeStep | null;
}

export type RuntimeAgentStatus = 'running' | 'waiting' | 'completed' | 'failed' | 'canceled' | 'unknown';

export interface RuntimeAgent extends RuntimeSnapshot {
    id: string;
    label: string;
    role: string;
    kind: 'optimizer' | 'native';
    parentId: string | null;
    status: RuntimeAgentStatus;
    // Claude Code's count for an agent: its latest request's whole input plus all its output; null when the runtime has none
    tokens: number | null;
}

export type RuntimeNativeState = 'off' | 'requested' | 'observed';

export interface RuntimeStrategy {
    name: string;
    state: 'authorized' | 'active';
}

// A model change cc-optimizer recorded for one loop ('lead' or an agent id), with who made it
export interface RuntimeModelChange {
    at: string | null;
    agent: string;
    from: string | null;
    to: string;
    source: string | null;
}

export type RuntimeVerification = 'none' | 'passed' | 'failed';

export interface OptimizerRuntime {
    version: number;
    session: string;
    updatedAt: string | null;
    workflow: {
        name: string;
        source: string | null;
        execution: 'native' | 'optimizer';
        pick: string | null;
    } | null;
    native: { advisor: RuntimeNativeState; teams: RuntimeNativeState };
    activity: { stage: string; since: string | null; detail: string | null } | null;
    composition: { methodology: string | null; strategies: RuntimeStrategy[] } | null;
    lead: RuntimeSnapshot;
    agents: RuntimeAgent[];
    view: { agentId: string | null } | null;
    modelChanges?: RuntimeModelChange[];
    // Result of the checks and gates cc-optimizer's pipeline ran, not of every test run in the session
    verification: RuntimeVerification;
    // A file for this session whose version this reader cannot interpret: every other field is empty
    unsupported: boolean;
}
