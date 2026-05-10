import { useState, useEffect } from 'preact/hooks';
import { useTheme } from '../utils/theme';

interface CrisisBannerProps {
  count: number;
}

export function CrisisBanner({ count }: CrisisBannerProps) {
  const { t } = useTheme();
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const style = document.createElement('style');
    style.textContent = `
      @keyframes crisis-pulse {
        0%, 100% { opacity: 1; }
        50% { opacity: 0.4; }
      }
      .crisis-indicator { animation: crisis-pulse 1.5s ease-in-out infinite; }
    `;
    document.head.appendChild(style);
    return () => document.head.removeChild(style);
  }, []);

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
      borderLeft: '4px solid #ff4444',
      padding: '8px 16px',
      flexShrink: 0,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <span
          className="crisis-indicator"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '16px',
            height: '16px',
            borderRadius: '50%',
            backgroundColor: t.crisisText,
            color: t.crisisBg,
            fontSize: '15px',
            fontWeight: 700,
            flexShrink: 0,
            lineHeight: 1,
          }}
        >!</span>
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
