import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs, { type TabsProps } from '@cloudscape-design/components/tabs';
import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { isNotFound } from '../../../../api/client';
import { CopyableValue } from '../../../../components/CopyableValue';
import { DoubleClickGuard } from '../../../../components/DoubleClickGuard';
import { LoadingState } from '../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../../config';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { formatDateTime } from '../../../../utils/format';
import { DeleteResourceTab } from '../../components/DeleteResourceTab';
import { InstanceSelect } from '../../components/InstanceSelect';
import { canTakeStaticIp } from '../../instances/instances-format';
import { DetachStaticIpModal } from '../../instances/instance/StaticIpModals';
import { useAttachStaticIp } from '../../instances/instances-queries';
import type { StaticIpSummary } from '../../instances/instances-types';
import { formatLocation } from '../../lightsail-format';
import { lightsailPaths, TAB_SEARCH_PARAM } from '../../lightsail-paths';
import { useRegion } from '../../lightsail-queries';
import { useReleaseStaticIp, useStaticIp } from '../networking-queries';
import { LightsailNotFound } from '../../components/LightsailNotFound';

const TAB_IDS = ['attach', 'delete'] as const;
type StaticIpTabId = (typeof TAB_IDS)[number];
const DEFAULT_TAB: StaticIpTabId = 'attach';

function readTab(searchParams: URLSearchParams): StaticIpTabId {
  const tab = searchParams.get(TAB_SEARCH_PARAM);
  return TAB_IDS.find((id) => id === tab) ?? DEFAULT_TAB;
}

