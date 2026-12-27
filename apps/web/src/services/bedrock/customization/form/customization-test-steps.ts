import { fireEvent, screen, within } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';

import type { MockApiResponse } from '../../../../test/test-utils';
import { API, createJob, JOB_ARN, MODEL_OPTIONS, ROLE_ARN } from '../customization-test-data';

/** Fills a text field in one step: these forms are slow to type into. */
export function fill(name: string, value: string): void {
  fireEvent.change(screen.getByRole('textbox', { name }), { target: { value } });
}

/** Everything the two create forms ask for, with this answer to the create request. */
export function createJobRoutes(
  createAnswer: MockApiResponse = {
    status: 201,
    body: { job: createJob({ status: 'InProgress' }) },
  },
): Record<string, MockApiResponse> {
  return {
    [API.modelOptions]: { body: MODEL_OPTIONS },
    [API.buckets]: { body: { buckets: [{ name: 'lc-bucket', createdAt: null }] } },
    [`POST ${API.serviceRoles}`]: {
      status: 201,
      body: {
        role: {
          name: 'lc-customization-role',
          arn: ROLE_ARN,
          servicePrincipals: ['bedrock.amazonaws.com'],
          createdAt: null,
        },
      },
    },
    [API.serviceRoles]: { body: { roles: [] } },
    '/api/ec2/network/vpcs': {
      body: {
        vpcs: [{ vpcId: 'vpc-1', name: 'lc-vpc', cidrBlock: '10.0.0.0/16', isDefault: false }],
      },
    },
    '/api/ec2/network/subnets': {
      body: {
        subnets: [
          {
            subnetId: 'subnet-1',
            name: null,
            vpcId: 'vpc-1',
            availabilityZone: 'us-east-1a',
            cidrBlock: '10.0.1.0/24',
          },
          {
            subnetId: 'subnet-other',
            name: null,
            vpcId: 'vpc-2',
            availabilityZone: 'us-east-1a',
            cidrBlock: '10.1.1.0/24',
          },
        ],
      },
    },
    '/api/ec2/network/security-groups': {
      body: { securityGroups: [{ groupId: 'sg-1', groupName: 'lc-group', vpcId: 'vpc-1' }] },
    },
    [`POST ${API.jobs}`]: createAnswer,
    [API.job(JOB_ARN)]: { body: { job: createJob() } },
  };
}

/** Chooses the VPC of `createJobRoutes` with its subnet and security group. */
export async function chooseVpc(user: UserEvent): Promise<void> {
  await user.click(screen.getByRole('button', { name: /VPC settings/ }));
  await user.click(screen.getByRole('button', { name: /^VPC No VPC/ }));
  await user.click(await screen.findByRole('option', { name: /lc-vpc/ }));
  await user.click(screen.getByRole('button', { name: /^Subnets/ }));
  await user.click(await screen.findByRole('option', { name: /subnet-1/ }));
  await user.keyboard('{Escape}');
  await user.click(screen.getByRole('button', { name: /^Security groups/ }));
  await user.click(await screen.findByRole('option', { name: /lc-group/ }));
  await user.keyboard('{Escape}');
}

/** Opens a "Select model" dialog with this button and takes a model of a provider. */
export async function selectModel(
  user: UserEvent,
  { button, provider, model }: { button: string; provider: string; model: RegExp },
): Promise<void> {
  await user.click(screen.getByRole('button', { name: button }));
  const dialog = await screen.findByRole('dialog', { name: 'Select model' });
  await user.click(await within(dialog).findByRole('option', { name: provider }));
  await user.click(within(dialog).getByRole('option', { name: model }));
  await user.click(within(dialog).getByRole('button', { name: 'Apply' }));
}
