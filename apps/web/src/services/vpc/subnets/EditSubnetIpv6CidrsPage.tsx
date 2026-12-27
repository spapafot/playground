import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { RouterLink } from '../../../components/RouterLink';
import { AddBlockForm, BlocksTable } from '../components/BlocksTable';
import {
  firstFreeIpv6Subnet,
  normalizeIpv6Cidr,
  validateSubnetIpv6Cidr,
} from '../components/ipv6-cidr';
import { Ipv6SubnetField } from '../components/Ipv6SubnetField';
import { ResourceDetailLayout } from '../components/ResourceDetailLayout';
import { useFormFlash } from '../../../shell/use-form-flash';
import { vpcPaths } from '../vpc-paths';
import { useVpc } from '../vpcs/vpcs-queries';
import {
  useAddSubnetIpv6CidrBlock,
  useRemoveSubnetIpv6CidrBlock,
  useVpcSubnet,
  useVpcSubnets,
} from './subnets-queries';
import type { SubnetSummary } from './subnet-types';

const FLASH_ID = 'vpc-edit-subnet-ipv6-cidrs';
const HAS_BLOCK_REASON = 'A subnet can have one IPv6 CIDR block.';

interface AddIpv6FormProps {
  subnetId: string;
  vpcBlocks: readonly string[];
  /** The /64 blocks the VPC's subnets use. */
  usedBlocks: readonly string[];
  onClose: () => void;
}

function AddIpv6Form({ subnetId, vpcBlocks, usedBlocks, onClose }: AddIpv6FormProps) {
  const flash = useFormFlash(FLASH_ID);
  const add = useAddSubnetIpv6CidrBlock(subnetId);
  const suggest = (block: string) => firstFreeIpv6Subnet(block, usedBlocks) ?? '';
  const [vpcBlock, setVpcBlock] = useState(vpcBlocks[0] ?? '');
  const [cidrBlock, setCidrBlock] = useState(() => suggest(vpcBlock));
  const [showErrors, setShowErrors] = useState(false);
  const normalized = normalizeIpv6Cidr(cidrBlock);
  const error =
    validateSubnetIpv6Cidr(cidrBlock, vpcBlock) ??
    (usedBlocks.some((used) => normalizeIpv6Cidr(used) === normalized)
      ? 'Another subnet uses this CIDR block.'
      : undefined);
  const options = vpcBlocks.map((block) => ({ value: block, label: block }));

  function submit(): void {
    setShowErrors(true);
    if (error || add.isPending) return;
    add.mutate(normalized, {
      onSuccess: (added) => {
        flash.reportSuccess(`IPv6 CIDR block ${added.cidrBlock} was added to ${subnetId}.`);
        onClose();
      },
      onError: (failure) => flash.reportFailure(failure, 'Failed to add the IPv6 CIDR block'),
    });
  }

  return (
    <AddBlockForm
      label="Add IPv6 CIDR"
      isSubmitting={add.isPending}
      onSubmit={submit}
      onCancel={onClose}
    >
      <FormField label="IPv6 VPC CIDR block">
        <Select
          ariaLabel="IPv6 VPC CIDR block"
          options={options}
          selectedOption={options.find((option) => option.value === vpcBlock) ?? null}
          onChange={({ detail }) => {
            const block = detail.selectedOption.value ?? '';
            setVpcBlock(block);
            setCidrBlock(suggest(block));
          }}
        />
      </FormField>
      <Ipv6SubnetField
        label="IPv6 subnet CIDR block"
        value={cidrBlock}
        within={vpcBlock}
        errorText={showErrors ? error : undefined}
        onChange={setCidrBlock}
      />
    </AddBlockForm>
  );
}

/** Every "Save" and "Remove" takes effect at once, so the page ends with "Close". */
function Ipv6CidrEditor({ subnet }: { subnet: SubnetSummary }) {
  const navigate = useNavigate();
  const flash = useFormFlash(FLASH_ID);
  const vpcId = subnet.vpcId ?? '';
  const vpc = useVpc(vpcId);
  const siblings = useVpcSubnets(vpcId);
  const remove = useRemoveSubnetIpv6CidrBlock(subnet.subnetId);
  const [isAdding, setIsAdding] = useState(false);
  const vpcBlocks = vpc.data?.ipv6CidrBlocks.map((block) => block.cidrBlock);
  const { ipv6CidrBlock, ipv6CidrAssociationId } = subnet;
  const blocks =
    ipv6CidrBlock && ipv6CidrAssociationId
      ? [{ cidrBlock: ipv6CidrBlock, associationId: ipv6CidrAssociationId }]
      : [];
  const isLoaded = vpcBlocks !== undefined && siblings.data !== undefined;
  const canAdd = isLoaded && vpcBlocks.length > 0 && blocks.length === 0;

  function removeBlock(block: { cidrBlock: string; associationId: string }): void {
    remove.mutate(block.associationId, {
      onSuccess: () =>
        flash.reportSuccess(`IPv6 CIDR block ${block.cidrBlock} was removed from the subnet.`),
      onError: (error) => flash.reportFailure(error, 'Failed to remove the IPv6 CIDR block'),
    });
  }

  return (
    <SpaceBetween size="l">
      {vpcBlocks?.length === 0 && (
        <Alert type="info" header="The VPC has no IPv6 CIDR block">
          Add one to the VPC first:{' '}
          <RouterLink href={vpcPaths.editVpcCidrs(vpcId)}>Edit CIDRs</RouterLink>
        </Alert>
      )}
      <BlocksTable
        title="IPv6 CIDRs"
        blocks={blocks}
        columns={[
          { id: 'cidr', header: 'CIDR', cell: (block) => block.cidrBlock, isRowHeader: true },
          { id: 'association', header: 'Association ID', cell: (block) => block.associationId },
        ]}
        getKey={(block) => block.associationId}
        emptyTitle="No IPv6 CIDRs"
        emptyDescription="This subnet has no IPv6 CIDR block."
        removal={{
          getLabel: (block) => `Remove ${block.cidrBlock}`,
          onRemove: removeBlock,
          removingKey: remove.isPending ? remove.variables : undefined,
        }}
        actions={
          <Button
            disabled={!canAdd || isAdding}
            disabledReason={blocks.length > 0 ? HAS_BLOCK_REASON : undefined}
            onClick={() => setIsAdding(true)}
          >
            Add IPv6 CIDR
          </Button>
        }
      >
        {isAdding && canAdd && (
          <AddIpv6Form
            subnetId={subnet.subnetId}
            vpcBlocks={vpcBlocks}
            usedBlocks={(siblings.data ?? []).flatMap((sibling) => sibling.ipv6CidrBlock ?? [])}
            onClose={() => setIsAdding(false)}
          />
        )}
      </BlocksTable>
      <Box float="right">
        <Button variant="primary" onClick={() => navigate(vpcPaths.subnet(subnet.subnetId))}>
          Close
        </Button>
      </Box>
    </SpaceBetween>
  );
}

export function EditSubnetIpv6CidrsPage() {
  const { subnetId = '' } = useParams();
  const subnet = useVpcSubnet(subnetId);
  return (
    <ResourceDetailLayout
      id={subnetId}
      heading={`Edit IPv6 CIDRs (${subnetId})`}
      resourceType="subnet"
      query={subnet}
      listHref={vpcPaths.subnets}
      listTitle="Subnets"
    >
      {(loaded) => <Ipv6CidrEditor subnet={loaded} />}
    </ResourceDetailLayout>
  );
}
