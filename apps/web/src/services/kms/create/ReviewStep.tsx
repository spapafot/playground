import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import type { ReactNode } from 'react';

import { JsonBlock } from '../../../components/JsonBlock';
import type { TagDraft } from '../../../utils/tags';
import { ADMIN_STATEMENT_SID, GRANT_STATEMENT_SID, USE_STATEMENT_SID } from '../key-policy';
import { formatKeyType, formatKeyUsage, formatOrigin, formatText } from '../kms-format';
import { useKeyPrincipals } from '../kms-queries';
import type { KeyPrincipal } from '../kms-types';
import { type CreateKeyValues, keySpecOf, policyFor, STEP_INDEX } from './create-key-model';
import { SidText } from './SidText';

const TAG_COLUMNS: TableProps.ColumnDefinition<TagDraft>[] = [
  { id: 'key', header: 'Key', cell: (tag) => tag.key, isRowHeader: true },
  { id: 'value', header: 'Value', cell: (tag) => tag.value || '-' },
];

const PRINCIPAL_COLUMNS: TableProps.ColumnDefinition<KeyPrincipal>[] = [
  { id: 'name', header: 'Name', cell: (principal) => principal.name, isRowHeader: true },
  { id: 'arn', header: 'ARN', cell: (principal) => principal.arn },
  { id: 'type', header: 'Type', cell: (principal) => principal.type },
  { id: 'path', header: 'Path', cell: (principal) => principal.path },
];

function EditButton({ onClick }: { onClick: () => void }) {
  return <Button onClick={onClick}>Edit</Button>;
}

function PrincipalsReview({
  title,
  description,
  emptyText,
  principals,
  onEdit,
}: {
  title: string;
  description: ReactNode;
  emptyText: string;
  principals: KeyPrincipal[];
  onEdit: () => void;
}) {
  return (
    <Table
      items={principals}
      columnDefinitions={PRINCIPAL_COLUMNS}
      variant="container"
      ariaLabels={{ tableLabel: title }}
      header={
        <Header variant="h2" description={description} actions={<EditButton onClick={onEdit} />}>
          {title}
        </Header>
      }
      empty={<Box color="inherit">{emptyText}</Box>}
    />
  );
}

interface ReviewStepProps {
  values: CreateKeyValues;
  onEdit: (stepIndex: number) => void;
}

/** Captured step 6. */
export function ReviewStep({ values, onEdit }: ReviewStepProps) {
  const { data: principals } = useKeyPrincipals();
  const principalsFor = (arns: readonly string[]) =>
    (principals ?? []).filter((principal) => arns.includes(principal.arn));

  return (
    <SpaceBetween size="l">
      <Container
        header={
          <Header
            variant="h2"
            actions={<EditButton onClick={() => onEdit(STEP_INDEX.configure)} />}
          >
            Key configuration
          </Header>
        }
      >
        <SpaceBetween size="m">
          <KeyValuePairs
            columns={3}
            items={[
              { label: 'Key type', value: formatKeyType(keySpecOf(values) ?? '') },
              { label: 'Key spec', value: formatText(keySpecOf(values)) },
              { label: 'Key usage', value: formatKeyUsage(values.keyUsage ?? '') },
              { label: 'Origin', value: formatOrigin(values.origin) },
              { label: 'Regionality', value: 'Single-Region key' },
            ]}
          />
          <Alert type="info">
            You cannot change the key configuration after the key is created.
          </Alert>
        </SpaceBetween>
      </Container>
      <Container
        header={
          <Header variant="h2" actions={<EditButton onClick={() => onEdit(STEP_INDEX.labels)} />}>
            Alias and description
          </Header>
        }
      >
        <KeyValuePairs
          columns={2}
          items={[
            { label: 'Alias', value: values.alias.trim() || '-' },
            { label: 'Description', value: values.description.trim() || '-' },
          ]}
        />
      </Container>
      <Table
        items={values.tags}
        columnDefinitions={TAG_COLUMNS}
        variant="container"
        ariaLabels={{ tableLabel: 'Tags' }}
        header={
          <Header variant="h2" actions={<EditButton onClick={() => onEdit(STEP_INDEX.labels)} />}>
            Tags
          </Header>
        }
        empty={
          <Box textAlign="center" color="inherit">
            <b>No data</b>
            <Box variant="p" color="inherit">
              No tags to display
            </Box>
          </Box>
        }
      />
      <PrincipalsReview
        title="Key administrators"
        description={
          <>
            The following are IAM users and roles added to the key policy under{' '}
            <SidText sid={ADMIN_STATEMENT_SID} />. If you modified this Sid, or added administrators
            under a different Sid, they will not be included in this list.
          </>
        }
        emptyText="No key administrators selected."
        principals={principalsFor(values.administratorArns)}
        onEdit={() => onEdit(STEP_INDEX.administrators)}
      />
      <PrincipalsReview
        title="Key users"
        description={
          <>
            The following are IAM users and roles added to the key policy under{' '}
            <SidText sid={USE_STATEMENT_SID} /> and <SidText sid={GRANT_STATEMENT_SID} />. If you
            modified these Sids, or added users under a different Sid, they will not be included in
            this list.
          </>
        }
        emptyText="No key users selected."
        principals={principalsFor(values.userArns)}
        onEdit={() => onEdit(STEP_INDEX.users)}
      />
      <Container
        header={
          <Header
            variant="h2"
            description="Review the key policy for this key. Select Edit to make changes."
            actions={<EditButton onClick={() => onEdit(STEP_INDEX.policy)} />}
          >
            Key policy
          </Header>
        }
      >
        <JsonBlock text={policyFor(values)} label="Key policy" showCopyButton />
      </Container>
    </SpaceBetween>
  );
}
