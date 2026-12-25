import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { useNotifications, useReportError } from '../../../shell/notifications';
import { bedrockKeys } from '../bedrock-queries';
import { resolveServiceRoleArn, type ServiceRoleChoice } from '../components/service-role';
import { knowledgeBasesPaths } from './knowledge-bases-paths';
import { useCreateDataSource, useCreateKnowledgeBase } from './knowledge-bases-queries';
import type { CreateDataSourceInput, CreateKnowledgeBaseInput } from './knowledge-bases-types';
import { asApiError } from './submit-error';

interface NewKnowledgeBase {
  role: ServiceRoleChoice;
  toKnowledgeBase: (roleArn: string) => CreateKnowledgeBaseInput;
  dataSource: CreateDataSourceInput;
}

/**
 * Creates the role when it is new, then the Knowledge Base and its first data source, and opens
 * the Knowledge Base. `onRoleCreated` gets the role as an existing one: a second submit after a
 * later failure must not create it again.
 */
export function useKnowledgeBaseCreation(onRoleCreated: (role: ServiceRoleChoice) => void) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createKnowledgeBase = useCreateKnowledgeBase();
  const createDataSource = useCreateDataSource();
  const [isCreating, setIsCreating] = useState(false);
  const [errorText, setErrorText] = useState<string>();

  async function createAll({ role, toKnowledgeBase, dataSource }: NewKnowledgeBase) {
    const roleArn = await resolveServiceRoleArn(role);
    if (role.mode === 'new') {
      onRoleCreated({ mode: 'existing', roleArn });
      void queryClient.invalidateQueries({ queryKey: bedrockKeys.serviceRoles });
    }
    const knowledgeBase = await createKnowledgeBase.mutateAsync(toKnowledgeBase(roleArn));
    try {
      await createDataSource.mutateAsync({ knowledgeBaseId: knowledgeBase.id, input: dataSource });
    } catch (error) {
      // The Knowledge Base exists and its page can add the data source, so the form is done
      reportError(asApiError(error), 'Failed to create the data source');
    }
    notify({ type: 'success', content: `Knowledge Base ${knowledgeBase.name} created.` });
    navigate(knowledgeBasesPaths.knowledgeBase(knowledgeBase.id));
  }

  function create(knowledgeBase: NewKnowledgeBase): void {
    setErrorText(undefined);
    setIsCreating(true);
    createAll(knowledgeBase)
      .catch((error: unknown) => setErrorText(asApiError(error).message))
      .finally(() => setIsCreating(false));
  }

  return { create, isCreating, errorText };
}
