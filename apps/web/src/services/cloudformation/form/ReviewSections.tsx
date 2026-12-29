import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { ReactNode } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { JsonBlock } from '../../../components/JsonBlock';
import { EMPTY_VALUE } from '../../../config';
import { toTagMap } from '../../../utils/tags';
import { formatActivated, formatMinutes } from '../cloudformation-format';
import type { StackDetail } from '../cloudformation-types';
import { ListTable } from '../components/ListTable';
import {
  ArnLink,
  KeyValue,
  NotificationSection,
  RollbackSection,
  TagsSection,
} from '../components/StackSettings';
import {
  keepsPreviousValue,
  MASKED_VALUE,
  type ParameterField,
  usesHiddenDefault,
} from './parameter-drafts';

import { chosenPolicy, type StackOptions, toRollbackConfiguration } from './stack-options';
import type { PreparedTemplate } from './template-draft';

interface ReviewHeadingProps {
  children: ReactNode;
  /** Names the button for assistive technology, for example "Edit step 1". */
  stepNumber: number;
  onEdit: () => void;
}

export function ReviewHeading({ children, stepNumber, onEdit }: ReviewHeadingProps) {
  return (
    <Header
      variant="h2"
      actions={
        <Button ariaLabel={`Edit step ${stepNumber}`} onClick={onEdit}>
          Edit
        </Button>
      }
    >
      Step {stepNumber}: {children}
    </Header>
  );
}

/** Where the template comes from, in words that are true for each of the ways. */
export function describeTemplate({ draft, url }: PreparedTemplate): string {
  if (draft.source === 'previous') return 'Use existing template';
  return url ?? draft.file?.name ?? EMPTY_VALUE;
}

export function TemplateReview({ prepared }: { prepared: PreparedTemplate }) {
  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h3">Prerequisite - Prepare template</Header>}>
        <KeyValue label="Template">Template is ready</KeyValue>
      </Container>
      <Container header={<Header variant="h3">Template</Header>}>
        <ColumnLayout columns={2} variant="text-grid">
          <KeyValue label={prepared.url ? 'Template URL' : 'Template'}>
            {describeTemplate(prepared)}
          </KeyValue>
          <KeyValue label="Stack description">
            {prepared.summary.description ?? EMPTY_VALUE}
          </KeyValue>
        </ColumnLayout>
      </Container>
    </SpaceBetween>
  );
}

function shownValue(field: ParameterField): string {
  if (keepsPreviousValue(field)) return 'Use existing value';
  if (usesHiddenDefault(field)) return 'Default of the template';
  if (field.isMasked) return MASKED_VALUE;
  return field.draft.value || EMPTY_VALUE;
}

export function ParametersReview({ fields }: { fields: readonly ParameterField[] }) {
  return (
    <ListTable
      title="Parameters"
      label="parameters"
      source={{
        data: fields.map((field) => ({ key: field.parameter.key, value: shownValue(field) })),
      }}
      columns={[
        {
          id: 'key',
          header: 'Key',
          cell: ({ key }) => key,
          sortingField: 'key',
          isRowHeader: true,
        },
        { id: 'value', header: 'Value', cell: ({ value }) => value, sortingField: 'value' },
      ]}
      getKey={({ key }) => key}
      getSearchTexts={({ key, value }) => [key, value]}
      searchPlaceholder="Search parameters"
      emptyTitle="No parameters"
      emptyDescription="There are no parameters defined in your template"
    />
  );
}

export function TagsReview({ options }: { options: StackOptions }) {
  return <TagsSection tags={toTagMap(options.tags)} />;
}

interface OptionsReviewProps {
  options: StackOptions;
  /** Null for a new stack. */
  stack: StackDetail | null;
}

export function PermissionsReview({ options, stack }: OptionsReviewProps) {
  const roleArn = options.changesRole ? options.roleArn : (stack?.roleArn ?? null);
  return (
    <Container header={<Header variant="h3">Permissions</Header>}>
      {roleArn ? (
        <KeyValue label="IAM role">
          <ArnLink arn={roleArn} />
        </KeyValue>
      ) : (
        <EmptyState
          title="No permissions"
          description="There is no IAM role associated with this stack"
        />
      )}
    </Container>
  );
}

interface DeploymentReviewProps {
  options: StackOptions;
  hidesDeletion?: boolean;
}

export function DeploymentReview({ options, hidesDeletion = false }: DeploymentReviewProps) {
  return (
    <Container header={<Header variant="h3">Stack deployment options</Header>}>
      <SpaceBetween size="m">
        <KeyValue label="Rollback on failure">{formatActivated(!options.disableRollback)}</KeyValue>
        {!hidesDeletion && (
          <KeyValue label="Delete newly created resources during a rollback">
            {formatActivated(options.deletesNewResources)}
          </KeyValue>
        )}
      </SpaceBetween>
    </Container>
  );
}

interface PolicyReviewProps {
  options: StackOptions;
  /** The policy that the stack has. Null for none and for a new stack. */
  storedPolicy: string | null;
}

export function PolicyReview({ options, storedPolicy }: PolicyReviewProps) {
  const policy = chosenPolicy(options);
  return (
    <Container header={<Header variant="h3">Stack policy</Header>}>
      {policy !== null ? (
        <JsonBlock text={policy} label="Stack policy" />
      ) : storedPolicy !== null ? (
        <Box>Use existing stack policy</Box>
      ) : (
        <EmptyState title="No stack policy" description="There is no stack policy defined" />
      )}
    </Container>
  );
}

export function RollbackReview({ options, stack }: OptionsReviewProps) {
  return (
    <RollbackSection
      configuration={toRollbackConfiguration(options, stack?.rollbackConfiguration.triggers ?? [])}
    />
  );
}

export function NotificationReview({ options }: { options: StackOptions }) {
  return <NotificationSection topicArns={options.topicArns.filter(Boolean)} />;
}

export function CreationReview({ options }: { options: StackOptions }) {
  return (
    <Container header={<Header variant="h3">Stack creation options</Header>}>
      <ColumnLayout columns={2} variant="text-grid">
        <KeyValue label="Timeout">
          {formatMinutes(options.timeout.trim() ? Number(options.timeout) : null)}
        </KeyValue>
        <KeyValue label="Termination protection">
          {formatActivated(options.terminationProtection)}
        </KeyValue>
      </ColumnLayout>
    </Container>
  );
}
