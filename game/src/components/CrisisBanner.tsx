import { useState } from 'preact/hooks';

interface CrisisBannerProps {
  count: number;
}

export function CrisisBanner({ count }: CrisisBannerProps) {
  const [dismissed, setDismissed] = useState(false);

  if (dismissed) return null;

  const label =
    count === 1
      ? '1 item may contain crisis content - review immediately'
      : `${count} items may contain crisis content - review immediately`;

  return (
    <div style={styles.banner}>
      <div style={styles.left}>
        <span style={styles.indicator}>!</span>
        <span style={styles.text}>{label}</span>
      </div>
      <button
        style={styles.dismiss}
        onClick={() => setDismissed(true)}
        aria-label="Dismiss crisis banner"
      >
        x
      </button>
    </div>
  );
}

const styles = {
  banner: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#7f1d1d',
    borderBottom: '1px solid #991b1b',
    padding: '8px 16px',
    flexShrink: 0,
  },
  left: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
  },
  indicator: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '16px',
    height: '16px',
    borderRadius: '50%',
    backgroundColor: '#fca5a5',
    color: '#7f1d1d',
    fontSize: '11px',
    fontWeight: '800',
    flexShrink: 0,
    lineHeight: 1,
  },
  text: {
    color: '#fecaca',
    fontSize: '13px',
    fontWeight: '600',
  },
  dismiss: {
    backgroundColor: 'transparent',
    border: 'none',
    color: '#fca5a5',
    fontSize: '14px',
    cursor: 'pointer',
    padding: '0 4px',
    fontFamily: 'inherit',
    flexShrink: 0,
  },
};
