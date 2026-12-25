import FormField from '@cloudscape-design/components/form-field';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import type { ApiError } from '../../../../api/client';
import { promptApi } from '../../prompt-management/prompt-api';
import { promptKeys, usePrompts, usePromptVersions } from '../../prompt-management/prompt-queries';
import type { Prompt } from '../../prompt-management/prompt-types';
import type { NodeFieldsProps } from './node-fields';
import { promptArnOf, withManagedPrompt } from './prompt-node';

const PROMPT_ARN = /^(.+:prompt\/([0-9a-zA-Z]+))(?::(\d+))?$/;
const DRAFT = 'DRAFT';

function versionLabel(version: string): string {
  return version === DRAFT ? 'Draft' : `Version ${version}`;
}

/** The prompt and its version. Its variables become the inputs of the node. */
export function ManagedPromptFields({ node, errorOf, onChange }: NodeFieldsProps) {
  const queryClient = useQueryClient();
  const [loadError, setLoadError] = useState<string>();
  const [isLoading, setIsLoading] = useState(false);
  const [, promptArn = '', promptId = '', version = DRAFT] =
    PROMPT_ARN.exec(promptArnOf(node) ?? '') ?? [];
  const prompts = usePrompts();
  const versions = usePromptVersions(promptId, promptId !== '');
  const promptName = prompts.data?.find(({ id }) => id === promptId)?.name ?? promptId;

  /** The variables are read first: the node needs them as its inputs. */
  async function choose(id: string, chosenVersion: string, arn: string): Promise<void> {
    setLoadError(undefined);
    setIsLoading(true);
    try {
      const { template } = await queryClient.fetchQuery<Prompt, ApiError>(
        chosenVersion === DRAFT
          ? { queryKey: promptKeys.draft(id), queryFn: () => promptApi.get(id) }
          : {
              queryKey: promptKeys.version(id, chosenVersion),
              queryFn: () => promptApi.getVersion(id, chosenVersion),
            },
      );
      onChange((current) => withManagedPrompt(current, arn, template?.variables ?? []));
    } catch (error) {
      setLoadError(`The prompt could not be loaded: ${(error as ApiError).message}`);
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <SpaceBetween size="l">
      <FormField
        label="Prompt from Prompt Management"
        errorText={loadError ?? errorOf(node.key, 'promptArn')}
      >
        <Select
          selectedOption={promptId ? { value: promptId, label: promptName } : null}
          options={(prompts.data ?? []).map(({ id, name, description }) => ({
            value: id,
            label: name,
            description: description ?? undefined,
          }))}
          placeholder="Choose a prompt"
          filteringType="auto"
          disabled={isLoading}
          statusType={prompts.isPending ? 'loading' : prompts.error ? 'error' : 'finished'}
          loadingText="Loading prompts"
          errorText="The prompts could not be loaded."
          empty="No prompts"
          onChange={({ detail }) => {
            const chosen = prompts.data?.find(({ id }) => id === detail.selectedOption.value);
            if (chosen) void choose(chosen.id, DRAFT, chosen.arn);
          }}
        />
      </FormField>
      {promptId !== '' && (
        <FormField label="Prompt version">
          <Select
            selectedOption={{ value: version, label: versionLabel(version) }}
            options={[DRAFT, ...(versions.data ?? []).map((item) => item.version)].map((value) => ({
              value,
              label: versionLabel(value),
            }))}
            disabled={isLoading}
            statusType={versions.isPending ? 'loading' : versions.error ? 'error' : 'finished'}
            loadingText="Loading versions"
            errorText="The versions could not be loaded."
            onChange={({ detail }) => {
              const chosen = detail.selectedOption.value ?? DRAFT;
              const arn = chosen === DRAFT ? promptArn : `${promptArn}:${chosen}`;
              void choose(promptId, chosen, arn);
            }}
          />
        </FormField>
      )}
    </SpaceBetween>
  );
}
