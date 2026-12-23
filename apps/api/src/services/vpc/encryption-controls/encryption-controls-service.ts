import {
  CreateVpcEncryptionControlCommand,
  DeleteVpcEncryptionControlCommand,
  DescribeVpcEncryptionControlsCommand,
  type EC2Client,
  GetVpcResourcesBlockingEncryptionEnforcementCommand,
  ModifyVpcEncryptionControlCommand,
  type ModifyVpcEncryptionControlRequest,
  type VpcEncryptionControl,
  type VpcEncryptionControlExclusions,
  type VpcEncryptionNonCompliantResource,
} from '@aws-sdk/client-ec2';
import { type Ec2Tag, nameFromTags, toTags } from '../../ec2/ec2-mappers.js';
import { assertUnchanged } from '../stale-edits.js';
import { notFoundError } from '../vpc-errors.js';
import { nameTagSpecifications } from '../vpc-tags.js';

/** "None" creates no control; the console's other two tiles. */
export const ENCRYPTION_CONTROL_CHOICES = ['none', 'monitor', 'enforce'] as const;
export type EncryptionControlChoice = (typeof ENCRYPTION_CONTROL_CHOICES)[number];

const DELETED_STATE = 'deleted';
const EXCLUDED_STATES: ReadonlySet<string | null> = new Set(['enabled', 'enabling']);

/** What Enforce mode can leave out, with the field of each in the answer and in the request. */
const EXCLUSIONS = {
  'internet-gateway': { answer: 'InternetGateway', request: 'InternetGatewayExclusion' },
  'egress-only-internet-gateway': {
    answer: 'EgressOnlyInternetGateway',
    request: 'EgressOnlyInternetGatewayExclusion',
  },
  'nat-gateway': { answer: 'NatGateway', request: 'NatGatewayExclusion' },
  'virtual-private-gateway': {
    answer: 'VirtualPrivateGateway',
    request: 'VirtualPrivateGatewayExclusion',
  },
  'vpc-peering': { answer: 'VpcPeering', request: 'VpcPeeringExclusion' },
  lambda: { answer: 'Lambda', request: 'LambdaExclusion' },
  'vpc-lattice': { answer: 'VpcLattice', request: 'VpcLatticeExclusion' },
  'elastic-file-system': { answer: 'ElasticFileSystem', request: 'ElasticFileSystemExclusion' },
  'global-accelerator': { answer: 'GlobalAccelerator', request: 'GlobalAcceleratorExclusion' },
  'api-gateway': { answer: 'ApiGatewayV2', request: 'ApiGatewayV2Exclusion' },
} as const satisfies Record<
  string,
  { answer: keyof VpcEncryptionControlExclusions; request: keyof ModifyVpcEncryptionControlRequest }
>;

export type EncryptionExclusionType = keyof typeof EXCLUSIONS;
export const ENCRYPTION_EXCLUSION_TYPES = Object.keys(EXCLUSIONS) as [
  EncryptionExclusionType,
  ...EncryptionExclusionType[],
];

export interface EncryptionControlExclusion {
  type: EncryptionExclusionType;
  /** "enabled", "disabled" or, for a moment, "enabling" or "disabling". */
  state: string | null;
}

export interface EncryptionControlDetail {
  encryptionControlId: string;
  name: string | null;
  vpcId: string | null;
  mode: string | null;
  state: string | null;
  stateMessage: string | null;
  exclusions: EncryptionControlExclusion[];
  tags: Ec2Tag[];
}

/** A resource that cannot encrypt its traffic, which AWS asks to remove before Enforce mode. */
export interface EncryptionBlockingResource {
  id: string;
  type: string | null;
  description: string | null;
}

/** Monitor mode keeps the exclusions the control has. */
export type ModifyEncryptionControlInput =
  | { mode: 'monitor' }
  | {
      mode: 'enforce';
      exclusions: EncryptionExclusionType[];
      /** The exclusions that the page showed as on when it opened. */
      previousExclusions: EncryptionExclusionType[];
    };

export interface AddEncryptionControlInput {
  vpcId: string;
  name?: string;
  tags: Ec2Tag[];
}

export function toEncryptionControlDetail(control: VpcEncryptionControl): EncryptionControlDetail {
  return {
    encryptionControlId: control.VpcEncryptionControlId ?? '',
    name: nameFromTags(control.Tags),
    vpcId: control.VpcId ?? null,
    mode: control.Mode ?? null,
    state: control.State ?? null,
    stateMessage: control.StateMessage ?? null,
    exclusions: ENCRYPTION_EXCLUSION_TYPES.map((type) => ({
      type,
      state: control.ResourceExclusions?.[EXCLUSIONS[type].answer]?.State ?? null,
    })),
    tags: toTags(control.Tags),
  };
}

/**
 * The encryption controls of some VPCs, or of all. DescribeVpcs has no encryption fields on the
 * emulator, so the VPC pages read the controls here. A control stays listed after its VPC is
 * deleted, so callers match controls to the VPCs they list.
 */
