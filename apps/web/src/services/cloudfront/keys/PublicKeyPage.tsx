import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import CopyToClipboard from '@cloudscape-design/components/copy-to-clipboard';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { EmptyState } from '../../../components/EmptyState';
import { RouterLink } from '../../../components/RouterLink';
import { formatDateTime } from '../../../utils/format';
import { orEmpty } from '../cloudfront-format';
import { cloudFrontPaths } from '../cloudfront-paths';
import type { PublicKeyDetail } from '../cloudfront-types';
import { LoadedResource } from '../forms/LoadedResource';
import { DeletePublicKeyModal } from './DeleteKeyModals';
import { EditPublicKeyModal } from './EditPublicKeyModal';
import { usePublicKey } from './key-queries';
import { keyTypeOf } from './key-type';
import './public-key.css';

function PublicKeyView({ publicKey }: { publicKey: PublicKeyDetail }) {
  const navigate = useNavigate();
  const [dialog, setDialog] = useState<'edit' | 'delete' | null>(null);
  const close = () => setDialog(null);
  const { id, name, description, encodedKey, createdAt, keyGroups } = publicKey;

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button onClick={() => setDialog('edit')}>Edit</Button>
              <Button onClick={() => setDialog('delete')}>Delete</Button>
            </SpaceBetween>
          }
        >
          {name || id}
        </Header>
      }
    >
      <SpaceBetween size="l">
        <Container header={<Header variant="h2">Details</Header>}>
          <KeyValuePairs
            columns={4}
            items={[
              { label: 'ID', value: <CopyableValue label="ID" value={id} /> },
              { label: 'Type', value: keyTypeOf(encodedKey) },
              { label: 'Description', value: orEmpty(description) },
              { label: 'Created', value: formatDateTime(createdAt) },
            ]}
          />
        </Container>
        <Container
          header={
            <Header
              variant="h2"
              actions={
                <CopyToClipboard
                  copyButtonText="Copy"
                  copyButtonAriaLabel="Copy key"
                  copySuccessText="Key copied"
                  copyErrorText="Failed to copy the key"
                  textToCopy={encodedKey}
                />
              }
            >
              Key
            </Header>
          }
        >
          <Box variant="code">
            <span className="cloudfront-public-key">{encodedKey}</span>
          </Box>
        </Container>
        <Table
          header={
            <Header variant="h2" counter={`(${keyGroups.length})`}>
              Key groups with this key
            </Header>
          }
          items={keyGroups}
          trackBy="id"
          wrapLines
          columnDefinitions={[
            {
              id: 'id',
              header: 'ID',
              cell: (group) => (
                <RouterLink href={cloudFrontPaths.keyGroup(group.id)}>{group.id}</RouterLink>
              ),
            },
            { id: 'name', header: 'Name', cell: (group) => orEmpty(group.name) },
          ]}
          empty={<EmptyState title="No key groups" description="No key group has this key." />}
        />
      </SpaceBetween>
      {dialog === 'edit' && <EditPublicKeyModal publicKey={publicKey} onDismiss={close} />}
      {dialog === 'delete' && (
        <DeletePublicKeyModal
          resource={publicKey}
          onDismiss={close}
          onDeleted={() => navigate(cloudFrontPaths.publicKeys)}
        />
      )}
    </ContentLayout>
  );
}

/** Built without a capture. */
export function PublicKeyPage() {
  const { publicKeyId = '' } = useParams();
  return (
    <LoadedResource
      query={usePublicKey(publicKeyId)}
      label="public key"
      id={publicKeyId}
      backHref={cloudFrontPaths.publicKeys}
      backText="View all public keys"
    >
      {(publicKey) => <PublicKeyView publicKey={publicKey} />}
    </LoadedResource>
  );
}
