import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Grid from '@cloudscape-design/components/grid';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Toggle from '@cloudscape-design/components/toggle';
import TreeView from '@cloudscape-design/components/tree-view';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { saveFailure, useLoadedState } from '../../../api/use-loaded-state';
import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../config';
import {
  apigatewayKeys,
  type RouteSettingsChange,
  useApigatewayAccount,
  useDeleteRouteSettings,
  useHttpStages,
  useUpdateRouteSettings,
} from '../apigateway-queries';
import type { HttpRouteSettings, HttpStage } from '../apigateway-types';
import { StageMetricsCharts } from '../http-metrics/StageMetricsCharts';
import { ConfirmDeleteModal } from '../rest-api/ConfirmDeleteModal';
import { useFormFlash } from '../../../shell/use-form-flash';
import { HttpApiLayout } from './HttpApiLayout';
import {
  buildRouteSettingsTree,
  findRouteSettings,
  formatLimit,
  isThrottlingOn,
  type RouteSettingsNode,
} from './route-settings-model';
import { EditMetricsModal, EditThrottlingModal } from './RouteSettingsModals';
import { findShownStage, useStageSelection } from './stage-search-params';

type SettingsKind = 'throttling' | 'metrics';

const TREE_COLUMNS = { colspan: { default: 12, m: 4 } };
const DETAIL_COLUMNS = { colspan: { default: 12, m: 8 } };
const LIMIT_COLUMNS = 2;
const ROUTE_SETTINGS_DOCUMENTATION_URL =
  'https://docs.aws.amazon.com/apigatewayv2/latest/api-reference/apis-apiid-stages-stagename.html#apis-apiid-stages-stagename-model-routesettings';

const TEXT = {
  throttling: {
    page: 'Throttling',
    selectedTitle: 'Selected route throttling',
    selectedDescription:
      'This throttling limit applies to the selected route. This overrides the default route throttling.',
    defaultTitle: 'Default route throttling',
    defaultDescription:
      'This throttling limit applies to each route in the stage except those defined for specific routes.',
  },
  metrics: {
    page: 'Metrics',
    selectedTitle: 'Selected route metrics',
    selectedDescription: (
      <>
        Enable (or disable) metrics for specific route in this stage. This overrides default route
        metrics.
        <br />
        May incur CloudWatch fees.
      </>
    ),
    defaultTitle: 'Default route metrics',
    defaultDescription:
      'Enable route metrics by default for this stage. May incur CloudWatch fees.',
  },
} as const;

function LearnMoreLink() {
  return (
    <Link href={ROUTE_SETTINGS_DOCUMENTATION_URL} external>
      Learn more
    </Link>
  );
}

function RouteSettingsTree({
  apiName,
  stage,
  selectedRouteKey,
  onSelect,
}: {
  apiName: string;
  stage: HttpStage;
  selectedRouteKey: string | null;
  onSelect: (routeKey: string) => void;
}) {
  const [filteringText, setFilteringText] = useState('');
  const nodes = buildRouteSettingsTree(stage.routeSettings, filteringText);
  const [collapsedIds, setCollapsedIds] = useState<string[]>([]);
  const expandedIds = nodes
    .filter((node) => node.children && !collapsedIds.includes(node.id))
    .map((node) => node.id);

  function renderNode(node: RouteSettingsNode) {
    const { routeKey } = node;
    if (routeKey === undefined) return { content: node.label };
    if (routeKey === selectedRouteKey) {
      return { content: <Box fontWeight="bold">{node.label}</Box> };
    }
    return {
      content: (
        <Button variant="inline-link" ariaLabel={routeKey} onClick={() => onSelect(routeKey)}>
          {node.label}
        </Button>
      ),
    };
  }

  return (
    <Container
      header={
        <SpaceBetween size="xs">
          <Header
            variant="h2"
            description={
              <>
                {/* The description is a paragraph, so each line is a block span */}
                <Box variant="span" display="block">
                  Routes that have custom settings appear here.
                </Box>
                <Box variant="span" display="block" margin={{ top: 'xs' }}>
                  Use the CLI or an SDK to create custom route settings. <LearnMoreLink />
                </Box>
              </>
            }
          >
            Route settings on stage
          </Header>
          <Input
            type="search"
            value={filteringText}
            placeholder="Search"
            ariaLabel="Search"
            onChange={({ detail }) => setFilteringText(detail.value)}
          />
        </SpaceBetween>
      }
    >
      <TreeView
        ariaLabel={`Routes for ${apiName}`}
        items={nodes}
        getItemId={(node) => node.id}
        getItemChildren={(node) => node.children}
        renderItem={renderNode}
        expandedItems={expandedIds}
        onItemToggle={({ detail }) =>
          setCollapsedIds((ids) =>
            detail.expanded ? ids.filter((id) => id !== detail.id) : [...ids, detail.id],
          )
        }
      />
    </Container>
  );
}

