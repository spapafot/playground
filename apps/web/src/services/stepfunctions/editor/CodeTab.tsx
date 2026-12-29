import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { InfoLink } from '../../../components/InfoLink';
import { JsonEditor } from '../../../components/JsonEditor';
import { useCopyText } from '../../../components/use-copy-text';
import { indentJson } from '../../../utils/json';
import { DefinitionFindings } from './DefinitionFindings';
import { EmulatorLimits } from './EmulatorLimits';
import type { DefinitionCheck } from './use-definition-check';

const EDITOR_HEIGHT_PX = 480;
const NO_ERROR_TEXT = '';

interface CodeTabProps {
  definition: string;
  onChange: (definition: string) => void;
  check: DefinitionCheck;
}

/** The "Code" view of the editor, without the graph beside it. */
export function CodeTab({ definition, onChange, check }: CodeTabProps) {
  const copyText = useCopyText();
  return (
    <SpaceBetween size="l">
      <Container
        header={
          <Header
            variant="h2"
            info={<InfoLink topic="Definition" />}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button formAction="none" onClick={() => onChange(indentJson(definition))}>
                  Format
                </Button>
                <Button
                  formAction="none"
                  iconName="copy"
                  onClick={() => void copyText('Definition', definition)}
                >
                  Copy
                </Button>
              </SpaceBetween>
            }
          >
            Definition
          </Header>
        }
      >
        <SpaceBetween size="m">
          <JsonEditor
            ariaLabel="Definition"
            value={definition}
            height={EDITOR_HEIGHT_PX}
            // The findings below name the place of a syntax error too
            errorText={NO_ERROR_TEXT}
            onChange={onChange}
          />
          <DefinitionFindings check={check} definition={definition} />
        </SpaceBetween>
      </Container>
      <EmulatorLimits />
    </SpaceBetween>
  );
}
