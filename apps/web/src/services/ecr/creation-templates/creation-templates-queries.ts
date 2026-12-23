import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import { isNotFound, request, type ApiError } from '../../../api/client';
import { ecrQueryKeys } from '../ecr-queries';
import type { EncryptionType, TagMutability } from '../ecr-types';

const TEMPLATES_API_PATH = '/ecr/registry/creation-templates';

export type TemplateUse = 'PULL_THROUGH_CACHE' | 'REPLICATION' | 'CREATE_ON_PUSH';

interface TemplateSettings {
  description: string;
  /** What makes ECR create a repository with the template. */
  appliedFor: TemplateUse[];
  tagMutability: TagMutability;
  exclusionFilters: string[];
  encryptionType: EncryptionType;
  repositoryPolicy: string | null;
  lifecyclePolicy: string | null;
  tags: Record<string, string>;
}

export interface CreationTemplate extends TemplateSettings {
  /** The start of the names of the repositories it is for; ROOT for any. */
  prefix: string;
  kmsKey: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface CreationTemplateInput extends TemplateSettings {
  /** Key ARN; the AWS managed key when left out. */
  kmsKey?: string;
}

/** Prefix of the queries of single templates; exact for the list itself. */
const templatesKey = [...ecrQueryKeys.registry, 'creation-templates'] as const;

export function templateKey(prefix: string) {
  return [...templatesKey, prefix] as const;
}

function templateApiPath(prefix: string): string {
  return `${TEMPLATES_API_PATH}/${encodeURIComponent(prefix)}`;
}

export function useCreationTemplates(): UseQueryResult<CreationTemplate[], ApiError> {
  return useQuery<CreationTemplate[], ApiError>({
    queryKey: templatesKey,
    queryFn: async () =>
      (await request<{ creationTemplates: CreationTemplate[] }>(TEMPLATES_API_PATH))
        .creationTemplates,
  });
}

export function useCreationTemplate(prefix: string): UseQueryResult<CreationTemplate, ApiError> {
  return useQuery<CreationTemplate, ApiError>({
    queryKey: templateKey(prefix),
    queryFn: async () =>
      (await request<{ creationTemplate: CreationTemplate }>(templateApiPath(prefix)))
        .creationTemplate,
  });
}

interface SaveTemplateVariables {
  prefix: string;
  input: CreationTemplateInput;
  /** The template that the form was filled from, or null for a new one. */
  loaded: CreationTemplate | null;
}

/** Creates the template of a prefix, or replaces its settings when it exists. */
export function useSaveCreationTemplate(): UseMutationResult<
  void,
  ApiError,
  SaveTemplateVariables
> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, SaveTemplateVariables>({
    mutationFn: async ({ prefix, input, loaded }) => {
      if (loaded === null) {
        await request<unknown>(TEMPLATES_API_PATH, { method: 'POST', body: { prefix, ...input } });
      } else {
        const body = { ...input, loaded };
        await request<void>(templateApiPath(prefix), { method: 'PUT', body });
      }
    },
    onSettled: async (_result, error) => {
      // Reading a deleted template again would replace the form, and what was typed, with an error
      if (isNotFound(error)) return;
      await queryClient.invalidateQueries({ queryKey: templatesKey });
    },
  });
}

export function useDeleteCreationTemplate(): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: (prefix) => request<void>(templateApiPath(prefix), { method: 'DELETE' }),
    onSuccess: async (_result, prefix) => {
      // A new template with the same prefix must not open with the settings of this one
      queryClient.removeQueries({ queryKey: templateKey(prefix) });
      await queryClient.invalidateQueries({ queryKey: templatesKey, exact: true });
    },
  });
}
