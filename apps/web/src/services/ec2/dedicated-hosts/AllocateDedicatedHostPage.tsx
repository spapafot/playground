import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useCallback, useMemo, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { TagsEditor } from '../../../components/TagsEditor';
import { useNotifications } from '../../../shell/notifications';
import { type TagDraft } from '../../../utils/tags';
import { AvailabilityZoneSelect } from '../components/AvailabilityZoneSelect';
import { InstanceTypeSelect } from '../components/InstanceTypeSelect';
import { lookupStatusProps } from '../components/network-select-status';
import type { InstanceTypeSummary } from '../shared/ec2-shared-types';
import { validateEc2Tags } from '../shared/ec2-tags';
import { useInstanceTypes } from '../shared/instance-types-queries';
import { NO_BILLING_TEXT } from '../shared/no-billing';
import { wholeNumberError } from '../shared/whole-number';
import {
  hostFamilies,
  hostTypesOfFamily,
  MAX_ALLOCATED_HOSTS,
  supportsHosts,
  supportsMultipleTypes,
  zonesOf,
} from './dedicated-host-rules';
import { dedicatedHostsApi } from './dedicated-hosts-api';
import { dedicatedHostPaths } from './dedicated-hosts-paths';
import { useDedicatedHostChange } from './dedicated-hosts-queries';
import { HostOptionFields } from './HostOptionFields';

const NAME_TAG = 'Name';

function successMessage(hostIds: readonly string[]): string {
  const [hostId] = hostIds;
  return hostIds.length === 1 && hostId
    ? `Successfully allocated Dedicated Host ${hostId}`
    : `Successfully allocated ${hostIds.length} Dedicated Hosts`;
}

