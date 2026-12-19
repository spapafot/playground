import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type ReactNode, useState } from 'react';

import { isNotFound } from '../../../api/client';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { apigatewayPaths } from '../apigateway-paths';
import { useHttpApi, useHttpStages } from '../apigateway-queries';
import type { HttpApiDetail } from '../apigateway-types';
import { DeployHttpApiModal } from './DeployHttpApiModal';

/**
 * The console's stage control in every page header: disabled ("Stage: -") where the page does
 * not depend on a stage, otherwise a menu of the API's stages.
 */
export type StageControl =
  | { kind: 'none' }
  | { kind: 'select'; stageName: string | null; onSelect: (stageName: string) => void };

interface HttpApiLayoutProps {
  apiId: string;
  /** The page name; the API name when left out, as on API details. */
  title?: string;
  info?: ReactNode;
  stageControl?: StageControl;
  /** Actions before the stage control, such as "Delete" on API details. */
  extraActions?: ReactNode;
  /** False for pages without header actions, such as Export. */
  hasHeaderActions?: boolean;
  /** Renders the page with the loaded API, which is undefined while it loads. */
  children: (api: HttpApiDetail | undefined) => ReactNode;
}

const NO_STAGE_CONTROL: StageControl = { kind: 'none' };

export function HttpApiNotFound({ apiId }: { apiId: string }) {
  return (
    <NotFoundState
      title="API not found"
      message={`The HTTP API ${apiId} does not exist or was deleted.`}
      backHref={apigatewayPaths.apis}
      backText="Back to APIs"
    />
  );
}

function StageMenu({
  apiId,
  control,
}: {
  apiId: string;
  control: Extract<StageControl, { kind: 'select' }>;
}) {
  const { data: stages, isPending } = useHttpStages(apiId);
  return (
    <ButtonDropdown
      items={(stages ?? []).map((stage) => ({ id: stage.name, text: stage.name }))}
      loading={isPending}
      onItemClick={({ detail }) => control.onSelect(detail.id)}
    >
      {control.stageName ? `Stage: ${control.stageName}` : 'Select a stage'}
    </ButtonDropdown>
  );
}

/**
 * Frame of the HTTP API pages: the page title and the console's header actions (stage control,
 * then the primary "Deploy"). The API's sections are in the side navigation.
 */
export function HttpApiLayout({
  apiId,
  title,
  info,
  stageControl = NO_STAGE_CONTROL,
  extraActions,
  hasHeaderActions = true,
  children,
}: HttpApiLayoutProps) {
  const { data: api, error, refetch } = useHttpApi(apiId);
  const [isDeployOpen, setIsDeployOpen] = useState(false);

  if (isNotFound(error)) return <HttpApiNotFound apiId={apiId} />;

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          info={info}
          description={title ? undefined : (api?.description ?? undefined)}
          actions={
            hasHeaderActions && (
              <SpaceBetween direction="horizontal" size="xs">
                {extraActions}
                {stageControl.kind === 'select' ? (
                  <StageMenu apiId={apiId} control={stageControl} />
                ) : (
                  <ButtonDropdown items={[]} disabled>
                    Stage: -
                  </ButtonDropdown>
                )}
                <Button variant="primary" onClick={() => setIsDeployOpen(true)}>
                  Deploy
                </Button>
              </SpaceBetween>
            )
          }
        >
          {title ?? api?.name ?? apiId}
        </Header>
      }
    >
      <SpaceBetween size="l">
        {error && (
          <ResourceErrorAlert error={error} resourceLabel="API" onRetry={() => void refetch()} />
        )}
        {children(api)}
      </SpaceBetween>
      {isDeployOpen && (
        <DeployHttpApiModal
          apiId={apiId}
          preferredStageName={stageControl.kind === 'select' ? stageControl.stageName : null}
          onDismiss={() => setIsDeployOpen(false)}
        />
      )}
    </ContentLayout>
  );
}
