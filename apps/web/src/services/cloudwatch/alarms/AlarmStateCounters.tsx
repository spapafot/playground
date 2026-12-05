import StatusIndicator from '@cloudscape-design/components/status-indicator';
import { useNavigate } from 'react-router-dom';

import { cloudwatchPaths } from '../cloudwatch-paths';
import { ALARM_STATE_DISPLAY, ALARM_STATES } from './alarm-format';
import { useAlarms } from './alarms-queries';

import './alarms.css';

/**
 * The three alarm state counters beside "Alarms" in the side nav, each linking to the alarm
 * list filtered by that state. Loaded with every CloudWatch page, so it must stay free of
 * chart code; until the list loads (or when it fails) the counters stay hidden.
 */
export function AlarmStateCounters() {
  const { data: alarms } = useAlarms();
  const navigate = useNavigate();
  if (!alarms) {
    return null;
  }

  return (
    <span className="lc-cw-alarm-counters">
      {ALARM_STATES.map((state) => {
        const display = ALARM_STATE_DISPLAY[state];
        const count = alarms.filter((alarm) => alarm.state === state).length;
        const href = cloudwatchPaths.alarmsInState(state);
        return (
          <a
            key={state}
            href={href}
            className="lc-cw-alarm-counter"
            onClick={(event) => {
              event.preventDefault();
              navigate(href);
            }}
          >
            <StatusIndicator type={display.statusType} iconAriaLabel={display.counterLabel}>
              <strong>
                <small>{count}</small>
              </strong>
            </StatusIndicator>
          </a>
        );
      })}
    </span>
  );
}