/** Two columns without dividers, as the console lays out burst and rate limits. */
function LimitColumns({ burstLimit, rateLimit }: { burstLimit: string; rateLimit: string }) {
  return (
    <ColumnLayout columns={LIMIT_COLUMNS}>
      <div>
        <Box variant="awsui-key-label">Burst limit</Box>
        <div>{burstLimit}</div>
      </div>
      <div>
        <Box variant="awsui-key-label">Rate limit</Box>
        <div>{rateLimit}</div>
      </div>
    </ColumnLayout>
  );
}

function SettingsValues({ kind, settings }: { kind: SettingsKind; settings: HttpRouteSettings }) {
  if (kind === 'metrics') {
    return (
      <FormField label="Detailed route metrics">
        <Toggle
          checked={settings.detailedMetricsEnabled}
          disabled
          ariaLabel="Detailed route metrics"
        />
      </FormField>
    );
  }
  return (
    <LimitColumns
      burstLimit={formatLimit(settings.throttlingBurstLimit)}
      rateLimit={formatLimit(settings.throttlingRateLimit)}
    />
  );
}

interface SettingsEditorProps {
  kind: SettingsKind;
  apiId: string;
  stage: HttpStage;
  /** The route whose own settings change; the stage's default route settings when left out. */
  routeKey?: string;
  onDismiss: () => void;
}

function SettingsEditor({ kind, apiId, stage, routeKey, onDismiss }: SettingsEditorProps) {
  const stageName = stage.name;
  const flash = useFormFlash('apigateway-http-api-settings-editor');
  const updateSettings = useUpdateRouteSettings(apiId);
  const {
    state: stages,
    hasChanged,
    reloadAfter,
  } = useLoadedState<HttpStage[]>(apigatewayKeys.httpStages(apiId), [stage]);
  const stored = findRouteSettings(
    stages.find(({ name }) => name === stageName),
    routeKey,
  );
  const subject =
    routeKey === undefined
      ? `the default route ${kind} of stage ${stageName}`
      : `the ${kind} of route ${routeKey}`;

  function save(input: RouteSettingsChange['input']): void {
    updateSettings.mutate(
      { stageName, routeKey, input },
      {
        onSuccess: () => {
          flash.reportSuccess(`Successfully updated ${subject}.`);
          onDismiss();
        },
        onError: (error) => void reloadAfter(error),
      },
    );
  }

  const error = saveFailure(updateSettings.error, `Failed to update ${subject}`);
  const header = `Edit ${(routeKey === undefined ? TEXT[kind].defaultTitle : TEXT[kind].selectedTitle).toLowerCase()}`;
  if (kind === 'metrics') {
    return (
      <EditMetricsModal
        header={header}
        settings={stored}
        saving={updateSettings.isPending}
        error={error}
        onSave={(detailedMetricsEnabled) => save({ detailedMetricsEnabled })}
        onDismiss={onDismiss}
      />
    );
  }
  return (
    <EditThrottlingModal
      header={header}
      setting={`${subject.charAt(0).toUpperCase()}${subject.slice(1)}`}
      stored={stored}
      hasChanged={hasChanged}
      saving={updateSettings.isPending}
      error={error}
      onSave={(throttling) =>
        save({
          throttling,
          ...(throttling && { loaded: { throttling: isThrottlingOn(stored) } }),
        })
      }
      onDismiss={onDismiss}
    />
  );
}

