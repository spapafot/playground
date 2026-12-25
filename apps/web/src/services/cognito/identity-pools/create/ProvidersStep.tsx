import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';

import type { ProviderKind } from '../identity-pool-types';
import { ProviderFields } from '../fields/ProviderFields';
import { type ProviderErrors, validateProvider } from '../provider-form';
import { sourceOf } from '../provider-sources';
import {
  chosenSources,
  type CreateIdentityPoolValues,
  type ProviderDraft,
} from './create-identity-pool-form';

const NO_ERRORS: ProviderErrors = { ids: {}, rules: [], claims: [] };

export function SkippedProvider({
  kind,
  onConfigure,
}: {
  kind: ProviderKind;
  /** Left out on the review step, whose Edit button leads here. */
  onConfigure?: () => void;
}) {
  const { label } = sourceOf(kind);
  return (
    <Container
      header={
        <Header
          variant="h2"
          actions={
            onConfigure && (
              <Button ariaLabel={`Configure ${label}`} onClick={onConfigure}>
                Configure
              </Button>
            )
          }
        >
          {label} - skipped
        </Header>
      }
    >
      <Box color="text-body-secondary">
        Identity provider configuration skipped. This provider won&apos;t be available to your app.
        You can add more identity providers from the User access tab after you create your identity
        pool.
      </Box>
    </Container>
  );
}

interface ProvidersStepProps {
  values: CreateIdentityPoolValues;
  showErrors: boolean;
  onChange: (kind: ProviderKind, draft: ProviderDraft) => void;
}

export function ProvidersStep({ values, showErrors, onChange }: ProvidersStepProps) {
  return (
    <SpaceBetween size="l">
      {chosenSources(values).map((kind) => {
        const draft = values.providers[kind];
        const { label, setupDescription } = sourceOf(kind);
        if (draft.isSkipped) {
          return (
            <SkippedProvider
              key={kind}
              kind={kind}
              onConfigure={() => onChange(kind, { ...draft, isSkipped: false })}
            />
          );
        }
        return (
          <ExpandableSection
            key={kind}
            variant="container"
            defaultExpanded
            headerText={label}
            headerDescription={setupDescription}
            headerActions={
              <Button
                ariaLabel={`Skip for now: ${label}`}
                onClick={() => onChange(kind, { ...draft, isSkipped: true })}
              >
                Skip for now
              </Button>
            }
          >
            <ProviderFields
              kind={kind}
              values={draft.values}
              errors={showErrors ? validateProvider(kind, draft.values) : NO_ERRORS}
              authenticatedRoleArn={
                values.authenticatedRole.mode === 'existing'
                  ? values.authenticatedRole.roleArn
                  : null
              }
              onChange={(changed) => onChange(kind, { ...draft, values: changed })}
            />
          </ExpandableSection>
        );
      })}
    </SpaceBetween>
  );
}
