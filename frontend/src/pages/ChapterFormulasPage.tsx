import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, BookOpen, FileQuestion } from 'lucide-react';
import { ClayBadge } from '../components/ui/ClayBadge';
import { ClayButton } from '../components/ui/ClayButton';
import { ClayCard } from '../components/ui/ClayCard';
import { CHAPTER_SHORT_NOTES } from '../data/chapterShortNotes';

export function ChapterFormulasPage() {
  const { chapterId } = useParams<{ chapterId: string }>();
  const note = CHAPTER_SHORT_NOTES.find((c) => c.chapterId === chapterId);

  if (!note) {
    return (
      <ClayCard style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ fontSize: 16, fontWeight: 700 }}>Formulas not found for this chapter.</div>
        <Link to="/chapters" style={{ textDecoration: 'none' }}>
          <ClayButton variant="secondary">
            <ArrowLeft size={15} /> Back to Chapters
          </ClayButton>
        </Link>
      </ClayCard>
    );
  }

  const subjectLabel =
    note.subjectCode === 'PHY' ? 'Physics' : note.subjectCode === 'CHE' ? 'Chemistry' : 'Mathematics';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
        <Link
          to="/chapters"
          style={{
            minHeight: 40,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            color: 'var(--text-secondary)',
            textDecoration: 'none',
            fontSize: 13,
            fontWeight: 600,
          }}
        >
          <ArrowLeft size={16} /> Back
        </Link>
        <Link to={`/pyq?chapter=${note.chapterId}`} style={{ textDecoration: 'none' }}>
          <ClayButton style={{ minHeight: 40, padding: '0 12px', fontSize: 12 }}>
            <FileQuestion size={14} /> Solve PYQs
          </ClayButton>
        </Link>
      </div>

      <ClayCard style={{ padding: '16px 14px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
          <ClayBadge tone={note.subjectCode === 'PHY' ? 'teal' : note.subjectCode === 'CHE' ? 'mint' : 'gold'}>
            {subjectLabel}
          </ClayBadge>
          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Chapter Formulas</span>
        </div>
        <h1 style={{ fontSize: 20, fontWeight: 800, margin: 0 }}>{note.chapterName}</h1>
      </ClayCard>

      <ClayCard style={{ padding: '14px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, color: '#D8AE70', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 10 }}>
          <BookOpen size={14} /> Key Formulas
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {note.keyFormulas.map((formula, idx) => (
            <div
              key={idx}
              className="clay-inset mono"
              style={{
                padding: '12px 14px',
                fontSize: 14,
                lineHeight: 1.55,
                color: '#FFFFFF',
                overflowX: 'auto',
              }}
            >
              {formula}
            </div>
          ))}
        </div>
      </ClayCard>

      <ClayCard style={{ padding: '14px' }}>
        <div style={{ fontSize: 12, fontWeight: 700, color: '#77B69A', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 8 }}>
          Core Laws &amp; Principles
        </div>
        <ul style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
          {note.coreConcepts.map((c, idx) => (
            <li key={idx}>{c}</li>
          ))}
        </ul>
      </ClayCard>

      <ClayCard style={{ padding: '14px' }}>
        <div style={{ fontSize: 12, fontWeight: 700, color: '#D77B7B', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 8 }}>
          Exam Traps to Watch
        </div>
        <ul style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
          {note.examTraps.map((t, idx) => (
            <li key={idx}>{t}</li>
          ))}
        </ul>
      </ClayCard>
    </div>
  );
}
