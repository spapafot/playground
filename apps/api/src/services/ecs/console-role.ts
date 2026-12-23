import {
  AttachRolePolicyCommand,
  DeleteRoleCommand,
  DetachRolePolicyCommand,
  GetRoleCommand,
  type IAMClient,
} from '@aws-sdk/client-iam';
import { createServiceRole } from '../shared/service-role.js';
import type { OnFailure } from '../shared/with-rollback.js';

/** A role the console makes once and then uses for every resource of the account. */
export interface ConsoleRole {
  roleName: string;
  policyArn: string;
  servicePrincipal: string;
  description: string;
}

/** EventBridge starts scheduled tasks with it. */
export const EVENTS_ROLE: ConsoleRole = {
  roleName: 'ecsEventsRole',
  policyArn: 'arn:aws:iam::aws:policy/service-role/AmazonEC2ContainerServiceEventsRole',
  servicePrincipal: 'events.amazonaws.com',
  description: 'Lets EventBridge run the scheduled tasks of Amazon ECS',
};

/** ECS creates, attaches and deletes the EBS volumes of tasks with it. */
export const INFRASTRUCTURE_ROLE: ConsoleRole = {
  roleName: 'ecsInfrastructureRole',
  policyArn: 'arn:aws:iam::aws:policy/service-role/AmazonECSInfrastructureRolePolicyForVolumes',
  servicePrincipal: 'ecs.amazonaws.com',
  description: 'Lets Amazon ECS manage the EBS volumes of tasks',
};

async function findRole(iam: IAMClient, roleName: string): Promise<string | null> {
  try {
    const { Role: role } = await iam.send(new GetRoleCommand({ RoleName: roleName }));
    return role?.Arn ?? null;
  } catch (error) {
    if (error instanceof Error && error.name === 'NoSuchEntityException') return null;
    throw error;
  }
}

/** The role's ARN. A role that is made here is taken back when a later step fails. */
export async function ensureConsoleRole(
  iam: IAMClient,
  { roleName, policyArn, servicePrincipal, description }: ConsoleRole,
  onFailure: OnFailure,
): Promise<string> {
  const existingArn = await findRole(iam, roleName);
  if (existingArn) return existingArn;
  const { arn } = await createServiceRole(iam, {
    roleName,
    servicePrincipal,
    description,
    policyName: '',
    statements: [],
  });
  onFailure(() => iam.send(new DeleteRoleCommand({ RoleName: roleName })));
  const attachment = { RoleName: roleName, PolicyArn: policyArn };
  await iam.send(new AttachRolePolicyCommand(attachment));
  onFailure(() => iam.send(new DetachRolePolicyCommand(attachment)));
  return arn;
}
