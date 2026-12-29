import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { JsonBlock } from '../../../../components/JsonBlock';
import { indentJson } from '../../../../utils/json';
import type { BundleComponent } from '../tools-types';

/** The components of a bundle or of one of its versions. */
export function BundleComponents({ components }: { components: readonly BundleComponent[] }) {
  return (
    <Container
      header={<Header counter={`(${components.length})`}>Component configurations</Header>}
    >
      {components.length === 0 ? (
        <Box color="text-body-secondary">This version has no components.</Box>
      ) : (
        <SpaceBetween size="s">
          {components.map((component) => (
            <ExpandableSection key={component.id} headerText={component.id} defaultExpanded>
              <JsonBlock
                label={`Configuration of ${component.id}`}
                text={indentJson(component.configuration)}
                showCopyButton
              />
            </ExpandableSection>
          ))}
        </SpaceBetween>
      )}
    </Container>
  );
}
