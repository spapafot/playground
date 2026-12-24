import {
  type AuthorizeSecurityGroupIngressRequest,
  AuthorizeSecurityGroupIngressCommand,
  type CreateSecurityGroupRequest,
  CreateSecurityGroupCommand,
  DeleteSecurityGroupCommand,
  type EC2Client,
} from '@aws-sdk/client-ec2';
import { z } from 'zod';
import { vpcIdSchema } from '../launch-templates/launch-settings.js';
import { withReportedRollback } from '../../shared/reported-rollback.js';

const MAX_NAME_LENGTH = 255;
const MAX_PORT = 65_535;
/** SSH or RDP, HTTPS and HTTP: the launch form's three rule checkboxes. */
const MAX_WIZARD_RULES = 3;
const ASCII_PATTERN = /^[\x20-\x7e]+$/;
const IPV4_CIDR_PATTERN = /^(\d{1,3}\.){3}\d{1,3}\/\d{1,2}$/;
const TCP_PROTOCOL = 'tcp';

/** The "Create security group" choice of the launch and template forms (launch-wizard-<n>). */
export const wizardSecurityGroupSchema = z.object({
  groupName: z
    .string()
    .min(1)
    .max(MAX_NAME_LENGTH)
    .regex(ASCII_PATTERN, 'A security group name accepts ASCII characters only')
    .refine((name) => !name.startsWith('sg-'), {
      message: 'A security group name cannot start with sg-',
    }),
  description: z.string().min(1).max(MAX_NAME_LENGTH).regex(ASCII_PATTERN),
  vpcId: vpcIdSchema,
  ingress: z
    .array(
      z.object({
        port: z.number().int().min(0).max(MAX_PORT),
        cidr: z.string().regex(IPV4_CIDR_PATTERN, 'Expected an IPv4 CIDR block such as 0.0.0.0/0'),
      }),
    )
    .max(MAX_WIZARD_RULES),
});

export type WizardSecurityGroupInput = z.infer<typeof wizardSecurityGroupSchema>;

/** The placeholder the previews use for a group that does not exist yet. */
export const NEW_SECURITY_GROUP_PLACEHOLDER = '<new security group id>';

export function toCreateSecurityGroupRequest(
  input: WizardSecurityGroupInput,
): CreateSecurityGroupRequest {
  return { GroupName: input.groupName, Description: input.description, VpcId: input.vpcId };
}

/** One TCP permission per rule, or null when the group gets no inbound rules. */
export function toAuthorizeIngressRequest(
  input: WizardSecurityGroupInput,
  groupId: string,
): AuthorizeSecurityGroupIngressRequest | null {
  if (input.ingress.length === 0) return null;
  return {
    GroupId: groupId,
    IpPermissions: input.ingress.map((rule) => ({
      IpProtocol: TCP_PROTOCOL,
      FromPort: rule.port,
      ToPort: rule.port,
      IpRanges: [{ CidrIp: rule.cidr }],
    })),
  };
}

export async function createWizardSecurityGroup(
  client: EC2Client,
  input: WizardSecurityGroupInput,
): Promise<string> {
  const response = await client.send(
    new CreateSecurityGroupCommand(toCreateSecurityGroupRequest(input)),
  );
  return response.GroupId ?? '';
}

/** Adds the inbound rules; false when there were none to add. */
export async function authorizeWizardRules(
  client: EC2Client,
  input: WizardSecurityGroupInput,
  groupId: string,
): Promise<boolean> {
  const request = toAuthorizeIngressRequest(input, groupId);
  if (!request) return false;
  await client.send(new AuthorizeSecurityGroupIngressCommand(request));
  return true;
}

/** Runs the steps that need the new group; when one fails, the group is deleted again. */
export async function withNewSecurityGroup<Result>(
  client: EC2Client,
  groupId: string,
  steps: () => Promise<Result>,
): Promise<Result> {
  return withReportedRollback(
    `The new security group ${groupId} could not be deleted again and stayed.`,
    async (onFailure) => {
      onFailure(() => client.send(new DeleteSecurityGroupCommand({ GroupId: groupId })));
      return steps();
    },
  );
}
