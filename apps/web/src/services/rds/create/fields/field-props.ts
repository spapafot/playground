import type { EngineVersion } from '../../rds-types';
import type { DatabaseForm, FormErrors, FormUpdate } from '../database-form';

/** What every field of the create, modify and restore forms receives. */
export interface FieldProps {
  form: DatabaseForm;
  update: FormUpdate;
  errors: FormErrors;
}

/** Fields whose options depend on the chosen engine version (family, log types). */
export interface VersionFieldProps extends FieldProps {
  version: EngineVersion | undefined;
}

/** Which resource the form creates or changes; it picks "DB instance" or "DB cluster" texts. */
export type ResourceKind = 'instance' | 'cluster';
