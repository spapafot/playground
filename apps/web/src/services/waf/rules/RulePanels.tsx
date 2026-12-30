import { NotFoundState } from '../../../components/NotFoundState';
import { OpenedForm } from '../../../components/OpenedForm';
import { usePanelNavigation } from '../panels/panel-navigation';
import { PanelBody } from '../panels/PanelBody';
import type { RuleHolderRef } from '../panels/rule-holder';
import { RuleHolderState } from '../panels/RuleHolderState';
import type { RulePanelId } from '../waf-paths';
import type { RuleDraft } from './rule-draft';
import type { ShortForm } from './RuleContentFields';
import { RuleForm } from './RuleForm';

interface NewRulePanelProps {
  holder: RuleHolderRef;
  back: { text: string; panel: RulePanelId };
  draft: RuleDraft;
  shortForm?: ShortForm;
}

export function NewRulePanel({ holder, back, draft, shortForm }: NewRulePanelProps) {
  return (
    <PanelBody back={back}>
      <RuleHolderState holder={holder} needsFreshState>
        {(detail) => (
          <OpenedForm openedWith={detail}>
            {(openedWith) => (
              <RuleForm
                holder={holder}
                openedWith={openedWith}
                start={{ draft, stored: null }}
                shortForm={shortForm}
              />
            )}
          </OpenedForm>
        )}
      </RuleHolderState>
    </PanelBody>
  );
}

interface EditRulePanelProps {
  holder: RuleHolderRef;
  ruleName: string;
}

export function EditRulePanel({ holder, ruleName }: EditRulePanelProps) {
  const { hrefOf } = usePanelNavigation();
  const listTitle = `Manage rules for ${holder.key.name}`;

  return (
    <PanelBody back={{ text: listTitle, panel: 'rules' }}>
      <RuleHolderState holder={holder} needsFreshState>
        {(detail) => (
          <OpenedForm openedWith={detail}>
            {(openedWith) => {
              const stored = openedWith.document.Rules?.find((rule) => rule.Name === ruleName);
              return stored ? (
                <RuleForm holder={holder} openedWith={openedWith} start={{ stored }} />
              ) : (
                <NotFoundState
                  title="Rule not found"
                  message={`There is no rule ${ruleName}. It may have been deleted or renamed.`}
                  backHref={hrefOf('rules')}
                  backText={listTitle}
                />
              );
            }}
          </OpenedForm>
        )}
      </RuleHolderState>
    </PanelBody>
  );
}
