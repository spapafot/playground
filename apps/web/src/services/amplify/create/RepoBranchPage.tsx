import {
  CheckboxField,
  Flex,
  Heading,
  Radio,
  RadioGroupField,
  TextField,
} from '@aws-amplify/ui-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { amplifyPaths } from '../amplify-paths';
import { AmplifyCreateLayout, HEADING_FONT_SIZE, PageHeading } from '../ui';
import '../overview/overview.css';
import './create.css';
import { CreateFooter, GIT_STEPS } from './CreateFooter';
import { branchNameProblem, repositoryProblem, REQUIRED } from './create-validation';
import { clearGitDraft, getGitDraft, startGitDraft, updateGitDraft } from './git-draft';

type Field = 'repository' | 'branchName' | 'monorepoRoot';

/**
 * Git step 2 (capture 08). Playground cannot list repositories or branches, so both are typed.
 * The step opens without a draft too (its only earlier input is the provider, which changes
 * nothing here); steps 3 and 4 need the draft.
 */
export function RepoBranchPage() {
  const navigate = useNavigate();
  const [initial] = useState(() => {
    if (!getGitDraft()) {
      startGitDraft('github');
    }
    return getGitDraft();
  });
  const [repository, setRepository] = useState(initial?.repository ?? '');
  const [branchName, setBranchName] = useState(initial?.branchName ?? '');
  const [isMonorepo, setIsMonorepo] = useState(initial?.isMonorepo ?? false);
  const [monorepoRoot, setMonorepoRoot] = useState(initial?.monorepoRoot ?? '');
  const [touched, setTouched] = useState<ReadonlySet<Field>>(new Set());

  const problems: Record<Field, string | null> = {
    repository: repositoryProblem(repository),
    branchName: branchNameProblem(branchName),
    monorepoRoot: isMonorepo && !monorepoRoot.trim() ? REQUIRED : null,
  };
  const isValid = Object.values(problems).every((problem) => problem === null);

  function shownProblem(field: Field): string | undefined {
    return touched.has(field) ? (problems[field] ?? undefined) : undefined;
  }

  function touch(field: Field): void {
    setTouched((current) => new Set(current).add(field));
  }

  function save(): void {
    updateGitDraft({
      repository: repository.trim(),
      branchName: branchName.trim(),
      isMonorepo,
      monorepoRoot: isMonorepo ? monorepoRoot.trim() : '',
    });
  }

  return (
    <AmplifyCreateLayout steps={GIT_STEPS} currentStep={1}>
      <div className="pg-amp-repo-branch">
        <PageHeading title="Add repository and branch" />
        <Flex direction="column" gap="medium">
          <Heading level={2} fontSize={HEADING_FONT_SIZE[2]}>
            Select repository
          </Heading>
          <RadioGroupField
            legend="Select repository"
            legendHidden
            name="selectionMethod"
            value="url"
            onChange={() => undefined}
          >
            <Radio value="url">Enter repository URL</Radio>
          </RadioGroupField>
          <TextField
            label="Repository URL"
            placeholder="https://github.com/<owner>/<repository>"
            value={repository}
            onChange={(event) => setRepository(event.target.value)}
            onBlur={() => touch('repository')}
            hasError={Boolean(shownProblem('repository'))}
            errorMessage={shownProblem('repository')}
            isRequired
          />
        </Flex>
        <Flex direction="column" gap="medium">
          <Heading level={2} fontSize={HEADING_FONT_SIZE[2]}>
            Select branch
          </Heading>
          <TextField
            label="Select branch"
            labelHidden
            placeholder="Enter a branch name"
            value={branchName}
            onChange={(event) => setBranchName(event.target.value)}
            onBlur={() => touch('branchName')}
            hasError={Boolean(shownProblem('branchName'))}
            errorMessage={shownProblem('branchName')}
            isRequired
          />
        </Flex>
        <Flex direction="column" gap="medium">
          <CheckboxField
            label="My app is a monorepo"
            name="isMonoRepo"
            value="yes"
            checked={isMonorepo}
            onChange={(event) => setIsMonorepo(event.target.checked)}
          />
          {isMonorepo && (
            <TextField
              label="Monorepo root directory"
              name="monorepoRootDir"
              placeholder="Enter the root directory of your app (e.g. src/myapp)"
              value={monorepoRoot}
              onChange={(event) => setMonorepoRoot(event.target.value)}
              onBlur={() => touch('monorepoRoot')}
              hasError={Boolean(shownProblem('monorepoRoot'))}
              errorMessage={shownProblem('monorepoRoot')}
            />
          )}
        </Flex>
        <CreateFooter
          onCancel={() => {
            clearGitDraft();
            navigate(amplifyPaths.apps);
          }}
          onPrevious={() => {
            save();
            navigate(amplifyPaths.createSource);
          }}
          primaryLabel="Next"
          primaryDisabled={!isValid}
          onPrimary={() => {
            save();
            navigate(amplifyPaths.createAppSettings);
          }}
        />
      </div>
    </AmplifyCreateLayout>
  );
}