/** Which settings the edit dialog changes: the default ones without a route key. */
interface EditedSettings {
  routeKey?: string;
}

function SettingsPanels({
  kind,
  apiId,
  stage,
  selectedRouteKey,
  onRouteDeleted,
}: {
  kind: SettingsKind;
  apiId: string;
  stage: HttpStage;
  selectedRouteKey: string | null;
  onRouteDeleted: () => void;
}) {
  const flash = useFormFlash('apigateway-http-api-settings-panels');
  const deleteSettings = useDeleteRouteSettings(apiId);
  // Kept apart from the selection, which the refreshed list can drop before the dialog is done
  const [edited, setEdited] = useState<EditedSettings | null>(null);
  const [deletingRouteKey, setDeletingRouteKey] = useState<string | null>(null);
  const text = TEXT[kind];
  const selected = stage.routeSettings.find((entry) => entry.routeKey === selectedRouteKey);

  function confirmDelete(routeKey: string): void {
    deleteSettings.mutate(
      { stageName: stage.name, routeKey },
      {
        onSuccess: () => {
          flash.reportSuccess(`Successfully deleted the settings of ${routeKey}.`);
          onRouteDeleted();
        },
        onError: (error) =>
          flash.reportFailure(error, `Failed to delete the settings of ${routeKey}`),
        onSettled: () => setDeletingRouteKey(null),
      },
    );
  }

  // Stacked containers join into one block, as on the console, so no spacing between them
  return (
    <div>
      <Container
        variant="stacked"
        header={
          <Header
            variant="h2"
            description={text.selectedDescription}
            actions={
              selected && (
                <SpaceBetween direction="horizontal" size="xs">
                  <Button
                    ariaLabel="Delete route settings"
                    onClick={() => setDeletingRouteKey(selected.routeKey)}
                  >
                    Delete
                  </Button>
                  <Button
                    ariaLabel={`Edit ${text.selectedTitle.toLowerCase()}`}
                    onClick={() => setEdited({ routeKey: selected.routeKey })}
                  >
                    Edit
                  </Button>
                </SpaceBetween>
              )
            }
          >
            {text.selectedTitle}
          </Header>
        }
      >
        {selected ? (
          <SpaceBetween size="m">
            <KeyValuePairs items={[{ label: 'Route', value: selected.routeKey }]} />
            <SettingsValues kind={kind} settings={selected} />
          </SpaceBetween>
        ) : (
          <Box textAlign="center">
            <div>Please select a route to edit</div>
            <div>or</div>
            <div>
              use the CLI or SDK to create a new route setting. <LearnMoreLink />
            </div>
          </Box>
        )}
      </Container>
      <Container
        variant="stacked"
        header={
          <Header
            variant="h2"
            description={text.defaultDescription}
            actions={
              <Button
                ariaLabel={`Edit ${text.defaultTitle.toLowerCase()}`}
                onClick={() => setEdited({})}
              >
                Edit
              </Button>
            }
          >
            {text.defaultTitle}
          </Header>
        }
      >
        <SettingsValues kind={kind} settings={stage.defaultRouteSettings} />
      </Container>
      {kind === 'throttling' && <AccountThrottling />}
      {edited && (
        <SettingsEditor
          kind={kind}
          apiId={apiId}
          stage={stage}
          routeKey={edited.routeKey}
          onDismiss={() => setEdited(null)}
        />
      )}
      {deletingRouteKey !== null && (
        <ConfirmDeleteModal
          title="Delete route settings"
          loading={deleteSettings.isPending}
          onConfirm={() => confirmDelete(deletingRouteKey)}
          onDismiss={() => setDeletingRouteKey(null)}
        >
          Are you sure you want to delete the settings of the route <b>{deletingRouteKey}</b> on
          stage <b>{stage.name}</b>? Its throttling and metrics settings both go, and the route uses
          the default route settings again.
        </ConfirmDeleteModal>
      )}
    </div>
  );
}

