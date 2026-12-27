import { useMutation } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';

import type { ApiError } from '../../../api/client';
import { saveWithServiceRole } from '../../../components/save-with-service-role';
import type { ServiceRoleChoice } from '../../../components/service-role';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { BEDROCK_SERVICE_ID } from '../components/bedrock-service-ids';
import { refusedLocation } from '../components/refused-location';
import { locationOf } from './knowledge-bases-format';
import { knowledgeBasesPaths } from './knowledge-bases-paths';
import { useCreateDataSource, useCreateKnowledgeBase } from './knowledge-bases-queries';
import type {
  CreateDataSourceInput,
  CreateKnowledgeBaseInput,
  KnowledgeBase,
} from './knowledge-bases-types';

interface NewKnowledgeBase {
  role: ServiceRoleChoice;
  /** The OpenSearch Serverless collection that a new role must be allowed to use. */
  collectionArn?: string | null;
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
    mutationFn: async ({ role, collectionArn, toKnowledgeBase, dataSource }) => {
      const knowledgeBase = await saveWithServiceRole(
        role,
        BEDROCK_SERVICE_ID,
        (roleArn) =>
          createKnowledgeBase.mutateAsync({
            ...toKnowledgeBase(roleArn),
            dataSourceS3Uri: locationOf(dataSource),
          }),
        { details: collectionArn ? { collectionArn } : {} },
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

  /** `onRefusedLocation` is for a form that has to open the step with the location. */
  function create(knowledgeBase: NewKnowledgeBase, onRefusedLocation?: () => void): void {
    creation.mutate(knowledgeBase, {
      onError: (error) => {
        if (refusedLocation(error, locationOf(knowledgeBase.dataSource))) onRefusedLocation?.();
      },
      onSuccess: ({ id, name }) => {
        notify({ type: 'success', content: `Knowledge Base ${name} created.` });
        navigate(knowledgeBasesPaths.knowledgeBase(id));
      },
    });
  }

  const refused = refusedLocation(
    creation.error,
    creation.variables && locationOf(creation.variables.dataSource),
  );
  return {
    create,
    isCreating: creation.isPending,
    errorText: refused ? undefined : creation.error?.message,
    refusedLocation: refused,
  };
}
