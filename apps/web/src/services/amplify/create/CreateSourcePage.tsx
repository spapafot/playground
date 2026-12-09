import { Accordion, Flex, Heading, Text, VisuallyHidden } from '@aws-amplify/ui-react';
import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

import { amplifyPaths } from '../amplify-paths';
import {
  AmplifyCreateLayout,
  ExternalLink,
  HEADING_FONT_SIZE,
  Icon,
  SelectableCard,
  SelectableCardGroup,
  type IconName,
} from '../ui';
import { CreateFooter, CreateHeading, GIT_STEPS } from './CreateFooter';
import { startGitDraft, type GitProvider } from './git-draft';
import '../overview/overview.css';
import './create.css';

const QUICKSTART_DOCS_URL = 'https://docs.amplify.aws/react/start/quickstart/';
const TEMPLATES_ITEM = 'templates';

/** Where All apps' "Start with a template" asks this page to open the templates. */
export interface CreateSourceLocationState {
  showTemplates?: boolean;
}

const PROVIDERS: readonly { value: GitProvider; label: string; icon: IconName }[] = [
  { value: 'github', label: 'GitHub', icon: 'git-branch' },
  { value: 'bitbucket', label: 'BitBucket', icon: 'git-fork' },
  { value: 'codecommit', label: 'CodeCommit', icon: 'git-commit-horizontal' },
  { value: 'gitlab', label: 'GitLab', icon: 'git-merge' },
];

const TEMPLATES: readonly { name: string; href: string }[] = [
  {
    name: 'Next.js (App router)',
    href: 'https://github.com/aws-samples/amplify-next-template',
  },
  { name: 'Vue', href: 'https://github.com/aws-samples/amplify-vue-template' },
  { name: 'Angular', href: 'https://github.com/aws-samples/amplify-angular-template' },
  { name: 'Vite', href: 'https://github.com/aws-samples/amplify-vite-react-template' },
];

type SourceChoice = GitProvider | 'manual';

/** Create app step 1: a Git provider or "Deploy without Git" (captures 02 and 03). */
export function CreateSourcePage() {
  const navigate = useNavigate();
  const locationState = useLocation().state as CreateSourceLocationState | null;
  const [choice, setChoice] = useState<SourceChoice | null>(null);

  function goNext(): void {
    if (choice === 'manual') {
      navigate(amplifyPaths.manualDeploy);
      return;
    }
    if (choice) {
      startGitDraft(choice);
      navigate(amplifyPaths.createRepoBranch);
    }
  }

  return (
    <AmplifyCreateLayout steps={GIT_STEPS} currentStep={0}>
      <CreateHeading
        isCompact
        title="Start building with Amplify"
        description={
          <>
            Amplify provides a fully-managed web hosting experience and a backend building service
            to build fullstack apps. If you need a starter project, please visit the{' '}
            <ExternalLink href={QUICKSTART_DOCS_URL}>docs</ExternalLink>.
          </>
        }
      />
      <Flex direction="column" gap="medium">
        <Heading level={2} fontSize={HEADING_FONT_SIZE[2]}>
          Deploy your app
        </Heading>
        <Text fontWeight="bold">
          To deploy an app from a Git provider, select one of the options below:
        </Text>
        <SelectableCardGroup legend="Choose a source code provider" columns={4}>
          {PROVIDERS.map((provider) => (
            <SelectableCard
              key={provider.value}
              name="providerType"
              value={provider.value}
              label={provider.label}
              icon={provider.icon}
              checked={choice === provider.value}
              onChange={() => setChoice(provider.value)}
            />
          ))}
        </SelectableCardGroup>
        <Text>Amplify requires read-only access to your repository.</Text>
        <Text fontWeight="bold">
          To manually deploy an app from Amazon S3 or a Zip file, select &quot;Deploy without
          Git&quot;
        </Text>
        <SelectableCardGroup legend="Deploy without Git" columns={4}>
          <SelectableCard
            name="providerType"
            value="manual"
            label="Deploy without Git"
            icon="rocket"
            checked={choice === 'manual'}
            onChange={() => setChoice('manual')}
          />
        </SelectableCardGroup>
      </Flex>
      <Accordion.Container
        className="pg-amp-expander"
        defaultValue={locationState?.showTemplates ? [TEMPLATES_ITEM] : []}
      >
        <Accordion.Item value={TEMPLATES_ITEM}>
          <Accordion.Trigger>
            <span className="pg-amp-expander-caret">
              <Icon name="caret-down" size={20} />
            </span>
            Start with a template
          </Accordion.Trigger>
          <Accordion.Content>
            <Flex direction="column" gap="medium">
              <Text>
                Select a template to create a repository in your GitHub account. Then return to this
                page, and select GitHub above to proceed.
              </Text>
              <div className="pg-amp-template-grid">
                {TEMPLATES.map((template) => (
                  <a
                    key={template.name}
                    className="amplify-card amplify-card--elevated pg-amp-template-card"
                    href={template.href}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <Icon name="code" size={24} />
                    <span className="pg-amp-template-card__name">{template.name}</span>
                    <VisuallyHidden>(opens in a new tab)</VisuallyHidden>
                  </a>
                ))}
              </div>
            </Flex>
          </Accordion.Content>
        </Accordion.Item>
      </Accordion.Container>
      <CreateFooter
        cancelAsLink
        onCancel={() => navigate(amplifyPaths.apps)}
        primaryLabel="Next"
        primaryDisabled={choice === null}
        onPrimary={goNext}
      />
    </AmplifyCreateLayout>
  );
}
