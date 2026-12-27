import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import { useNavigate } from 'react-router-dom';

import { knowledgeBasesPaths } from './knowledge-bases-paths';

/** The console's split button: "Create Managed KB", and the other types in its menu. */
export function CreateKnowledgeBaseMenu({ variant }: { variant: 'primary' | 'normal' }) {
  const navigate = useNavigate();
  return (
    <ButtonDropdown
      variant={variant}
      ariaLabel="More Knowledge Base types"
      mainAction={{
        text: 'Create Managed KB',
        onClick: () => navigate(knowledgeBasesPaths.createManaged),
      }}
      items={[
        {
          text: 'Bedrock-managed KB',
          items: [
            {
              id: knowledgeBasesPaths.createManaged,
              text: 'Managed KB - recommended',
              secondaryText:
                'Build a managed vector store with agentic retrieval and data connectors while AWS handles the retrieval pipeline.',
            },
          ],
        },
        {
          text: 'Self-managed KB',
          items: [
            {
              id: knowledgeBasesPaths.createVector,
              text: 'Unstructured Vector Store KB',
              secondaryText:
                'Build your own vector retrieval pipeline for unstructured content with full control over indexing and ranking.',
            },
          ],
        },
      ]}
      onItemClick={({ detail }) => navigate(detail.id)}
    />
  );
}
