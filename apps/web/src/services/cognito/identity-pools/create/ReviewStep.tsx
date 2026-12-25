import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { ReactNode } from 'react';

import { TagsTable } from '../../../../components/TagsTable';
import { toTagMap } from '../../../../utils/tags';
import { ActiveStatus } from '../ActiveStatus';
import { PolicyDocument } from '../fields/PolicyDocument';
import type { ProviderKind } from '../identity-pool-types';
import { type ProviderValues, toProviderInput } from '../provider-form';
import { claimMappingItems, providerDetailItems, roleSettingsItems } from '../provider-summary';
import { sourceOf } from '../provider-sources';
import { roleNameOf, type RoleValues } from '../role-form';
import {
  chosenSources,
  type CreateIdentityPoolValues,
  type StepId,
  stepIds,
} from './create-identity-pool-form';
import { SkippedProvider } from './ProvidersStep';

const SUMMARY_COLUMNS = 3;
const TRUST_COLUMNS = 2;

/** One line per value, as the console lists them. */
function Lines({ lines }: { lines: string[] }) {
  return (
    <>
      {lines.map((line) => (
        <Box key={line}>{line}</Box>
      ))}
    </>
  );
}

function ReviewSection({
  title,
  onEdit,
  children,
}: {
  title: string;
  onEdit: () => void;
  children: ReactNode;
}) {
  return (
    <SpaceBetween size="xs">
      <Header
        variant="h3"
        actions={
          <Button ariaLabel={`Edit ${title}`} onClick={onEdit}>
            Edit
          </Button>
        }
      >
        {title}
      </Header>
      <SpaceBetween size="m">{children}</SpaceBetween>
    </SpaceBetween>
  );
}

function RoleReview({ label, values }: { label: string; values: RoleValues }) {
  const isNew = values.mode === 'new';
  return (
    <Container
      header={<Header variant="h2">{label}</Header>}
      footer={isNew ? <PolicyDocument roleLabel={label} /> : undefined}
    >
      <KeyValuePairs
        items={[
          {
            label: 'IAM role name',
            value: isNew ? values.roleName.trim() : roleNameOf(values.roleArn),
          },
        ]}
      />
    </Container>
  );
}

function ProviderReview({ kind, values }: { kind: ProviderKind; values: ProviderValues }) {
  const input = toProviderInput(kind, values);
  return (
    <Container header={<Header variant="h2">{sourceOf(kind).label}</Header>}>
      <KeyValuePairs
        columns={SUMMARY_COLUMNS}
        items={[
          ...providerDetailItems(input),
          ...(input.roleMapping === undefined ? [] : roleSettingsItems(input.roleMapping)),
          ...(input.claimMapping ? claimMappingItems(input.claimMapping) : []),
        ]}
      />
    </Container>
  );
}

export function ReviewStep({
  values,
  onEdit,
}: {
  values: CreateIdentityPoolValues;
  onEdit: (step: StepId) => void;
}) {
  const sources = chosenSources(values);
  const steps = stepIds(values);
  const stepTitle = (step: StepId, title: string) => `Step ${steps.indexOf(step) + 1}: ${title}`;

  return (
    <SpaceBetween size="l">
      <ReviewSection
        title={stepTitle('trust', 'Configure identity pool trust')}
        onEdit={() => onEdit('trust')}
      >
        <Container header={<Header variant="h2">Authentication</Header>}>
          <ColumnLayout columns={TRUST_COLUMNS} variant="text-grid">
            <div>
              <Box variant="awsui-key-label">User access</Box>
              <Lines
                lines={[
                  ...(values.hasGuestAccess ? ['Guest access'] : []),
                  ...(values.hasAuthenticatedAccess ? ['Authenticated access'] : []),
                ]}
              />
            </div>
            {sources.length > 0 && (
              <div>
                <Box variant="awsui-key-label">Authenticated identity sources</Box>
                <Lines lines={sources.map((kind) => sourceOf(kind).label)} />
              </div>
            )}
          </ColumnLayout>
        </Container>
      </ReviewSection>
      <ReviewSection
        title={stepTitle('permissions', 'Configure permissions')}
        onEdit={() => onEdit('permissions')}
      >
        {values.hasAuthenticatedAccess && (
          <RoleReview label="Authenticated role" values={values.authenticatedRole} />
        )}
        {values.hasGuestAccess && <RoleReview label="Guest role" values={values.guestRole} />}
      </ReviewSection>
      {sources.length > 0 && (
        <ReviewSection
          title={stepTitle('providers', 'Connect identity providers')}
          onEdit={() => onEdit('providers')}
        >
          {sources.map((kind) =>
            values.providers[kind].isSkipped ? (
              <SkippedProvider key={kind} kind={kind} />
            ) : (
              <ProviderReview key={kind} kind={kind} values={values.providers[kind].values} />
            ),
          )}
        </ReviewSection>
      )}
      <ReviewSection
        title={stepTitle('properties', 'Configure identity pool properties')}
        onEdit={() => onEdit('properties')}
      >
        <Container header={<Header variant="h2">Identity pool name</Header>}>
          <KeyValuePairs items={[{ label: 'Name', value: values.name.trim() }]} />
        </Container>
        <Container header={<Header variant="h2">Basic (classic) authentication</Header>}>
          <KeyValuePairs
            items={[
              {
                label: 'Basic authentication',
                value: <ActiveStatus isActive={values.allowClassicFlow} />,
              },
            ]}
          />
        </Container>
        <TagsTable
          tags={toTagMap(values.tags)}
          emptyDescription="This identity pool does not have any tags."
        />
      </ReviewSection>
    </SpaceBetween>
  );
}
