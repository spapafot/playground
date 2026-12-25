import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import { useNavigate } from 'react-router-dom';

import { buildAssessPaths } from '../build-assess-paths';

const CREATE_OPTIONS = [
  { id: buildAssessPaths.createEvaluation, text: 'Automatic: Programmatic' },
  { id: buildAssessPaths.createJudgeEvaluation, text: 'Automatic: LLM as a judge' },
];

/** The "Create" menu of the model evaluations; human evaluations are left out. */
export function CreateEvaluationMenu({ variant }: { variant: 'normal' | 'primary' }) {
  const navigate = useNavigate();
  return (
    <ButtonDropdown
      variant={variant}
      items={CREATE_OPTIONS}
      onItemClick={({ detail }) => navigate(detail.id)}
    >
      Create
    </ButtonDropdown>
  );
}
