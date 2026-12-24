import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Link from '@cloudscape-design/components/link';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { lookupStatusProps } from '../components/network-select-status';
import { SecurityGroupMultiselect } from '../components/SecurityGroupMultiselect';
import { CreateKeyPairModal, useKeyPairOptions } from '../launch/KeyPairModals';
import { UserDataField } from '../launch/UserDataField';
import type { SpotFleetDraft, SpotFleetErrors } from './spot-fleet-draft';

interface ManualLaunchFieldsProps {
  draft: SpotFleetDraft;
  errors: SpotFleetErrors;
  onChange: (changes: Partial<SpotFleetDraft>) => void;
  onSearchImage: () => void;
}

/** "Manually configure launch parameters", with what a fleet of the emulator really uses. */
export function ManualLaunchFields({
  draft,
  errors,
  onChange,
  onSearchImage,
}: ManualLaunchFieldsProps) {
  const [isCreatingKey, setIsCreatingKey] = useState(false);
  const { keyPairs, options: keyOptions } = useKeyPairOptions();

  return (
    <SpaceBetween size="l">
      <FormField
        label="AMI"
        description="An AMI is a template that contains the software configuration (operating system, application server, and applications) required to launch your instance."
        errorText={errors.image}
      >
        <SpaceBetween direction="horizontal" size="s" alignItems="center">
          <Box>{draft.image ? `${draft.image.name} (${draft.image.imageId})` : '-'}</Box>
          <Button formAction="none" onClick={onSearchImage}>
            Search for AMI
          </Button>
        </SpaceBetween>
      </FormField>
      <FormField
        label={
          <>
            Key pair name - <i>optional</i>
          </>
        }
        controlId="fleet-key-name"
        secondaryControl={
          <SpaceBetween direction="horizontal" size="xs" alignItems="center">
            <Button
              iconName="refresh"
              ariaLabel="Refresh Key pair name"
              formAction="none"
              onClick={() => void keyPairs.refetch()}
            />
            <Link onFollow={() => setIsCreatingKey(true)}>Create new key pair</Link>
          </SpaceBetween>
        }
      >
        <Select
          controlId="fleet-key-name"
          filteringType="auto"
          placeholder="No key pair"
          empty="No key pairs found"
          options={[{ value: '', label: 'No key pair' }, ...keyOptions]}
          selectedOption={
            draft.keyName
              ? { value: draft.keyName, label: draft.keyName }
              : { label: 'No key pair' }
          }
          onChange={({ detail }) => onChange({ keyName: detail.selectedOption.value || null })}
          {...lookupStatusProps(keyPairs, 'Loading key pairs')}
        />
      </FormField>
      <FormField
        label="Security groups"
        description="A security group is a set of firewall rules that control the traffic for your instance."
        controlId="fleet-security-groups"
        errorText={errors.securityGroups}
      >
        <SecurityGroupMultiselect
          controlId="fleet-security-groups"
          vpcId={draft.vpcId ?? undefined}
          includeAssociated
          selectedGroupIds={draft.securityGroupIds}
          invalid={Boolean(errors.securityGroups)}
          onChange={(securityGroupIds) => onChange({ securityGroupIds })}
        />
      </FormField>
      <FormField label="EBS-optimized">
        <Checkbox
          checked={draft.ebsOptimized}
          onChange={({ detail }) => onChange({ ebsOptimized: detail.checked })}
        >
          Launch EBS-optimized instances
        </Checkbox>
      </FormField>
      <FormField label="Monitoring">
        <Checkbox
          checked={draft.detailedMonitoring}
          onChange={({ detail }) => onChange({ detailedMonitoring: detail.checked })}
        >
          Enable CloudWatch detailed monitoring
        </Checkbox>
      </FormField>
      <UserDataField value={draft} errorText={errors.userData} onChange={onChange} />
      {isCreatingKey && (
        <CreateKeyPairModal
          onDismiss={() => setIsCreatingKey(false)}
          onCreated={(keyName) => {
            onChange({ keyName });
            setIsCreatingKey(false);
          }}
        />
      )}
    </SpaceBetween>
  );
}
