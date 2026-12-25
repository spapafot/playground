import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ContentLayout from '@cloudscape-design/components/content-layout';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { InfoLink } from '../../../../components/InfoLink';
import { readTab } from '../../bedrock-paths';
import { useModelName } from '../../components/use-model-name';
import { useKnowledgeBases } from '../../knowledge-bases/knowledge-bases-queries';
import {
  buildAssessPaths,
  compareEvaluationsOf,
  EVALUATIONS_TAB_IDS,
  type EvaluationsTabId,
} from '../build-assess-paths';
import { CreateEvaluationMenu } from './CreateEvaluationMenu';
import { EvaluationJobsTable } from './EvaluationJobsTable';

function ModelEvaluationsTab() {
  const navigate = useNavigate();
  const modelName = useModelName();
  return (
    <SpaceBetween size="l">
      <Header
        variant="h2"
        info={<InfoLink topic="Model evaluation" />}
        description="Create and review model evaluation jobs"
      >
        Model evaluation
      </Header>
      <ExpandableSection variant="container" headerText="How it works" defaultExpanded>
        <SpaceBetween size="xs">
          <Box variant="h3">Automatic</Box>
          <Box>The automatic approach offers 2 options for evaluation:</Box>
          <ul>
            <li>
              <b>Programmatic</b>: Evaluate performances using just the model and metrics you
              select.
            </li>
            <li>
              <b>LLM as a judge</b>: A pre-trained model evaluates your model&apos;s responses using
              metrics you&apos;ve selected.
            </li>
          </ul>
          <Box>
            <CreateEvaluationMenu variant="normal" />
          </Box>
        </SpaceBetween>
      </ExpandableSection>
      <EvaluationJobsTable
        applicationType="ModelEvaluation"
        title="Model evaluations"
        description="Assess the performance or effectiveness of your model."
        filterLabel="Find evaluation"
        createControl={<CreateEvaluationMenu variant="primary" />}
        onCompare={(jobs) => navigate(compareEvaluationsOf(jobs.map(({ arn }) => arn)))}
        describeSource={({ modelIdentifiers, ownResponsesNames }) =>
          [...modelIdentifiers.map(modelName), ...ownResponsesNames].join(', ')
        }
      />
    </SpaceBetween>
  );
}

function RagEvaluationsTab() {
  const navigate = useNavigate();
  const { data: knowledgeBases } = useKnowledgeBases();
  const openCreate = () => navigate(buildAssessPaths.createRagEvaluation);
  const knowledgeBaseName = (knowledgeBaseId: string) =>
    knowledgeBases?.find(({ id }) => id === knowledgeBaseId)?.name ?? knowledgeBaseId;
  return (
    <SpaceBetween size="l">
      <Header
        variant="h2"
        info={<InfoLink topic="RAG evaluation" />}
        description="Dive into the details of retrieval-augmented generation (RAG) system performance using metrics such as context relevance, correctness, completeness, and more. Define metric criteria and use LLMs to evaluate your RAG system, whether it's your own custom system or built on Amazon Bedrock Knowledge Bases."
      >
        RAG evaluation
      </Header>
      <ExpandableSection variant="container" headerText="How it works" defaultExpanded>
        <SpaceBetween size="xs">
          <Box variant="h3">Automatic</Box>
          <Box>
            <b>LLM as a judge</b>: Use LLMs to evaluate your RAG systems using metrics such as
            context relevance, correctness, completeness, and more.
          </Box>
          <Box>
            <Button onClick={openCreate}>Create</Button>
          </Box>
        </SpaceBetween>
      </ExpandableSection>
      <EvaluationJobsTable
        applicationType="RagEvaluation"
        title="RAG evaluations"
        description="Assess the performance or effectiveness of your Knowledge Base."
        filterLabel="Find evaluations"
        createControl={
          <Button variant="primary" onClick={openCreate}>
            Create
          </Button>
        }
        describeSource={({ knowledgeBaseIds, ownResponsesNames }) =>
          [...knowledgeBaseIds.map(knowledgeBaseName), ...ownResponsesNames].join(', ')
        }
      />
    </SpaceBetween>
  );
}

/**
 * The console's two tabs; the tab is kept in ?tab= so it can be linked. The human evaluations and
 * Compare for RAG are left out (see docs/screens/bedrock-evaluations.md).
 */
export function EvaluationsPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  return (
    <ContentLayout
      header={
        <Header variant="h1" info={<InfoLink topic="Evaluations" />}>
          Evaluations
        </Header>
      }
    >
      <Tabs
        activeTabId={readTab(searchParams, EVALUATIONS_TAB_IDS)}
        onChange={({ detail }) =>
          navigate(buildAssessPaths.evaluationsTab(detail.activeTabId as EvaluationsTabId), {
            replace: true,
          })
        }
        tabs={[
          { id: 'models', label: 'Models', content: <ModelEvaluationsTab /> },
          { id: 'rag', label: 'RAG', content: <RagEvaluationsTab /> },
        ]}
      />
    </ContentLayout>
  );
}
