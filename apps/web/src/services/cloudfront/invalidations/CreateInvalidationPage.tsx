import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Textarea from '@cloudscape-design/components/textarea';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { dialogFailure } from '../../../components/dialog-failure';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications } from '../../../shell/notifications';
import { cloudFrontPaths } from '../cloudfront-paths';
import { useCreateInvalidation, useInvalidation } from '../cloudfront-queries';
import { FormPage } from '../distribution/FormPage';
import { LoadedDistribution } from '../distribution/LoadedDistribution';
import { InvalidationNotFound } from './InvalidationNotFound';

const MAX_PATHS = 3000;
const ROWS = 8;

function pathsOf(text: string): string[] {
  const paths = text.split('\n').map((line) => line.trim());
  return [...new Set(paths.filter(Boolean))];
}

function pathsError(paths: readonly string[]): string | undefined {
  if (paths.length === 0) return 'Enter at least one path, such as /images/* or /index.html.';
  if (paths.length > MAX_PATHS) return `Enter up to ${MAX_PATHS} paths.`;
  const withoutSlash = paths.find((path) => !path.startsWith('/'));
  if (withoutSlash) return `The path ${withoutSlash} has to start with a slash.`;
  const withWildcard = paths.find((path) => path.slice(0, -1).includes('*'));
  return withWildcard && `The path ${withWildcard} can have a wildcard only at its end.`;
}

interface InvalidationFormProps {
  distributionId: string;
  /** Those of the invalidation that is copied. */
  copiedPaths: readonly string[];
}

function InvalidationForm({ distributionId, copiedPaths }: InvalidationFormProps) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const create = useCreateInvalidation(distributionId);
  const [text, setText] = useState(copiedPaths.join('\n'));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const paths = pathsOf(text);
  const error = pathsError(paths);

  function submit(): boolean {
    setHasSubmitted(true);
    if (error) return false;
    create.mutate(paths, {
      onSuccess: ({ id }) => {
        notify({ type: 'success', content: `Invalidation ${id} was created.` });
        navigate(cloudFrontPaths.invalidation(distributionId, id));
      },
    });
    return true;
  }

  return (
    <FormPage
      title="Create invalidation"
      description="Choose which cached resources will be invalidated so that endpoints will load them again."
      submitLabel="Create invalidation"
      isSubmitting={create.isPending}
      onSubmit={submit}
      onCancel={() => navigate(cloudFrontPaths.distribution(distributionId, 'invalidations'))}
      failure={dialogFailure(create.error, 'Failed to create invalidation')}
    >
      <Container header={<Header variant="h2">Object paths</Header>}>
        <FormField
          label="Object paths to invalidate"
          info={<InfoLink topic="Object paths to invalidate" />}
          description="Put each path to invalidate on a separate line. Wildcards (*) are only valid at the end of the path."
          errorText={hasSubmitted && error}
          stretch
        >
          <Textarea
            value={text}
            rows={ROWS}
            placeholder={'/example/path/object1\n/example/path/object2\n/examplePathWithWildcard*'}
            onChange={({ detail }) => setText(detail.value)}
          />
        </FormField>
      </Container>
    </FormPage>
  );
}

export function CreateInvalidationPage() {
  const copiedId = useSearchParams()[0].get('copy') ?? '';
  return (
    <LoadedDistribution isForm>
      {({ id }) =>
        copiedId ? (
          <CopiedInvalidation distributionId={id} invalidationId={copiedId} />
        ) : (
          <InvalidationForm distributionId={id} copiedPaths={[]} />
        )
      }
    </LoadedDistribution>
  );
}

function CopiedInvalidation({
  distributionId,
  invalidationId,
}: {
  distributionId: string;
  invalidationId: string;
}) {
  const { data, error, refetch } = useInvalidation(distributionId, invalidationId);
  if (isNotFound(error)) {
    return <InvalidationNotFound distributionId={distributionId} invalidationId={invalidationId} />;
  }
  if (error && !data) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="invalidation"
        onRetry={() => void refetch()}
      />
    );
  }
  if (!data) return <LoadingState text="Loading invalidation" />;
  return <InvalidationForm distributionId={distributionId} copiedPaths={data.paths} />;
}
