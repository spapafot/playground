import Button from '@cloudscape-design/components/button';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { PaneLayout } from '../../../../components/PaneLayout';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { usePanes } from '../../../../components/use-panes';
import { isMissingResource } from '../../bedrock-errors';
import { knowledgeBasesPaths } from '../knowledge-bases-paths';
import { useKnowledgeBase } from '../knowledge-bases-queries';
import type { KnowledgeBase } from '../knowledge-bases-types';
import { ConfigurationsPane } from './ConfigurationsPane';
import {
  canAsk,
  defaultTestConfigurations,
  hasConfigurationErrors,
  type TestConfigurations,
  toQuestion,
  usedKnowledgeBases,
  validateTestConfigurations,
} from './test-configurations';
import { TestPane } from './TestPane';
import { useKnowledgeBaseChat } from './use-knowledge-base-chat';
import { useSections } from './use-sections';

/** Both panes need this width. In a narrower window the arrows switch between them. */
const MIN_WIDTH_PX = 640;
const NO_ERRORS = { retrieval: {}, added: {}, generation: {}, orchestration: {} };

function KnowledgeBaseTest({ knowledgeBase }: { knowledgeBase: KnowledgeBase }) {
  const navigate = useNavigate();
  const isManaged = knowledgeBase.type === 'MANAGED';
  const [configurations, setConfigurations] = useState(() => defaultTestConfigurations(isManaged));
  const [question, setQuestion] = useState('');
  const [isRefused, setIsRefused] = useState(false);
  const chat = useKnowledgeBaseChat(knowledgeBase.id);
  const sections = useSections([
    knowledgeBase.id,
    ...usedKnowledgeBases(configurations).map(({ id }) => id),
  ]);
  const panes = usePanes(MIN_WIDTH_PX, 'panel-only');
  const hasErrors = hasConfigurationErrors(configurations);

  function changeConfigurations(changes: Partial<TestConfigurations>): void {
    // The answers stay when another API is chosen, but another model starts a new conversation
    if ('model' in changes) chat.clear();
    setConfigurations((current) => ({ ...current, ...changes }));
  }

  function resetConfigurations(): void {
    chat.clear();
    setIsRefused(false);
    setConfigurations(defaultTestConfigurations(isManaged));
  }

  function run(): void {
    setIsRefused(hasErrors);
    if (hasErrors) {
      sections.openAll();
      return;
    }
    chat.ask(toQuestion(question.trim(), configurations, chat.exchanges), () => setQuestion(''));
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            <Button onClick={() => navigate(knowledgeBasesPaths.knowledgeBase(knowledgeBase.id))}>
              Close
            </Button>
          }
        >
          {`Test Knowledge Base (KB): ${knowledgeBase.name}`}
        </Header>
      }
    >
      <div className="pane-frame">
        <PaneLayout
          panelPosition="side-start"
          display={panes.display}
          width={panes.width}
          onWidthChange={panes.onWidthChange}
          resizeLabel="Resize the configurations"
          panel={
            <ConfigurationsPane
              knowledgeBase={knowledgeBase}
              start={
                <Button
                  variant="icon"
                  iconName="angle-left"
                  ariaLabel={panes.display === 'all' ? 'Hide configurations' : 'Show test'}
                  onClick={() => panes.toggle('panel')}
                />
              }
              sections={sections}
              value={configurations}
              errors={isRefused ? validateTestConfigurations(configurations) : NO_ERRORS}
              onChange={changeConfigurations}
              onReset={resetConfigurations}
            />
          }
          main={
            <TestPane
              start={
                <Button
                  variant="icon"
                  iconName="angle-right"
                  ariaLabel={panes.display === 'all' ? 'Hide test' : 'Show configurations'}
                  onClick={() => panes.toggle('main')}
                />
              }
              chat={chat}
              knowledgeBase={knowledgeBase}
              isReady={canAsk(configurations)}
              question={question}
              onQuestionChange={setQuestion}
              refusal={
                isRefused && hasErrors
                  ? 'The configurations have values that are not valid.'
                  : undefined
              }
              onRun={run}
            />
          }
        />
      </div>
    </ContentLayout>
  );
}

/** The console's "Test Knowledge Base (KB)" (docs/screens/bedrock-knowledge-bases.md). */
export function TestKnowledgeBasePage() {
  const { knowledgeBaseId = '' } = useParams();
  const { data: knowledgeBase, error, refetch } = useKnowledgeBase(knowledgeBaseId);

  if (isMissingResource(error)) {
    return (
      <NotFoundState
        title="Knowledge Base not found"
        message={`No Knowledge Base has the ID ${knowledgeBaseId}.`}
        backHref={knowledgeBasesPaths.list}
        backText="View Knowledge Bases (KB)"
      />
    );
  }
  // A failed refresh must not close the conversation
  if (knowledgeBase) return <KnowledgeBaseTest knowledgeBase={knowledgeBase} />;
  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="Knowledge Base"
        onRetry={() => void refetch()}
      />
    );
  }
  return <LoadingState text="Loading Knowledge Base" />;
}
