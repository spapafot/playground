import Button from '@cloudscape-design/components/button';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { InfoLink } from '../../../../components/InfoLink';
import type { UserPoolDetail } from '../../cognito-types';
import { type AuthenticationEditPage, authenticationPaths } from '../authentication-paths';
import { PoolSettingsContent } from '../components/PoolSettingsContent';

interface MessageTemplateRow {
  id: string;
  type: string;
  delivery: string;
  editPage: AuthenticationEditPage;
}

const MESSAGE_TEMPLATES: readonly MessageTemplateRow[] = [
  {
    id: 'verification',
    type: 'Verification message',
    delivery: 'SMS; Email',
    editPage: 'verificationMessage',
  },
  {
    id: 'invitation',
    type: 'Invitation message',
    delivery: 'SMS; Email',
    editPage: 'invitationMessage',
  },
  { id: 'mfa', type: 'MFA message', delivery: 'SMS', editPage: 'mfaMessage' },
];

const COLUMNS: TableProps.ColumnDefinition<MessageTemplateRow>[] = [
  { id: 'type', header: 'Message type', cell: (row) => row.type },
  { id: 'delivery', header: 'Message delivery', cell: (row) => row.delivery },
];

function MessageTemplatesTable({ pool }: { pool: UserPoolDetail }) {
  const navigate = useNavigate();
  const [selected, setSelected] = useState<MessageTemplateRow[]>([]);
  const [selectedRow] = selected;
  return (
    <Table
      items={[...MESSAGE_TEMPLATES]}
      columnDefinitions={COLUMNS}
      trackBy="id"
      selectionType="single"
      selectedItems={selected}
      onSelectionChange={({ detail }) => setSelected(detail.selectedItems)}
      ariaLabels={{
        selectionGroupLabel: 'Items selection',
        itemSelectionLabel: (_selection, row) => `Select ${row.type}`,
        allItemsSelectionLabel: () => 'Select all',
      }}
      variant="container"
      header={
        <Header
          variant="h2"
          counter={`(${MESSAGE_TEMPLATES.length})`}
          info={<InfoLink topic="Message templates" />}
          description="Customize the messages that Cognito sends to users."
          actions={
            <Button
              ariaLabel="Edit Message templates"
              disabled={!selectedRow}
              onClick={() =>
                selectedRow && navigate(authenticationPaths.edit(pool.id, selectedRow.editPage))
              }
            >
              Edit
            </Button>
          }
        >
          Message templates
        </Header>
      }
    />
  );
}

export function MessageTemplatesPage() {
  const { poolId = '' } = useParams();
  return (
    <ContentLayout header={<Header variant="h1">Message templates</Header>}>
      <PoolSettingsContent poolId={poolId}>
        {(pool) => <MessageTemplatesTable pool={pool} />}
      </PoolSettingsContent>
    </ContentLayout>
  );
}
