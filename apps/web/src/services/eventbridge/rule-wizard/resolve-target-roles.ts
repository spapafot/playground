import { resolveRoleArn } from '../service-roles/resolve-role';
import { buildTargetInput, hasRole, type RuleTargetDraft } from './rule-target-model';

/**
 * Creates the new roles the targets ask for, each allowed to reach its own target. `onCreated`
 * runs after every role, so a second try after a failure does not create it again.
 */
export async function resolveTargetRoles(
  targets: RuleTargetDraft[],
  onCreated: (targets: RuleTargetDraft[]) => void,
): Promise<RuleTargetDraft[]> {
  let resolved = targets;
  for (const target of targets) {
    if (!hasRole(target) || target.role.mode === 'existing') continue;
    const { arn, ecsTask } = buildTargetInput(target);
    const roleArn = await resolveRoleArn(target.role, 'events', {
      targetArns: [arn],
      taskDefinitionArns: ecsTask ? [ecsTask.taskDefinitionArn] : [],
    });
    resolved = resolved.map((candidate) =>
      candidate.key === target.key
        ? { ...candidate, role: { mode: 'existing', roleArn } }
        : candidate,
    );
    onCreated(resolved);
  }
  return resolved;
}
