import {
  AttachRolePolicyCommand,
  DeleteRoleCommand,
  DetachRolePolicyCommand,
  GetRoleCommand,
  type IAMClient,
} from '@aws-sdk/client-iam';
import { createServiceRole } from '../../shared/service-role.js';

/** The role the console makes for scheduled tasks, one for every rule of the account. */
const EVENTS_ROLE_NAME = 'ecsEventsRole';
const EVENTS_ROLE_POLICY_ARN =
  'arn:aws:iam::aws:policy/service-role/AmazonEC2ContainerServiceEventsRole';
const EVENTS_PRINCIPAL = 'events.amazonaws.com';

async function findEventsRole(iam: IAMClient): Promise<string | null> {
  try {
    const { Role: role } = await iam.send(new GetRoleCommand({ RoleName: EVENTS_ROLE_NAME }));
    return role?.Arn ?? null;
  } catch (error) {
    if (error instanceof Error && error.name === 'NoSuchEntityException') return null;
    throw error;
  }
}

/** The ARN of ecsEventsRole. A role that is made here is taken back when a later step fails. */
export async function ensureEventsRole(
  iam: IAMClient,
  onFailure: (undo: () => Promise<unknown>) => void,
): Promise<string> {
  const existingArn = await findEventsRole(iam);
  if (existingArn) return existingArn;
  const { arn } = await createServiceRole(iam, {
    roleName: EVENTS_ROLE_NAME,
    servicePrincipal: EVENTS_PRINCIPAL,
    description: 'Lets EventBridge run the scheduled tasks of Amazon ECS',
    policyName: '',
    statements: [],
  });
  onFailure(() => iam.send(new DeleteRoleCommand({ RoleName: EVENTS_ROLE_NAME })));
  const attachment = { RoleName: EVENTS_ROLE_NAME, PolicyArn: EVENTS_ROLE_POLICY_ARN };
  await iam.send(new AttachRolePolicyCommand(attachment));
  onFailure(() => iam.send(new DetachRolePolicyCommand(attachment)));
  return arn;
}
