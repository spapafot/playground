import { useMutation } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';

import type { ApiError } from '../../../api/client';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { saveWithServiceRole, type ServiceRoleChoice } from '../components/service-role';
import { knowledgeBasesPaths } from './knowledge-bases-paths';
import { useCreateDataSource, useCreateKnowledgeBase } from './knowledge-bases-queries';
import type {
  CreateDataSourceInput,
  CreateKnowledgeBaseInput,
  KnowledgeBase,
} from './knowledge-bases-types';

interface NewKnowledgeBase {
  role: ServiceRoleChoice;
  toKnowledgeBase: (roleArn: string) => CreateKnowledgeBaseInput;
  dataSource: CreateDataSourceInput;
}

/**
 * Creates the role when it is new, then the Knowledge Base and its first data source, and opens
 * the Knowledge Base. Nothing stays when the Knowledge Base is refused.
 */
export function useKnowledgeBaseCreation() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createKnowledgeBase = useCreateKnowledgeBase();
  const createDataSource = useCreateDataSource();
  const creation = useMutation<KnowledgeBase, ApiError, NewKnowledgeBase>({
    mutationFn: async ({ role, toKnowledgeBase, dataSource }) => {
      const knowledgeBase = await saveWithServiceRole(role, (roleArn) =>
        createKnowledgeBase.mutateAsync(toKnowledgeBase(roleArn)),
      );
      try {
        await createDataSource.mutateAsync({
          knowledgeBaseId: knowledgeBase.id,
          input: dataSource,
        });
      } catch (error) {
        // The Knowledge Base exists and its page can add the data source, so the form is done
        reportError(error as ApiError, 'Failed to create the data source');
      }
      return knowledgeBase;
    },
  });

  function create(knowledgeBase: NewKnowledgeBase): void {
    creation.mutate(knowledgeBase, {
      onSuccess: ({ id, name }) => {
        notify({ type: 'success', content: `Knowledge Base ${name} created.` });
        navigate(knowledgeBasesPaths.knowledgeBase(id));
      },
    });
  }

  return { create, isCreating: creation.isPending, errorText: creation.error?.message };
}
