import { type CSSProperties, Fragment, type ReactNode, useState } from 'react';

import { OptionControl } from './preview-parts';
import {
  type ButtonPath,
  type ButtonState,
  buttonStyle,
  inputStyle,
  type PreviewValues,
} from './preview-styles';
import type { PreviewElement } from './style-fields';

const SEVERITIES = ['error', 'info', 'success', 'warning'] as const;
const STATUSES = ['error', 'success', 'warning', 'pending'] as const;
const ROW: CSSProperties = { display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' };
const FIELD_WIDTH_PX = 320;
const FOCUS_RING_PX = 2;
/** The elements stand on the page of dots, so text gets the color of the form behind it. */
const TEXT_PADDING = '4px 8px';

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Shows its other colors under the pointer, as on the pages of Cognito. */
function PreviewButton({
  values,
  path,
  children,
}: {
  values: PreviewValues;
  path: ButtonPath;
  children: string;
}) {
  const [state, setState] = useState<ButtonState>('defaults');
  return (
    <span
      style={{ ...buttonStyle(values, path, state), cursor: 'default', userSelect: 'none' }}
      onPointerEnter={() => setState('hover')}
      onPointerLeave={() => setState('defaults')}
      onPointerDown={() => setState('active')}
      onPointerUp={() => setState('hover')}
    >
      {children}
    </span>
  );
}

function Buttons({ values }: { values: PreviewValues }) {
  return (
    <>
      <PreviewButton values={values} path="components.primaryButton">
        Primary button
      </PreviewButton>
      <span style={buttonStyle(values, 'components.primaryButton', 'disabled')}>
        Primary button (disabled state)
      </span>
      <PreviewButton values={values} path="components.secondaryButton">
        Secondary button
      </PreviewButton>
      <PreviewButton values={values} path="components.idpButton.standard">
        Identity provider button
      </PreviewButton>
    </>
  );
}

/** Text and controls on the color of the form. */
function Surface({
  values,
  style,
  children,
}: {
  values: PreviewValues;
  style?: CSSProperties;
  children: ReactNode;
}) {
  return (
    <div
      style={{
        padding: TEXT_PADDING,
        backgroundColor: values.color('components.form.$mode.backgroundColor'),
        color: values.color('components.pageText.$mode.bodyColor'),
        ...style,
      }}
    >
      {children}
    </div>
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
  return (
    <div
      style={{
        padding: '6px 12px',
        borderWidth: 1,
        borderStyle: 'solid',
        borderColor: values.color(`${path}.itemBorderColor`) ?? 'transparent',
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

function Dropdown({ values }: { values: PreviewValues }) {
  return (
    <div
      style={{
        width: FIELD_WIDTH_PX,
        overflow: 'hidden',
        borderRadius: values.size('componentClasses.dropDown.borderRadius'),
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
  );
}

function Alerts({ values }: { values: PreviewValues }) {
  return SEVERITIES.map((severity) => (
    <div
      key={severity}
      style={{
        boxSizing: 'border-box',
        width: FIELD_WIDTH_PX,
        padding: '8px 16px',
        borderWidth: 2,
        borderStyle: 'solid',
        borderColor: values.color(`components.alert.$mode.${severity}.borderColor`),
        borderRadius: values.size('components.alert.borderRadius'),
        backgroundColor: values.color(`components.alert.$mode.${severity}.backgroundColor`),
        color: values.color('components.pageText.$mode.bodyColor'),
      }}
    >
      {capitalize(severity)}
    </div>
  ));
}

function Statuses({ values }: { values: PreviewValues }) {
  return (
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
  );
}

function InputField({ values, hasFocus = false }: { values: PreviewValues; hasFocus?: boolean }) {
  const ring = values.color('componentClasses.focusState.$mode.borderColor') ?? 'transparent';
  return (
    <div
      style={{
        ...inputStyle(values),
        boxSizing: 'border-box',
        width: FIELD_WIDTH_PX,
        fontStyle: 'italic',
        ...(hasFocus
          ? { outline: `${FOCUS_RING_PX}px solid ${ring}`, outlineOffset: FOCUS_RING_PX }
          : {}),
      }}
    >
      Placeholder
    </div>
  );
}

function FieldText({ values }: { values: PreviewValues }) {
  const color = (path: string) => values.color(`componentClasses.${path}.$mode.textColor`);
  return (
    <Surface values={values} style={{ padding: 16 }}>
      <div style={{ fontWeight: 700, color: color('inputLabel') }}>Label</div>
      <div style={{ marginBottom: 4, color: color('inputDescription') }}>Description</div>
      <InputField values={values} />
    </Surface>
  );
}

function Links({ values }: { values: PreviewValues }) {
  const color = (state: string) => values.color(`componentClasses.link.$mode.${state}.textColor`);
  return (
    <Surface values={values} style={{ ...ROW, gap: 24 }}>
      <span style={{ color: color('defaults') }}>Link</span>
      <span style={{ color: color('hover') }}>Link (hover)</span>
    </Surface>
  );
}

function BrowserTab({ values }: { values: PreviewValues }) {
  const icon = values.image('FAVICON_SVG') ?? values.image('FAVICON_ICO');
  return (
    <div
      style={{
        ...ROW,
        width: FIELD_WIDTH_PX,
        padding: '8px 12px',
        border: '1px solid var(--playground-color-border-control)',
        borderBottom: 0,
        borderRadius: '8px 8px 0 0',
        background: 'var(--playground-color-background-surface)',
      }}
    >
      {icon ? (
        <img src={icon} alt="" width={16} height={16} />
      ) : (
        <span
          style={{ width: 14, height: 14, border: '1px dashed var(--playground-color-text)' }}
        />
      )}
      Sign in
    </div>
  );
}

const ELEMENTS: Readonly<Record<PreviewElement, (values: PreviewValues) => ReactNode>> = {
  buttons: (values) => <Buttons values={values} />,
  divider: (values) => (
    <div
      style={{
        width: FIELD_WIDTH_PX,
        borderTop: `1px solid ${values.color('componentClasses.divider.$mode.borderColor') ?? 'transparent'}`,
      }}
    />
  ),
  favicon: (values) => <BrowserTab values={values} />,
  focus: (values) => <InputField values={values} hasFocus />,
  alerts: (values) => <Alerts values={values} />,
  statuses: (values) => <Statuses values={values} />,
  options: (values) => (
    <Surface values={values} style={ROW}>
      <OptionControl values={values} isSelected={false} /> Not selected
      <OptionControl values={values} isSelected /> Selected
    </Surface>
  ),
  input: (values) => <InputField values={values} />,
  dropdown: (values) => <Dropdown values={values} />,
  links: (values) => <Links values={values} />,
  fieldText: (values) => <FieldText values={values} />,
};
const ALL_ELEMENTS = Object.keys(ELEMENTS) as PreviewElement[];

/** A picture of single elements: those of one section, or all. */
export function ElementsPreview({
  values,
  elements = ALL_ELEMENTS,
}: {
  values: PreviewValues;
  elements?: readonly PreviewElement[];
}) {
  return (
    <div role="img" aria-label="Preview of the page elements" className="style-elements">
      {elements.map((element) => (
        <Fragment key={element}>{ELEMENTS[element](values)}</Fragment>
      ))}
    </div>
  );
}
