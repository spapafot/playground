import { useCallback, useState } from 'react';

import { useEngineVersions } from '../rds-queries';
import type { EngineVersion } from '../rds-types';
import type { DatabaseForm, FormErrors, FormUpdate } from './database-form';

export interface DatabaseFormState {
  form: DatabaseForm;
  update: FormUpdate;
  replace: (form: DatabaseForm) => void;
  errors: FormErrors;
  setErrors: (errors: FormErrors) => void;
  /** The chosen version's catalog entry (family, major version, log types), once loaded. */
  version: EngineVersion | undefined;
}

/** The state every create, modify and restore page keeps: the form, its errors and version. */
export function useDatabaseForm(initial: () => DatabaseForm): DatabaseFormState {
  const [form, setForm] = useState<DatabaseForm>(initial);
  const [errors, setErrors] = useState<FormErrors>({});
  const update = useCallback<FormUpdate>(
    (patch) => setForm((current) => ({ ...current, ...patch })),
    [],
  );
  const versions = useEngineVersions(form.engine);
  const version = versions.data?.find((candidate) => candidate.version === form.engineVersion);
  return { form, update, replace: setForm, errors, setErrors, version };
}
