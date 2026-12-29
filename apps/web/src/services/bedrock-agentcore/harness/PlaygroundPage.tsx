import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Select from '@cloudscape-design/components/select';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { formatDateTime } from '../../../utils/format';
import { HARNESS_SEARCH_PARAM, harnessPaths } from './harness-paths';
import { useHarness, useHarnesses } from './harness-queries';
import { HarnessNotFound } from './HarnessNotFound';
import { HarnessPlayground } from './playground/HarnessPlayground';
import './harness-chat.css';

function Welcome() {
  const navigate = useNavigate();
  const { data: harnesses, isPending, error } = useHarnesses();
  const [harnessId, setHarnessId] = useState<string | null>(null);
  const selected = harnesses?.find(({ id }) => id === harnessId);

  return (
    <Container>
      <div className="agentcore-playground-welcome">
        <Box variant="h2">Welcome to Playground</Box>
        <Box color="text-body-secondary">
          Create a new Harness or select an existing Harness to test
        </Box>
        <Button variant="primary" onClick={() => navigate(harnessPaths.createHarness)}>
          Create new Harness
        </Button>
        <Box color="text-body-secondary">Or</Box>
        <div className="agentcore-playground-welcome__choice">
          <div className="agentcore-playground-welcome__select">
            <Select
              ariaLabel="Harness"
              placeholder="Select a Harness"
              selectedOption={selected ? { value: selected.id, label: selected.name } : null}
              options={(harnesses ?? []).map(({ id, name, updatedAt }) => ({
                value: id,
                label: name,
                description: `Last updated: ${formatDateTime(updatedAt)}`,
              }))}
              statusType={isPending ? 'loading' : error ? 'error' : 'finished'}
              loadingText="Loading harnesses"
              errorText="The harnesses could not be loaded."
              empty="No harnesses"
              onChange={({ detail }) => setHarnessId(detail.selectedOption.value ?? null)}
            />
          </div>
          <Button
            disabled={!selected}
            onClick={() => selected && navigate(harnessPaths.testHarness(selected.id))}
          >
            Test Harness
          </Button>
        </div>
      </div>
    </Container>
  );
}

function TestedHarness({ id }: { id: string }) {
  const { data: harness, error, refetch } = useHarness(id);
  if (isNotFound(error)) return <HarnessNotFound id={id} />;
  if (harness) return <HarnessPlayground harness={harness} />;
  if (!error) return <LoadingState text="Loading harness" />;
  return (
    <ResourceErrorAlert error={error} resourceLabel="harness" onRetry={() => void refetch()} />
  );
}

/** The console's welcome, or the chat with the harness that the address names. */
export function PlaygroundPage() {
  const [searchParams] = useSearchParams();
  const harnessId = searchParams.get(HARNESS_SEARCH_PARAM);
  // The key starts a new conversation when the address names another harness
  return (
    <ContentLayout>
      {harnessId ? <TestedHarness key={harnessId} id={harnessId} /> : <Welcome />}
    </ContentLayout>
  );
}
