import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { ChangedElsewhereAlert } from '../../../../components/ChangedElsewhereAlert';
import { DoubleClickGuard } from '../../../../components/DoubleClickGuard';
import { RouterLink } from '../../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../../config';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { useStoredForm } from '../../components/use-stored-form';
import { lightsailPaths } from '../../lightsail-paths';
import { useRegion } from '../../lightsail-queries';
import {
  isOriginChanged,
  type OriginDraft,
  originDraftError,
  originIpAddressTypeOption,
  reapplyOrigin,
  toOriginInput,
  toOriginValues,
} from '../distribution-origin';
import { describeOrigin, formatOriginType, formatProtocolPolicy } from '../networking-format';
import { useUpdateDistribution } from '../networking-queries';
import type { DistributionOrigin, DistributionSummary } from '../networking-types';
import { HostingSettings } from './HostingSettings';
import { OriginFields } from './OriginFields';

function originHref(origin: DistributionOrigin): string | null {
  if (origin.resourceType === 'Instance') return lightsailPaths.instance(origin.name);
  if (origin.resourceType === 'Bucket') return lightsailPaths.bucket(origin.name);
  if (origin.resourceType === 'LoadBalancer') return lightsailPaths.loadBalancer(origin.name);
  if (origin.resourceType === 'ContainerService') {
    return lightsailPaths.containerService(origin.name);
  }
  return null;
}

function OriginName({ origin }: { origin: DistributionOrigin | null }) {
  if (!origin) return <>{EMPTY_VALUE}</>;
  const href = originHref(origin);
  return href ? <RouterLink href={href}>{origin.name}</RouterLink> : <>{origin.name}</>;
}

/** What a new origin does to private origin access, which has its own switch below the form. */
function PrivateAccessAlert({ bucketName, draft }: { bucketName: string; draft: OriginDraft }) {
  if (draft.resourceType !== 'Bucket') {
    return (
      <Alert type="info" header="Private origin access is turned off with this change">
        {`Only a bucket can have it. ${bucketName} stays as it is.`}
      </Alert>
    );
  }
  if (!draft.name || draft.name === bucketName) return null;
  return (
    <Alert type="info" header="Private origin access stays on">
      {`The distribution can then serve the private objects of ${draft.name} too. Turn it off in the hosting settings if you don't want that.`}
    </Alert>
  );
}

/**
 * "Origin" (built without a capture): the current origin, a form to point at another one, and the
 * hosting settings of a bucket origin.
 */
export function OriginTab({ distribution }: { distribution: DistributionSummary }) {
  const region = useRegion();
  const update = useUpdateDistribution();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const form = useStoredForm(toOriginValues(distribution.origin), reapplyOrigin);
  const { values: draft } = form;
  const [isSubmitted, setSubmitted] = useState(false);
  const origin = distribution.origin;
  const draftError = originDraftError(draft);
  const hasPrivateAccess = origin?.isPrivateAccessEnabled ?? false;
  const { stored: openedOrigin } = form.opened;

  function save(): void {
    setSubmitted(true);
    if (draftError) return;
    update.mutate(
      {
        name: distribution.name,
        update: {
          origin: toOriginInput(draft, region.data?.name ?? 'us-east-1'),
          isPrivateAccessEnabled:
            hasPrivateAccess && draft.resourceType !== 'Bucket' ? false : undefined,
          loaded: {
            // Private origin access is saved by its own switch, and the form shows it as it is now
            origin: openedOrigin && { ...openedOrigin, isPrivateAccessEnabled: hasPrivateAccess },
          },
        },
      },
      {
        onSuccess: () => {
          setSubmitted(false);
          form.markSaved(draft);
          notify({
            type: 'success',
            content: `The distribution ${distribution.name} now uses ${draft.name ?? ''} as its origin.`,
          });
        },
        onError: (error) => {
          if (!form.reloadAfter(error)) reportError(error, 'Failed to change the origin');
        },
      },
    );
  }

  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">Current origin</Header>}>
        <KeyValuePairs
          columns={4}
          items={[
            { label: 'Origin', value: <OriginName origin={origin} /> },
            { label: 'Origin type', value: formatOriginType(origin?.resourceType ?? null) },
            {
              label: 'Origin protocol policy',
              value: formatProtocolPolicy(origin?.protocolPolicy ?? null),
            },
            {
              label: 'Origin IP address type',
              value:
                origin?.resourceType === 'Instance'
                  ? originIpAddressTypeOption(origin.ipAddressType)?.label
                  : EMPTY_VALUE,
            },
            { label: 'Origin public DNS', value: distribution.originPublicDns ?? EMPTY_VALUE },
          ]}
        />
      </Container>
      <Container
        header={
          <Header
            variant="h2"
            description="Point the distribution at another instance, bucket, load balancer or container service. The change deploys again."
            actions={
              <DoubleClickGuard>
                <Button
                  variant="primary"
                  disabled={!isOriginChanged(draft, openedOrigin)}
                  loading={update.isPending}
                  onClick={save}
                >
                  Save changes
                </Button>
              </DoubleClickGuard>
            }
          >
            Change origin
          </Header>
        }
      >
        <SpaceBetween size="l">
          <OriginFields
            value={draft}
            onChange={form.change}
            errorText={isSubmitted ? draftError : null}
          />
          {origin && hasPrivateAccess && (
            <PrivateAccessAlert bucketName={origin.name} draft={draft} />
          )}
          {form.hasConflict && (
            <ChangedElsewhereAlert setting="The origin">
              {origin
                ? `Saving again replaces ${origin.name} (${describeOrigin(origin)}).`
                : 'The distribution has no origin now.'}
            </ChangedElsewhereAlert>
          )}
        </SpaceBetween>
      </Container>
      <HostingSettings distribution={distribution} />
    </SpaceBetween>
  );
}
