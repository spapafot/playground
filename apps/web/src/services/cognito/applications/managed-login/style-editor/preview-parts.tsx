import type { CSSProperties, ReactNode } from 'react';

import { alignment, background, type PreviewValues } from './preview-styles';

const FORM_PADDING_PX = 4;
const FORM_WIDTH_PX = 400;
const LOGO_STYLE: CSSProperties = { maxHeight: 48, maxWidth: '60%' };

/** A checkbox, as the sign-in page and the option controls show it. */
export function OptionControl({
  values,
  isSelected,
}: {
  values: PreviewValues;
  isSelected: boolean;
}) {
  const path = `componentClasses.optionControls.$mode.${isSelected ? 'selected' : 'defaults'}`;
  const backgroundColor = values.color(`${path}.backgroundColor`);
  return (
    <span
      style={{
        display: 'inline-flex',
        flex: 'none',
        alignItems: 'center',
        justifyContent: 'center',
        boxSizing: 'border-box',
        width: 16,
        height: 16,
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

/** The place of a logo that Cognito provides, whose image is not part of the style. */
function LogoPlaceholder({ color }: { color: string | undefined }) {
  return (
    <span style={{ border: '1px dashed', borderColor: color, color, padding: '6px 16px' }}>
      Logo
    </span>
  );
}

function Logo({ image, color }: { image: string | null; color: string | undefined }) {
  return image ? <img src={image} alt="" style={LOGO_STYLE} /> : <LogoPlaceholder color={color} />;
}

/** The bar above or below the form. */
export function PageBar({ values, name }: { values: PreviewValues; name: 'header' | 'footer' }) {
  const isHeader = name === 'header';
  const path = isHeader ? 'components.pageHeader' : 'components.pageFooter';
  const category = isHeader ? 'PAGE_HEADER' : 'PAGE_FOOTER';
  const border = isHeader ? 'borderBottom' : 'borderTop';
  return (
    <div
      style={{
        display: 'flex',
        justifyContent: alignment(values.choice(`${path}.logo.location`)),
        minHeight: 48,
        padding: '8px 20px',
        alignItems: 'center',
        [border]: `1px solid ${values.color(`${path}.$mode.borderColor`) ?? 'transparent'}`,
        ...background(
          values.color(`${path}.$mode.background.color`),
          values.image(`${category}_BACKGROUND`),
          values.isOn(`${path}.backgroundImage.enabled`),
        ),
      }}
    >
      {values.isOn(`${path}.logo.enabled`) && (
        <Logo
          image={values.image(`${category}_LOGO`)}
          color={values.color('components.pageText.$mode.bodyColor')}
        />
      )}
    </div>
  );
}

/** The box of the form, with the logo inside or outside of it. */
export function FormBox({
  values,
  gap,
  children,
}: {
  values: PreviewValues;
  gap: number;
  children: ReactNode;
}) {
  const column: CSSProperties = { display: 'flex', flexDirection: 'column', gap };
  const isLogoOutside = values.choice('components.form.logo.formInclusion') === 'OUT';
  const isLogoBelow = values.choice('components.form.logo.position') === 'BOTTOM';
  const logo = values.isOn('components.form.logo.enabled') && (
    <div
      style={{
        display: 'flex',
        justifyContent: alignment(values.choice('components.form.logo.location')),
      }}
    >
      <Logo
        image={values.image('FORM_LOGO')}
        color={values.color('components.pageText.$mode.headingColor')}
      />
    </div>
  );
  const withLogo = (content: ReactNode) => (
    <>
      {!isLogoBelow && logo}
      {content}
      {isLogoBelow && logo}
    </>
  );
  const form = (
    <div
      style={{
        ...column,
        boxSizing: 'border-box',
        padding: gap + FORM_PADDING_PX,
        borderStyle: 'solid',
        borderWidth: values.size('components.form.borderWidth'),
        borderColor: values.color('components.form.$mode.borderColor'),
        borderRadius: values.size('components.form.borderRadius'),
        ...background(
          values.color('components.form.$mode.backgroundColor'),
          values.image('FORM_BACKGROUND'),
          values.isOn('components.form.backgroundImage.enabled'),
        ),
      }}
    >
      {isLogoOutside ? children : withLogo(children)}
    </div>
  );
  return (
    <div style={{ ...column, width: FORM_WIDTH_PX, maxWidth: '100%' }}>
      {isLogoOutside ? withLogo(form) : form}
    </div>
  );
}
