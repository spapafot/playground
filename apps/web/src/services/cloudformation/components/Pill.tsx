import './pill.css';

interface PillProps {
  children: string;
  tone?: 'info' | 'error';
}

export function Pill({ children, tone = 'info' }: PillProps) {
  return (
    <span className={`cloudformation-pill${tone === 'error' ? ' cloudformation-pill--error' : ''}`}>
      {children}
    </span>
  );
}
