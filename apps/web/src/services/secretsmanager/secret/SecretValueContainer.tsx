import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import Tabs from '@cloudscape-design/components/tabs';
import { type ReactNode, useState } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import { JsonBlock } from '../../../components/JsonBlock';
import { EMPTY_VALUE } from '../../../config';
import { formatJsonForDisplay, parseKeyValueRows } from '../secret-value';
import { useRetrieveSecretValue } from '../secretsmanager-queries';
import type { SecretValue } from '../secretsmanager-types';
import { EditSecretValueModal } from './EditSecretValueModal';
import { ownedActionReason, type SecretRestrictions } from './secret-restrictions';

type ValueTab = 'key-value' | 'plaintext';

function SecretValueView({ value }: { value: SecretValue }) {
  const [activeTab, setActiveTab] = useState<ValueTab>('key-value');

  if (value.isBinary) {
    return <Box variant="p">This secret holds binary data, which the console does not show.</Box>;
  }
  if (value.secretString === null) return <Box variant="p">{EMPTY_VALUE}</Box>;

  const rows = parseKeyValueRows(value.secretString);
  const plaintextTab = {
    id: 'plaintext',
    label: 'Plaintext',
    content: <JsonBlock text={formatJsonForDisplay(value.secretString)} label="Secret value" />,
  };
  if (rows === null) return <Tabs activeTabId="plaintext" tabs={[plaintextTab]} />;

  return (
    <Tabs
      activeTabId={activeTab}
      onChange={({ detail }) => setActiveTab(detail.activeTabId as ValueTab)}
      tabs={[
        {
          id: 'key-value',
          label: 'Key/value',
          content: (
            <Table
              variant="embedded"
              items={rows}
              trackBy="key"
              ariaLabels={{ tableLabel: 'Secret key/value pairs' }}
              columnDefinitions={[
                { id: 'key', header: 'Secret key', cell: (row) => row.key, isRowHeader: true },
                { id: 'value', header: 'Secret value', cell: (row) => row.value || EMPTY_VALUE },
              ]}
            />
          ),
        },
        plaintextTab,
      ]}
    />
  );
}

interface SecretValueContainerProps {
  secretName: string;
  restrictions: SecretRestrictions;
}

/**
 * "Secret value": nothing is read until "Retrieve secret value". The value lives only in this
 * component's mutation state, so it is never cached, and "Hide secret value" drops it.
 */
export function SecretValueContainer({ secretName, restrictions }: SecretValueContainerProps) {
  const retrieve = useRetrieveSecretValue(secretName);
  const [isEditing, setIsEditing] = useState(false);
  const value = retrieve.data;
  const retrieveReason = restrictions.deletionReason;
  const editReason = ownedActionReason(restrictions);

  const actions = value ? (
    <SpaceBetween direction="horizontal" size="xs">
      <Button onClick={() => retrieve.reset()}>Hide secret value</Button>
      <Button
        disabled={editReason !== undefined}
        disabledReason={editReason}
        onClick={() => setIsEditing(true)}
      >
        Edit
      </Button>
    </SpaceBetween>
  ) : (
    <Button
      loading={retrieve.isPending}
      disabled={retrieveReason !== undefined}
      disabledReason={retrieveReason}
      onClick={() => retrieve.mutate()}
    >
      Retrieve secret value
    </Button>
  );

  let body: ReactNode = null;
  if (retrieve.error) {
    body = (
      <Alert type="error" header="Failed to retrieve the secret value">
        {retrieve.error.message}
      </Alert>
    );
  } else if (value) {
    body = <SecretValueView value={value} />;
  }

  return (
    <>
      <Container
        header={
          <Header
            variant="h2"
            info={<InfoLink topic="Secret value" />}
            description="Retrieve and view the secret value."
            actions={actions}
          >
            Secret value
          </Header>
        }
      >
        {body}
      </Container>
      {isEditing && value && (
        <EditSecretValueModal
          secretName={secretName}
          secretString={value.secretString}
          onDismiss={() => setIsEditing(false)}
          onSaved={() => {
            setIsEditing(false);
            retrieve.mutate();
          }}
        />
      )}
    </>
  );
}
