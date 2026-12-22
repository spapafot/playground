import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { formatValue } from '../../ec2/ec2-format';
import { isMissingResource } from '../components/missing-resource';
import { vpcPaths } from '../vpc-paths';
import { useUpdateSubnetSettings, useVpcSubnet } from './subnets-queries';
import type { HostnameType, SubnetSettingsInput, SubnetSummary } from './subnet-types';

interface SettingsDraft {
  mapPublicIpOnLaunch: boolean;
  hostnameType: HostnameType;
  enableResourceNameDnsARecord: boolean;
  assignIpv6AddressOnCreation: boolean;
  enableDns64: boolean;
  enableResourceNameDnsAAAARecord: boolean;
}

const SWITCHES = [
  'mapPublicIpOnLaunch',
  'enableResourceNameDnsARecord',
  'assignIpv6AddressOnCreation',
  'enableDns64',
  'enableResourceNameDnsAAAARecord',
] as const;

function draftOf(subnet: SubnetSummary): SettingsDraft {
  return {
    mapPublicIpOnLaunch: subnet.mapPublicIpOnLaunch,
    hostnameType: subnet.hostnameType === 'resource-name' ? 'resource-name' : 'ip-name',
    enableResourceNameDnsARecord: subnet.enableResourceNameDnsARecord,
    assignIpv6AddressOnCreation: subnet.assignIpv6AddressOnCreation,
    enableDns64: subnet.enableDns64,
    enableResourceNameDnsAAAARecord: subnet.enableResourceNameDnsAAAARecord,
  };
}

/** Only the settings that differ from the subnet's: each one is its own API call. */
export function changedSettings(subnet: SubnetSummary, draft: SettingsDraft): SubnetSettingsInput {
  const current = draftOf(subnet);
  const changes: SubnetSettingsInput = {};
  if (draft.hostnameType !== current.hostnameType) changes.hostnameType = draft.hostnameType;
  for (const setting of SWITCHES) {
    if (draft[setting] !== current[setting]) changes[setting] = draft[setting];
  }
  return changes;
}

/**
 * The IPv6 settings need an IPv6 block. The emulator keeps them on when the block is removed, so
 * they stay on the page until they are off.
 */
function hasIpv6Settings(subnet: SubnetSummary): boolean {
  return (
    subnet.ipv6CidrBlock !== null ||
    subnet.assignIpv6AddressOnCreation ||
    subnet.enableDns64 ||
    subnet.enableResourceNameDnsAAAARecord
  );
}

interface SettingsFormProps {
  subnet: SubnetSummary;
}

function SettingsForm({ subnet }: SettingsFormProps) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const save = useUpdateSubnetSettings(subnet.subnetId);
  const [draft, setDraft] = useState<SettingsDraft>(() => draftOf(subnet));
  const detailsPath = vpcPaths.subnet(subnet.subnetId);
  const showsIpv6 = hasIpv6Settings(subnet);

  function update(changes: Partial<SettingsDraft>): void {
    setDraft((current) => ({ ...current, ...changes }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    const changes = changedSettings(subnet, draft);
    if (Object.keys(changes).length === 0) {
      navigate(detailsPath);
      return;
    }
    save.mutate(changes, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `You have successfully modified the settings for ${subnet.subnetId}.`,
        });
        navigate(detailsPath);
      },
      onError: (error) => reportError(error, 'Failed to modify subnet settings'),
    });
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={<Header variant="h1">Edit subnet settings</Header>}
        actions={
          <FormActions
            submitLabel="Save"
            isSubmitting={save.isPending}
            onCancel={() => navigate(detailsPath)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Subnet</Header>}>
            <KeyValuePairs
              columns={2}
              items={[
                { label: 'Subnet ID', value: subnet.subnetId },
                { label: 'Name', value: formatValue(subnet.name) },
              ]}
            />
          </Container>
          <Container
            header={
              <Header variant="h2" info={<InfoLink topic="Auto-assign IP settings" />}>
                Auto-assign IP settings
              </Header>
            }
          >
            <SpaceBetween size="xs">
              {showsIpv6 && (
                <Checkbox
                  checked={draft.assignIpv6AddressOnCreation}
                  onChange={({ detail }) => update({ assignIpv6AddressOnCreation: detail.checked })}
                >
                  Enable auto-assign IPv6 address
                </Checkbox>
              )}
              <Checkbox
                checked={draft.mapPublicIpOnLaunch}
                onChange={({ detail }) => update({ mapPublicIpOnLaunch: detail.checked })}
              >
                Enable auto-assign public IPv4 address
              </Checkbox>
            </SpaceBetween>
          </Container>
          <Container
            header={
              <Header variant="h2" info={<InfoLink topic="Resource-based name (RBN) settings" />}>
                Resource-based name (RBN) settings
              </Header>
            }
          >
            <SpaceBetween size="l">
              <FormField label="Hostname type">
                <RadioGroup
                  ariaLabel="Hostname type"
                  value={draft.hostnameType}
                  items={[
                    { value: 'resource-name', label: 'Resource name' },
                    { value: 'ip-name', label: 'IP name' },
                  ]}
                  onChange={({ detail }) => update({ hostnameType: detail.value as HostnameType })}
                />
              </FormField>
              <Checkbox
                checked={draft.enableResourceNameDnsARecord}
                onChange={({ detail }) => update({ enableResourceNameDnsARecord: detail.checked })}
              >
                Enable resource name DNS A record on launch
              </Checkbox>
              {showsIpv6 && (
                <Checkbox
                  checked={draft.enableResourceNameDnsAAAARecord}
                  onChange={({ detail }) =>
                    update({ enableResourceNameDnsAAAARecord: detail.checked })
                  }
                >
                  Enable resource name DNS AAAA record on launch
                </Checkbox>
              )}
            </SpaceBetween>
          </Container>
          {showsIpv6 && (
            <Container
              header={
                <Header variant="h2" info={<InfoLink topic="DNS64 settings" />}>
                  DNS64 settings
                </Header>
              }
            >
              <Checkbox
                checked={draft.enableDns64}
                onChange={({ detail }) => update({ enableDns64: detail.checked })}
              >
                Enable DNS64
              </Checkbox>
            </Container>
          )}
        </SpaceBetween>
      </Form>
    </form>
  );
}

export function EditSubnetSettingsPage() {
  const { subnetId = '' } = useParams();
  const { data, error, isPending, refetch } = useVpcSubnet(subnetId);

  if (isMissingResource(error)) {
    return (
      <NotFoundState
        title="Subnet not found"
        message={`The subnet ${subnetId} does not exist in this Region.`}
        backHref={vpcPaths.subnets}
        backText="Back to Subnets"
      />
    );
  }
  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="subnet" onRetry={() => void refetch()} />
    );
  }
  if (isPending) return <LoadingState text="Loading subnet" />;
  return <SettingsForm subnet={data} />;
}
