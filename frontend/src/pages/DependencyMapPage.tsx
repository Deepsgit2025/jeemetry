import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Clock, GitBranch } from 'lucide-react';
import { apiFetch } from '../api/client';
import { ClayBadge } from '../components/ui/ClayBadge';
import { ClayCard } from '../components/ui/ClayCard';
import { AnimatedProgressBar } from '../components/ui/MotionPrimitives';

interface ChapterNode {
  id: string;
  name: string;
  subjectCode: string;
  subjectName: string;
  totalTopics: number;
  completedTopics: number;
  completionPct: number;
  isCompleted: boolean;
  prerequisites: string[];
}

export function DependencyMapPage() {
  const [nodes, setNodes] = useState<ChapterNode[]>([]);
  const [subject, setSubject] = useState('ALL');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<{ nodes: ChapterNode[] }>('/workspace/dependencies');
      setNodes(res.nodes ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const nodeMap = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);

  const visible = useMemo(() => {
    if (subject === 'ALL') return nodes;
    return nodes.filter((n) => n.subjectName === subject);
  }, [nodes, subject]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ fontSize: 27, fontWeight: 800 }}>Chapter Dependency Map</h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: 14, marginTop: 4 }}>
            Suggested JEE learning sequence showing prerequisite chapters and live completion status.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {['ALL', 'Physics', 'Chemistry', 'Mathematics'].map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSubject(s)}
              style={{
                padding: '6px 12px',
                borderRadius: 999,
                border: subject === s ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                background: subject === s ? 'var(--bg-sage-soft)' : 'var(--bg-inset)',
                color: subject === s ? 'var(--text-primary)' : 'var(--text-secondary)',
                fontSize: 12,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              {s === 'ALL' ? 'All Subjects' : s}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="clay-card" style={{ height: 140, opacity: 0.6 }} />
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 260px), 1fr))', gap: 12 }}>
          {visible.map((node) => {
            const prereqNodes = node.prerequisites.map((pid) => nodeMap.get(pid)).filter(Boolean) as ChapterNode[];
            const pendingPrereqs = prereqNodes.filter((p) => !p.isCompleted);

            return (
              <Link key={node.id} to={`/syllabus/chapter/${node.id}`} style={{ textDecoration: 'none', color: 'inherit' }}>
                <ClayCard interactive style={{ height: '100%', display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <ClayBadge tone="sage">{node.subjectName}</ClayBadge>
                    {node.isCompleted ? (
                      <ClayBadge tone="mint">
                        <CheckCircle2 size={12} style={{ marginRight: 4, verticalAlign: 'middle' }} />
                        Completed
                      </ClayBadge>
                    ) : pendingPrereqs.length > 0 ? (
                      <ClayBadge tone="gold">
                        <Clock size={12} style={{ marginRight: 4, verticalAlign: 'middle' }} />
                        Prereq Pending
                      </ClayBadge>
                    ) : (
                      <ClayBadge tone="neutral">Ready</ClayBadge>
                    )}
                  </div>

                  <div>
                    <div style={{ fontSize: 16, fontWeight: 700 }}>{node.name}</div>
                    <div className="mono" style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                      {node.completedTopics} / {node.totalTopics} topics completed ({node.completionPct}%)
                    </div>
                  </div>

                  <AnimatedProgressBar value={node.completionPct} color="var(--accent-primary)" height={6} />

                  {prereqNodes.length > 0 ? (
                    <div className="clay-inset" style={{ padding: '8px 10px', marginTop: 'auto', fontSize: 12 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--text-muted)', marginBottom: 4 }}>
                        <GitBranch size={12} /> Prerequisites
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        {prereqNodes.map((p) => (
                          <span
                            key={p.id}
                            style={{
                              fontSize: 11,
                              padding: '2px 8px',
                              borderRadius: 6,
                              background: p.isCompleted ? 'var(--status-success-bg)' : 'var(--bg-card)',
                              color: p.isCompleted ? 'var(--status-success-fg)' : 'var(--text-secondary)',
                              border: '1px solid var(--border-soft)',
                            }}
                          >
                            {p.name}
                          </span>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div style={{ marginTop: 'auto', fontSize: 12, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 4 }}>
                      Foundational chapter <ArrowRight size={12} />
                    </div>
                  )}
                </ClayCard>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
