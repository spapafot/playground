import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Toggle from '@cloudscape-design/components/toggle';
import { useState } from 'react';

import { useNotifications, useReportError } from '../../../../shell/notifications';
import { cookieDurationError, formatCookieDuration } from '../networking-format';
import { useUpdateLoadBalancerAttributes } from '../networking-queries';
import type { LoadBalancerSummary } from '../networking-types';

// The emulator's default cookie duration (one day)
const DEFAULT_COOKIE_DURATION_SECONDS = 86_400;

/**
 * "Session persistence" (built without a capture): sticky sessions on or off, and how long the
 * load balancer's cookie lasts.
 */
export function SessionPersistenceTab({ loadBalancer }: { loadBalancer: LoadBalancerSummary }) {
  const saved = loadBalancer.configurationOptions;
  const savedDuration = String(saved.cookieDurationSeconds ?? DEFAULT_COOKIE_DURATION_SECONDS);
  const [draftEnabled, setDraftEnabled] = useState<boolean | null>(null);
  const [draftDuration, setDraftDuration] = useState<string | null>(null);
  const update = useUpdateLoadBalancerAttributes();
  const { notify } = useNotifications();
  const reportError = useReportError();

  const isEnabled = draftEnabled ?? saved.sessionStickinessEnabled;
  const duration = draftDuration ?? savedDuration;
  const durationError = isEnabled ? cookieDurationError(duration) : null;
  const isChanged =
    isEnabled !== saved.sessionStickinessEnabled ||
    (isEnabled && duration.trim() !== savedDuration);

  function save(): void {
    if (durationError) return;
    update.mutate(
      {
        loadBalancerName: loadBalancer.name,
        attributes: isEnabled
          ? { sessionStickinessEnabled: true, cookieDurationSeconds: Number(duration.trim()) }
          : { sessionStickinessEnabled: false },
      },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: isEnabled
              ? `Turned on session persistence for ${loadBalancer.name}.`
              : `Turned off session persistence for ${loadBalancer.name}.`,
          });
          setDraftEnabled(null);
          setDraftDuration(null);
        },
        onError: (error) => reportError(error, 'Failed to change session persistence'),
      },
    );
  }

  return (
    <Container
      header={
        <Header
          variant="h2"
          description="With session persistence, the load balancer sends a visitor's requests to the same target instance for as long as its cookie lasts."
        >
          Session persistence
        </Header>
      }
    >
      <SpaceBetween size="l">
        <Toggle checked={isEnabled} onChange={({ detail }) => setDraftEnabled(detail.checked)}>
          Enable session persistence
        </Toggle>
        {isEnabled && (
          <FormField
            label="Cookie duration (seconds)"
            description={`Saved: ${formatCookieDuration(saved.cookieDurationSeconds)}.`}
            constraintText="1 to 604800 seconds (one week)."
            errorText={durationError}
          >
            <Input
              type="number"
              inputMode="numeric"
              value={duration}
              onChange={({ detail }) => setDraftDuration(detail.value)}
              ariaLabel="Cookie duration (seconds)"
            />
          </FormField>
        )}
        <Button
          variant="primary"
          disabled={!isChanged || Boolean(durationError)}
          loading={update.isPending}
          onClick={save}
        >
          Save
        </Button>
      </SpaceBetween>
    </Container>
  );
}
