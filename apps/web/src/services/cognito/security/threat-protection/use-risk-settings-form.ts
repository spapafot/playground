import type { QueryKey } from '@tanstack/react-query';
import { useState } from 'react';

import type { ApiError } from '../../../../api/client';
import { useLoadedState } from '../../../../api/use-loaded-state';
import type { RiskSettings, RiskSettingsChanges } from '../security-types';
import { moveRiskChanges, toRiskChanges } from './risk-changes';
import {
  DEFAULT_RISK_SETTINGS,
  type RiskSettingsErrors,
  type RiskSettingsFormValue,
  toFormValue,
  toRiskSettings,
  validateRiskSettings,
} from './risk-settings-form';

interface RiskSettingsFormOptions {
  queryKey: QueryKey;
  /** The stored settings, null without any. */
  opened: RiskSettings | null;
  /** What the fields show at first, when that is not the stored settings. */
  startWith?: RiskSettings;
  poolArn: string;
}

export interface RiskSettingsForm {
  value: RiskSettingsFormValue;
  setValue: (value: RiskSettingsFormValue) => void;
  errors: RiskSettingsErrors;
  /** The fields as settings. */
  settings: RiskSettings;
  /** Undefined without a change. */
  changes: RiskSettingsChanges | undefined;
  /** Whether settings are stored, as far as the form knows. */
  isStored: boolean;
  hasChangedElsewhere: boolean;
  /** For a failed save. After a change elsewhere the form shows it, with the user's changes. */
  reloadAfter: (error: ApiError) => void;
}

/** The state of the risk responses form, for a user pool and for an app client. */
export function useRiskSettingsForm({
  queryKey,
  opened,
  startWith,
  poolArn,
}: RiskSettingsFormOptions): RiskSettingsForm {
  const loaded = useLoadedState<RiskSettings | null>(queryKey, opened);
  const stored = loaded.state ?? DEFAULT_RISK_SETTINGS;
  // The fields hold only the sender's address, so its SES identity comes from these
  const [filledFrom, setFilledFrom] = useState(startWith ?? stored);
  const [value, setValue] = useState(() => toFormValue(filledFrom));
  const settings = toRiskSettings(value, stored, poolArn, filledFrom.notification);

  return {
    value,
    setValue,
    errors: validateRiskSettings(value, stored),
    settings,
    changes: toRiskChanges(stored, settings),
    isStored: loaded.state !== null,
    hasChangedElsewhere: loaded.hasChanged,
    reloadAfter: (error) => {
      loaded.reloadAfter(error, (current) => {
        const moved = moveRiskChanges(stored, settings, current ?? DEFAULT_RISK_SETTINGS);
        setFilledFrom(moved);
        setValue(toFormValue(moved));
      });
    },
  };
}
