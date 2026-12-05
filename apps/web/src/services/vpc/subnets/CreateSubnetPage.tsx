import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useCallback, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { InfoLink } from '../../../components/InfoLink';
import { TagsEditor } from '../../../components/TagsEditor';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { lookupStatusProps } from '../../ec2/components/network-select-status';
import { NO_PREFERENCE_LABEL } from '../../ec2/components/SubnetSelect';
import { VpcSelect } from '../../ec2/components/VpcSelect';
import { MISSING_VALUE } from '../../ec2/ec2-format';
import { useAvailabilityZones, useVpcs } from '../../ec2/shared/network-queries';
import { CidrBlockField } from '../components/CidrBlockField';
import { formatAvailabilityZone } from '../vpc-format';
import { VPC_SEARCH_PARAMS, vpcPaths } from '../vpc-paths';
import {
  cidrPlaceholder,
  hasDraftErrors,
  newSubnetDraft,
  toNewSubnetInput,
  validateSubnetDrafts,
  type SubnetDraft,
  type SubnetDraftErrors,
} from './subnet-drafts';
import { subnetsFilteredPath } from './subnet-format';
import { useCreateSubnets } from './subnets-queries';
import type { CreateSubnetsResult } from './subnet-types';

const VPC_SELECT_ID = 'create-subnet-vpc';
const NO_PREFERENCE_VALUE = '';

interface SubnetSectionProps {
  index: number;
  count: number;
  draft: SubnetDraft;
  errors: SubnetDraftErrors | undefined;
  vpcCidr: string | null;
  zoneOptions: SelectProps.Option[];
  zoneStatus: ReturnType<typeof lookupStatusProps>;
  onChange: (changes: Partial<SubnetDraft>) => void;
  onRemove: () => void;
}

/** One "Subnet <i> of <n>" section. Buttons are not in a <form>, so none can submit. */
function SubnetSection({
  index,
  count,
  draft,
  errors,
  vpcCidr,
  zoneOptions,
  zoneStatus,
  onChange,
  onRemove,
}: SubnetSectionProps) {
  const position = index + 1;
  const vpcCidrOptions: SelectProps.Option[] = vpcCidr ? [{ value: vpcCidr, label: vpcCidr }] : [];
  const selectedZone = draft.availabilityZone ?? NO_PREFERENCE_VALUE;

  return (
    <SpaceBetween size="l">
      <Box variant="h4">{`Subnet ${position} of ${count}`}</Box>
      <FormField
        label="Subnet name"
        description="Create a tag with a key of 'Name' and a value that you specify."
        constraintText="The name can be up to 256 characters long."
        errorText={errors?.name}
      >
        <Input
          ariaLabel={`Subnet ${position} name`}
          value={draft.name}
          placeholder="my-subnet-01"
          onChange={({ detail }) => onChange({ name: detail.value })}
        />
      </FormField>
      <FormField
        label="Availability Zone"
        info={<InfoLink topic="Availability Zone" />}
        description="Choose the zone in which your subnet will reside, or let Amazon choose one for you."
      >
        <Select
          ariaLabel={`Subnet ${position} Availability Zone`}
          options={zoneOptions}
          selectedOption={zoneOptions.find((option) => option.value === selectedZone) ?? null}
          onChange={({ detail }) =>
            onChange({ availabilityZone: detail.selectedOption.value || null })
          }
          {...zoneStatus}
        />
      </FormField>
      <FormField
        label="IPv4 VPC CIDR block"
        info={<InfoLink topic="IPv4 VPC CIDR block" />}
        description="Choose the VPC's IPv4 CIDR block for the subnet. The subnet's IPv4 CIDR must lie within this block."
      >
        <Select
          ariaLabel={`Subnet ${position} IPv4 VPC CIDR block`}
          placeholder="Select a VPC first"
          disabled={!vpcCidr}
          options={vpcCidrOptions}
          selectedOption={vpcCidrOptions[0] ?? null}
          onChange={() => undefined}
        />
      </FormField>
      <CidrBlockField
        label="IPv4 subnet CIDR block"
        ariaLabel={`Subnet ${position} IPv4 subnet CIDR block`}
        value={draft.cidrBlock}
        placeholder={cidrPlaceholder(vpcCidr)}
        within={vpcCidr ?? undefined}
        errorText={errors?.cidrBlock}
        onChange={(cidrBlock) => onChange({ cidrBlock })}
      />
      <ExpandableSection headerText="Tags - optional" defaultExpanded>
        <TagsEditor
          tags={draft.tags}
          onChange={(tags) => onChange({ tags })}
          keyErrors={errors?.tags}
        />
      </ExpandableSection>
      {count > 1 && (
        <Box>
          <Button ariaLabel={`Remove subnet ${position}`} onClick={onRemove}>
            Remove
          </Button>
        </Box>
      )}
    </SpaceBetween>
  );
}

