import Box from '@cloudscape-design/components/box';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Multiselect from '@cloudscape-design/components/multiselect';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { dialogFailure } from '../../../../components/dialog-failure';
import { FormModal } from '../../../../components/FormModal';
import { useNotifications } from '../../../../shell/notifications';
import { lookupStatusProps } from '../../../ec2/components/network-select-status';
import { SecurityGroupMultiselect } from '../../../ec2/components/SecurityGroupMultiselect';
import { VpcSelect } from '../../../ec2/components/VpcSelect';
import { useSubnets } from '../../../ec2/shared/network-queries';
import { useCreateSource } from '../../health-checks-queries';

const MIN_SUBNETS = 2;
const NAME_PATTERN = /^[A-Za-z0-9_-]{0,256}$/;

interface SourceValues {
  name: string;
  vpcId: string | null;
  subnetIds: string[];
  securityGroupIds: string[];
}

type SourceErrors = Partial<Record<keyof SourceValues, string>>;

function validate({ name, vpcId, subnetIds, securityGroupIds }: SourceValues): SourceErrors {
  return {
    ...(!NAME_PATTERN.test(name) && {
      name: 'Enter up to 256 letters, numbers, hyphens and underscores.',
    }),
    ...(!vpcId && { vpcId: 'Choose a VPC.' }),
    ...(subnetIds.length < MIN_SUBNETS && { subnetIds: `Choose at least ${MIN_SUBNETS} subnets.` }),
    ...(securityGroupIds.length === 0 && { securityGroupIds: 'Choose a security group.' }),
  };
}

/** Built without a capture. */
export function CreateSourceModal({ onDismiss }: { onDismiss: () => void }) {
  const { notify } = useNotifications();
  const createSource = useCreateSource();
  const [values, setValues] = useState<SourceValues>({
    name: '',
    vpcId: null,
    subnetIds: [],
    securityGroupIds: [],
  });
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const subnets = useSubnets();
  const options = (subnets.data ?? [])
    .filter(({ vpcId }) => vpcId === values.vpcId)
    .map(({ subnetId, name, availabilityZone, cidrBlock }) => ({
      value: subnetId,
      label: subnetId,
      labelTag: name ?? undefined,
      description: [availabilityZone, cidrBlock].filter(Boolean).join(', '),
    }));
  const currentErrors = validate(values);
  const errors = hasSubmitted ? currentErrors : {};
  const change = (changes: Partial<SourceValues>) =>
    setValues((current) => ({ ...current, ...changes }));

  function save(): void {
    setHasSubmitted(true);
    const { name, vpcId, subnetIds, securityGroupIds } = values;
    if (Object.keys(currentErrors).length > 0 || !vpcId) return;
    createSource.mutate(
      {
        name: name || null,
        vpcId,
        subnets: subnetIds.map((subnetId) => ({
          subnetId,
          availabilityZoneId:
            subnets.data?.find((subnet) => subnet.subnetId === subnetId)?.availabilityZoneId ?? '',
          securityGroupIds,
        })),
      },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: 'The health check source is being created. It takes up to a minute.',
          });
          onDismiss();
        },
      },
    );
  }

  return (
    <FormModal
      size="medium"
      header="Create health check source"
      saveLabel="Create health check source"
      saving={createSource.isPending}
      error={dialogFailure(createSource.error, 'Failed to create health check source')}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        <Box>
          Route 53 asks private endpoints from the subnets of a source. Choose subnets that can
          reach them.
        </Box>
        <FormField
          label={
            <>
              Name - <i>optional</i>
            </>
          }
          errorText={errors.name}
          stretch
        >
          <Input value={values.name} onChange={({ detail }) => change({ name: detail.value })} />
        </FormField>
        <FormField label="VPC" errorText={errors.vpcId} stretch>
          <VpcSelect
            selectedVpcId={values.vpcId}
            onChange={(vpcId) => change({ vpcId, subnetIds: [], securityGroupIds: [] })}
          />
        </FormField>
        <FormField
          label="Subnets"
          constraintText="At least two."
          errorText={errors.subnetIds}
          stretch
        >
          <Multiselect
            placeholder="Choose subnets"
            disabled={values.vpcId === null}
            options={options}
            selectedOptions={options.filter(({ value }) => values.subnetIds.includes(value))}
            onChange={({ detail }) =>
              change({ subnetIds: detail.selectedOptions.map(({ value }) => value ?? '') })
            }
            empty="The VPC has no subnets"
            deselectAriaLabel={({ label }) => `Remove ${label ?? ''}`}
            {...lookupStatusProps(subnets, 'Loading subnets')}
          />
        </FormField>
        <FormField label="Security groups" errorText={errors.securityGroupIds} stretch>
          <SecurityGroupMultiselect
            vpcId={values.vpcId ?? undefined}
            disabled={values.vpcId === null}
            selectedGroupIds={values.securityGroupIds}
            onChange={(securityGroupIds) => change({ securityGroupIds })}
          />
        </FormField>
      </SpaceBetween>
    </FormModal>
  );
}
