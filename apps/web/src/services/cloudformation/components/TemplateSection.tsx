import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { UseQueryResult } from '@tanstack/react-query';
import type { ReactNode } from 'react';

import type { ApiError } from '../../../api/client';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications } from '../../../shell/notifications';
import type { Template } from '../cloudformation-types';
import { TemplateView } from './TemplateView';

interface TemplateSectionProps {
  query: UseQueryResult<Template, ApiError>;
  /** A control between the header and the text. */
  children?: ReactNode;
}

/** The template as CloudFormation has it, with its comments. */
export function TemplateSection({ query, children }: TemplateSectionProps) {
  const { data: template, error, isFetching, isPending, refetch } = query;
  const { notify } = useNotifications();

  async function copy(text: string): Promise<void> {
    const id = 'copy-template';
    try {
      await navigator.clipboard.writeText(text);
      notify({ id, type: 'success', content: 'Template copied' });
    } catch {
      notify({ id, type: 'error', content: 'Failed to copy the template.' });
    }
  }

  return (
    <Container
      header={
        <Header
          variant="h2"
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button
                iconName="copy"
                disabled={!template}
                onClick={() => template && void copy(template.body)}
              >
                Copy template
              </Button>
              <Button
                iconName="refresh"
                ariaLabel="Refresh template"
                loading={isFetching && !isPending}
                onClick={() => void refetch()}
              />
            </SpaceBetween>
          }
        >
          Template
        </Header>
      }
    >
      <SpaceBetween size="m">
        {children}
        {error && (
          <ResourceErrorAlert
            error={error}
            resourceLabel="the template"
            onRetry={() => void refetch()}
          />
        )}
        {template ? (
          <TemplateView body={template.body} label="Template" />
        ) : (
          !error && <LoadingState text="Loading template" />
        )}
      </SpaceBetween>
    </Container>
  );
}