function AttachTab({ staticIp }: { staticIp: StaticIpSummary }) {
  const [instanceName, setInstanceName] = useState<string | null>(null);
  const [isDetaching, setDetaching] = useState(false);
  const attach = useAttachStaticIp();
  const { notify } = useNotifications();
  const reportError = useReportError();

  function attachToInstance(): void {
    if (!instanceName) return;
    attach.mutate(
      { staticIpName: staticIp.name, instanceName },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Attached the static IP ${staticIp.name} to ${instanceName}.`,
          });
          setInstanceName(null);
        },
        onError: (error) => reportError(error, `Failed to attach ${staticIp.name}`),
      },
    );
  }

  if (staticIp.isAttached && staticIp.attachedTo) {
    return (
      <Container
        header={
          <Header
            variant="h2"
            description="The instance's public IPv4 address is this static IP. Detaching gives the instance a new public IP address; the static IP is kept."
            actions={<Button onClick={() => setDetaching(true)}>Detach</Button>}
          >
            Attached instance
          </Header>
        }
      >
        <KeyValuePairs
          columns={2}
          items={[
            {
              label: 'Attached to',
              value: (
                <RouterLink href={lightsailPaths.instance(staticIp.attachedTo)}>
                  {staticIp.attachedTo}
                </RouterLink>
              ),
            },
            { label: 'Static IP address', value: staticIp.ipAddress ?? EMPTY_VALUE },
          ]}
        />
        {isDetaching && (
          <DetachStaticIpModal
            instanceName={staticIp.attachedTo}
            staticIpName={staticIp.name}
            onDismiss={() => setDetaching(false)}
          />
        )}
      </Container>
    );
  }

  return (
    <Container
      header={
        <Header
          variant="h2"
          description="Attach this static IP to an instance. It replaces the instance's public IPv4 address."
        >
          Attach to an instance
        </Header>
      }
    >
      <SpaceBetween size="m">
        <Box variant="p">This static IP is not attached to an instance.</Box>
        <FormField label="Instance">
          <InstanceSelect
            value={instanceName}
            onChange={setInstanceName}
            filter={canTakeStaticIp}
          />
        </FormField>
        <Box>
          <DoubleClickGuard>
            <Button
              variant="primary"
              disabled={!instanceName}
              loading={attach.isPending}
              onClick={attachToInstance}
            >
              Attach
            </Button>
          </DoubleClickGuard>
        </Box>
      </SpaceBetween>
    </Container>
  );
}

function StaticIpSummaryContainer({ staticIp }: { staticIp: StaticIpSummary }) {
  const region = useRegion();
  const regionDisplayName = region.data?.displayName ?? staticIp.location.regionName;
  return (
    <Container>
      <KeyValuePairs
        columns={4}
        items={[
          {
            label: 'Static IP address',
            value: staticIp.ipAddress ? (
              <CopyableValue label="Static IP address" value={staticIp.ipAddress} />
            ) : (
              EMPTY_VALUE
            ),
          },
          {
            label: 'Attached to',
            value: staticIp.attachedTo ? (
              <RouterLink href={lightsailPaths.instance(staticIp.attachedTo)}>
                {staticIp.attachedTo}
              </RouterLink>
            ) : (
              EMPTY_VALUE
            ),
          },
          { label: 'Location', value: formatLocation(staticIp.location, regionDisplayName) },
          { label: 'Created', value: formatDateTime(staticIp.createdAt) },
        ]}
      />
    </Container>
  );
}

/**
 * The static IP page (built without a capture): the address and attached instance, then the
 * "Attached instance" and "Delete" tabs in ?tab=. Static IPs take no tags.
 */
export function StaticIpPage() {
  const { name = '' } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const release = useReleaseStaticIp();
  // Paused once the delete starts, so the invalidation does not refetch the deleted static IP
  const staticIp = useStaticIp(name, release.isIdle || release.isError);
  const { notify } = useNotifications();
  const reportError = useReportError();
  const activeTab = readTab(searchParams);

  if (isNotFound(staticIp.error)) {
    return (
      <LightsailNotFound
        title="Static IP not found"
        message={`The static IP ${name} does not exist. It may have been deleted.`}
        backHref={lightsailPaths.networking}
        backText="View networking"
      />
    );
  }

  function confirmDelete(): void {
    release.mutate(name, {
      onSuccess: () => {
        notify({ type: 'success', content: `Deleted the static IP ${name}.` });
        navigate(lightsailPaths.networking);
      },
      onError: (error) => reportError(error, `Failed to delete ${name}`),
    });
  }

  function renderContent(data: StaticIpSummary) {
    const tabs: TabsProps.Tab[] = [
      { id: 'attach', label: 'Attached instance', content: <AttachTab staticIp={data} /> },
      {
        id: 'delete',
        label: 'Delete',
        content: (
          <SpaceBetween size="m">
            {data.isAttached && (
              <Alert type="info" header="Detach the static IP first">
                {`The static IP is attached to ${data.attachedTo ?? 'an instance'}. Detach it on the Attached instance tab before you delete it.`}
              </Alert>
            )}
            <DeleteResourceTab
              resourceType="static IP"
              resourceName={data.name}
              description="Deleting a static IP releases its address. You can't get the same address back."
              isDeleting={release.isPending}
              onDelete={confirmDelete}
            />
          </SpaceBetween>
        ),
      },
    ];
    return (
      <SpaceBetween size="l">
        <StaticIpSummaryContainer staticIp={data} />
        <Tabs
          activeTabId={activeTab}
          onChange={({ detail }) =>
            navigate(lightsailPaths.staticIp(name, detail.activeTabId), { replace: true })
          }
          tabs={tabs}
        />
      </SpaceBetween>
    );
  }

  const data = staticIp.data;
  return (
    <ContentLayout
      header={
        <Header variant="h1" description={data?.ipAddress ?? undefined}>
          {name}
        </Header>
      }
    >
      {staticIp.error ? (
        <ResourceErrorAlert
          error={staticIp.error}
          resourceLabel="the static IP"
          onRetry={() => void staticIp.refetch()}
        />
      ) : data ? (
        renderContent(data)
      ) : (
        <LoadingState text="Loading static IP" />
      )}
    </ContentLayout>
  );
}