function useZoneOptions() {
  const zones = useAvailabilityZones();
  const options: SelectProps.Option[] = [
    { value: NO_PREFERENCE_VALUE, label: NO_PREFERENCE_LABEL },
    ...(zones.data ?? []).map((zone) => ({
      value: zone.zoneName,
      label: formatAvailabilityZone(zone.zoneName, zone.zoneId),
    })),
  ];
  return { options, status: lookupStatusProps(zones, 'Loading Availability Zones') };
}

function createdMessage(result: CreateSubnetsResult): string {
  const ids = result.subnets.map((subnet) => subnet.subnetId);
  return `You have successfully created ${ids.length} subnet(s): ${ids.join(', ')}`;
}

/**
 * Create subnet. The page is not a <form>: the CIDR field's stepper buttons would otherwise
 * submit it, and Enter in a field would press the first of them. The subnets are created in
 * order; when one fails, the ones before it stay created and leave the form, and the failed one
 * and those after it stay for another try.
 */
export function CreateSubnetPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createSubnets = useCreateSubnets();
  const vpcs = useVpcs();
  const zones = useZoneOptions();
  const presetVpcId = searchParams.get(VPC_SEARCH_PARAMS.vpcId);
  const [vpcId, setVpcId] = useState<string | null>(presetVpcId);
  const [drafts, setDrafts] = useState<SubnetDraft[]>(() => [newSubnetDraft()]);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const vpcCidr = vpcs.data?.find((vpc) => vpc.vpcId === vpcId)?.cidrBlock ?? null;
  const errors = validateSubnetDrafts(drafts, vpcCidr);
  const vpcError = hasSubmitted && !vpcId ? 'Select a VPC.' : undefined;
  const onVpcChange = useCallback((nextVpcId: string) => setVpcId(nextVpcId), []);

  function updateDraft(key: number, changes: Partial<SubnetDraft>): void {
    setDrafts((current) =>
      current.map((draft) => (draft.key === key ? { ...draft, ...changes } : draft)),
    );
  }

  function submit(): void {
    setHasSubmitted(true);
    if (!vpcId || hasDraftErrors(errors) || createSubnets.isPending) return;
    createSubnets.mutate(
      { vpcId, subnets: drafts.map(toNewSubnetInput) },
      {
        onSuccess: (result) => {
          const { failure } = result;
          if (!failure) {
            notify({ type: 'success', content: createdMessage(result) });
            navigate(subnetsFilteredPath(result.subnets.map((subnet) => subnet.subnetId)));
            return;
          }
          notify({ type: 'success', content: createdMessage(result) });
          notify({
            type: 'error',
            header: `Failed to create subnet ${failure.cidrBlock}`,
            // The emulator's messages end without a period
            content: `${failure.message.replace(/\.?\s*$/, '.')} The subnets after it were not created.`,
          });
          setDrafts((current) => current.slice(failure.index));
        },
        onError: (error) => reportError(error, 'Failed to create subnet'),
      },
    );
  }

  return (
    <Form
      header={
        <Header variant="h1" info={<InfoLink topic="Create subnet" />}>
          Create subnet
        </Header>
      }
      actions={
        <SpaceBetween direction="horizontal" size="xs">
          <Button variant="link" onClick={() => navigate(vpcPaths.subnets)}>
            Cancel
          </Button>
          <Button variant="primary" loading={createSubnets.isPending} onClick={submit}>
            Create subnet
          </Button>
        </SpaceBetween>
      }
    >
      <SpaceBetween size="l">
        <Container header={<Header variant="h2">VPC</Header>}>
          <SpaceBetween size="l">
            <FormField
              label="VPC ID"
              description="Create subnets in this VPC."
              controlId={VPC_SELECT_ID}
              errorText={vpcError}
            >
              <VpcSelect
                controlId={VPC_SELECT_ID}
                selectedVpcId={vpcId}
                selectDefault={!presetVpcId}
                invalid={vpcError !== undefined}
                onChange={onVpcChange}
              />
            </FormField>
            {vpcId && (
              <FormField label="Associated VPC CIDRs">
                <KeyValuePairs items={[{ label: 'IPv4 CIDRs', value: vpcCidr ?? MISSING_VALUE }]} />
              </FormField>
            )}
          </SpaceBetween>
        </Container>
        <Container
          header={
            <Header
              variant="h2"
              description="Specify the CIDR blocks and Availability Zone for the subnet."
            >
              Subnet settings
            </Header>
          }
        >
          <SpaceBetween size="xl">
            {drafts.map((draft, index) => (
              <SubnetSection
                key={draft.key}
                index={index}
                count={drafts.length}
                draft={draft}
                errors={hasSubmitted ? errors[index] : undefined}
                vpcCidr={vpcCidr}
                zoneOptions={zones.options}
                zoneStatus={zones.status}
                onChange={(changes) => updateDraft(draft.key, changes)}
                onRemove={() =>
                  setDrafts((current) => current.filter((item) => item.key !== draft.key))
                }
              />
            ))}
          </SpaceBetween>
        </Container>
        <Button onClick={() => setDrafts((current) => [...current, newSubnetDraft()])}>
          Add new subnet
        </Button>
      </SpaceBetween>
    </Form>
  );
}
