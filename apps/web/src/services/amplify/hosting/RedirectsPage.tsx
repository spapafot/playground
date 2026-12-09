import { Button } from '@aws-amplify/ui-react';
import { useNavigate } from 'react-router-dom';

import { amplifyPaths } from '../amplify-paths';
import type { CustomRule } from '../amplify-types';
import { AmplifyTable, ExternalLink, PageHeading, type AmplifyTableColumn } from '../ui';
import { AMPLIFY_DOCS } from './amplify-docs';
import { AppPage, type AppPageContentProps } from './AppPage';
import { REDIRECTS_DESCRIPTION, ruleTypeLabel } from './redirects-model';

interface RuleRow extends CustomRule {
  id: string;
}

const COLUMNS: readonly AmplifyTableColumn<RuleRow>[] = [
  {
    id: 'source',
    header: 'Source address',
    cell: (rule) => rule.source,
    sortValue: (rule) => rule.source,
  },
  {
    id: 'target',
    header: 'Target address',
    cell: (rule) => rule.target,
    sortValue: (rule) => rule.target,
  },
  {
    id: 'type',
    header: 'Type',
    cell: (rule) => ruleTypeLabel(rule.status),
    sortValue: (rule) => ruleTypeLabel(rule.status),
  },
  {
    id: 'condition',
    header: 'Country Code',
    cell: (rule) => rule.condition ?? '',
    sortValue: (rule) => rule.condition,
  },
];

/** Rewrites and redirects (capture 24): the app's rules in order. */
export function RedirectsPage() {
  return <AppPage crumbs={[{ text: 'Hosting: Rewrites and redirects' }]} content={Redirects} />;
}

function Redirects({ app }: AppPageContentProps) {
  const appId = app.appId;
  const navigate = useNavigate();
  return (
    <div className="pg-amh-stack">
      <PageHeading
        title="Rewrites and redirects"
        description={
          <>
            {REDIRECTS_DESCRIPTION}{' '}
            <ExternalLink href={AMPLIFY_DOCS.redirects}>Learn more</ExternalLink>
          </>
        }
        actions={
          <Button
            variation="primary"
            onClick={() => void navigate(amplifyPaths.editRedirects(appId))}
          >
            Manage redirects
          </Button>
        }
      />
      <AmplifyTable<RuleRow>
        look="tanstack"
        ariaLabel="Rewrites and redirects"
        columns={COLUMNS}
        items={app.customRules.map((rule, index) => ({ ...rule, id: String(index) }))}
        getRowId={(rule) => rule.id}
        emptyText="No rewrites or redirects"
      />
    </div>
  );
}
