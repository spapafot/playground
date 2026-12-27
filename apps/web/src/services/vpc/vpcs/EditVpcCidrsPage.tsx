import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { AddBlockForm, BlocksTable } from '../components/BlocksTable';
import { CIDR_SIZE_ERROR, cidrsOverlap, parseIpv4Cidr, validateCidr } from '../components/cidr';
import { CidrBlockField } from '../components/CidrBlockField';
import { ResourceDetailLayout } from '../components/ResourceDetailLayout';
import { useFormFlash } from '../../../shell/use-form-flash';
import { vpcPaths } from '../vpc-paths';
import {
  IPV4_CIDR_COLUMNS,
  IPV4_CIDRS_EMPTY,
  IPV6_CIDR_COLUMNS,
  IPV6_CIDRS_EMPTY,
} from './vpc-cidr-columns';
import { useAddVpcCidrBlock, useRemoveVpcCidrBlock, useVpc } from './vpcs-queries';
import type { VpcDetail, VpcIpv4CidrBlock } from './vpcs-types';

const PRIMARY_REASON = 'The primary CIDR block of a VPC cannot be removed.';

/** Why the block cannot be added to the VPC, or undefined when it can. */
function secondaryCidrError(text: string, blocks: readonly VpcIpv4CidrBlock[]): string | undefined {
  const formatError = validateCidr(text);
  if (formatError) return formatError;
  const cidr = parseIpv4Cidr(text);
  const overlapping = blocks.find((block) => {
    const other = parseIpv4Cidr(block.cidrBlock);
    return cidr !== null && other !== null && cidrsOverlap(cidr, other);
  });
  return overlapping
    ? `The CIDR block overlaps ${overlapping.cidrBlock}, which the VPC already has.`
    : undefined;
}

/** Every "Save" and "Remove" takes effect at once, so the page ends with "Close". */
function CidrEditor({ vpc }: { vpc: VpcDetail }) {
  const navigate = useNavigate();
  const flash = useFormFlash('vpc-edit-cidrs');
  const add = useAddVpcCidrBlock(vpc.vpcId);
  const remove = useRemoveVpcCidrBlock(vpc.vpcId);
  const [isAdding, setIsAdding] = useState(false);
  const [cidrBlock, setCidrBlock] = useState('');
  const [showErrors, setShowErrors] = useState(false);
  const error = secondaryCidrError(cidrBlock, vpc.ipv4CidrBlocks);

  function closeForm(): void {
    setIsAdding(false);
    setCidrBlock('');
    setShowErrors(false);
  }

  function addIpv4(): void {
    setShowErrors(true);
    if (error || add.isPending) return;
    add.mutate(
      { ipVersion: 'ipv4', cidrBlock: cidrBlock.trim() },
      {
        onSuccess: (added) => {
          flash.reportSuccess(`IPv4 CIDR block ${added.cidrBlock} was added to ${vpc.vpcId}.`);
          closeForm();
        },
        onError: (failure) => flash.reportFailure(failure, 'Failed to add the IPv4 CIDR block'),
      },
    );
  }

  function addIpv6(): void {
    add.mutate(
      { ipVersion: 'ipv6' },
      {
        onSuccess: (added) =>
          flash.reportSuccess(`IPv6 CIDR block ${added.cidrBlock} was added to ${vpc.vpcId}.`),
        onError: (failure) => flash.reportFailure(failure, 'Failed to add an IPv6 CIDR block'),
      },
    );
  }

  function removeBlock(block: { associationId: string; cidrBlock: string }): void {
    remove.mutate(block.associationId, {
      onSuccess: () =>
        flash.reportSuccess(`CIDR block ${block.cidrBlock} was removed from ${vpc.vpcId}.`),
      onError: (failure) =>
        flash.reportFailure(failure, `Failed to remove the CIDR block ${block.cidrBlock}`),
    });
  }

  const removal = {
    getLabel: (block: { cidrBlock: string }) => `Remove ${block.cidrBlock}`,
    onRemove: removeBlock,
    removingKey: remove.isPending ? remove.variables : undefined,
  };
  return (
    <SpaceBetween size="l">
      <Alert type="info">
        In the emulator, a new block gets no local route in the route tables that exist already.
        Route tables created afterwards have one.
      </Alert>
      <BlocksTable
        title="IPv4 CIDRs"
        blocks={vpc.ipv4CidrBlocks}
        columns={IPV4_CIDR_COLUMNS}
        getKey={(block) => block.associationId}
        {...IPV4_CIDRS_EMPTY}
        removal={{
          ...removal,
          getDisabledReason: (block) => (block.isPrimary ? PRIMARY_REASON : undefined),
        }}
        actions={
          <Button disabled={isAdding} onClick={() => setIsAdding(true)}>
            Add new IPv4 CIDR
          </Button>
        }
      >
        {isAdding && (
          <AddBlockForm
            label="Add new IPv4 CIDR"
            isSubmitting={add.isPending && add.variables?.ipVersion === 'ipv4'}
            onSubmit={addIpv4}
            onCancel={closeForm}
          >
            <CidrBlockField
              label="IPv4 CIDR block"
              ariaLabel="IPv4 CIDR block"
              constraintText={CIDR_SIZE_ERROR}
              placeholder="10.1.0.0/16"
              value={cidrBlock}
              errorText={showErrors ? error : undefined}
              onChange={setCidrBlock}
            />
          </AddBlockForm>
        )}
      </BlocksTable>
      <BlocksTable
        title="IPv6 CIDRs"
        description="Amazon provides the block, a /56."
        blocks={vpc.ipv6CidrBlocks}
        columns={IPV6_CIDR_COLUMNS}
        getKey={(block) => block.associationId}
        {...IPV6_CIDRS_EMPTY}
        removal={removal}
        actions={
          <Button
            loading={add.isPending && add.variables?.ipVersion === 'ipv6'}
            disabled={add.isPending}
            onClick={addIpv6}
          >
            Add new IPv6 CIDR
          </Button>
        }
      />
      <Box float="right">
        <Button variant="primary" onClick={() => navigate(vpcPaths.vpc(vpc.vpcId, 'cidrs'))}>
          Close
        </Button>
      </Box>
    </SpaceBetween>
  );
}

export function EditVpcCidrsPage() {
  const { vpcId = '' } = useParams();
  const vpc = useVpc(vpcId);
  return (
    <ResourceDetailLayout
      id={vpcId}
      heading={`Edit CIDRs (${vpcId})`}
      resourceType="VPC"
      query={vpc}
      listHref={vpcPaths.vpcs}
      listTitle="Your VPCs"
    >
      {(loaded) => <CidrEditor vpc={loaded} />}
    </ResourceDetailLayout>
  );
}
