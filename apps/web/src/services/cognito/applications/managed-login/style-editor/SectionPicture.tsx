import type { ReactNode } from 'react';

const LINE = 'var(--playground-color-text-secondary)';
const FILL = 'var(--playground-color-border)';
const SURFACE = 'var(--playground-color-background-surface)';
const ACCENT = 'var(--playground-color-accent)';

interface Shape {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** An outlined box, for a page, a button or a field. */
function Frame({
  fill = SURFACE,
  stroke = LINE,
  ...shape
}: Shape & { fill?: string; stroke?: string }) {
  return <rect {...shape} rx={4} fill={fill} stroke={stroke} />;
}

/** A gray bar in the place of a text. */
function Bar(shape: Shape) {
  return <rect {...shape} rx={2} fill={FILL} />;
}

function Text({
  x,
  y,
  size = 8,
  color = LINE,
  children,
}: {
  x: number;
  y: number;
  size?: number;
  color?: string;
  children: string;
}) {
  return (
    <text x={x} y={y} fontSize={size} fill={color}>
      {children}
    </text>
  );
}

function PagePicture() {
  return (
    <>
      <Frame x={29} y={8} width={150} height={52} />
      <rect x={29} y={8} width={150} height={6} rx={2} fill={LINE} />
    </>
  );
}

const FORM_LINES = (
  <>
    <Bar x={88} y={28} width={32} height={4} />
    <Bar x={88} y={37} width={32} height={4} />
    <rect x={88} y={46} width={32} height={4} rx={2} fill={LINE} />
  </>
);

/** Playground's own drawings, by the ID of a section. */
const PICTURES: Readonly<Record<string, ReactNode>> = {
  'general-styles': (
    <>
      <PagePicture />
      <Frame x={82} y={20} width={44} height={36} />
      {FORM_LINES}
    </>
  ),
  'form-behavior': (
    <>
      <Frame x={80} y={14} width={48} height={42} />
      {FORM_LINES}
    </>
  ),
  buttons: (
    <>
      <Frame x={29} y={8} width={150} height={14} fill={LINE} />
      <Frame x={29} y={28} width={150} height={14} />
      <Frame x={29} y={48} width={150} height={14} fill={FILL} />
    </>
  ),
  divider: <line x1={28} x2={180} y1={34} y2={34} stroke={LINE} />,
  favicon: (
    <>
      <path d="M36 52V28a6 6 0 0 1 6-6h124a6 6 0 0 1 6 6v24" fill={SURFACE} stroke={LINE} />
      <circle cx={51} cy={35} r={6} fill={ACCENT} />
      <Bar x={63} y={31} width={84} height={8} />
      <path d="m154 31 8 8m0-8-8 8" stroke={LINE} />
    </>
  ),
  'focus-state': (
    <>
      <rect
        x={25}
        y={18}
        width={158}
        height={30}
        rx={6}
        fill="none"
        stroke={ACCENT}
        opacity={0.4}
      />
      <Frame x={29} y={22} width={150} height={22} stroke={ACCENT} />
      <Bar x={37} y={29} width={96} height={8} />
    </>
  ),
  'form-container': (
    <>
      <path d="M0 14h208M24 0v68M184 0v68" stroke={LINE} strokeDasharray="3 3" />
      <path d="M24 68V22a8 8 0 0 1 8-8h144a8 8 0 0 1 8 8v46" fill={SURFACE} stroke={LINE} />
      <Bar x={52} y={30} width={104} height={24} />
    </>
  ),
  indications: (
    <>
      <circle cx={42} cy={15} r={5} fill="none" stroke={LINE} />
      <Bar x={53} y={11} width={96} height={8} />
      <Frame x={26} y={28} width={156} height={30} />
      <circle cx={42} cy={43} r={5} fill="none" stroke={LINE} />
      <Bar x={53} y={39} width={110} height={8} />
    </>
  ),
  'option-controls': (
    <>
      <circle cx={72} cy={22} r={5} fill={SURFACE} stroke={LINE} strokeWidth={3} />
      <Bar x={84} y={18} width={62} height={8} />
      <rect x={67} y={40} width={10} height={10} rx={2} fill={LINE} />
      <Bar x={84} y={41} width={62} height={8} />
    </>
  ),
  'page-background': (
    <>
      <PagePicture />
      <path
        d="M31 40 57 14M31 58 75 14M49 60 95 14M69 60l46-46M89 60l46-46M109 60l46-46M129 60l46-46M149 60l29-29M169 60l9-9"
        stroke={LINE}
      />
    </>
  ),
  input: (
    <>
      <Frame x={28} y={8} width={152} height={22} />
      <Bar x={36} y={15} width={96} height={8} />
      <Frame x={28} y={38} width={152} height={22} />
      <Bar x={36} y={45} width={96} height={8} />
      <path d="m162 46 8 0-4 6z" fill={LINE} />
    </>
  ),
  link: (
    <>
      <Bar x={22} y={16} width={164} height={20} />
      <Text x={22} y={50} color={ACCENT}>
        Forgot your password?
      </Text>
    </>
  ),
  'page-text': (
    <>
      <Text x={74} y={24} size={15}>
        Heading
      </Text>
      <Text x={82} y={40}>
        Description
      </Text>
      <Text x={86} y={55}>
        Body text
      </Text>
    </>
  ),
  'field-text': (
    <>
      <Text x={29} y={16}>
        Label
      </Text>
      <Text x={29} y={28} color={ACCENT}>
        Description
      </Text>
      <Frame x={29} y={36} width={150} height={22} />
      <Text x={38} y={50}>
        Value text
      </Text>
    </>
  ),
  'global-header': (
    <>
      <Frame x={29} y={8} width={150} height={52} />
      <rect x={29} y={8} width={150} height={16} rx={4} fill={LINE} />
    </>
  ),
  'global-footer': (
    <>
      <Frame x={29} y={8} width={150} height={52} />
      <rect x={29} y={44} width={150} height={16} rx={4} fill={LINE} />
    </>
  ),
};

/** What the settings of a section change; decoration for the settings menu. */
export function SectionPicture({ sectionId }: { sectionId: string }) {
  return (
    <svg className="section-picture" viewBox="0 0 208 68" aria-hidden="true" focusable="false">
      {PICTURES[sectionId]}
    </svg>
  );
}
