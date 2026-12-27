import { Alert, Button, Text } from '@aws-amplify/ui-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';

import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { cloudwatchPaths } from '../../cloudwatch/cloudwatch-paths';
import { AppPage, type AppPageContentProps } from '../hosting/AppPage';
import { AMPLIFY_DOCS } from '../hosting/amplify-docs';
import {
  AmplifyDialog,
  AmplifyTable,
  ErrorState,
  ExternalLink,
  Icon,
  PageHeading,
  StatusLabel,
  useAmplifyToast,
  type AmplifyTableColumn,
} from '../ui';
import { alarmCondition, alarmState, formatDateTime } from './alarm-format';
import { CreateAlarmDialog } from './CreateAlarmDialog';
import { useAlarms, useDeleteAlarms } from './monitoring-queries';
import type { AmplifyAlarm } from './monitoring-types';

const COLUMNS: readonly AmplifyTableColumn<AmplifyAlarm>[] = [
  {
    id: 'alarmName',
    header: 'Alarm name',
    cell: (alarm) => alarm.alarmName,
    sortValue: (alarm) => alarm.alarmName,
  },
  {
    id: 'state',
    header: 'State',
    cell: (alarm) => {
      const state = alarmState(alarm.state);
      return <StatusLabel status={state.status}>{state.label}</StatusLabel>;
    },
    sortValue: (alarm) => alarmState(alarm.state).label,
  },
  {
    id: 'stateUpdated',
    header: 'Last state update',
    cell: (alarm) => formatDateTime(alarm.stateUpdatedTimestamp),
    sortValue: (alarm) => alarm.stateUpdatedTimestamp,
  },
  {
    id: 'conditions',
    header: 'Conditions',
    cell: (alarm) => alarmCondition(alarm),
    sortValue: (alarm) => alarmCondition(alarm),
  },
  {
    id: 'moreOptions',
    header: 'More options',
    cell: (alarm) => (
      <Link className="amplify-link" to={cloudwatchPaths.alarm(alarm.alarmName)}>
        View in CloudWatch
      </Link>
    ),
  },
];

/** Alarms (capture 29): the CloudWatch alarms on the app's AWS/AmplifyHosting metrics. */
export function AlarmsPage() {
  return <AppPage crumbs={[{ text: 'Monitoring: Alarms' }]} content={Alarms} />;
}

function Alarms({ app }: AppPageContentProps) {
  const appId = app.appId;
  const alarms = useAlarms(appId);
  const [selected, setSelected] = useState<string[]>([]);
  const [isCreating, setIsCreating] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const known = new Set((alarms.data ?? []).map((alarm) => alarm.alarmName));
  const selectedNames = selected.filter((name) => known.has(name));

  return (
    <div className="pg-amh-stack">
      <PageHeading
        title="Alarms"
        description={
          <>
            Amplify integrates with Amazon CloudWatch, providing the ability to configure automated
            alerts on your app&apos;s health and performance metrics.{' '}
            <ExternalLink href={AMPLIFY_DOCS.alarms}>Learn more</ExternalLink>
          </>
        }
        actions={
          <>
            <Button
              aria-label="Refresh alarms"
              isLoading={alarms.isFetching}
              onClick={() => void alarms.refetch()}
            >
              <Icon name="refresh-cw" size={16} />
            </Button>
            <Button isDisabled={selectedNames.length === 0} onClick={() => setIsDeleting(true)}>
              Delete
            </Button>
            <Button variation="primary" onClick={() => setIsCreating(true)}>
              Create alarm
            </Button>
          </>
        }
      />
      {alarms.isError ? (
        <ErrorState
          heading="Failed to load alarms"
          error={alarms.error}
          onRetry={() => void alarms.refetch()}
        />
      ) : (
        <AmplifyTable<AmplifyAlarm>
          look="mrt"
          showRowsPerPage={false}
          ariaLabel="Alarms"
          columns={COLUMNS}
          items={alarms.data ?? []}
          getRowId={(alarm) => alarm.alarmName}
          getRowLabel={(alarm) => alarm.alarmName}
          selection="multi"
          selectedIds={selectedNames}
          onSelectionChange={setSelected}
          loading={alarms.isPending}
          loadingText="Loading alarms"
        />
      )}
      {isCreating && <CreateAlarmDialog appId={appId} onClose={() => setIsCreating(false)} />}
      {isDeleting && (
        <DeleteAlarmsDialog
          appId={appId}
          alarmNames={selectedNames}
          onClose={(deleted) => {
            setIsDeleting(false);
            if (deleted) {
              setSelected([]);
            }
          }}
        />
      )}
    </div>
  );
}

interface DeleteAlarmsDialogProps {
  appId: string;
  alarmNames: string[];
  onClose: (deleted: boolean) => void;
}

function DeleteAlarmsDialog({ appId, alarmNames, onClose }: DeleteAlarmsDialogProps) {
  const toast = useAmplifyToast();
  const remove = useDeleteAlarms(appId);
  return (
    <AmplifyDialog
      open
      onClose={() => onClose(false)}
      heading="Delete alarms?"
      footer={
        <>
          <Button onClick={() => onClose(false)}>Cancel</Button>
          <DoubleClickGuard>
            <Button
              variation="destructive"
              isLoading={remove.isPending}
              onClick={() =>
                remove.mutate(alarmNames, {
                  onSuccess: () => {
                    toast.show({
                      type: 'success',
                      message: `Successfully deleted ${alarmNames.length} alarm(s).`,
                    });
                    onClose(true);
                  },
                })
              }
            >
              Delete
            </Button>
          </DoubleClickGuard>
        </>
      }
    >
      <div className="pg-amh-stack pg-amh-stack--medium">
        <Text>These alarms are deleted. The SNS topics they notify stay.</Text>
        <ul className="pg-amh-list">
          {alarmNames.map((name) => (
            <li key={name}>{name}</li>
          ))}
        </ul>
        {remove.isError && (
          <Alert variation="error" heading="Failed to delete the alarms">
            {remove.error.message}
          </Alert>
        )}
      </div>
    </AmplifyDialog>
  );
}