function AccountThrottling() {
  const account = useApigatewayAccount();
  const throttling = account.data?.throttling;

  return (
    <Container
      variant="stacked"
      header={
        <Header
          variant="h2"
          description="This throttling limit applies to the account and is shared by all APIs in this region."
        >
          Account throttling
        </Header>
      }
    >
      {account.error ? (
        <ResourceErrorAlert
          error={account.error}
          resourceLabel="account throttling"
          onRetry={() => void account.refetch()}
        />
      ) : (
        <LimitColumns
          burstLimit={throttling ? formatLimit(throttling.burstLimit) : EMPTY_VALUE}
          rateLimit={throttling ? formatLimit(throttling.rateLimit) : EMPTY_VALUE}
        />
      )}
    </Container>
  );
}

/** Throttling and Metrics share one captured layout; only their texts and settings differ. */
function RouteSettingsPage({ kind }: { kind: SettingsKind }) {
  const apiId = useParams().apiId ?? '';
  const stages = useHttpStages(apiId);
  const selection = useStageSelection();
  const stage = stages.data ? findShownStage(stages.data, selection.stageName) : undefined;
  const pageName = TEXT[kind].page;

  function renderContent(apiName: string) {
    if (stages.error) {
      return (
        <ResourceErrorAlert
          error={stages.error}
          resourceLabel="stages"
          onRetry={() => void stages.refetch()}
        />
      );
    }
    if (!stages.data) return <LoadingState text="Loading stages" />;
    if (!stage) {
      return (
        <Container>
          {stages.data.length === 0 ? (
            <EmptyState
              title="No stages"
              description={`Create a stage to configure its ${kind}.`}
            />
          ) : (
            <EmptyState
              title="Stage not found"
              description={`The stage ${selection.stageName ?? ''} does not exist in this API.`}
            />
          )}
        </Container>
      );
    }
    const settings = (
      <Grid gridDefinition={[TREE_COLUMNS, DETAIL_COLUMNS]}>
        <RouteSettingsTree
          apiName={apiName}
          stage={stage}
          selectedRouteKey={selection.routeKey}
          onSelect={selection.selectRoute}
        />
        <SettingsPanels
          key={stage.name}
          kind={kind}
          apiId={apiId}
          stage={stage}
          selectedRouteKey={selection.routeKey}
          onRouteDeleted={() => selection.selectRoute(null)}
        />
      </Grid>
    );
    if (kind === 'throttling') return settings;
    return (
      <SpaceBetween size="l">
        {settings}
        <StageMetricsCharts key={stage.name} apiId={apiId} stageName={stage.name} />
      </SpaceBetween>
    );
  }

  return (
    <HttpApiLayout
      apiId={apiId}
      title={stage ? `${pageName} for ${stage.name} stage` : pageName}
      info={<InfoLink topic={pageName} />}
      stageControl={{
        kind: 'select',
        stageName: stage?.name ?? null,
        onSelect: selection.selectStage,
      }}
    >
      {(api) => renderContent(api?.name ?? apiId)}
    </HttpApiLayout>
  );
}

/** Captured with no route settings; the edit dialogs are built without a capture. */
export function HttpThrottlingPage() {
  return <RouteSettingsPage kind="throttling" />;
}

/** Captured with no route settings; the edit dialog is built without a capture. */
export function HttpMetricsPage() {
  return <RouteSettingsPage kind="metrics" />;
}
