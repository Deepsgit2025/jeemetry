import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { ClayButton } from '../components/ui/ClayButton';
import { ClayCard } from '../components/ui/ClayCard';
import { CHAPTER_SHORT_NOTES } from '../data/chapterShortNotes';

export function FormulasIndexPage() {
  const [subject, setSubject] = useState<'PHY' | 'CHE' | 'MAT'>('PHY');

  const chapters = CHAPTER_SHORT_NOTES.filter((c) => c.subjectCode === subject);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <h1 style={{ fontSize: 20, fontWeight: 800, margin: 0 }}>Formulas</h1>

      {/* 3 Subjects */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 6 }}>
        {([
          ['PHY', 'Physics'],
          ['CHE', 'Chemistry'],
          ['MAT', 'Mathematics'],
        ] as const).map(([code, label]) => (
          <ClayButton
            key={code}
            variant={subject === code ? 'primary' : 'ghost'}
            onClick={() => setSubject(code)}
            style={{ minHeight: 40, fontSize: 12, padding: '0 6px' }}
          >
            {label}
          </ClayButton>
        ))}
      </div>

      {/* One compact line per chapter */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {chapters.map((ch) => (
          <Link key={ch.chapterId} to={`/formulas/${ch.chapterId}`} style={{ textDecoration: 'none' }}>
            <ClayCard
              style={{
                padding: '10px 12px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
              }}
            >
              <span
                style={{
                  fontSize: 13,
                  fontWeight: 600,
                  color: '#FFFFFF',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {ch.chapterName}
              </span>
              <ChevronRight size={15} color="#7A7A7A" style={{ flexShrink: 0 }} />
            </ClayCard>
          </Link>
        ))}
      </div>
    </div>
  );
}
