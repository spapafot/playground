import { Alert, Button, Heading, Link, Text } from '@aws-amplify/ui-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { isChangedSinceOpened } from '../../../api/client';
import { freshData } from '../../../api/fresh-data';
import { useEditForm } from '../../../api/use-edit-form';
import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { amplifyPaths } from '../amplify-paths';
import { amplifyQueryKeys, useAmplifyApp } from '../amplify-queries';
import type { AmplifyApp } from '../amplify-types';
import {
  ChangedElsewhereWarning,
  CodeEditorCard,
  ErrorState,
  ExternalLink,
  HEADING_FONT_SIZE,
  LoadingState,
  PageHeading,
  SidePanel,
  StoredText,
  useAmplifyToast,
} from '../ui';
import { AMPLIFY_DOCS } from './amplify-docs';
import { AppPage, useAppIdParam, type AppPageContentProps } from './AppPage';
import { useUpdateCustomRules } from './hosting-queries';
import { parseRules, REDIRECTS_DESCRIPTION, RULE_EXAMPLES, rulesJson } from './redirects-model';

/** Manage rewrites and redirects (capture 25): the rules as JSON, with an examples panel. */
export function EditRedirectsPage() {
  const appId = useAppIdParam();
  return (
    <AppPage
      crumbs={[
        { text: 'Hosting: Rewrites and redirects', href: amplifyPaths.redirects(appId) },
        { text: 'Manage rewrites and redirects' },
      ]}
      content={EditRedirects}
    />
  );
}

function EditRedirects({ app }: AppPageContentProps) {
  const freshApp = useAmplifyApp(app.appId);
  const openedWith = freshData(freshApp);
  if (openedWith) {
    return <RedirectsEditor openedWith={openedWith} />;
  }
  return freshApp.isError ? (
    <ErrorState
      heading="Failed to load rewrites and redirects"
      error={freshApp.error}
      onRetry={() => void freshApp.refetch()}
    />
  ) : (
    <LoadingState text="Loading rewrites and redirects" />
  );
}

function RedirectsEditor({ openedWith }: { openedWith: AmplifyApp }) {
  const { appId } = openedWith;
  const navigate = useNavigate();
  const toast = useAmplifyToast();
  const update = useUpdateCustomRules(appId);
  const {
    state: stored,
    values: { json },
    change,
    hasChanged,
    reloadAfter,
  } = useEditForm(amplifyQueryKeys.app(appId), openedWith, (app) => ({
    json: rulesJson(app.customRules),
  }));
  const [error, setError] = useState<string | null>(null);
  const [isExamplesOpen, setIsExamplesOpen] = useState(false);

  function save(): void {
    const result = parseRules(json, stored.customRules);
    if ('error' in result) {
      setError(result.error);
      return;
    }
    setError(null);
    if (rulesJson(result.rules) === rulesJson(stored.customRules)) {
      void navigate(amplifyPaths.redirects(appId));
      return;
    }
    update.mutate(
      { customRules: result.rules, loaded: { customRules: stored.customRules } },
      {
        onSuccess: () => {
          toast.show({ type: 'success', message: 'Successfully updated rewrites and redirects.' });
          void navigate(amplifyPaths.redirects(appId));
        },
        onError: (error) => reloadAfter(error),
      },
    );
  }

  return (
    <div className="pg-amh-stack">
      <PageHeading
        title="Manage rewrites and redirects"
        info={
          <Link
            href="#examples"
            onClick={(event) => {
              event.preventDefault();
              setIsExamplesOpen(true);
            }}
          >
            See examples
          </Link>
        }
        description={
          <>
            {REDIRECTS_DESCRIPTION}{' '}
            <ExternalLink href={AMPLIFY_DOCS.redirects}>Learn more</ExternalLink>
          </>
        }
      />
      <Alert variation="info">Redirects are evaluated in the order they are defined.</Alert>
      <div className="pg-amh-stack pg-amh-stack--small">
        <CodeEditorCard
          fileName="redirects"
          value={json}
          onChange={(text) => {
            change({ json: text });
            setError(null);
          }}
          language="json"
          ariaLabel="Rewrites and redirects JSON"
        />
        {error && (
          <Text variation="error" role="alert">
            {error}
          </Text>
        )}
      </div>
      {hasChanged && (
        <ChangedElsewhereWarning setting="The rewrites and redirects">
          Saving again replaces the rules that are stored now.
          <StoredText label="Stored rules" text={rulesJson(stored.customRules)} />
        </ChangedElsewhereWarning>
      )}
      {update.isError && !isChangedSinceOpened(update.error) && (
        <Alert variation="error" heading="Failed to update rewrites and redirects">
          {update.error.message}
        </Alert>
      )}
      <div className="pg-amh-actions">
        <Button onClick={() => void navigate(amplifyPaths.redirects(appId))}>Cancel</Button>
        <DoubleClickGuard>
          <Button variation="primary" isLoading={update.isPending} onClick={save}>
            Save
          </Button>
        </DoubleClickGuard>
      </div>
      <SidePanel
        open={isExamplesOpen}
        onClose={() => setIsExamplesOpen(false)}
        heading="Examples"
        closeLabel="Close editor"
      >
        <div className="pg-amh-stack pg-amh-stack--medium">
          {RULE_EXAMPLES.map((example) => (
            <RuleExampleCard
              key={example.title}
              title={example.title}
              json={JSON.stringify(example.rules, null, 2)}
            />
          ))}
        </div>
      </SidePanel>
    </div>
  );
}

function RuleExampleCard({ title, json }: { title: string; json: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <section className="pg-amh-example" aria-label={title}>
      <div className="pg-amh-card-heading">
        <Heading level={3} fontSize={HEADING_FONT_SIZE[3]}>
          {title}
        </Heading>
        <Button
          size="small"
          onClick={() => {
            void navigator.clipboard.writeText(json).then(() => setCopied(true));
          }}
        >
          {copied ? 'Copied' : 'Copy'}
        </Button>
      </div>
      <pre>{json}</pre>
    </section>
  );
}
