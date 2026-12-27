import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Toggle from '@cloudscape-design/components/toggle';

import { ChangedElsewhereAlert } from '../../../../components/ChangedElsewhereAlert';
import { DoubleClickGuard } from '../../../../components/DoubleClickGuard';
import { useFormFlash } from '../../../../shell/use-form-flash';
import { reapplyFields } from '../../../../utils/edited-form';
import { useStoredForm } from '../../components/use-stored-form';
import { cookieDurationError, formatCookieDuration } from '../networking-format';
import { useUpdateLoadBalancerAttributes } from '../networking-queries';
import type { LoadBalancerSummary } from '../networking-types';

// The emulator's default cookie duration (one day)
const DEFAULT_COOKIE_DURATION_SECONDS = 86_400;

interface SessionValues {
  isEnabled: boolean;
  duration: string;
  /** What the fields were filled from. */
  stored: LoadBalancerSummary['configurationOptions'];
}

/** The duration belongs to the session persistence that is on. */
function reapplySessions(
  opened: SessionValues,
  current: SessionValues,
  reopened: SessionValues,
): SessionValues {
  return reapplyFields(opened, current, reopened, [['isEnabled', 'duration']]);
}

/**
 * "Session persistence" (built without a capture): sticky sessions on or off, and how long the
 * load balancer's cookie lasts.
 */
export function SessionPersistenceTab({ loadBalancer }: { loadBalancer: LoadBalancerSummary }) {
  const saved = loadBalancer.configurationOptions;
  const form = useStoredForm(
    {
      isEnabled: saved.sessionStickinessEnabled,
      duration: String(saved.cookieDurationSeconds ?? DEFAULT_COOKIE_DURATION_SECONDS),
      stored: saved,
    },
    reapplySessions,
  );
  const { isEnabled, duration } = form.values;
  const update = useUpdateLoadBalancerAttributes();
  const flash = useFormFlash('lightsail-session-persistence');

  const isSwitched = isEnabled !== form.opened.isEnabled;
  // The field is hidden while session persistence is off, so what was typed there is not saved
  const isDurationChanged = isEnabled && duration.trim() !== form.opened.duration;
  const durationError = isDurationChanged ? cookieDurationError(duration) : null;

  function save(): void {
    if (durationError) return;
    update.mutate(
      {
        loadBalancerName: loadBalancer.name,
        attributes: {
          ...(isSwitched && { sessionStickinessEnabled: isEnabled }),
          ...(isDurationChanged && { cookieDurationSeconds: Number(duration.trim()) }),
          // The duration means nothing once session persistence is off
          ...(isEnabled && { loaded: form.opened.stored }),
        },
      },
      {
        onSuccess: () => {
          flash.reportSuccess(
            isSwitched
              ? `Turned ${isEnabled ? 'on' : 'off'} session persistence for ${loadBalancer.name}.`
              : `Changed the cookie duration of ${loadBalancer.name}.`,
          );
          form.markSaved(form.values);
        },
        onError: (error) => {
          if (!form.reloadAfter(error))
            flash.reportFailure(error, 'Failed to change session persistence');
        },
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
        <Toggle
          checked={isEnabled}
          onChange={({ detail }) => form.change({ isEnabled: detail.checked })}
        >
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
              onChange={({ detail }) => form.change({ duration: detail.value })}
              ariaLabel="Cookie duration (seconds)"
            />
          </FormField>
        )}
        {form.hasConflict && (
          <ChangedElsewhereAlert setting="Session persistence">
            {`Saving again replaces what is stored now: session persistence is ${saved.sessionStickinessEnabled ? 'on' : 'off'}, with a cookie duration of ${formatCookieDuration(saved.cookieDurationSeconds)}.`}
          </ChangedElsewhereAlert>
        )}
        <DoubleClickGuard>
          <Button
            variant="primary"
            disabled={!(isSwitched || isDurationChanged) || Boolean(durationError)}
            loading={update.isPending}
            onClick={save}
          >
            Save
          </Button>
        </DoubleClickGuard>
      </SpaceBetween>
    </Container>
  );
}
