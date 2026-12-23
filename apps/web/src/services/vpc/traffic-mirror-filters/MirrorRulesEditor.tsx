import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { OptionalLabel } from '../components/OptionalLabel';
import { type MirrorRuleDraft, newRuleDraft, otherNumbers } from './mirror-rules';
import { MirrorRuleFields } from './MirrorRuleFields';

const FIELD_COLUMNS = 4;

interface MirrorRulesEditorProps {
  /** "Inbound" or "Outbound". */
  direction: string;
  drafts: readonly MirrorRuleDraft[];
  showErrors: boolean;
  onChange: (drafts: MirrorRuleDraft[]) => void;
}

/** The rules of one direction on the create page. */
export function MirrorRulesEditor({
  direction,
  drafts,
  showErrors,
  onChange,
}: MirrorRulesEditorProps) {
  const lowerCaseDirection = direction.toLowerCase();

  function addRule(): void {
    const numbers = drafts.map((draft) => Number(draft.ruleNumber) || 0);
    const nextKey = Math.max(-1, ...drafts.map((draft) => draft.key)) + 1;
    onChange([...drafts, newRuleDraft(numbers, nextKey)]);
  }

  return (
    <Container
      header={
        <Header
          variant="h2"
          description={`Which ${lowerCaseDirection} traffic is mirrored. The rule with the lowest number that matches decides.`}
        >
          <OptionalLabel text={`${direction} rules`} />
        </Header>
      }
    >
      <SpaceBetween size="l">
        {drafts.length === 0 && (
          <Box color="text-body-secondary">
            {`No rules. Without a rule, no ${lowerCaseDirection} traffic is mirrored.`}
          </Box>
        )}
        {drafts.map((draft, index) => {
          const ruleName = `${lowerCaseDirection} rule ${index + 1}`;
          return (
            <div key={draft.key} role="group" aria-label={`${direction} rule ${index + 1}`}>
              <SpaceBetween size="s">
                <Header
                  variant="h3"
                  actions={
                    <Button
                      formAction="none"
                      ariaLabel={`Remove ${ruleName}`}
                      onClick={() => onChange(drafts.filter(({ key }) => key !== draft.key))}
                    >
                      Remove
                    </Button>
                  }
                >
                  {`Rule ${index + 1}`}
                </Header>
                <MirrorRuleFields
                  draft={draft}
                  takenNumbers={otherNumbers(drafts, draft.key)}
                  columns={FIELD_COLUMNS}
                  showErrors={showErrors}
                  onChange={(changes) =>
                    onChange(
                      drafts.map((other) =>
                        other.key === draft.key ? { ...other, ...changes } : other,
                      ),
                    )
                  }
                />
              </SpaceBetween>
            </div>
          );
        })}
        <Button formAction="none" ariaLabel={`Add ${lowerCaseDirection} rule`} onClick={addRule}>
          Add rule
        </Button>
      </SpaceBetween>
    </Container>
  );
}
