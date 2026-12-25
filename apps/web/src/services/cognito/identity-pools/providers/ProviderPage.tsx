import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { InfoLink } from '../../../../components/InfoLink';
import { ATTRIBUTES_DESCRIPTION, ROLE_SETTINGS_DESCRIPTION } from '../fields/ProviderFields';
import type { ConnectedProvider, IdentityPoolDetail } from '../identity-pool-types';
import { identityPoolsPaths } from '../identity-pools-paths';
import { IdentityPoolContent, ProviderContent } from '../pool/IdentityPoolContent';
import { OpenedPoolDialog } from '../pool/OpenedPoolDialog';
import { providerName, SOCIAL_PROVIDERS, sourceOf } from '../provider-sources';
import { claimMappingItems, providerDetailItems, roleSettingsItems } from '../provider-summary';
import { DeleteProviderModal } from './DeleteProviderModal';
import { EditAppIdModal } from './EditAppIdModal';

const DETAIL_COLUMNS = 3;

type OpenDialog = 'delete' | 'app-id' | null;

function Provider({ pool, provider }: { pool: IdentityPoolDetail; provider: ConnectedProvider }) {
  const navigate = useNavigate();
  const [openDialog, setOpenDialog] = useState<OpenDialog>(null);
  const source = sourceOf(provider.kind);
  const isDeveloper = provider.kind === 'developer';
  const isSocial = 'appId' in provider;

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          description={source.label}
          actions={
            isDeveloper ? undefined : (
              <Button onClick={() => setOpenDialog('delete')}>Delete identity provider</Button>
            )
          }
        >
          {providerName(provider)}
        </Header>
      }
    >
      <SpaceBetween size="l">
        {isDeveloper && (
          <Alert type="info">
            The name of a custom developer provider cannot be changed or deleted. Its users get the
            default authenticated role of the identity pool.
          </Alert>
        )}
        <Container
          header={
            <Header
              variant="h2"
              actions={
                isSocial && (
                  <Button
                    ariaLabel="Edit identity provider details"
                    onClick={() => setOpenDialog('app-id')}
                  >
                    Edit
                  </Button>
                )
              }
            >
              Identity provider details
            </Header>
          }
        >
          <KeyValuePairs columns={DETAIL_COLUMNS} items={providerDetailItems(provider)} />
        </Container>
        {!isDeveloper && (
          <Container
            header={
              <Header
                variant="h2"
                info={<InfoLink topic="Role settings" />}
                description={ROLE_SETTINGS_DESCRIPTION}
                actions={
                  <Button
                    ariaLabel="Edit role settings"
                    onClick={() =>
                      navigate(identityPoolsPaths.editRoleSettings(pool.id, provider.key))
                    }
                  >
                    Edit
                  </Button>
                }
              >
                Role settings
              </Header>
            }
          >
            <KeyValuePairs
              columns={DETAIL_COLUMNS}
              items={roleSettingsItems(provider.roleMapping)}
            />
          </Container>
        )}
        {!isDeveloper && (
          <Container
            header={
              <Header
                variant="h2"
                info={<InfoLink topic="Attributes for access control" />}
                description={ATTRIBUTES_DESCRIPTION}
                actions={
                  <Button
                    ariaLabel="Edit attributes for access control"
                    onClick={() =>
                      navigate(identityPoolsPaths.editAttributes(pool.id, provider.key))
                    }
                  >
                    Edit
                  </Button>
                }
              >
                Attributes for access control
              </Header>
            }
          >
            <KeyValuePairs
              columns={DETAIL_COLUMNS}
              items={claimMappingItems(provider.claimMapping)}
            />
          </Container>
        )}
      </SpaceBetween>
      {openDialog === 'delete' && (
        <DeleteProviderModal
          pool={pool}
          provider={provider}
          onDismiss={() => setOpenDialog(null)}
          onDeleted={() => navigate(identityPoolsPaths.pool(pool.id))}
        />
      )}
      {openDialog === 'app-id' && isSocial && (
        <OpenedPoolDialog
          id={pool.id}
          header={`Edit ${SOCIAL_PROVIDERS[provider.kind].idLabel}`}
          onDismiss={() => setOpenDialog(null)}
        >
          {(opened) => (
            <EditAppIdModal
              pool={opened}
              kind={provider.kind}
              onDismiss={() => setOpenDialog(null)}
            />
          )}
        </OpenedPoolDialog>
      )}
    </ContentLayout>
  );
}

/** Built without a capture: the wizard's sections with an Edit button each. */
export function ProviderPage() {
  const { identityPoolId = '', providerKey = '' } = useParams();
  return (
    <IdentityPoolContent id={identityPoolId}>
      {(pool) => (
        <ProviderContent pool={pool} providerKey={providerKey}>
          {(provider) => <Provider pool={pool} provider={provider} />}
        </ProviderContent>
      )}
    </IdentityPoolContent>
  );
}
