import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { ChangedElsewhereAlert } from '../../../../components/ChangedElsewhereAlert';
import { DoubleClickGuard } from '../../../../components/DoubleClickGuard';
import { useFormFlash } from '../../../../shell/use-form-flash';
import { formatDateTime } from '../../../../utils/format';
import { ResourceStateIndicator } from '../../components/ResourceStateIndicator';
import { useStoredForm } from '../../components/use-stored-form';
import {
  cachingChangeErrors,
  hasCachingErrors,
  reapplyCaching,
  replacedCaching,
  toCachingUpdate,
  toCachingValues,
} from '../distribution-cache-model';
import {
  useLatestCacheReset,
  useResetDistributionCache,
  useUpdateDistribution,
} from '../networking-queries';
import type { CacheBehavior, DistributionSummary } from '../networking-types';
import { CachingFields } from './CachingFields';

function CacheResetSection({ distributionName }: { distributionName: string }) {
  const latest = useLatestCacheReset(distributionName);
  const reset = useResetDistributionCache();
  const flash = useFormFlash('lightsail-cache-reset-section');

  function resetCache(): void {
    reset.mutate(distributionName, {
      onSuccess: () => {
        flash.reportSuccess(`Resetting the cache of ${distributionName}.`);
        void latest.refetch();
      },
      onError: (error) => flash.reportFailure(error, 'Failed to reset the cache'),
    });
  }

  return (
    <Container
      header={
        <Header
          variant="h2"
          description="Resetting the cache removes every cached file, so the next requests fetch fresh copies from the origin."
          actions={
            <DoubleClickGuard>
              <Button loading={reset.isPending} onClick={resetCache}>
                Reset cache
              </Button>
            </DoubleClickGuard>
          }
        >
          Reset cache
        </Header>
      }
    >
      {latest.data ? (
        <KeyValuePairs
          columns={2}
          items={[
            {
              label: 'Latest reset',
              value: <ResourceStateIndicator state={latest.data.status} />,
            },
            { label: 'Started', value: formatDateTime(latest.data.createdAt) },
          ]}
        />
      ) : (
        <Box variant="p">
          {latest.isPending ? 'Loading the latest reset...' : 'The cache has not been reset yet.'}
        </Box>
      )}
    </Container>
  );
}

/**
 * "Caching" (built without a capture): the default behavior, the cache settings, the
 * directory and file overrides, and "Reset cache" with the latest reset.
 */
export function CachingTab({ distribution }: { distribution: DistributionSummary }) {
  const form = useStoredForm(toCachingValues(distribution), reapplyCaching);
  const { opened, values: draft, change } = form;
  const [isSubmitted, setSubmitted] = useState(false);
  const update = useUpdateDistribution();
  const flash = useFormFlash('lightsail-caching');
  const errors = cachingChangeErrors(opened, draft);
  const changes = toCachingUpdate(opened, draft);
  const replaced = replacedCaching(opened, changes);

  function save(): void {
    setSubmitted(true);
    if (hasCachingErrors(errors)) return;
    // Such as a blank typed after a name
    if (Object.keys(changes).length === 0) {
      setSubmitted(false);
      return;
    }
    update.mutate(
      { name: distribution.name, update: changes },
      {
        onSuccess: () => {
          setSubmitted(false);
          form.markSaved(draft);
          flash.reportSuccess(`Saved the caching of ${distribution.name}.`);
        },
        onError: (error) => {
          if (!form.reloadAfter(error)) flash.reportFailure(error, 'Failed to save the caching');
        },
      },
    );
  }

  return (
    <SpaceBetween size="l">
      <Container
        header={
          <Header
            variant="h2"
            description="Saving deploys the distribution again."
            actions={
              <DoubleClickGuard>
                <Button
                  variant="primary"
                  disabled={!form.isChanged}
                  loading={update.isPending}
                  onClick={save}
                >
                  Save changes
                </Button>
              </DoubleClickGuard>
            }
          >
            Caching
          </Header>
        }
      >
        <SpaceBetween size="l">
          <FormField label="Default behavior">
            <RadioGroup
              value={draft.behavior}
              onChange={({ detail }) => change({ behavior: detail.value as CacheBehavior })}
              ariaLabel="Default behavior"
              items={[
                {
                  value: 'cache',
                  label: 'Cache everything',
                  description: 'Best for static content.',
                },
                {
                  value: 'dont-cache',
                  label: 'Cache nothing',
                  description: 'Best for dynamic content; cache chosen paths with overrides.',
                },
              ]}
            />
          </FormField>
          <CachingFields draft={draft} onChange={change} errors={isSubmitted ? errors : null} />
          {form.hasConflict && (
            <ChangedElsewhereAlert setting="The caching">
              The fields that you left alone now show the new values.
              {replaced.length > 0 && ` Saving again replaces these: ${replaced.join('; ')}.`}
            </ChangedElsewhereAlert>
          )}
          {distribution.cacheBehaviorSettings === null && (
            <Box variant="small">
              This distribution was created without cache settings, so the fields show the defaults.
              A change of one of them stores them all.
            </Box>
          )}
        </SpaceBetween>
      </Container>
      <CacheResetSection distributionName={distribution.name} />
    </SpaceBetween>
  );
}
