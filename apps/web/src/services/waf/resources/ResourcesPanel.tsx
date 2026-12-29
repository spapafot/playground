import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import { useState } from 'react';

import { dialogFailure } from '../../../components/dialog-failure';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications } from '../../../shell/notifications';
import { ConfirmModal } from '../components/ConfirmModal';
import { usePanelNavigation } from '../panels/panel-navigation';
import { PanelBody } from '../panels/PanelBody';
import { wafApi } from '../waf-api';
import { RESOURCE_TYPE_LABELS } from '../waf-labels';
import { useProtectedResources, useWafSave } from '../waf-queries';
import type {
  ProtectedResource,
  ResourceCandidate,
  Scope,
  WafKey,
  WebAclDetail,
} from '../waf-types';
import { WebAclState } from '../web-acls/WebAclState';
import { BodySizeLimits } from './BodySizeLimits';
import { ResourcePickerDialog } from './ResourcePickerDialog';

const ADD_LABELS: Readonly<Record<Scope, string>> = {
  REGIONAL: 'Add regional resources',
  CLOUDFRONT: 'Add CloudFront or Amplify resources',
};

interface AddResourcesDialogProps {
  webAclKey: WafKey;
  protectedArns: readonly string[];
  onDismiss: () => void;
}

function AddResourcesDialog({ webAclKey, protectedArns, onDismiss }: AddResourcesDialogProps) {
  const { notify } = useNotifications();
  const associate = useWafSave((resources: ResourceCandidate[]) =>
    wafApi.associateResources(
      webAclKey,
      resources.map(({ arn, webAcl }) => ({ arn, webAclArn: webAcl?.arn ?? null })),
    ),
  );
  return (
    <ResourcePickerDialog
      scope={webAclKey.scope}
      excludedArns={protectedArns}
      loading={associate.isPending}
      error={dialogFailure(associate.error, 'Failed to add the resources')}
      onAdd={(resources) =>
        associate.mutate(resources, {
          onSuccess: () => {
            const names = resources.map(({ name }) => name).join(', ');
            notify({ type: 'success', content: `${webAclKey.name} now protects ${names}.` });
            onDismiss();
          },
        })
      }
      onDismiss={onDismiss}
    />
  );
}

interface DisassociateDialogProps {
  webAclKey: WafKey;
  resource: ProtectedResource;
  onDismiss: () => void;
}

function DisassociateDialog({ webAclKey, resource, onDismiss }: DisassociateDialogProps) {
  const { notify } = useNotifications();
  const disassociate = useWafSave((arn: string) => wafApi.disassociateResource(webAclKey, arn));
  const name = resource.name ?? resource.arn;
  return (
    <ConfirmModal
      title="Disassociate resource"
      confirmLabel="Disassociate"
      loading={disassociate.isPending}
      error={dialogFailure(disassociate.error, `Failed to disassociate ${name}`)}
      onConfirm={() =>
        disassociate.mutate(resource.arn, {
          onSuccess: () => {
            notify({ type: 'success', content: `${webAclKey.name} no longer protects ${name}.` });
            onDismiss();
          },
        })
      }
      onDismiss={onDismiss}
    >
      Are you sure you want to disassociate <b>{name}</b>? AWS WAF then no longer checks its
      requests.
    </ConfirmModal>
  );
}

interface ResourceListProps {
  webAcl: WebAclDetail;
  resources: readonly ProtectedResource[];
}

function ResourceList({ webAcl, resources }: ResourceListProps) {
  const { open } = usePanelNavigation();
  const [selectedArn, setSelectedArn] = useState<string | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [disassociated, setDisassociated] = useState<ProtectedResource | null>(null);
  // A refreshed list can have lost the resource
  const selected = resources.find(({ arn }) => arn === selectedArn);
  const hasDeletedResource = resources.some(({ name }) => name === null);

  return (
    <PanelBody
      footer={
        <SpaceBetween direction="horizontal" size="xs">
          <Button variant="link" onClick={() => open()}>
            Cancel
          </Button>
          <Button disabled={!selected} onClick={() => setDisassociated(selected ?? null)}>
            Disassociate
          </Button>
          <Button onClick={() => setIsAdding(true)}>{ADD_LABELS[webAcl.scope]}</Button>
        </SpaceBetween>
      }
    >
      <Container>
        {resources.length === 0 ? (
          <Box color="text-status-inactive">No resources</Box>
        ) : (
          <RadioGroup
            ariaLabel="Resources"
            value={selected?.arn ?? null}
            items={resources.map(({ arn, name, type }) => ({
              value: arn,
              label: name ?? arn,
              description: name
                ? RESOURCE_TYPE_LABELS[type]
                : `${RESOURCE_TYPE_LABELS[type]} that no longer exists`,
              disabled: name === null,
            }))}
            onChange={({ detail }) => setSelectedArn(detail.value)}
          />
        )}
      </Container>
      {hasDeletedResource && (
        <Alert type="warning" header="A protected resource no longer exists">
          The emulator keeps the association of a deleted resource and refuses to remove it, so this
          protection pack (web ACL) can&apos;t be deleted until the emulator starts again. On AWS
          the association goes away with the resource.
        </Alert>
      )}
      <BodySizeLimits webAcl={webAcl} resources={resources} />
      {isAdding && (
        <AddResourcesDialog
          webAclKey={webAcl}
          protectedArns={resources.map(({ arn }) => arn)}
          onDismiss={() => setIsAdding(false)}
        />
      )}
      {disassociated && (
        <DisassociateDialog
          webAclKey={webAcl}
          resource={disassociated}
          onDismiss={() => setDisassociated(null)}
        />
      )}
    </PanelBody>
  );
}

/** The resources whose requests the web ACL checks. */
export function ResourcesPanel({ webAclKey }: { webAclKey: WafKey }) {
  const resources = useProtectedResources(webAclKey);
  return (
    <PanelBody back={{ text: webAclKey.name }}>
      <WebAclState webAclKey={webAclKey}>
        {(webAcl) => {
          if (resources.error) {
            return (
              <ResourceErrorAlert
                error={resources.error}
                resourceLabel="the protected resources"
                onRetry={() => void resources.refetch()}
              />
            );
          }
          return resources.data ? (
            <ResourceList webAcl={webAcl} resources={resources.data} />
          ) : (
            <StatusIndicator type="loading">Loading resources</StatusIndicator>
          );
        }}
      </WebAclState>
    </PanelBody>
  );
}
