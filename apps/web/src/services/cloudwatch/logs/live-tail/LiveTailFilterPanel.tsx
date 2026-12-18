import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Multiselect from '@cloudscape-design/components/multiselect';
import SpaceBetween from '@cloudscape-design/components/space-between';
import TokenGroup from '@cloudscape-design/components/token-group';
import type { ReactNode } from 'react';

import { useLogGroups } from '../logs-queries';
import {
  MAX_HIGHLIGHT_TERMS,
  MAX_LIVE_TAIL_LOG_GROUPS,
  type LiveTailFilters,
} from './live-tail-model';

const LOG_GROUP_TOKEN_LIMIT = 3;

interface LiveTailFilterPanelProps {
  filters: LiveTailFilters;
  onChange: (filters: LiveTailFilters) => void;
  highlightText: string;
  onHighlightTextChange: (text: string) => void;
  /** The filters are fixed while a session runs; Stop frees them. */
  isLocked: boolean;
  logGroupError: string | null;
  actions: ReactNode;
}

/** The live tail filters (built without a capture): log groups, streams, pattern and terms. */
export function LiveTailFilterPanel({
  filters,
  onChange,
  highlightText,
  onHighlightTextChange,
  isLocked,
  logGroupError,
  actions,
}: LiveTailFilterPanelProps) {
  const logGroups = useLogGroups();
  const options = (logGroups.data ?? []).map((group) => ({ value: group.name, label: group.name }));

  return (
    <Container
      header={
        <Header variant="h2" actions={actions}>
          Filters
        </Header>
      }
    >
      <SpaceBetween size="m">
        <FormField
          label="Log groups"
          constraintText={`Choose up to ${MAX_LIVE_TAIL_LOG_GROUPS} log groups.`}
          errorText={logGroupError}
        >
          <Multiselect
            selectedOptions={filters.logGroupNames.map((name) => ({ value: name, label: name }))}
            options={options}
            placeholder="Select log groups"
            filteringType="auto"
            filteringPlaceholder="Find log groups"
            tokenLimit={LOG_GROUP_TOKEN_LIMIT}
            disabled={isLocked}
            statusType={logGroups.isPending ? 'loading' : logGroups.error ? 'error' : 'finished'}
            loadingText="Loading log groups"
            errorText="Failed to load log groups."
            empty="No log groups"
            onChange={({ detail }) => {
              const logGroupNames = detail.selectedOptions.map((option) => option.value ?? '');
              // Streams belong to one log group, so another group widens the tail to whole groups
              const keepsStreams =
                logGroupNames.length === 1 && logGroupNames[0] === filters.logGroupNames[0];
              onChange({
                ...filters,
                logGroupNames,
                logStreamNames: keepsStreams ? filters.logStreamNames : [],
              });
            }}
          />
        </FormField>
        {filters.logStreamNames.length > 0 && (
          <FormField label="Log streams">
            <TokenGroup
              items={filters.logStreamNames.map((name) => ({ label: name, disabled: isLocked }))}
              onDismiss={({ detail }) =>
                onChange({
                  ...filters,
                  logStreamNames: filters.logStreamNames.filter(
                    (_name, index) => index !== detail.itemIndex,
                  ),
                })
              }
            />
          </FormField>
        )}
        <FormField
          label={
            <>
              Filter pattern - <i>optional</i>
            </>
          }
        >
          <Input
            value={filters.filterPattern}
            placeholder="Filter events"
            disabled={isLocked}
            onChange={({ detail }) => onChange({ ...filters, filterPattern: detail.value })}
          />
        </FormField>
        <FormField
          label={
            <>
              Highlight terms - <i>optional</i>
            </>
          }
          constraintText={`Separate up to ${MAX_HIGHLIGHT_TERMS} terms with commas.`}
        >
          <Input
            value={highlightText}
            placeholder="ERROR, timeout"
            onChange={({ detail }) => onHighlightTextChange(detail.value)}
          />
        </FormField>
      </SpaceBetween>
    </Container>
  );
}
