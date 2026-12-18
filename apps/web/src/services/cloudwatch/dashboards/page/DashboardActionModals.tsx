import { useNavigate } from 'react-router-dom';

import { useNotifications, useReportError } from '../../../../shell/notifications';
import { cloudwatchPaths } from '../../cloudwatch-paths';
import { parseDashboardBody } from '../dashboard-body';
import { replaceFavoriteDashboard } from '../dashboard-favorites';
import { takenNameError } from '../dashboard-name';
import { DashboardNameModal } from '../DashboardNameModal';
import { useCreateDashboard, useRenameDashboard } from '../dashboards-queries';
import { DeleteDashboardsModal } from '../DeleteDashboardsModal';
import { SourceEditorModal } from '../editors/SourceEditorModal';
import type { ParsedDashboard } from '../dashboard-body';
import type { DashboardAction } from './DashboardHeader';

const SOURCE_INDENT = 2;

interface DashboardActionModalsProps {
  action: DashboardAction;
  name: string;
  /** The body as it is now, unsaved changes included. */
  currentBody: string;
  onApplySource: (dashboard: ParsedDashboard) => void;
  onDismiss: () => void;
}

/** The dialogs of the dashboard's Actions menu (built without a capture). */
export function DashboardActionModals({
  action,
  name,
  currentBody,
  onApplySource,
  onDismiss,
}: DashboardActionModalsProps) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createDashboard = useCreateDashboard();
  const renameDashboard = useRenameDashboard();

  switch (action) {
    case 'save-as':
      return (
        <DashboardNameModal
          header="Save dashboard as"
          submitText="Save"
          initialName={`${name}-copy`}
          isSubmitting={createDashboard.isPending}
          serverError={
            createDashboard.variables &&
            takenNameError(createDashboard.error, createDashboard.variables.name)
          }
          onNameChange={() => createDashboard.reset()}
          onDismiss={onDismiss}
          onSubmit={(newName) =>
            createDashboard.mutate(
              { name: newName, body: currentBody },
              {
                onSuccess: (dashboard) => {
                  notify({
                    type: 'success',
                    content: `Successfully saved dashboard ${dashboard.name}.`,
                  });
                  onDismiss();
                  navigate(cloudwatchPaths.dashboard(dashboard.name));
                },
                onError: (error) => {
                  if (!takenNameError(error, newName)) {
                    reportError(error, `Failed to save dashboard ${newName}`);
                  }
                },
              },
            )
          }
        />
      );
    case 'rename':
      return (
        <DashboardNameModal
          header="Rename dashboard"
          submitText="Rename"
          initialName={name}
          isSubmitting={renameDashboard.isPending}
          serverError={
            renameDashboard.variables &&
            takenNameError(renameDashboard.error, renameDashboard.variables.newName)
          }
          onNameChange={() => renameDashboard.reset()}
          onDismiss={onDismiss}
          onSubmit={(newName) => {
            if (newName === name) {
              onDismiss();
              return;
            }
            renameDashboard.mutate(
              { name, newName },
              {
                onSuccess: (dashboard) => {
                  replaceFavoriteDashboard(name, dashboard.name);
                  notify({
                    type: 'success',
                    content: `Successfully renamed dashboard ${name} to ${dashboard.name}.`,
                  });
                  onDismiss();
                  navigate(cloudwatchPaths.dashboard(dashboard.name), { replace: true });
                },
                onError: (error) => {
                  if (!takenNameError(error, newName)) {
                    reportError(error, `Failed to rename dashboard ${name}`);
                  }
                },
              },
            );
          }}
        />
      );
    case 'delete':
      return (
        <DeleteDashboardsModal
          dashboardNames={[name]}
          onDismiss={onDismiss}
          onDeleted={(deletedNames) => {
            if (!deletedNames.includes(name)) return;
            replaceFavoriteDashboard(name, null);
            navigate(cloudwatchPaths.dashboards);
          }}
        />
      );
    case 'source':
      return (
        <SourceEditorModal
          header="View/edit source"
          description="The dashboard body as CloudWatch stores it. Changes apply when you choose Update, and are kept when you save the dashboard."
          initialSource={prettyBody(currentBody)}
          submitText="Update"
          ariaLabel="Dashboard source"
          onDismiss={onDismiss}
          onSubmit={(source) => {
            const parsed = parseDashboardBody(source);
            if (!parsed.ok) return parsed.error;
            onApplySource(parsed.dashboard);
            onDismiss();
            return null;
          }}
        />
      );
  }
}

function prettyBody(body: string): string {
  try {
    return JSON.stringify(JSON.parse(body), null, SOURCE_INDENT);
  } catch {
    return body;
  }
}
