import type {
  HarnessHook,
  HarnessHookFailureMode,
  HarnessHookTarget,
  HarnessSkill,
} from '@aws-sdk/client-bedrock-agentcore-control';

/** Where the harness gets a skill from. The form sends a skill as it reads one. */
export type HarnessSkillDto =
  | { type: 'S3'; uri: string }
  | {
      type: 'GIT';
      url: string;
      path: string | null;
      /** An API key of Outbound Auth, for a private repository. */
      credentialArn: string | null;
      username: string | null;
    }
  | { type: 'PATH'; path: string }
  /** The skills of AWS; without paths, all of them. */
  | { type: 'AWS'; paths: string[] };

export const HOOK_EVENTS = [
  'BEFORE_INVOCATION',
  'AFTER_INVOCATION',
  'BEFORE_TOOL_CALL',
  'AFTER_TOOL_CALL',
] as const;
export type HarnessHookEvent = (typeof HOOK_EVENTS)[number];

export type HarnessHookTargetDto =
  | {
      type: 'LAMBDA';
      arn: string;
      timeoutSeconds: number | null;
      /** What counts when the function gives no decision. */
      failureMode: HarnessHookFailureMode | null;
    }
  | { type: 'SNS' | 'EVENT_BRIDGE'; arn: string };

export interface HarnessHookDto {
  /** Unique within the harness. */
  name: string;
  event: HarnessHookEvent;
  target: HarnessHookTargetDto;
}

export function toSkillDto(skill: HarnessSkill): HarnessSkillDto {
  if (skill.s3) return { type: 'S3', uri: skill.s3.uri ?? '' };
  if (skill.git) {
    const { url, path, auth } = skill.git;
    return {
      type: 'GIT',
      url: url ?? '',
      path: path ?? null,
      credentialArn: auth?.credentialArn ?? null,
      username: auth?.username ?? null,
    };
  }
  if (skill.awsSkills) return { type: 'AWS', paths: skill.awsSkills.paths ?? [] };
  return { type: 'PATH', path: skill.path ?? '' };
}

export function toSkill(skill: HarnessSkillDto): HarnessSkill {
  switch (skill.type) {
    case 'S3':
      return { s3: { uri: skill.uri } };
    case 'GIT': {
      const { url, path, credentialArn, username } = skill;
      return {
        git: {
          url,
          path: path ?? undefined,
          auth: credentialArn ? { credentialArn, username: username ?? undefined } : undefined,
        },
      };
    }
    case 'PATH':
      return { path: skill.path };
    case 'AWS':
      return { awsSkills: skill.paths.length > 0 ? { paths: skill.paths } : {} };
  }
}

function toHookTargetDto(target: HarnessHookTarget | undefined): HarnessHookTargetDto {
  if (target?.sns) return { type: 'SNS', arn: target.sns.arn ?? '' };
  if (target?.eventBridge) return { type: 'EVENT_BRIDGE', arn: target.eventBridge.arn ?? '' };
  return {
    type: 'LAMBDA',
    arn: target?.lambda?.arn ?? '',
    timeoutSeconds: target?.lambda?.timeoutSeconds ?? null,
    failureMode: target?.lambda?.failureMode ?? null,
  };
}

export function toHookDto(hook: HarnessHook): HarnessHookDto {
  const settings = {
    BEFORE_INVOCATION: hook.beforeInvocation,
    AFTER_INVOCATION: hook.afterInvocation,
    BEFORE_TOOL_CALL: hook.beforeToolCall,
    AFTER_TOOL_CALL: hook.afterToolCall,
  };
  const event = HOOK_EVENTS.find((name) => settings[name]) ?? 'BEFORE_INVOCATION';
  return {
    name: settings[event]?.name ?? '',
    event,
    target: toHookTargetDto(settings[event]?.target),
  };
}

function toHookTarget(target: HarnessHookTargetDto): HarnessHookTarget {
  switch (target.type) {
    case 'LAMBDA':
      return {
        lambda: {
          arn: target.arn,
          timeoutSeconds: target.timeoutSeconds ?? undefined,
          failureMode: target.failureMode ?? undefined,
        },
      };
    case 'SNS':
      return { sns: { arn: target.arn } };
    case 'EVENT_BRIDGE':
      return { eventBridge: { arn: target.arn } };
  }
}

export function toHook({ name, event, target }: HarnessHookDto): HarnessHook {
  const settings = { name, target: toHookTarget(target) };
  switch (event) {
    case 'BEFORE_INVOCATION':
      return { beforeInvocation: settings };
    case 'AFTER_INVOCATION':
      return { afterInvocation: settings };
    case 'BEFORE_TOOL_CALL':
      return { beforeToolCall: settings };
    case 'AFTER_TOOL_CALL':
      return { afterToolCall: settings };
  }
}
