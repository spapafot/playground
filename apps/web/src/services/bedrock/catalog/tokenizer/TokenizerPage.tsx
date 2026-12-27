import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Grid from '@cloudscape-design/components/grid';
import Header from '@cloudscape-design/components/header';
import PromptInput from '@cloudscape-design/components/prompt-input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { DoubleClickGuard } from '../../../../components/DoubleClickGuard';
import { InfoLink } from '../../../../components/InfoLink';
import { EMPTY_VALUE } from '../../../../config';
import type { FoundationModel } from '../../bedrock-types';
import { formatModelSelection, type ModelSelection } from '../../components/model-selection';
import { ModelSelectorModal } from '../../components/ModelSelectorModal';
import { formatCount, hasTextOutput } from '../catalog-format';
import { useCountTokens } from '../catalog-queries';

const DESCRIPTION =
  'When you run inference with a foundation model, you’re charged for the number of tokens in your input and output. With the tokenizer, you can estimate the number of tokens in your input and refine it as necessary to account for cost, as well as token quotas.';
const PROMPT_PLACEHOLDER =
  'Write a prompt. Press Shift + Enter to add a new line. Press Enter to generate a response.';
// The console's sample text is not in the capture (convention)
export const SAMPLE_TEXT =
  'Amazon Bedrock is a fully managed service that makes foundation models from leading AI companies available through a single API. Summarize what a developer can build with it in three sentences.';
const PROMPT_MIN_ROWS = 4;
const PROMPT_MAX_ROWS = 12;

/**
 * CountTokens counts only for Anthropic models, in AWS and in the emulator, which answers
 * "The provided model doesn't support counting tokens." for the others.
 */
function supportsTokenCounting(model: FoundationModel): boolean {
  return model.providerName === 'Anthropic' && hasTextOutput(model);
}

/**
 * The console's Tokenizer: three panels side by side, a model, a prompt and its token count from
 * CountTokens.
 */
export function TokenizerPage() {
  const [selection, setSelection] = useState<ModelSelection | null>(null);
  const [isSelectorOpen, setSelectorOpen] = useState(false);
  const [prompt, setPrompt] = useState('');
  const countTokens = useCountTokens();
  const canCount = selection !== null && prompt.trim() !== '' && !countTokens.isPending;

  function count(): void {
    if (!selection || !canCount) return;
    countTokens.mutate({
      // CountTokens takes the model itself, never an inference profile
      modelId: selection.model.modelId,
      messages: [{ role: 'user', text: prompt }],
    });
  }

  function chooseModel(nextSelection: ModelSelection): void {
    setSelection(nextSelection);
    setSelectorOpen(false);
    countTokens.reset();
  }

  return (
    <ContentLayout
      header={
        <Header variant="h1" info={<InfoLink topic="Tokenizer" />} description={DESCRIPTION}>
          Tokenizer
        </Header>
      }
    >
      <Grid
        gridDefinition={[
          { colspan: { default: 12, s: 3 } },
          { colspan: { default: 12, s: 6 } },
          { colspan: { default: 12, s: 3 } },
        ]}
      >
        <Container
          fitHeight
          header={
            <Header variant="h2" description="Select a model to begin generating a token count.">
              Model
            </Header>
          }
        >
          <SpaceBetween size="xs">
            {selection && <Box>{formatModelSelection(selection)}</Box>}
            <Button variant="primary" onClick={() => setSelectorOpen(true)}>
              {selection ? 'Change' : 'Select model'}
            </Button>
          </SpaceBetween>
        </Container>
        <Container
          fitHeight
          header={
            <Header
              variant="h2"
              description={
                <>
                  Enter a prompt and choose <strong>Count tokens</strong>.
                </>
              }
              actions={
                <Button disabled={!selection} onClick={() => setPrompt(SAMPLE_TEXT)}>
                  Insert sample text
                </Button>
              }
            >
              Input
            </Header>
          }
        >
          <SpaceBetween size="s">
            <PromptInput
              value={prompt}
              disabled={!selection}
              placeholder={PROMPT_PLACEHOLDER}
              ariaLabel={PROMPT_PLACEHOLDER}
              minRows={PROMPT_MIN_ROWS}
              maxRows={PROMPT_MAX_ROWS}
              onChange={({ detail }) => setPrompt(detail.value)}
              onAction={count}
              secondaryActions={
                <Button
                  variant="icon"
                  iconName="close"
                  ariaLabel="Clear text"
                  disabled={!prompt}
                  onClick={() => setPrompt('')}
                />
              }
              customPrimaryAction={
                <DoubleClickGuard>
                  <Button
                    variant="primary"
                    disabled={!canCount}
                    loading={countTokens.isPending}
                    onClick={count}
                  >
                    Count tokens
                  </Button>
                </DoubleClickGuard>
              }
            />
            {countTokens.error && (
              <Alert type="error" header="Failed to count tokens">
                {countTokens.error.message}
              </Alert>
            )}
          </SpaceBetween>
        </Container>
        <Container fitHeight header={<Header variant="h2">Token result</Header>}>
          <Box variant="awsui-key-label">Tokens</Box>
          <Box variant="awsui-value-large">
            {countTokens.data ? formatCount(countTokens.data.inputTokens) : EMPTY_VALUE}
          </Box>
        </Container>
      </Grid>
      {isSelectorOpen && (
        <ModelSelectorModal
          visible
          filterModel={supportsTokenCounting}
          onDismiss={() => setSelectorOpen(false)}
          onApply={chooseModel}
        />
      )}
    </ContentLayout>
  );
}
