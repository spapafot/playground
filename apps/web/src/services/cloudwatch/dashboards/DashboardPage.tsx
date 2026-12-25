import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';

import { isChangedSinceOpened, isNotFound } from '../../../api/client';
import { ChangedElsewhereAlert } from '../../../components/ChangedElsewhereAlert';
import { EmptyState } from '../../../components/EmptyState';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { isSameJson } from '../../../utils/json';
import { cloudwatchPaths } from '../cloudwatch-paths';
import { recordRecentDashboard } from '../navigation/recent-dashboards';
import { relativeRange, type GraphTimeRange } from '../time-range/graph-time-range';
import {
  parseDashboardBody,
  parseWidgets,
  serializeDashboardBody,
  type ParsedDashboard,
} from './dashboard-body';
import { duplicateWidget, placeWidget, removeWidget } from './dashboard-edits';
import { DashboardGrid, type WidgetAction } from './DashboardGrid';
import type { DashboardDetail } from './dashboards-api';
import { dashboardsQueryKeys, useDashboard, useSaveDashboard } from './dashboards-queries';
import type { JsonObject } from './json-values';
import { DashboardActionModals } from './page/DashboardActionModals';
import { DashboardHeader, type DashboardAction } from './page/DashboardHeader';
import { useDashboardRefresh } from './page/use-dashboard-refresh';
import { WidgetModals, type WidgetModal } from './page/WidgetModals';
import { applyVariables, rawVariables, withVariables } from './variables/dashboard-variables';
import { useDashboardVariables } from './variables/use-dashboard-variables';
import { DashboardVariablesBar } from './variables/VariableControl';
import { VariableModals, type VariableModal } from './variables/VariableModals';

const DEFAULT_RANGE = relativeRange('3h');

interface DashboardDraft {
  rawWidgets: unknown[];
  otherFields: JsonObject;
  /** The stored body that the edits started from. The page reads it again meanwhile. */
  loadedBody: string;
  /** True once a save was refused because the dashboard was changed elsewhere. */
  isChangedElsewhere: boolean;
}

/** One custom dashboard (built without a capture): load it, then show it for editing. */
export function DashboardPage() {
  const name = useParams().dashboard ?? '';
  const dashboardQuery = useDashboard(name);
  const body = dashboardQuery.data?.body;
  const stored = useMemo(() => (body === undefined ? null : parseDashboardBody(body)), [body]);

  // Before the errors: a refresh that fails keeps the page, with its unsaved changes
  if (body !== undefined && stored?.ok) {
    // A new name starts a new editor, so a draft never moves to another dashboard
    return <DashboardEditor key={name} name={name} storedBody={body} stored={stored.dashboard} />;
  }
  if (dashboardQuery.isPending) {
    return <LoadingState text="Loading dashboard" />;
  }
  if (dashboardQuery.error) {
    return isNotFound(dashboardQuery.error) ? (
      <NotFoundState
        title="Dashboard not found"
        message={`The dashboard ${name} does not exist.`}
        backHref={cloudwatchPaths.dashboards}
        backText="View all dashboards"
      />
    ) : (
      <ResourceErrorAlert
        error={dashboardQuery.error}
        resourceLabel="dashboard"
        onRetry={() => void dashboardQuery.refetch()}
      />
    );
  }
  return (
    <Alert type="error" header="The dashboard cannot be shown">
      {stored?.ok === false ? stored.error : 'The dashboard body is missing.'}
    </Alert>
  );
}

interface DashboardEditorProps {
  name: string;
  storedBody: string;
  stored: ParsedDashboard;
}

/**
 * The widgets on the 24-column grid. Every edit (add, edit, move, resize, duplicate, delete,
 * source) changes a draft of the stored widgets; Save writes it back.
 */
