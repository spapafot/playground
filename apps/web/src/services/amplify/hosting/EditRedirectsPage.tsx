import { Alert, Button, Heading, Link, Text } from '@aws-amplify/ui-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { amplifyPaths } from '../amplify-paths';
import {
  CodeEditorCard,
  ExternalLink,
  HEADING_FONT_SIZE,
  PageHeading,
  SidePanel,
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
      content={RedirectsEditor}
    />
  );
}

function RedirectsEditor({ app }: AppPageContentProps) {
  const navigate = useNavigate();
  const toast = useAmplifyToast();
  const update = useUpdateCustomRules(app.appId);
  const [value, setValue] = useState(() => rulesJson(app.customRules));
  const [error, setError] = useState<string | null>(null);
  const [isExamplesOpen, setIsExamplesOpen] = useState(false);

  function save(): void {
    const result = parseRules(value);
    if ('error' in result) {
      setError(result.error);
      return;
    }
    setError(null);
    update.mutate(result.rules, {
      onSuccess: () => {
        toast.show({ type: 'success', message: 'Successfully updated rewrites and redirects.' });
        void navigate(amplifyPaths.redirects(app.appId));
      },
    });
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
          value={value}
          onChange={(text) => {
            setValue(text);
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
      {update.isError && (
        <Alert variation="error" heading="Failed to update rewrites and redirects">
          {update.error.message}
        </Alert>
      )}
      <div className="pg-amh-actions">
        <Button onClick={() => void navigate(amplifyPaths.redirects(app.appId))}>Cancel</Button>
        <Button variation="primary" isLoading={update.isPending} onClick={save}>
          Save
        </Button>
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
