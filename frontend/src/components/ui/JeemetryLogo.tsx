interface JeemetryLogoProps {
  size?: number;
  showWordmark?: boolean;
}

export function JeemetryLogo({ size = 34, showWordmark = true }: JeemetryLogoProps) {
  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
        style={{ flexShrink: 0 }}
      >
        <rect width="64" height="64" rx="16" fill="#0A0A0A" />
        <rect x="1.5" y="1.5" width="61" height="61" rx="14.5" stroke="#262626" strokeWidth="1.5" />
        <path d="M16 46H48" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" opacity="0.45" />
        <path d="M18 16V48" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" opacity="0.45" />
        <path
          d="M36 16V35C36 41.0751 31.0751 46 25 46C21.6 46 18.8 44.3 17 41.8"
          stroke="#FFFFFF"
          strokeWidth="4.2"
          strokeLinecap="round"
        />
        <path
          d="M24 34L36 22L47 16"
          stroke="#FFFFFF"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="47" cy="16" r="3.5" fill="#77B69A" />
      </svg>

      {showWordmark && (
        <div style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.05 }}>
          <span
            style={{
              fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif",
              fontSize: Math.round(size * 0.56),
              fontWeight: 800,
              letterSpacing: '-0.03em',
              color: '#FFFFFF',
            }}
          >
            JEEMETRY
          </span>
          <span
            style={{
              fontSize: 10,
              fontWeight: 600,
              letterSpacing: '0.06em',
              textTransform: 'uppercase',
              color: '#7A7A7A',
              marginTop: 2,
            }}
          >
            JEE Intelligence
          </span>
        </div>
      )}
    </div>
  );
}