export async function listEncryptionControls(
  client: EC2Client,
  vpcIds?: readonly string[],
): Promise<VpcEncryptionControl[]> {
  const controls: VpcEncryptionControl[] = [];
  let nextToken: string | undefined;
  do {
    const output = await client.send(
      new DescribeVpcEncryptionControlsCommand({
        VpcIds: vpcIds ? [...vpcIds] : undefined,
        NextToken: nextToken,
      }),
    );
    controls.push(...(output.VpcEncryptionControls ?? []));
    nextToken = output.NextToken;
  } while (nextToken);
  return controls.filter((control) => control.State !== DELETED_STATE);
}

/** Creates the control (Monitor) and switches it to Enforce when asked; returns its ID. */
export async function createEncryptionControl(
  client: EC2Client,
  vpcId: string,
  mode: Exclude<EncryptionControlChoice, 'none'>,
): Promise<string> {
  const output = await client.send(new CreateVpcEncryptionControlCommand({ VpcId: vpcId }));
  const controlId = output.VpcEncryptionControl?.VpcEncryptionControlId ?? '';
  if (mode === 'enforce') {
    await client.send(
      new ModifyVpcEncryptionControlCommand({ VpcEncryptionControlId: controlId, Mode: 'enforce' }),
    );
  }
  return controlId;
}

/** Deletes the VPC's controls; run before DeleteVpc, which would leave them listed. */
export async function deleteEncryptionControls(client: EC2Client, vpcId: string): Promise<void> {
  const controls = await listEncryptionControls(client, [vpcId]);
  for (const control of controls) {
    await client.send(
      new DeleteVpcEncryptionControlCommand({
        VpcEncryptionControlId: control.VpcEncryptionControlId,
      }),
    );
  }
}

/** One control, or 404. */
export async function getEncryptionControl(
  client: EC2Client,
  controlId: string,
): Promise<EncryptionControlDetail> {
  const output = await client.send(
    new DescribeVpcEncryptionControlsCommand({ VpcEncryptionControlIds: [controlId] }),
  );
  const control = output.VpcEncryptionControls?.[0];
  if (!control) {
    throw notFoundError(
      'InvalidVpcEncryptionControlId.NotFound',
      'VPC encryption control',
      controlId,
    );
  }
  return toEncryptionControlDetail(control);
}

/** A new control starts in Monitor mode. A VPC has at most one. */
export async function addEncryptionControl(
  client: EC2Client,
  input: AddEncryptionControlInput,
): Promise<EncryptionControlDetail> {
  const output = await client.send(
    new CreateVpcEncryptionControlCommand({
      VpcId: input.vpcId,
      TagSpecifications: nameTagSpecifications('vpc-encryption-control', input.name, input.tags),
    }),
  );
  if (!output.VpcEncryptionControl) {
    throw new Error('CreateVpcEncryptionControl returned no encryption control.');
  }
  return toEncryptionControlDetail(output.VpcEncryptionControl);
}

/** Monitor mode keeps the exclusions. Enforce mode sends the state of each one. */
export async function modifyEncryptionControl(
  client: EC2Client,
  controlId: string,
  input: ModifyEncryptionControlInput,
): Promise<void> {
  if (input.mode === 'enforce') {
    const { exclusions: current } = await getEncryptionControl(client, controlId);
    assertUnchanged(
      `The exclusions of ${controlId}`,
      current.filter(({ state }) => EXCLUDED_STATES.has(state)).map(({ type }) => type),
      input.previousExclusions,
    );
  }
  const exclusions =
    input.mode === 'enforce'
      ? Object.fromEntries(
          ENCRYPTION_EXCLUSION_TYPES.map((type) => [
            EXCLUSIONS[type].request,
            input.exclusions.includes(type) ? 'enable' : 'disable',
          ]),
        )
      : {};
  await client.send(
    new ModifyVpcEncryptionControlCommand({
      VpcEncryptionControlId: controlId,
      Mode: input.mode,
      ...exclusions,
    }),
  );
}

export async function deleteEncryptionControl(client: EC2Client, controlId: string): Promise<void> {
  await client.send(new DeleteVpcEncryptionControlCommand({ VpcEncryptionControlId: controlId }));
}

export async function listBlockingResources(
  client: EC2Client,
  controlId: string,
): Promise<EncryptionBlockingResource[]> {
  const { vpcId } = await getEncryptionControl(client, controlId);
  const resources: VpcEncryptionNonCompliantResource[] = [];
  let nextToken: string | undefined;
  do {
    const output = await client.send(
      new GetVpcResourcesBlockingEncryptionEnforcementCommand({
        VpcId: vpcId ?? '',
        NextToken: nextToken,
      }),
    );
    resources.push(...(output.NonCompliantResources ?? []));
    nextToken = output.NextToken;
  } while (nextToken);
  return resources.map((resource) => ({
    id: resource.Id ?? '',
    type: resource.Type ?? null,
    description: resource.Description ?? null,
  }));
}
