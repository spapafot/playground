import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import { useState } from 'react';

import { EmptyState } from '../../../../../components/EmptyState';
import { RouterLink } from '../../../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../../../config';
import { arnLastSegment } from '../../build-assess-format';
import { buildAssessPaths } from '../../build-assess-paths';
import type { Project } from '../../build-assess-types';
import { AssociateLibraryModal } from './AssociateLibraryModal';
import { DissociateProjectModal } from './DissociateProjectModal';
import { useLibraries } from './library-queries';

/** "Associated library" of the project details: a project can use one library. */
export function ProjectLibrary({ project }: { project: Project }) {
  const { data: libraries } = useLibraries();
  const [isAssociating, setIsAssociating] = useState(false);
  const [dissociating, setDissociating] = useState<{ arn: string; name: string } | null>(null);
  const { libraryArn } = project;
  const library = libraries?.find((candidate) => candidate.arn === libraryArn);
  const name = library?.name ?? (libraryArn ? arnLastSegment(libraryArn) : '');

  return (
    <Container
      header={
        <Header
          variant="h2"
          actions={
            libraryArn ? (
              <Button onClick={() => setDissociating({ arn: libraryArn, name })}>
                Dissociate library
              </Button>
            ) : (
              <Button onClick={() => setIsAssociating(true)}>Associate a library</Button>
            )
          }
        >
          Associated library
        </Header>
      }
    >
      {libraryArn ? (
        <KeyValuePairs
          columns={2}
          items={[
            {
              label: 'Library name',
              value: <RouterLink href={buildAssessPaths.library(libraryArn)}>{name}</RouterLink>,
            },
            { label: 'Description', value: library?.description ?? EMPTY_VALUE },
          ]}
        />
      ) : (
        <EmptyState
          title="No associated library"
          description="A library adds custom vocabulary to the audio and video jobs of this project."
        />
      )}
      {isAssociating && (
        <AssociateLibraryModal project={project} onDismiss={() => setIsAssociating(false)} />
      )}
      {dissociating && (
        <DissociateProjectModal
          project={project}
          library={dissociating}
          onDismiss={() => setDissociating(null)}
        />
      )}
    </Container>
  );
}
