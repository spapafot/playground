import FormField from '@cloudscape-design/components/form-field';
import Link from '@cloudscape-design/components/link';
import Select from '@cloudscape-design/components/select';

import { knowledgeBasesPaths } from '../../../knowledge-bases/knowledge-bases-paths';
import { useKnowledgeBases } from '../../../knowledge-bases/knowledge-bases-queries';

interface KnowledgeBaseFieldProps {
  value: string | null;
  errorText?: string;
  onChange: (knowledgeBaseId: string | null) => void;
}

export function KnowledgeBaseField({ value, errorText, onChange }: KnowledgeBaseFieldProps) {
  const { data: knowledgeBases, isPending, error, refetch } = useKnowledgeBases();
  const options = (knowledgeBases ?? []).map(({ id, name, description }) => ({
    value: id,
    label: name,
    labelTag: id,
    description: description ?? undefined,
  }));
  const statusType = error ? 'error' : isPending ? 'loading' : 'finished';
  return (
    <FormField
      label="Choose a Knowledge Base"
      description={
        <>
          Select a previously created Knowledge Base or create a new one by navigating to{' '}
          <Link external fontSize="body-s" href={knowledgeBasesPaths.list}>
            Knowledge Base page
          </Link>
        </>
      }
      errorText={errorText}
    >
      <Select
        filteringType="auto"
        placeholder="Choose a knowledge base"
        selectedOption={options.find((option) => option.value === value) ?? null}
        options={options}
        statusType={statusType}
        loadingText="Loading knowledge bases"
        errorText={error ? `Failed to load knowledge bases: ${error.message}` : undefined}
        recoveryText="Retry"
        empty="No knowledge bases"
        onLoadItems={() => {
          if (error) void refetch();
        }}
        onChange={({ detail }) => onChange(detail.selectedOption.value ?? null)}
      />
    </FormField>
  );
}