function DashboardEditor({ name, storedBody, stored }: DashboardEditorProps) {
  const queryClient = useQueryClient();
  const saveDashboard = useSaveDashboard(name);
  const { notify } = useNotifications();
  const reportError = useReportError();
  const refresh = useDashboardRefresh();
  const [range, setRange] = useState<GraphTimeRange>(DEFAULT_RANGE);
  const [draft, setDraft] = useState<DashboardDraft | null>(null);
  const [widgetModal, setWidgetModal] = useState<WidgetModal | null>(null);
  const [action, setAction] = useState<DashboardAction | null>(null);
  const [variableModal, setVariableModal] = useState<VariableModal | null>(null);

  // A dashboard that loaded is a visit, listed under "Favorites and recents" in the side nav
  useEffect(() => recordRecentDashboard(name), [name]);

  const current = draft ?? stored;
  const variables = useDashboardVariables(current.otherFields);
  // The grid shows the widgets with the variables' values; edits and Save use the stored ones
  const widgets = useMemo(
    () => parseWidgets(applyVariables(current.rawWidgets, variables.variables, variables.values)),
    [current.rawWidgets, variables.variables, variables.values],
  );
  const currentBody = serializeDashboardBody(current.otherFields, current.rawWidgets);
  const hasChanges = draft !== null;

  const editDashboard = (changes: Partial<Pick<DashboardDraft, 'rawWidgets' | 'otherFields'>>) =>
    setDraft({
      rawWidgets: current.rawWidgets,
      otherFields: current.otherFields,
      loadedBody: draft?.loadedBody ?? storedBody,
      isChangedElsewhere: draft?.isChangedElsewhere ?? false,
      ...changes,
    });
  const editWidgets = (rawWidgets: unknown[]) => editDashboard({ rawWidgets });
  const editVariables = (nextVariables: unknown[]) =>
    editDashboard({ otherFields: withVariables(current.otherFields, nextVariables) });

  function onAction(dashboardAction: DashboardAction): void {
    if (dashboardAction === 'create-variable') setVariableModal({ kind: 'create' });
    else if (dashboardAction === 'manage-variables') setVariableModal({ kind: 'manage' });
    else setAction(dashboardAction);
  }

  function onWidgetAction(widgetAction: WidgetAction, index: number): void {
    switch (widgetAction) {
      case 'edit':
        setWidgetModal({ kind: 'edit', index });
        return;
      case 'edit-source':
        setWidgetModal({ kind: 'source', index });
        return;
      case 'duplicate':
        editWidgets(duplicateWidget(current.rawWidgets, index));
        return;
      case 'delete':
        editWidgets(removeWidget(current.rawWidgets, index));
        return;
    }
  }

  /** The next save replaces the body that is stored now, which the refused save had not seen. */
  function keepDraftOverNewBody(): void {
    const reloaded = queryClient.getQueryData<DashboardDetail>(dashboardsQueryKeys.dashboard(name));
    setDraft(
      (edited) =>
        edited && {
          ...edited,
          loadedBody: reloaded?.body ?? edited.loadedBody,
          isChangedElsewhere: true,
        },
    );
  }

  function save(): void {
    if (!draft) return;
    if (isSameJson(currentBody, draft.loadedBody)) {
      setDraft(null);
      return;
    }
    saveDashboard.mutate(
      { body: currentBody, loaded: draft.loadedBody },
      {
        onSuccess: (validationMessages) => {
          setDraft(null);
          notify({ type: 'success', content: `Dashboard ${name} saved.` });
          for (const validation of validationMessages) {
            notify({
              type: 'warning',
              header: 'CloudWatch returned a validation message',
              content: validation.dataPath
                ? `${validation.dataPath}: ${validation.message}`
                : validation.message,
            });
          }
        },
        onError: (error) => {
          if (isChangedSinceOpened(error)) keepDraftOverNewBody();
          else reportError(error, `Failed to save dashboard ${name}`);
        },
      },
    );
  }

  const addWidget = () => setWidgetModal({ kind: 'choose-type' });

  return (
    <SpaceBetween size="l">
      <DashboardHeader
        name={name}
        range={range}
        onRangeChange={setRange}
        autoRefreshId={refresh.autoRefreshId}
        onAutoRefreshChange={refresh.setAutoRefreshId}
        onRefresh={refresh.refresh}
        hasChanges={hasChanges}
        variableCount={variables.variables.length}
        isSaving={saveDashboard.isPending}
        onSave={save}
        onAddWidget={addWidget}
        onAction={onAction}
      />
      {draft?.isChangedElsewhere && (
        <ChangedElsewhereAlert setting="The dashboard">
          Saving again replaces the new dashboard with yours. To see the new one, discard your
          changes.
        </ChangedElsewhereAlert>
      )}
      {hasChanges && (
        <Alert type="info" action={<Button onClick={() => setDraft(null)}>Discard changes</Button>}>
          The dashboard has unsaved changes. Choose Save to keep them.
        </Alert>
      )}
      <DashboardVariablesBar states={variables.states} onChange={variables.setValue} />
      {variables.isLoading ? (
        <LoadingState text="Loading variable values" />
      ) : widgets.length === 0 ? (
        <Container>
          <EmptyState
            title="This dashboard is empty"
            description="Add a widget to graph your metrics, show text, alarms or log query results."
            action={<Button onClick={addWidget}>Add widget</Button>}
          />
        </Container>
      ) : (
        <DashboardGrid
          widgets={widgets}
          range={range}
          onPositionChange={(index, position) =>
            editWidgets(placeWidget(current.rawWidgets, index, position))
          }
          onWidgetAction={onWidgetAction}
        />
      )}
      {widgetModal && (
        <WidgetModals
          modal={widgetModal}
          rawWidgets={current.rawWidgets}
          range={range}
          onModalChange={setWidgetModal}
          onApply={editWidgets}
        />
      )}
      {variableModal && (
        <VariableModals
          modal={variableModal}
          variables={variables.variables}
          rawVariables={rawVariables(current.otherFields)}
          rawWidgets={current.rawWidgets}
          onModalChange={setVariableModal}
          onApply={editVariables}
        />
      )}
      {action && (
        <DashboardActionModals
          action={action}
          name={name}
          currentBody={currentBody}
          onApplySource={({ rawWidgets, otherFields }) =>
            editDashboard({ rawWidgets, otherFields })
          }
          onDismiss={() => setAction(null)}
        />
      )}
    </SpaceBetween>
  );
}
