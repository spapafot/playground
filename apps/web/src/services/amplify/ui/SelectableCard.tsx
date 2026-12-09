import { useId, type ReactNode } from 'react';

import { Icon, type IconName } from './Icon';

export interface SelectableCardProps {
  /** The radio group name, the same on every card of a group. */
  name: string;
  value: string;
  label: ReactNode;
  /** A 24px glyph before the label, as "Drag and drop" or "Deploy without Git". */
  icon?: IconName;
  /** A line under the label. */
  description?: ReactNode;
  /**
   * Sets the description under the label, after the radio, in the tertiary colour (Add firewall).
   * Without it the description spans the card below the radio row (Create alarm).
   */
  indentDescription?: boolean;
  checked: boolean;
  onChange: (value: string) => void;
  disabled?: boolean;
}

/**
 * The console's radio card (Create app, manual deployment method, notification setup). A real
 * radio input carries the state, so arrow keys and screen readers work as in any radio group.
 */
export function SelectableCard({
  name,
  value,
  label,
  icon,
  description,
  indentDescription = false,
  checked,
  onChange,
  disabled = false,
}: SelectableCardProps) {
  const labelId = useId();
  const descriptionId = useId();
  const classes = ['amplify-label', 'amplify-selectable-card'];
  if (checked) {
    classes.push('amplify-selectable-card--selected');
  }
  if (disabled) {
    classes.push('amplify-selectable-card--disabled');
  }
  const labelNode = (
    <span className="amplify-selectable-card__label" id={labelId}>
      {icon && <Icon name={icon} size={24} />}
      {label}
    </span>
  );
  const descriptionNode = description && (
    <span
      className={
        indentDescription
          ? 'amplify-text amplify-text--tertiary playground-amplify-selectable-card__note'
          : 'amplify-text playground-amplify-selectable-card__description'
      }
      id={descriptionId}
    >
      {description}
    </span>
  );
  return (
    <label className={classes.join(' ')}>
      <span
        className={
          indentDescription
            ? 'playground-amplify-selectable-card__row playground-amplify-selectable-card__row--top'
            : 'playground-amplify-selectable-card__row'
        }
      >
        <span className="amplify-flex amplify-radio">
          <input
            className="amplify-input amplify-field-group__control amplify-visually-hidden amplify-radio__input"
            type="radio"
            name={name}
            value={value}
            checked={checked}
            disabled={disabled}
            aria-labelledby={labelId}
            aria-describedby={description ? descriptionId : undefined}
            onChange={() => onChange(value)}
          />
          <span className="amplify-flex amplify-radio__button" aria-hidden="true" />
        </span>
        {indentDescription ? (
          <span className="playground-amplify-selectable-card__stack">
            {labelNode}
            {descriptionNode}
          </span>
        ) : (
          labelNode
        )}
      </span>
      {!indentDescription && descriptionNode}
    </label>
  );
}

export interface SelectableCardGroupProps {
  /** Names the group for screen readers; shown above the cards only with showLegend. */
  legend: string;
  showLegend?: boolean;
  children: ReactNode;
  /** Cards per row. Without it the cards fill the row at 217px or wider each. */
  columns?: number;
}

export function SelectableCardGroup({
  legend,
  showLegend = false,
  children,
  columns,
}: SelectableCardGroupProps) {
  const gridTemplateColumns = columns
    ? `repeat(${columns}, minmax(0, 1fr))`
    : 'repeat(auto-fit, minmax(217px, 1fr))';
  return (
    <fieldset className="playground-amplify-selectable-card-group">
      <legend
        className={
          showLegend
            ? 'playground-amplify-selectable-card-group__legend'
            : 'amplify-visually-hidden'
        }
      >
        {legend}
      </legend>
      <div
        className="playground-amplify-selectable-card-group__grid"
        style={{ gridTemplateColumns }}
      >
        {children}
      </div>
    </fieldset>
  );
}
