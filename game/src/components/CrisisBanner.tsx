import { useState } from 'preact/hooks';
import { useTheme } from '../utils/theme';

interface CrisisBannerProps {
  count: number;
}

export function CrisisBanner({ count }: CrisisBannerProps) {
  const { t } = useTheme();
  const [dismissed, setDismissed] = useState(false);

  if (dismissed) return null;

  const label =
    count === 1
      ? '1 item may contain crisis content - review immediately'
      : `${count} items may contain crisis content - review immediately`;

  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: t.crisisBg,
      borderBottom: `1px solid ${t.crisisBorder}`,
      padding: '8px 16px',
      flexShrink: 0,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <span style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: '16px',
          height: '16px',
          borderRadius: '50%',
          backgroundColor: t.crisisText,
          color: t.crisisBg,
          fontSize: '11px',
          fontWeight: '800',
          flexShrink: 0,
          lineHeight: 1,
        }}>!</span>
        <span style={{ color: t.crisisText, fontSize: '13px', fontWeight: '600' }}>{label}</span>
      </div>
      <button
        style={{
          backgroundColor: 'transparent',
          border: 'none',
          color: t.crisisText,
          fontSize: '14px',
          cursor: 'pointer',
          padding: '0 4px',
          fontFamily: 'inherit',
          flexShrink: 0,
        }}
        onClick={() => setDismissed(true)}
        aria-label="Dismiss crisis banner"
      >
        x
      </button>
    </div>
  );
}
