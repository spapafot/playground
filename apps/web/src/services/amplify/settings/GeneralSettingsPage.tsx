import { Alert, Button, Card, Heading, Text, TextField } from '@aws-amplify/ui-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { amplifyPaths } from '../amplify-paths';
import { useAmplifyBranches, useDeleteAmplifyApp } from '../amplify-queries';
import type { AmplifyApp } from '../amplify-types';
import { AppPage, type AppPageContentProps } from '../hosting/AppPage';
import { productionBranchOf } from '../overview/production-branch';
import {
  AmplifyDialog,
  CardField,
  ExternalLink,
  HEADING_FONT_SIZE,
  Icon,
  PageHeading,
  useAmplifyToast,
} from '../ui';
import { formatSettingsDate } from './settings-format';

const MISSING = '-';
const CONFIRM_WORD = 'delete';
/** The console's dialog is as wide as its backend alert, which Playground leaves out. */
const DELETE_DIALOG_WIDTH = 590;

/** General settings (capture 12) with the Delete app dialog (capture 33). */
export function GeneralSettingsPage() {
  return (
    <AppPage crumbs={[{ text: 'App settings: General settings' }]} content={GeneralSettings} />
  );
}

function GeneralSettings({ app }: AppPageContentProps) {
  const navigate = useNavigate();
  const branches = useAmplifyBranches(app.appId);
  const production = productionBranchOf(app, branches.data ?? []);
  const [isDeleting, setIsDeleting] = useState(false);

  return (
    <div className="pg-amh-stack">
      <PageHeading title="General settings" />
      <Card variation="elevated" as="section" aria-label="App details">
        <div className="pg-amh-card-body">
          <div className="pg-amh-card-heading">
            <Heading level={2} fontSize={HEADING_FONT_SIZE[2]}>
              {app.name}
            </Heading>
            <Button onClick={() => void navigate(amplifyPaths.editGeneralSettings(app.appId))}>
              <Icon name="pencil" size={16} />
              Edit
            </Button>
          </div>
          <div className="pg-amh-fields">
            <CardField label="App name">{app.name}</CardField>
            <CardField label="Platform">{app.platform ?? MISSING}</CardField>
            <CardField label="Production branch URL">
              {production?.siteUrl ? (
                <ExternalLink href={production.siteUrl}>
                  {production.siteUrl.replace(/\/$/, '')}
                </ExternalLink>
              ) : (
                MISSING
              )}
            </CardField>
            <CardField label="App ARN">
              <span className="pg-amh-break">{app.appArn}</span>
            </CardField>
            <CardField label="Created at">{formatSettingsDate(app.createTime)}</CardField>
            <CardField label="Framework">{production?.framework || MISSING}</CardField>
            <CardField label="Updated at">{formatSettingsDate(app.updateTime)}</CardField>
          </div>
        </div>
      </Card>
      <Card variation="elevated" as="section" aria-label="Delete app">
        <div className="pg-amh-card-body">
          <div className="pg-amh-card-heading">
            <Heading level={2} fontSize={HEADING_FONT_SIZE[2]}>
              Delete app
            </Heading>
            <Button colorTheme="error" onClick={() => setIsDeleting(true)}>
              <Icon name="trash-2" size={16} />
              Delete app
            </Button>
          </div>
          <Text>Once an app is deleted it cannot be recovered.</Text>
        </div>
      </Card>
      {isDeleting && <DeleteAppDialog app={app} onClose={() => setIsDeleting(false)} />}
    </div>
  );
}

function DeleteAppDialog({ app, onClose }: { app: AmplifyApp; onClose: () => void }) {
  const navigate = useNavigate();
  const toast = useAmplifyToast();
  const deleteApp = useDeleteAmplifyApp();
  const [confirmation, setConfirmation] = useState('');

  function confirm(): void {
    deleteApp.mutate(app.appId, {
      onSuccess: () => {
        toast.show({
          type: 'success',
          message:
            `Successfully deleted ${app.name}. Backend resources for all branches successfully ` +
            'queued for deletion.',
        });
        void navigate(amplifyPaths.apps);
      },
    });
  }

  return (
    <AmplifyDialog
      open
      onClose={onClose}
      heading="Delete this app?"
      width={DELETE_DIALOG_WIDTH}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <DoubleClickGuard>
            <Button
              variation="destructive"
              isDisabled={confirmation !== CONFIRM_WORD}
              isLoading={deleteApp.isPending}
              onClick={confirm}
            >
              Delete app
            </Button>
          </DoubleClickGuard>
        </>
      }
    >
      <div className="pg-amh-stack pg-amh-stack--medium">
        <TextField
          label={`To confirm this deletion type "${CONFIRM_WORD}" in the field`}
          placeholder={CONFIRM_WORD}
          autoComplete="off"
          data-autofocus
          value={confirmation}
          onChange={(event) => setConfirmation(event.target.value)}
        />
        {deleteApp.isError && (
          <Alert variation="error" heading="Failed to delete the app">
            {deleteApp.error.message}
          </Alert>
        )}
      </div>
    </AmplifyDialog>
  );
}
