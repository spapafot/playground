import { type CSSProperties, Fragment, type ReactNode, useState } from 'react';

import { FormBox, OptionControl, PageBar } from './preview-parts';
import {
  type ButtonPath,
  type ButtonState,
  buttonStyle,
  inputStyle,
  type PreviewValues,
} from './preview-styles';
import type { PreviewElement } from './style-fields';

const STATUSES = [
  { status: 'success', icon: '✓', text: 'Minimum 8 characters', hasAlert: true },
  { status: 'error', icon: '✕', text: "Password doesn't match", hasAlert: true },
  { status: 'pending', icon: '✓', text: 'Minimum 8 characters', hasAlert: false },
] as const;
const ROW: CSSProperties = { display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' };
const FIELD_WIDTH_PX = 320;
const FOCUS_RING_PX = 2;
const EMPTY_FORM_HEIGHT_PX = 240;
const FORM_GAP_PX = 20;
/** The elements stand on the page of dots, so text gets the color of the form behind it. */
const TEXT_PADDING = '4px 8px';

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

/** The status beside a field, and the box of a message. */
function Statuses({ values }: { values: PreviewValues }) {
  return STATUSES.map(({ status, icon, text, hasAlert }) => {
    const path = `componentClasses.statusIndicator.$mode.${status}`;
    const iconColor = values.color(`${path}.indicatorColor`);
    return (
      <div key={status} style={{ width: FIELD_WIDTH_PX }}>
        <div style={{ color: iconColor }}>{`${icon} ${text}`}</div>
        {hasAlert && (
          <div
            style={{
              boxSizing: 'border-box',
              marginTop: 8,
              padding: '8px 16px',
              borderWidth: 2,
              borderStyle: 'solid',
              borderColor: values.color(`components.alert.$mode.${status}.borderColor`),
              borderRadius: values.size('components.alert.borderRadius'),
              backgroundColor: values.color(`components.alert.$mode.${status}.backgroundColor`),
              color: values.color('components.pageText.$mode.bodyColor'),
            }}
          >
            <span style={{ color: iconColor }}>{icon}</span> Alert description
          </div>
        )}
      </div>
    );
  });
}

function InputField({
  values,
  text,
  hasFocus = false,
}: {
  values: PreviewValues;
  text: string;
  hasFocus?: boolean;
}) {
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
      {text}
    </div>
  );
}

function SelectField({ values }: { values: PreviewValues }) {
  return (
    <div
      style={{
        ...inputStyle(values),
        display: 'flex',
        justifyContent: 'space-between',
        boxSizing: 'border-box',
        width: FIELD_WIDTH_PX,
        fontStyle: 'italic',
        borderRadius: values.size('componentClasses.dropDown.borderRadius'),
      }}
    >
      Choose a method <span style={{ fontStyle: 'normal' }}>▾</span>
    </div>
  );
}

function PageText({ values }: { values: PreviewValues }) {
  const color = (name: string) => values.color(`components.pageText.$mode.${name}Color`);
  return (
    <Surface values={values} style={{ width: FIELD_WIDTH_PX, padding: 24 }}>
      <div style={{ fontSize: 24, lineHeight: '36px', fontWeight: 700, color: color('heading') }}>
        Heading
      </div>
      <div style={{ color: color('description') }}>Description</div>
      <div style={{ marginTop: 80, textAlign: 'center', color: color('body') }}>Body text</div>
    </Surface>
  );
}

function FieldText({ values }: { values: PreviewValues }) {
  const color = (path: string) => values.color(`componentClasses.${path}.$mode.textColor`);
  const title = (
    <>
      <div style={{ fontWeight: 700, color: color('inputLabel') }}>Title label</div>
      <div style={{ marginBottom: 4, color: color('inputDescription') }}>Description</div>
    </>
  );
  return (
    <Surface values={values} style={{ padding: 16 }}>
      {title}
      <div style={{ ...inputStyle(values), color: color('inputLabel') }}>Value text</div>
      <div style={{ marginTop: 24 }}>{title}</div>
      <div style={{ ...ROW, color: color('inputLabel') }}>
        <OptionControl values={values} isSelected={false} /> Option label
      </div>
      <div style={{ marginInlineStart: 24, color: color('inputDescription') }}>Description</div>
    </Surface>
  );
}

function Links({ values }: { values: PreviewValues }) {
  const color = (state: string) => values.color(`componentClasses.link.$mode.${state}.textColor`);
  return (
    <Surface values={values} style={{ ...ROW, gap: 24 }}>
      <span style={{ color: color('defaults') }}>Forgot password?</span>
      <span style={{ color: color('hover') }}>Forgot password? (hover)</span>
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

function Bar(props: { values: PreviewValues; name: 'header' | 'footer' }) {
  return (
    <div style={{ alignSelf: 'stretch' }}>
      <PageBar {...props} />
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
  focus: (values) => <InputField values={values} text="Enter password" hasFocus />,
  form: (values) => (
    <FormBox values={values} gap={FORM_GAP_PX}>
      <div style={{ height: EMPTY_FORM_HEIGHT_PX }} />
    </FormBox>
  ),
  statuses: (values) => <Statuses values={values} />,
  options: (values) => (
    <Surface values={values} style={ROW}>
      <OptionControl values={values} isSelected={false} /> Not selected
      <OptionControl values={values} isSelected /> Selected
    </Surface>
  ),
  input: (values) => (
    <>
      <SelectField values={values} />
      <InputField values={values} text="Placeholder text" />
    </>
  ),
  links: (values) => <Links values={values} />,
  pageText: (values) => <PageText values={values} />,
  fieldText: (values) => <FieldText values={values} />,
  header: (values) => <Bar values={values} name="header" />,
  footer: (values) => <Bar values={values} name="footer" />,
};

/** A picture of the elements that a section is about. */
export function ElementsPreview({
  values,
  elements,
}: {
  values: PreviewValues;
  elements: readonly PreviewElement[];
}) {
  return (
    <div role="img" aria-label="Preview of the page elements" className="style-elements">
      {elements.map((element) => (
        <Fragment key={element}>{ELEMENTS[element](values)}</Fragment>
      ))}
    </div>
  );
}
