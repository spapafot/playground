import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { RouterLink } from '../../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../../config';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { lightsailPaths } from '../../lightsail-paths';
import { useRegion } from '../../lightsail-queries';
import {
  isOriginChanged,
  type OriginDraft,
  originDraftError,
  toOriginDraft,
  toOriginInput,
} from '../distribution-origin';
import { formatOriginType, formatProtocolPolicy } from '../networking-format';
import { useUpdateDistribution } from '../networking-queries';
import type { DistributionOrigin, DistributionSummary } from '../networking-types';
import { OriginFields } from './OriginFields';

function originHref(origin: DistributionOrigin): string | null {
  if (origin.resourceType === 'Instance') return lightsailPaths.instance(origin.name);
  if (origin.resourceType === 'Bucket') return lightsailPaths.bucket(origin.name);
  if (origin.resourceType === 'LoadBalancer') return lightsailPaths.loadBalancer(origin.name);
  return null;
}

function OriginName({ origin }: { origin: DistributionOrigin | null }) {
  if (!origin) return <>{EMPTY_VALUE}</>;
  const href = originHref(origin);
  return href ? <RouterLink href={href}>{origin.name}</RouterLink> : <>{origin.name}</>;
}

/** "Origin" (built without a capture): the current origin and a form to point at another one. */
export function OriginTab({ distribution }: { distribution: DistributionSummary }) {
  const region = useRegion();
  const update = useUpdateDistribution();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const [draft, setDraft] = useState<OriginDraft>(() => toOriginDraft(distribution.origin));
  const [isSubmitted, setSubmitted] = useState(false);
  const origin = distribution.origin;
  const draftError = originDraftError(draft);

  function save(): void {
    setSubmitted(true);
    if (draftError) return;
    update.mutate(
      {
        name: distribution.name,
        update: { origin: toOriginInput(draft, region.data?.name ?? 'us-east-1') },
      },
      {
        onSuccess: () => {
          setSubmitted(false);
          notify({
            type: 'success',
            content: `The distribution ${distribution.name} now uses ${draft.name ?? ''} as its origin.`,
          });
        },
        onError: (error) => reportError(error, 'Failed to change the origin'),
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
            { label: 'Origin public DNS', value: distribution.originPublicDns ?? EMPTY_VALUE },
          ]}
        />
      </Container>
      <Container
        header={
          <Header
            variant="h2"
            description="Point the distribution at another instance, bucket or load balancer. The change deploys again."
            actions={
              <Button
                variant="primary"
                disabled={!isOriginChanged(draft, origin)}
                loading={update.isPending}
                onClick={save}
              >
                Save changes
              </Button>
            }
          >
            Change origin
          </Header>
        }
      >
        <OriginFields
          value={draft}
          onChange={setDraft}
          errorText={isSubmitted ? draftError : null}
        />
      </Container>
    </SpaceBetween>
  );
}
