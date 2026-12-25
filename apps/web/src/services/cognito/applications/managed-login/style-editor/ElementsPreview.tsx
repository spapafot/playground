import type { CSSProperties, ReactNode } from 'react';

import { type ButtonState, buttonStyle, inputStyle, type PreviewValues } from './preview-styles';

const BUTTONS = [
  { name: 'Primary', path: 'components.primaryButton', hasDisabled: true },
  { name: 'Secondary', path: 'components.secondaryButton', hasDisabled: false },
  { name: 'Provider', path: 'components.idpButton.standard', hasDisabled: false },
] as const;
const BUTTON_STATES: readonly { state: ButtonState; label: string }[] = [
  { state: 'defaults', label: 'default' },
  { state: 'hover', label: 'hover' },
  { state: 'active', label: 'active' },
  { state: 'disabled', label: 'disabled' },
];
const SEVERITIES = ['error', 'info', 'success', 'warning'] as const;
const STATUSES = ['error', 'success', 'warning', 'pending'] as const;
const ROW: CSSProperties = { display: 'flex', flexWrap: 'wrap', gap: 8 };
const FOCUS_RING_PX = 2;

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function Group({
  title,
  values,
  children,
}: {
  title: string;
  values: PreviewValues;
  children: ReactNode;
}) {
  return (
    <div>
      <div
        style={{
          marginBottom: 8,
          fontWeight: 700,
          color: values.color('components.pageText.$mode.headingColor'),
        }}
      >
        {title}
      </div>
      {children}
    </div>
  );
}

function OptionControl({ values, isSelected }: { values: PreviewValues; isSelected: boolean }) {
  const path = `componentClasses.optionControls.$mode.${isSelected ? 'selected' : 'defaults'}`;
  const backgroundColor = values.color(`${path}.backgroundColor`);
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: 18,
        height: 18,
        fontSize: 12,
        borderRadius: 3,
        borderWidth: 1,
        borderStyle: 'solid',
        borderColor: values.color(`${path}.borderColor`) ?? backgroundColor,
        backgroundColor,
        color: values.color(`${path}.foregroundColor`),
      }}
    >
      {isSelected ? '✓' : ''}
    </span>
  );
}

function DropdownItem({
  values,
  state,
  children,
}: {
  values: PreviewValues;
  state: 'defaults' | 'hover' | 'match';
  children: string;
}) {
  const path = `componentClasses.dropDown.$mode.${state}`;
  const borderColor = values.color(`${path}.itemBorderColor`);
  return (
    <div
      style={{
        padding: '6px 12px',
        borderWidth: 1,
        borderStyle: 'solid',
        borderColor: borderColor ?? 'transparent',
        backgroundColor: values.color(`${path}.itemBackgroundColor`),
        color:
          values.color(`${path}.itemTextColor`) ??
          values.color('components.pageText.$mode.bodyColor'),
      }}
    >
      {children}
    </div>
  );
}

/** A picture of the elements and states that the sign-in page does not show. */
export function ElementsPreview({ values }: { values: PreviewValues }) {
  const bodyColor = values.color('components.pageText.$mode.bodyColor');
  const dropDownRadius = values.size('componentClasses.dropDown.borderRadius');
  return (
    <div
      role="img"
      aria-label="Preview of the page elements"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 20,
        padding: 24,
        backgroundColor: values.color('components.form.$mode.backgroundColor'),
        color: bodyColor,
      }}
    >
      <Group title="Buttons" values={values}>
        {BUTTONS.map(({ name, path, hasDisabled }) => (
          <div key={path} style={{ ...ROW, marginBottom: 8 }}>
            {BUTTON_STATES.filter(({ state }) => hasDisabled || state !== 'disabled').map(
              ({ state, label }) => (
                <span key={state} style={buttonStyle(values, path, state)}>
                  {name} ({label})
                </span>
              ),
            )}
          </div>
        ))}
      </Group>
      <Group title="Alerts" values={values}>
        {SEVERITIES.map((severity) => (
          <div
            key={severity}
            style={{
              marginBottom: 8,
              padding: '8px 16px',
              borderWidth: 2,
              borderStyle: 'solid',
              borderColor: values.color(`components.alert.$mode.${severity}.borderColor`),
              borderRadius: values.size('components.alert.borderRadius'),
              backgroundColor: values.color(`components.alert.$mode.${severity}.backgroundColor`),
            }}
          >
            {capitalize(severity)}
          </div>
        ))}
      </Group>
      <Group title="Status indicators" values={values}>
        <div style={ROW}>
          {STATUSES.map((status) => {
            const path = `componentClasses.statusIndicator.$mode.${status}`;
            return (
              <span
                key={status}
                style={{
                  padding: '2px 8px',
                  borderWidth: 1,
                  borderStyle: 'solid',
                  borderColor: values.color(`${path}.borderColor`) ?? 'transparent',
                  backgroundColor: values.color(`${path}.backgroundColor`),
                  color: values.color(`${path}.indicatorColor`),
                }}
              >
                {capitalize(status)}
              </span>
            );
          })}
        </div>
      </Group>
      <Group title="Option controls" values={values}>
        <div style={{ ...ROW, alignItems: 'center' }}>
          <OptionControl values={values} isSelected={false} /> Not selected
          <OptionControl values={values} isSelected /> Selected
        </div>
      </Group>
      <Group title="Dropdown" values={values}>
        <div
          style={{
            width: 240,
            overflow: 'hidden',
            borderRadius: dropDownRadius,
            borderWidth: 1,
            borderStyle: 'solid',
            borderColor: values.color('componentClasses.input.$mode.defaults.borderColor'),
          }}
        >
          <DropdownItem values={values} state="defaults">
            Item
          </DropdownItem>
          <DropdownItem values={values} state="hover">
            Item (hover)
          </DropdownItem>
          <DropdownItem values={values} state="match">
            Item (match)
          </DropdownItem>
        </div>
      </Group>
      <Group title="Input with focus" values={values}>
        <div
          style={{
            ...inputStyle(values),
            width: 240,
            outline: `${FOCUS_RING_PX}px solid ${values.color('componentClasses.focusState.$mode.borderColor') ?? 'transparent'}`,
            outlineOffset: FOCUS_RING_PX,
          }}
        >
          Placeholder
        </div>
        <div style={{ color: values.color('componentClasses.inputDescription.$mode.textColor') }}>
          Description of the field
        </div>
      </Group>
      <Group title="Links" values={values}>
        <div style={ROW}>
          <span style={{ color: values.color('componentClasses.link.$mode.defaults.textColor') }}>
            Link (default)
          </span>
          <span style={{ color: values.color('componentClasses.link.$mode.hover.textColor') }}>
            Link (hover)
          </span>
        </div>
      </Group>
    </div>
  );
}
