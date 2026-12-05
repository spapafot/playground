import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useEffect, useState } from 'react';

import { useNotifications, useReportError } from '../../../../shell/notifications';
import { formatDateTime } from '../../../../utils/format';
import { ResourceStateIndicator } from '../../components/ResourceStateIndicator';
import {
  type CachingDraft,
  cachingDraftErrors,
  hasCachingErrors,
  toCachingDraft,
  toCachingInput,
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
  const { notify } = useNotifications();
  const reportError = useReportError();

  function resetCache(): void {
    reset.mutate(distributionName, {
      onSuccess: () => {
        notify({ type: 'success', content: `Resetting the cache of ${distributionName}.` });
        void latest.refetch();
      },
      onError: (error) => reportError(error, 'Failed to reset the cache'),
    });
  }

  return (
    <Container
      header={
        <Header
          variant="h2"
          description="Resetting the cache removes every cached file, so the next requests fetch fresh copies from the origin."
          actions={
            <Button loading={reset.isPending} onClick={resetCache}>
              Reset cache
            </Button>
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
  const [draft, setDraft] = useState<CachingDraft>(() => toCachingDraft(distribution));
  const [isSubmitted, setSubmitted] = useState(false);
  const update = useUpdateDistribution();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const errors = cachingDraftErrors(draft);

  // A refetch after the save shows the stored caching again
  useEffect(() => {
    setDraft(toCachingDraft(distribution));
  }, [distribution]);

  function save(): void {
    setSubmitted(true);
    if (hasCachingErrors(errors)) return;
    update.mutate(
      { name: distribution.name, update: toCachingInput(draft) },
      {
        onSuccess: () => {
          setSubmitted(false);
          notify({ type: 'success', content: `Saved the caching of ${distribution.name}.` });
        },
        onError: (error) => reportError(error, 'Failed to save the caching'),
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
              <Button variant="primary" loading={update.isPending} onClick={save}>
                Save changes
              </Button>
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
              onChange={({ detail }) =>
                setDraft({ ...draft, behavior: detail.value as CacheBehavior })
              }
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
          <CachingFields draft={draft} onChange={setDraft} errors={isSubmitted ? errors : null} />
          {distribution.cacheBehaviorSettings === null && (
            <Box variant="small">
              This distribution was created without cache settings, so the fields show the defaults.
              Saving stores them.
            </Box>
          )}
        </SpaceBetween>
      </Container>
      <CacheResetSection distributionName={distribution.name} />
    </SpaceBetween>
  );
}
