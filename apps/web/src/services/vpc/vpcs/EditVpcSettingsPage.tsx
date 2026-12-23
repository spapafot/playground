import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { isMissingResource } from '../components/missing-resource';
import { NO_DHCP_OPTION_SET } from '../components/network-links';
import { DhcpOptionSetField } from '../dhcp-option-sets/DhcpOptionSetField';
import { vpcPaths } from '../vpc-paths';
import { useUpdateVpcSettings, useVpc } from './vpcs-queries';
import type { VpcDetail, VpcSettingsInput } from './vpcs-types';

interface VpcSettings {
  dnsResolution: boolean;
  dnsHostnames: boolean;
  networkAddressUsageMetrics: boolean;
  /** A DHCP option set's ID, or "default" for none. */
  dhcpOptionsId: string;
}

function currentSettings(vpc: VpcDetail): VpcSettings {
  return {
    dnsResolution: vpc.dnsResolution ?? false,
    dnsHostnames: vpc.dnsHostnames ?? false,
    networkAddressUsageMetrics: vpc.networkAddressUsageMetrics ?? false,
    dhcpOptionsId: vpc.dhcpOptionsId ?? NO_DHCP_OPTION_SET,
  };
}

/** Only the settings that change; the API sends one call for each. */
export function changedSettings(current: VpcSettings, next: VpcSettings): VpcSettingsInput {
  const keys = [
    'dnsResolution',
    'dnsHostnames',
    'networkAddressUsageMetrics',
    'dhcpOptionsId',
  ] as const;
  return Object.fromEntries(
    keys.filter((key) => current[key] !== next[key]).map((key) => [key, next[key]]),
  );
}

interface SettingsFormProps {
  vpc: VpcDetail;
}

function SettingsForm({ vpc }: SettingsFormProps) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updateSettings = useUpdateVpcSettings();
  const [settings, setSettings] = useState<VpcSettings>(() => currentSettings(vpc));
  const detailsPath = vpcPaths.vpc(vpc.vpcId);

  function setResolution(dnsResolution: boolean): void {
    // DNS hostnames need DNS resolution, so turning resolution off turns hostnames off too
    setSettings((current) => ({
      ...current,
      dnsResolution,
      dnsHostnames: dnsResolution ? current.dnsHostnames : false,
    }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    const changes = changedSettings(currentSettings(vpc), settings);
    const done = () => {
      notify({
        type: 'success',
        content: `You have successfully modified the settings for ${vpc.vpcId}.`,
      });
      navigate(detailsPath);
    };
    if (Object.keys(changes).length === 0) {
      done();
      return;
    }
    updateSettings.mutate(
      { vpcId: vpc.vpcId, settings: changes },
      {
        onSuccess: done,
        onError: (error) => reportError(error, `Failed to modify the settings for ${vpc.vpcId}`),
      },
    );
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={<Header variant="h1">Edit VPC settings</Header>}
        actions={
          <FormActions
            submitLabel="Save"
            isSubmitting={updateSettings.isPending}
            onCancel={() => navigate(detailsPath)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">VPC details</Header>}>
            <KeyValuePairs columns={1} items={[{ label: 'VPC ID', value: vpc.vpcId }]} />
          </Container>
          <Container header={<Header variant="h2">DHCP settings</Header>}>
            <DhcpOptionSetField
              dhcpOptionsId={settings.dhcpOptionsId}
              onChange={(dhcpOptionsId) =>
                setSettings((current) => ({ ...current, dhcpOptionsId }))
              }
            />
          </Container>
          <Container header={<Header variant="h2">DNS settings</Header>}>
            <SpaceBetween size="s">
              <SpaceBetween direction="horizontal" size="xs">
                <Checkbox
                  checked={settings.dnsResolution}
                  onChange={({ detail }) => setResolution(detail.checked)}
                >
                  Enable DNS resolution
                </Checkbox>
                <InfoLink topic="Enable DNS resolution" />
              </SpaceBetween>
              <SpaceBetween direction="horizontal" size="xs">
                <Checkbox
                  checked={settings.dnsHostnames}
                  disabled={!settings.dnsResolution}
                  onChange={({ detail }) =>
                    setSettings((current) => ({ ...current, dnsHostnames: detail.checked }))
                  }
                >
                  Enable DNS hostnames
                </Checkbox>
                <InfoLink topic="Enable DNS hostnames" />
              </SpaceBetween>
            </SpaceBetween>
          </Container>
          <Container header={<Header variant="h2">Network Address Usage metrics settings</Header>}>
            <Checkbox
              checked={settings.networkAddressUsageMetrics}
              onChange={({ detail }) =>
                setSettings((current) => ({
                  ...current,
                  networkAddressUsageMetrics: detail.checked,
                }))
              }
            >
              Enable Network Address Usage metrics
            </Checkbox>
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}

export function EditVpcSettingsPage() {
  const { vpcId = '' } = useParams();
  const vpc = useVpc(vpcId);

  if (isMissingResource(vpc.error)) {
    return (
      <NotFoundState
        title="VPC not found"
        message={`The VPC ${vpcId} does not exist in this Region.`}
        backHref={vpcPaths.vpcs}
        backText="Back to Your VPCs"
      />
    );
  }
  if (vpc.error) {
    return (
      <ResourceErrorAlert
        error={vpc.error}
        resourceLabel="VPC"
        onRetry={() => void vpc.refetch()}
      />
    );
  }
  if (vpc.isPending) return <LoadingState text="Loading VPC" />;
  return <SettingsForm vpc={vpc.data} />;
}
