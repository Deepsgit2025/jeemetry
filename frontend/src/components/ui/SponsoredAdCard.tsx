import { useEffect, useState } from 'react';
import { ExternalLink, X } from 'lucide-react';
import { apiFetch } from '../../api/client';
import type { Advertisement } from '../../types';

const STATIC_FALLBACK_AD: Advertisement = {
  id: 'ad-mybooksx',
  title: 'Build something bigger with MyBooksX.',
  description: 'Discover custom software, websites and digital solutions.',
  cta_text: 'Explore MyBooksX',
  destination_url: 'https://mybooksx.pages.dev/',
  image_url: '/assets/mybooksx-logo.png',
  placement: 'DASHBOARD_CARD',
};

export function SponsoredAdCard({
  placement = 'DASHBOARD_CARD',
  variant = 'card',
  className = '',
}: {
  placement?: 'DASHBOARD_CARD' | 'SECONDARY_BANNER';
  variant?: 'card' | 'sidebar';
  className?: string;
}) {
  const storageKey = `jeemetry_ad_dismissed_${variant}`;
  const [ad, setAd] = useState<Advertisement | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(storageKey) === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    let active = true;
    apiFetch<{ ads: Advertisement[] }>(`/ads/active?placement=${placement}`)
      .then((res) => {
        if (!active) return;
        setAd(res.ads?.[0] ?? null);
        setLoaded(true);
      })
      .catch(() => {
        if (!active) return;
        setAd(placement === 'DASHBOARD_CARD' ? STATIC_FALLBACK_AD : null);
        setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [placement]);

  const handleDismiss = () => {
    setDismissed(true);
    try {
      sessionStorage.setItem(storageKey, '1');
    } catch {
      // ignore storage restrictions
    }
  };

  if (dismissed || !loaded || !ad) return null;

  const isSafeUrl =
    ad.destination_url.startsWith('https://') || ad.destination_url.startsWith('http://');
  if (!isSafeUrl) return null;

  const logoSrc = '/assets/mybooksx-logo.png';

  if (variant === 'sidebar') {
    return (
      <aside
        aria-label="Sponsored advertisement"
        className={className}
        style={{
          background: '#111111',
          border: '1px solid #262626',
          borderRadius: 12,
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        {/* ~60% Visual Area: Official MyBooksX Logo */}
        <div
          style={{
            position: 'relative',
            width: '100%',
            height: 152,
            background: '#FFFFFF',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
            overflow: 'hidden',
          }}
        >
          <img
            src={logoSrc}
            alt="MyBooksX logo"
            decoding="async"
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'contain',
              display: 'block',
            }}
          />
          <span
            style={{
              position: 'absolute',
              top: 8,
              left: 8,
              fontSize: 9,
              fontWeight: 700,
              letterSpacing: '0.06em',
              textTransform: 'uppercase',
              color: '#FFFFFF',
              background: '#000000',
              border: '1px solid #262626',
              borderRadius: 999,
              padding: '2px 7px',
            }}
          >
            Sponsored
          </span>
          <button
            type="button"
            aria-label="Dismiss advertisement"
            onClick={handleDismiss}
            style={{
              position: 'absolute',
              top: 8,
              right: 8,
              width: 22,
              height: 22,
              borderRadius: 999,
              background: 'rgba(0, 0, 0, 0.78)',
              border: '1px solid #262626',
              color: '#FFFFFF',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              padding: 0,
            }}
          >
            <X size={12} />
          </button>
        </div>

        {/* ~40% Content Area: Brand + Description + CTA */}
        <div style={{ padding: '10px 11px', display: 'flex', flexDirection: 'column', gap: 5 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: '#FFFFFF' }}>MyBooksX</div>
          <p style={{ fontSize: 11, color: '#B3B3B3', margin: 0, lineHeight: 1.35 }}>
            {ad.title}
          </p>
          <a
            href={ad.destination_url}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              marginTop: 2,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '6px 9px',
              borderRadius: 7,
              background: '#1A1A1A',
              border: '1px solid #262626',
              color: '#FFFFFF',
              fontSize: 11,
              fontWeight: 600,
              textDecoration: 'none',
            }}
          >
            <span>{ad.cta_text || 'Explore MyBooksX'}</span>
            <ExternalLink size={12} />
          </a>
        </div>
      </aside>
    );
  }

  // Responsive Long Ad Card (~30% Logo / ~70% Content + Dismiss Cross)
  return (
    <aside
      aria-label="Sponsored advertisement"
      className={`sponsored-ad-card ${className}`.trim()}
      style={{
        background: '#111111',
        border: '1px solid #262626',
        borderRadius: 12,
        overflow: 'hidden',
        position: 'relative',
      }}
    >
      {/* 30% Logo Pane */}
      <div
        style={{
          position: 'relative',
          background: '#FFFFFF',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 14,
          minHeight: 110,
        }}
      >
        <img
          src={logoSrc}
          alt="MyBooksX logo"
          decoding="async"
          style={{
            width: '100%',
            maxHeight: 108,
            objectFit: 'contain',
            display: 'block',
          }}
        />
        <span
          style={{
            position: 'absolute',
            top: 8,
            left: 8,
            fontSize: 9,
            fontWeight: 700,
            letterSpacing: '0.06em',
            textTransform: 'uppercase',
            color: '#FFFFFF',
            background: '#000000',
            border: '1px solid #262626',
            borderRadius: 999,
            padding: '2px 7px',
          }}
        >
          Sponsored
        </span>
      </div>

      {/* 70% Text + CTA Pane */}
      <div
        style={{
          padding: '14px 16px',
          paddingRight: 38,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          gap: 6,
          minWidth: 0,
        }}
      >
        <button
          type="button"
          aria-label="Dismiss advertisement"
          onClick={handleDismiss}
          style={{
            position: 'absolute',
            top: 10,
            right: 10,
            width: 26,
            height: 26,
            borderRadius: 999,
            background: '#1A1A1A',
            border: '1px solid #262626',
            color: '#B3B3B3',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            padding: 0,
          }}
        >
          <X size={14} />
        </button>

        <div style={{ fontSize: 11, fontWeight: 700, color: '#B3B3B3', letterSpacing: '0.04em', textTransform: 'uppercase' }}>
          MyBooksX
        </div>
        <div style={{ fontSize: 15, fontWeight: 700, color: '#FFFFFF', lineHeight: 1.3 }}>
          {ad.title}
        </div>
        <p style={{ fontSize: 12, color: '#B3B3B3', margin: 0, lineHeight: 1.45 }}>
          {ad.description}
        </p>
        <div style={{ marginTop: 4 }}>
          <a
            href={ad.destination_url}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '7px 14px',
              borderRadius: 8,
              background: '#FFFFFF',
              color: '#000000',
              fontSize: 12,
              fontWeight: 700,
              textDecoration: 'none',
            }}
          >
            {ad.cta_text || 'Explore MyBooksX'} <ExternalLink size={13} />
          </a>
        </div>
      </div>
    </aside>
  );
}
