import {
  Button,
  Card,
  Flex,
  Heading,
  Text,
  ToggleButton,
  ToggleButtonGroup,
} from '@aws-amplify/ui-react';
import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';

import { amplifyPaths } from '../amplify-paths';
import type { CreateSourceLocationState } from '../create/CreateSourcePage';
import { CodeEditorCard, Icon, type IconName } from '../ui';
import { APP_CODE, BACKEND_CODE, DATA_RESOURCE_CODE } from './landing-code';

const AMPLIFY_DOCS_URL = 'https://docs.amplify.aws/';

type CodeSample = 'backend' | 'frontend';

/** The colours of the console's feature sections, from capture 01. */
type FeatureTone = 'blue' | 'teal' | 'green';

/**
 * Generic Lucide glyphs stand in for the console's section icons (a lightning bolt, a rocket and
 * outward arrows) and card icons (a cube and a book), which the kit's glyph map does not have.
 */
/** Lucide stand-ins for the console's lightning, rocket, arrow-all, cube and book glyphs. */
const FEATURE_ICONS: Readonly<Record<FeatureTone, IconName>> = {
  blue: 'zap',
  teal: 'rocket',
  green: 'expand',
};
const BUILD_CARD_ICON: IconName = 'box';
const DOCS_CARD_ICON: IconName = 'book-open';

/**
 * The console's fading vertical line between the landing sections: a 2px stroke that fades in
 * and out, in the colour of the section below it.
 */
function SectionConnector({ tone }: { tone: FeatureTone | 'neutral' }) {
  return <span className={`pg-amp-landing__connector pg-amp-landing__connector--${tone}`} />;
}

interface FeatureSectionProps {
  tone: FeatureTone;
  title: string;
  text: string;
  children?: ReactNode;
}

/** One coloured section: line, icon, 40px heading, centered text and its content. */
function FeatureSection({ tone, title, text, children }: FeatureSectionProps) {
  return (
    <section className={`pg-amp-landing__feature pg-amp-landing__feature--${tone}`}>
      <span className="pg-amp-landing__bubble" aria-hidden="true" />
      <div className="pg-amp-landing__feature-content">
        <SectionConnector tone={tone} />
        <span className="pg-amp-landing__feature-icon">
          <Icon name={FEATURE_ICONS[tone]} size={48} />
        </span>
        <Heading level={2} className="pg-amp-landing__title">
          {title}
        </Heading>
        <Text className="pg-amp-landing__text">{text}</Text>
        {children}
      </div>
    </section>
  );
}

/**
 * All apps before the first app (capture 01): a centered column of sections. The console's video
 * ("See how it works"), the framework logos ("Works with the frameworks you know"), the hero art
 * and the "Ship with confidence" diagram are left out.
 */
export function AppsLanding() {
  const navigate = useNavigate();
  const [codeSample, setCodeSample] = useState<CodeSample>('backend');
  const templatesState: CreateSourceLocationState = { showTemplates: true };

  return (
    <div className="pg-amp-landing">
      <span className="pg-amp-landing__mark">
        <Icon name="rocket" size={48} />
      </span>
      <Heading level={1} className="pg-amp-landing__hero-title">
        Ship fullstack apps fast
      </Heading>
      <Text>
        AWS Amplify is everything you need to build and deploy web and mobile apps. Easy to start,
        easy to scale.
      </Text>
      <Flex gap="small" className="pg-amp-landing__hero-actions">
        <Button variation="primary" onClick={() => navigate(amplifyPaths.createSource)}>
          Deploy an app
        </Button>
        <Button onClick={() => navigate(amplifyPaths.createSource, { state: templatesState })}>
          Start with a template
        </Button>
      </Flex>

      <FeatureSection
        tone="blue"
        title="Develop faster"
        text="Automatically provision cloud resources for your apps simply by writing TypeScript application code. Use per-developer cloud sandboxes to test your code changes."
      >
        <ToggleButtonGroup
          size="small"
          isExclusive
          isSelectionRequired
          value={codeSample}
          onChange={(value) => setCodeSample(value as CodeSample)}
          className="pg-amp-landing__toggle"
        >
          <ToggleButton value="backend">Backend code</ToggleButton>
          <ToggleButton value="frontend">Frontend code</ToggleButton>
        </ToggleButtonGroup>
        <div className="pg-amp-landing__code">
          {codeSample === 'backend' ? (
            <CodeEditorCard
              key="backend"
              fileName="amplify/data/resource.ts"
              value={DATA_RESOURCE_CODE}
              language="text"
              readOnly
              ariaLabel="amplify/data/resource.ts"
            />
          ) : (
            <CodeEditorCard
              key="frontend"
              fileName="src/App.tsx"
              value={APP_CODE}
              language="text"
              readOnly
              ariaLabel="src/App.tsx"
            />
          )}
        </div>
      </FeatureSection>

      <FeatureSection
        tone="teal"
        title="Ship with confidence"
        text="Easily spin up new environments by connecting branches from Git. Pull request previews allow team members to test changes and merge to production with confidence. At deployment, managed CI/CD pipelines with full-stack branching require zero configuration."
      />

      <FeatureSection
        tone="green"
        title="Extend without limits"
        text="Amplify is built on top of the AWS CDK, so you can add, extend, and customize any AWS service. Simply author CDK code inline in your project. Scale as you grow with flexible infrastructure that adapts as your requirements evolve."
      >
        <div className="pg-amp-landing__code">
          <CodeEditorCard
            fileName="amplify/backend.ts"
            value={BACKEND_CODE}
            language="text"
            readOnly
            ariaLabel="amplify/backend.ts"
          />
        </div>
      </FeatureSection>

      <SectionConnector tone="neutral" />
      <Heading level={2} className="pg-amp-landing__title">
        How to get started
      </Heading>
      <div className="pg-amp-landing__cards">
        <Card
          variation="elevated"
          borderRadius="large"
          padding="2rem"
          backgroundColor="var(--amplify-colors-background-primary)"
          className="pg-amp-landing__card"
        >
          <Flex direction="column" gap="small">
            <Icon name={BUILD_CARD_ICON} size={24} />
            <Heading level={3} className="pg-amp-landing__card-title">
              Build your first app now
            </Heading>
            <Text>Deploy your frontend by connecting your Git repository.</Text>
          </Flex>
          <Flex className="pg-amp-landing__card-actions">
            <Button onClick={() => navigate(amplifyPaths.createSource)}>Create new app</Button>
          </Flex>
        </Card>
        <Card
          variation="elevated"
          borderRadius="large"
          padding="2rem"
          backgroundColor="var(--amplify-colors-background-primary)"
          className="pg-amp-landing__card"
        >
          <Flex direction="column" gap="small">
            <Icon name={DOCS_CARD_ICON} size={24} />
            <Heading level={3} className="pg-amp-landing__card-title">
              View the Amplify Docs
            </Heading>
            <Text>Learn more about Amplify by reading the feature documentation.</Text>
          </Flex>
          <Flex className="pg-amp-landing__card-actions">
            <a
              className="amplify-button playground-amplify-link-button"
              href={AMPLIFY_DOCS_URL}
              target="_blank"
              rel="noreferrer"
              aria-label="Read Docs (opens in a new tab)"
            >
              Read Docs
            </a>
          </Flex>
        </Card>
      </div>
    </div>
  );
}