export function AllocateDedicatedHostPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const allocate = useDedicatedHostChange(dedicatedHostsApi.allocate);
  const instanceTypes = useInstanceTypes();
  const [name, setName] = useState('');
  const [family, setFamily] = useState<string | null>(null);
  const [wantsFamily, setWantsFamily] = useState(false);
  const [instanceType, setInstanceType] = useState<string | null>(null);
  const [zone, setZone] = useState<string | null>(null);
  const [options, setOptions] = useState({
    autoPlacement: false,
    hostRecovery: false,
    hostMaintenance: true,
  });
  const [wantsSevSnp, setWantsSevSnp] = useState(false);
  const [quantity, setQuantity] = useState('1');
  const [tags, setTags] = useState<TagDraft[]>([]);
  const [hasSubmitted, setHasSubmitted] = useState(false);

  const allTypes = instanceTypes.data?.instanceTypes;
  const familyOptions = useMemo(
    () => hostFamilies(allTypes ?? []).map((value) => ({ value, label: value })),
    [allTypes],
  );
  const familyTypes = useMemo(() => hostTypesOfFamily(allTypes ?? [], family), [allTypes, family]);
  const allowsFamily = supportsMultipleTypes(familyTypes);
  const takesFamily = allowsFamily && wantsFamily;
  /** The types that the host will take, which decide its zones and its CPU options. */
  const hostTypes = takesFamily
    ? familyTypes
    : familyTypes.filter((type) => type.instanceType === instanceType);
  const zones = zonesOf(hostTypes);
  const selectedZone = zone && zones.includes(zone) ? zone : null;
  const allowsSevSnp = hostTypes.some((type) => type.launchSupport.amdSevSnp);
  const isOffered = useCallback(
    (type: InstanceTypeSummary) => type.family === family && supportsHosts(type),
    [family],
  );

  const errors = {
    family: family ? null : 'Select an instance family.',
    instanceType: takesFamily || instanceType ? null : 'Select an instance type.',
    zone: selectedZone ? null : 'Select an Availability Zone.',
    quantity: wholeNumberError(quantity, 1, MAX_ALLOCATED_HOSTS),
  };
  const tagErrors = validateEc2Tags(tags).map((error, index) => {
    const isNameTwice = name.trim() !== '' && tags[index]?.key.trim() === NAME_TAG;
    return error ?? (isNameTwice ? 'The Name tag is already set above.' : null);
  });
  const shown = (error: string | null) => (hasSubmitted ? error : undefined);

  function chooseFamily(value: string | null): void {
    setFamily(value);
    setInstanceType(null);
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (!family || !selectedZone) return;
    if (Object.values(errors).some(Boolean) || tagErrors.some(Boolean)) return;
    const typeInput = takesFamily || !instanceType ? { instanceFamily: family } : { instanceType };
    allocate.mutate(
      {
        ...typeInput,
        ...options,
        availabilityZone: selectedZone,
        quantity: Number(quantity),
        amdSevSnp: allowsSevSnp && wantsSevSnp,
        tags: [
          ...(name.trim() ? [{ key: NAME_TAG, value: name.trim() }] : []),
          ...tags.map((tag) => ({ key: tag.key.trim(), value: tag.value })),
        ],
      },
      {
        onSuccess: (hostIds) => {
          notify({ type: 'success', content: successMessage(hostIds) });
          navigate(dedicatedHostPaths.list);
        },
      },
    );
  }

  return (
    <form onSubmit={submit}>
      <Form
        errorText={allocate.error?.message}
        header={
          <Header
            variant="h1"
            info={<InfoLink topic="Allocate Dedicated Host" />}
            description="Dedicated Hosts allow you to provision EC2 instances on physical servers fully dedicated for your use."
          >
            Allocate Dedicated Host
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Allocate"
            isSubmitting={allocate.isPending}
            onCancel={() => navigate(dedicatedHostPaths.list)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Dedicated Host settings</Header>}>
            <SpaceBetween size="l">
              <FormField label="Name tag">
                <Input
                  value={name}
                  placeholder="Name your Dedicated Host"
                  onChange={({ detail }) => setName(detail.value)}
                />
              </FormField>
              <FormField
                label="Instance family"
                description="Specifies the instance family to be supported by the Dedicated Host."
                controlId="host-family"
                errorText={shown(errors.family)}
              >
                <Select
                  controlId="host-family"
                  filteringType="auto"
                  virtualScroll
                  placeholder="Choose instance family"
                  empty="No instance families found"
                  options={familyOptions}
                  selectedOption={familyOptions.find((option) => option.value === family) ?? null}
                  onChange={({ detail }) => chooseFamily(detail.selectedOption.value ?? null)}
                  {...lookupStatusProps(instanceTypes, 'Loading instance families')}
                />
              </FormField>
              <FormField
                label="Support multiple instance types"
                description="Launch different instance types from the same instance family on the Dedicated Host."
                constraintText={
                  family && !allowsFamily
                    ? 'Not supported for the selected instance family.'
                    : undefined
                }
              >
                <Checkbox
                  checked={takesFamily}
                  disabled={!allowsFamily}
                  onChange={({ detail }) => setWantsFamily(detail.checked)}
                >
                  Enable
                </Checkbox>
              </FormField>
              {!takesFamily && (
                <FormField
                  label="Instance type"
                  description="The instance type that can be launched onto the Dedicated Host(s)."
                  controlId="host-instance-type"
                  errorText={shown(errors.instanceType)}
                >
                  <InstanceTypeSelect
                    controlId="host-instance-type"
                    selectedType={instanceType}
                    disabled={!family}
                    isOffered={isOffered}
                    onChange={setInstanceType}
                  />
                </FormField>
              )}
              <FormField
                label="Availability Zone"
                description="The Availability Zone in which the Dedicated Host is located."
                controlId="host-zone"
                errorText={shown(errors.zone)}
              >
                <AvailabilityZoneSelect
                  controlId="host-zone"
                  selectedZone={selectedZone}
                  zoneNames={zones}
                  disabled={hostTypes.length === 0}
                  onChange={setZone}
                />
              </FormField>
              <HostOptionFields value={options} onChange={setOptions} />
              <FormField
                label="AMD SEV-SNP"
                description="Enable AMD SEV-SNP confidential computing. The host will be rebooted during allocation to apply the latest security firmware."
                constraintText={
                  hostTypes.length > 0 && !allowsSevSnp
                    ? 'Not supported for the selected instance type.'
                    : undefined
                }
              >
                <Checkbox
                  checked={allowsSevSnp && wantsSevSnp}
                  disabled={!allowsSevSnp}
                  onChange={({ detail }) => setWantsSevSnp(detail.checked)}
                >
                  Enable
                </Checkbox>
              </FormField>
              <FormField
                label="Quantity"
                description="The number of Dedicated Hosts you'd like to purchase for this configuration."
                constraintText={`Note: You will be billed per allocated Dedicated host, not per instance. ${NO_BILLING_TEXT}`}
                errorText={shown(errors.quantity)}
              >
                <Input
                  type="number"
                  inputMode="numeric"
                  value={quantity}
                  onChange={({ detail }) => setQuantity(detail.value)}
                />
              </FormField>
            </SpaceBetween>
          </Container>
          <Container
            header={
              <Header variant="h2">
                Tags - <i>optional</i>
              </Header>
            }
          >
            <TagsEditor tags={tags} keyErrors={hasSubmitted ? tagErrors : {}} onChange={setTags} />
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}
