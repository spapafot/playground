import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { RouterLink } from '../../../components/RouterLink';
import { usePanelNavigation } from '../panels/panel-navigation';
import { PanelBody } from '../panels/PanelBody';
import type { RuleHolderRef } from '../panels/rule-holder';
import { RuleHolderState } from '../panels/RuleHolderState';
import { CONTENT_TYPE_LABELS } from './response-body-draft';

/** The named response bodies that the rules can answer with. */
export function ResponseBodiesPanel({ holder }: { holder: RuleHolderRef }) {
  const { hrefOf, open } = usePanelNavigation();
  return (
    <PanelBody
      back={{ text: holder.key.name }}
      footer={
        <Button variant="link" onClick={() => open()}>
          Cancel
        </Button>
      }
    >
      <RuleHolderState holder={holder}>
        {({ document }) => {
          const bodies = Object.entries(document.CustomResponseBodies ?? {});
          return (
            <SpaceBetween size="m">
              {bodies.length === 0 && (
                <Box color="text-status-inactive">No custom response bodies</Box>
              )}
              {bodies
                .sort(([first], [second]) => first.localeCompare(second))
                .map(([name, { ContentType: contentType }]) => (
                  <Container key={name}>
                    <SpaceBetween direction="horizontal" size="s">
                      <RouterLink href={hrefOf('response-body', name)}>{name}</RouterLink>
                      <Box color="text-body-secondary">{CONTENT_TYPE_LABELS[contentType]}</Box>
                    </SpaceBetween>
                  </Container>
                ))}
              <Button onClick={() => open('response-body')}>Create new custom response body</Button>
            </SpaceBetween>
          );
        }}
      </RuleHolderState>
    </PanelBody>
  );
}
