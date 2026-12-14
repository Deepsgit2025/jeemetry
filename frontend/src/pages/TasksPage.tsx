import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Clock,
  GripVertical,
  Plus,
  Repeat,
  Search,
  Tag,
  Trash2,
} from 'lucide-react';
import { apiFetch } from '../api/client';
import { ClayBadge } from '../components/ui/ClayBadge';
import { ClayButton } from '../components/ui/ClayButton';
import { ClayCard } from '../components/ui/ClayCard';
import { useAuth } from '../context/AuthContext';
import type { CustomCategory, CustomTask, RewardGrant, Subject, TaskDashboardSummary } from '../types';

type TaskFilter = 'ALL' | 'TODAY' | 'WEEK' | 'UPCOMING' | 'COMPLETED' | 'OVERDUE';

const PRIORITY_TONE: Record<CustomTask['priority'], 'neutral' | 'violet' | 'gold' | 'coral'> = {
  LOW: 'neutral',
  MEDIUM: 'violet',
  HIGH: 'gold',
  URGENT: 'coral',
};

function addDaysIso(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function TasksPage() {
  const { isPremium, showReward } = useAuth();
  const [tasks, setTasks] = useState<CustomTask[]>([]);
  const [summary, setSummary] = useState<TaskDashboardSummary | null>(null);
  const [categories, setCategories] = useState<CustomCategory[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [loading, setLoading] = useState(true);

  const [filter, setFilter] = useState<TaskFilter>('ALL');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [search, setSearch] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [taskError, setTaskError] = useState('');

  // Quick & Detailed Creation State
  const [showAdvancedForm, setShowAdvancedForm] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [jeeSubjectId, setJeeSubjectId] = useState('');
  const [jeeChapterId, setJeeChapterId] = useState('');
  const [jeeTopicId, setJeeTopicId] = useState('');
  const [subjectLabel, setSubjectLabel] = useState('General');
  const [topicLabel, setTopicLabel] = useState('');
  const [priority, setPriority] = useState<CustomTask['priority']>('MEDIUM');
  const [dueDate, setDueDate] = useState(new Date().toISOString().slice(0, 10));
  const [recurrence, setRecurrence] = useState<CustomTask['recurrence']>('NONE');
  const [estimatedMinutes, setEstimatedMinutes] = useState(45);
  const [notes, setNotes] = useState('');
  const [checklistDraft, setChecklistDraft] = useState('');
  const [checklistItems, setChecklistItems] = useState<Array<{ text: string; done: boolean }>>([]);

  // Custom Category Creator
  const [newCatName, setNewCatName] = useState('');
  const [newCatColor, setNewCatColor] = useState('#173F3A');
  const [showCatForm, setShowCatForm] = useState(false);

  const load = useCallback(async () => {
    try {
      const [tRes, cRes] = await Promise.all([
        apiFetch<{ tasks: CustomTask[]; summary: TaskDashboardSummary }>('/tasks'),
        apiFetch<{ categories: CustomCategory[] }>('/tasks/categories'),
      ]);
      setTasks(tRes.tasks);
      setSummary(tRes.summary);
      setCategories(cRes.categories);
      if (isPremium) {
        const sRes = await apiFetch<{ subjects: Subject[] }>('/syllabus');
        setSubjects(sRes.subjects);
      }
    } finally {
      setLoading(false);
    }
  }, [isPremium]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreateTask = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setTaskError('');
    try {
      await apiFetch('/tasks', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim(),
          description,
          categoryId: categoryId || null,
          jeeTopicId: isPremium && jeeTopicId ? jeeTopicId : null,
          subjectLabel,
          topicLabel,
          priority,
          startDate: dueDate,
          dueDate,
          recurrence,
          estimatedMinutes: Number(estimatedMinutes),
          checklist: checklistItems,
          notes,
        }),
      });
      setTitle('');
      setDescription('');
      setTopicLabel('');
      setJeeSubjectId('');
      setJeeChapterId('');
      setJeeTopicId('');
      setNotes('');
      setChecklistItems([]);
      setShowAdvancedForm(false);
      await load();
    } catch (err) {
      setTaskError(err instanceof Error ? err.message : 'Unable to create task');
    }
  };

  const handleCreateCategory = async (e: FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    const created = await apiFetch<CustomCategory>('/tasks/categories', {
      method: 'POST',
      body: JSON.stringify({ name: newCatName.trim(), color: newCatColor }),
    });
    setNewCatName('');
    setShowCatForm(false);
    setCategoryId(created.id);
    await load();
  };

  const toggleTaskComplete = async (task: CustomTask) => {
    const nextStatus = task.status === 'COMPLETED' ? 'TODO' : 'COMPLETED';
    const res = await apiFetch<{ reward: RewardGrant | null }>(`/tasks/${task.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.reward) showReward(res.reward);
    await load();
  };

  const toggleChecklistItem = async (task: CustomTask, idx: number) => {
    const next = task.checklist.map((c, i) => (i === idx ? { ...c, done: !c.done } : c));
    await apiFetch(`/tasks/${task.id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        checklist: next,
        status: task.status === 'TODO' ? 'IN_PROGRESS' : task.status,
      }),
    });
    await load();
  };

  const updateTaskField = async (taskId: string, patch: Record<string, unknown>) => {
    await apiFetch(`/tasks/${taskId}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    await load();
  };

  const deleteTask = async (taskId: string) => {
    await apiFetch(`/tasks/${taskId}`, { method: 'DELETE' });
    await load();
  };

  const handleDropReorder = async (targetId: string) => {
    if (!draggedId || draggedId === targetId) return;
    const fromIdx = tasks.findIndex((t) => t.id === draggedId);
    const toIdx = tasks.findIndex((t) => t.id === targetId);
    if (fromIdx === -1 || toIdx === -1) return;

    const reordered = [...tasks];
    const [moved] = reordered.splice(fromIdx, 1);
    reordered.splice(toIdx, 0, moved);
    setTasks(reordered);
    setDraggedId(null);

    await apiFetch('/tasks/reorder', {
      method: 'POST',
      body: JSON.stringify({ orderedIds: reordered.map((t) => t.id) }),
    });
  };

  const today = new Date().toISOString().slice(0, 10);
  const weekEnd = addDaysIso(today, 7);

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((t) => {
      if (filter === 'TODAY' && (t.status === 'COMPLETED' || t.dueDate !== today)) return false;
      if (
        filter === 'WEEK' &&
        (t.status === 'COMPLETED' || t.dueDate < today || t.dueDate > weekEnd)
      )
        return false;
      if (filter === 'UPCOMING' && (t.status === 'COMPLETED' || t.dueDate <= today)) return false;
      if (filter === 'COMPLETED' && t.status !== 'COMPLETED') return false;
      if (filter === 'OVERDUE' && (t.status === 'COMPLETED' || t.dueDate >= today)) return false;
      if (categoryFilter && t.categoryId !== categoryFilter) return false;
      if (
        q &&
        !t.title.toLowerCase().includes(q) &&
        !t.subjectLabel.toLowerCase().includes(q) &&
        !t.topicLabel.toLowerCase().includes(q)
      )
        return false;
      return true;
    });
  }, [tasks, filter, categoryFilter, search, today, weekEnd]);

  if (loading) {
    return <div style={{ padding: '40px 0', color: 'var(--text-secondary)' }}>Loading tasks workspace...</div>;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ fontSize: 26, fontWeight: 800 }}>Custom Tasks & Planner</h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: 14, marginTop: 4 }}>
            Track JEE chapters, lectures, coding, reading, assignments, or any personal study task.
          </p>
        </div>
        <ClayButton variant="ghost" onClick={() => setShowCatForm((v) => !v)}>
          <Tag size={15} /> Custom Categories ({categories.length})
        </ClayButton>
      </div>

      {/* Custom Category Manager */}
      {showCatForm && (
        <ClayCard padding="16px">
          <h2 style={{ fontSize: 15, fontWeight: 700, marginBottom: 10 }}>Create Custom Category / Subject</h2>
          <form onSubmit={handleCreateCategory} style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <input
              className="clay-input"
              style={{ flex: 1, minWidth: 'min(100%, 180px)' }}
              placeholder="e.g. Coding, Organic Revision, Mock Analysis"
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
            />
            <select
              className="clay-select"
              style={{ flex: '0 1 150px', minWidth: 130 }}
              value={newCatColor}
              onChange={(e) => setNewCatColor(e.target.value)}
            >
              <option value="#173F3A">Deep Teal</option>
              <option value="#829681">Academic Sage</option>
              <option value="#D58B65">Terracotta</option>
              <option value="#C76D62">Warm Rust</option>
            </select>
            <ClayButton type="submit" variant="primary">Add Category</ClayButton>
          </form>
        </ClayCard>
      )}

      {/* Task Dashboard KPI Strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 140px), 1fr))', gap: 12 }}>
        <ClayCard padding="15px">
          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Today</div>
          <div className="mono" style={{ fontSize: 24, fontWeight: 800, marginTop: 4 }}>{summary?.todayCount ?? 0}</div>
        </ClayCard>
        <ClayCard padding="15px">
          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Upcoming</div>
          <div className="mono" style={{ fontSize: 24, fontWeight: 800, marginTop: 4, color: 'var(--accent-violet)' }}>
            {summary?.upcomingCount ?? 0}
          </div>
        </ClayCard>
        <ClayCard padding="15px">
          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Overdue</div>
          <div className="mono" style={{ fontSize: 24, fontWeight: 800, marginTop: 4, color: 'var(--accent-coral)' }}>
            {summary?.overdueCount ?? 0}
          </div>
        </ClayCard>
        <ClayCard padding="15px">
          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Completed</div>
          <div className="mono" style={{ fontSize: 24, fontWeight: 800, marginTop: 4, color: 'var(--accent-mint)' }}>
            {summary?.completedCount ?? 0}
          </div>
        </ClayCard>
        <ClayCard padding="15px">
          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Weekly Rate</div>
          <div className="mono" style={{ fontSize: 24, fontWeight: 800, marginTop: 4, color: 'var(--accent-gold)' }}>
            {summary?.weeklyCompletionRate ?? 0}%
          </div>
        </ClayCard>
      </div>

      {/* Quick + Advanced Task Creation */}
      <ClayCard padding="18px">
        <form onSubmit={handleCreateTask} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <input
              className="clay-input"
              style={{ flex: 1, minWidth: 'min(100%, 220px)' }}
              required
              placeholder="Quick add any task (e.g. Solve 50 Electrostatics Qs, Read Atomic Habits, Practice DP)..."
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
            <ClayButton type="button" variant="ghost" onClick={() => setShowAdvancedForm((v) => !v)}>
              {showAdvancedForm ? <ChevronUp size={16} /> : <ChevronDown size={16} />} Options
            </ClayButton>
            <ClayButton type="submit" variant="primary">
              <Plus size={16} /> Add Task
            </ClayButton>
          </div>

          {showAdvancedForm && (
            <div className="clay-inset" style={{ padding: 14, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 175px), 1fr))', gap: 10 }}>
              {isPremium ? (
                <>
                  <select
                    className="clay-select"
                    value={jeeSubjectId}
                    onChange={(e) => {
                      const val = e.target.value;
                      setJeeSubjectId(val);
                      setJeeChapterId('');
                      setJeeTopicId('');
                      const sub = subjects.find((s) => s.id === val);
                      if (sub) setSubjectLabel(sub.name);
                    }}
                  >
                    <option value="">JEE Subject (Optional)</option>
                    {subjects.map((s) => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>
                  <select
                    className="clay-select"
                    disabled={!jeeSubjectId}
                    value={jeeChapterId}
                    onChange={(e) => {
                      setJeeChapterId(e.target.value);
                      setJeeTopicId('');
                    }}
                  >
                    <option value="">JEE Chapter (Optional)</option>
                    {(subjects.find((s) => s.id === jeeSubjectId)?.chapters ?? []).map((ch) => (
                      <option key={ch.id} value={ch.id}>{ch.name}</option>
                    ))}
                  </select>
                  <select
                    className="clay-select"
                    disabled={!jeeChapterId}
                    value={jeeTopicId}
                    onChange={(e) => {
                      const tid = e.target.value;
                      setJeeTopicId(tid);
                      const ch = subjects
                        .find((s) => s.id === jeeSubjectId)
                        ?.chapters.find((c) => c.id === jeeChapterId);
                      const top = ch?.topics.find((t) => t.id === tid);
                      if (top) setTopicLabel(top.name);
                    }}
                  >
                    <option value="">Specific JEE Topic (Optional)</option>
                    {(
                      subjects
                        .find((s) => s.id === jeeSubjectId)
                        ?.chapters.find((c) => c.id === jeeChapterId)?.topics ?? []
                    ).map((t) => (
                      <option key={t.id} value={t.id}>{t.name}</option>
                    ))}
                  </select>
                </>
              ) : (
                <div style={{ gridColumn: '1 / -1', fontSize: 12, color: 'var(--accent-gold)' }}>
                  Free Tier: Up to 3 active basic tasks.{' '}
                  <Link to="/settings" style={{ color: 'var(--accent-violet)' }}>
                    Unlock Pro (₹99)
                  </Link>{' '}
                  to link tasks directly to specific JEE Syllabus topics.
                </div>
              )}

              <input
                className="clay-input"
                placeholder="Subject / Area (e.g. Physics, Coding)"
                value={subjectLabel}
                onChange={(e) => setSubjectLabel(e.target.value)}
              />
              <input
                className="clay-input"
                placeholder="Topic (optional)"
                value={topicLabel}
                onChange={(e) => setTopicLabel(e.target.value)}
              />
              <select className="clay-select" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                <option value="">No Custom Category</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
              <select className="clay-select" value={priority} onChange={(e) => setPriority(e.target.value as CustomTask['priority'])}>
                <option value="LOW">Low Priority (+15 XP)</option>
                <option value="MEDIUM">Medium Priority (+25 XP)</option>
                <option value="HIGH">High Priority (+40 XP)</option>
                <option value="URGENT">Urgent (+55 XP)</option>
              </select>
              <input
                className="clay-input mono"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
              <select className="clay-select" value={recurrence} onChange={(e) => setRecurrence(e.target.value as CustomTask['recurrence'])}>
                <option value="NONE">One-time</option>
                <option value="DAILY">Daily Repeat</option>
                <option value="WEEKLY">Weekly Repeat</option>
                <option value="MONTHLY">Monthly Repeat</option>
              </select>
              <input
                className="clay-input mono"
                type="number"
                min={5}
                max={600}
                value={estimatedMinutes}
                onChange={(e) => setEstimatedMinutes(Number(e.target.value))}
                placeholder="Est. minutes"
              />
              <input
                className="clay-input"
                placeholder="Short description..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />

              {/* Checklist builder */}
              <div style={{ gridColumn: '1 / -1', display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <input
                  className="clay-input"
                  style={{ flex: 1, minWidth: 200 }}
                  placeholder="Add checklist subtask..."
                  value={checklistDraft}
                  onChange={(e) => setChecklistDraft(e.target.value)}
                />
                <ClayButton
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    if (!checklistDraft.trim()) return;
                    setChecklistItems((prev) => [...prev, { text: checklistDraft.trim(), done: false }]);
                    setChecklistDraft('');
                  }}
                >
                  + Subtask ({checklistItems.length})
                </ClayButton>
              </div>

              <textarea
                className="clay-textarea"
                rows={2}
                style={{ gridColumn: '1 / -1' }}
                placeholder="Personal notes..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          )}
          {taskError && (
            <div style={{ fontSize: 13, color: 'var(--accent-coral)' }}>
              {taskError}{' '}
              <Link to="/settings" style={{ color: 'var(--accent-gold)' }}>Upgrade to Pro (₹99)</Link>
            </div>
          )}
        </form>
      </ClayCard>

      {/* Filters */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {(['ALL', 'TODAY', 'WEEK', 'UPCOMING', 'COMPLETED', 'OVERDUE'] as TaskFilter[]).map((f) => (
            <ClayButton
              key={f}
              variant={filter === f ? 'primary' : 'ghost'}
              onClick={() => setFilter(f)}
              style={{ padding: '7px 12px', fontSize: 13 }}
            >
              {f === 'WEEK' ? 'This Week' : f.charAt(0) + f.slice(1).toLowerCase()}
            </ClayButton>
          ))}
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', width: '100%', maxWidth: 380 }}>
          <div style={{ position: 'relative', flex: '1 1 180px', minWidth: 0 }}>
            <Search size={14} color="var(--text-muted)" style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)' }} />
            <input
              className="clay-input"
              style={{ paddingLeft: 30, width: '100%' }}
              placeholder="Search tasks..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          {categories.length > 0 && (
            <select
              className="clay-select"
              style={{ flex: '1 1 140px', minWidth: 0 }}
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
            >
              <option value="">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Task List (Drag & Drop Prioritization) */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {filteredTasks.length === 0 ? (
          <ClayCard>
            <p style={{ color: 'var(--text-secondary)', fontSize: 14 }}>
              No tasks in this view. Add a custom task above to get started.
            </p>
          </ClayCard>
        ) : (
          filteredTasks.map((t) => {
            const isExpanded = expandedId === t.id;
            const isOverdue = t.status !== 'COMPLETED' && t.dueDate < today;
            return (
              <ClayCard
                key={t.id}
                padding="16px"
                draggable
                onDragStart={() => setDraggedId(t.id)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => void handleDropReorder(t.id)}
                style={{ opacity: t.status === 'COMPLETED' ? 0.72 : 1 }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                  <span style={{ cursor: 'grab', color: 'var(--text-muted)' }} title="Drag to prioritize">
                    <GripVertical size={16} />
                  </span>

                  <button
                    type="button"
                    onClick={() => void toggleTaskComplete(t)}
                    aria-label={t.status === 'COMPLETED' ? 'Mark incomplete' : 'Mark complete'}
                    style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: 0, display: 'flex' }}
                  >
                    {t.status === 'COMPLETED' ? (
                      <CheckCircle2 size={21} color="var(--accent-mint)" />
                    ) : (
                      <Circle size={21} color="var(--text-secondary)" />
                    )}
                  </button>

                  <div style={{ flex: 1, minWidth: 'min(100%, 200px)' }}>
                    <div
                      style={{
                        fontWeight: 700,
                        fontSize: 15,
                        textDecoration: t.status === 'COMPLETED' ? 'line-through' : 'none',
                      }}
                    >
                      {t.title}
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6, alignItems: 'center' }}>
                      <ClayBadge tone={PRIORITY_TONE[t.priority]}>{t.priority}</ClayBadge>
                      <ClayBadge tone="neutral">{t.categoryName || t.subjectLabel}</ClayBadge>
                      {t.jeeTopicId && t.jeeTopicName ? (
                        <Link to={`/syllabus/topic/${t.jeeTopicId}`} style={{ textDecoration: 'none' }}>
                          <ClayBadge tone="gold">
                            <BookOpen size={11} /> {t.jeeSubjectName}: {t.jeeTopicName}
                          </ClayBadge>
                        </Link>
                      ) : (
                        t.topicLabel && <ClayBadge tone="violet">{t.topicLabel}</ClayBadge>
                      )}
                      {t.recurrence !== 'NONE' && (
                        <ClayBadge tone="mint">
                          <Repeat size={11} /> {t.recurrence}
                        </ClayBadge>
                      )}
                      <span className="mono" style={{ fontSize: 12, color: isOverdue ? 'var(--accent-coral)' : 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <Calendar size={12} /> {t.dueDate}
                      </span>
                      <span className="mono" style={{ fontSize: 12, color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <Clock size={12} /> {t.actualMinutes}/{t.estimatedMinutes}m
                      </span>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span className="mono" style={{ fontSize: 12, color: 'var(--accent-gold)' }}>
                      {t.progressPct}%
                    </span>
                    <ClayButton
                      variant="ghost"
                      style={{ padding: '6px 10px', fontSize: 12 }}
                      onClick={() => setExpandedId(isExpanded ? null : t.id)}
                    >
                      {isExpanded ? 'Hide' : 'Details'}
                    </ClayButton>
                    <ClayButton
                      variant="ghost"
                      aria-label="Delete task"
                      style={{ padding: '6px 9px', color: 'var(--accent-coral)' }}
                      onClick={() => void deleteTask(t.id)}
                    >
                      <Trash2 size={14} />
                    </ClayButton>
                  </div>
                </div>

                {isExpanded && (
                  <div className="clay-inset" style={{ marginTop: 14, padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {t.description && (
                      <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{t.description}</p>
                    )}

                    {t.checklist.length > 0 && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)' }}>Checklist</div>
                        {t.checklist.map((item, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => void toggleChecklistItem(t, idx)}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 8,
                              background: 'transparent',
                              border: 'none',
                              cursor: 'pointer',
                              color: item.done ? 'var(--text-muted)' : 'var(--text-primary)',
                              textDecoration: item.done ? 'line-through' : 'none',
                              fontSize: 13,
                              padding: 0,
                              textAlign: 'left',
                            }}
                          >
                            {item.done ? <CheckCircle2 size={15} color="var(--accent-mint)" /> : <Circle size={15} color="var(--text-muted)" />}
                            {item.text}
                          </button>
                        ))}
                      </div>
                    )}

                    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                      <label style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                        Actual minutes:
                        <input
                          className="clay-input mono"
                          type="number"
                          min={0}
                          max={2880}
                          style={{ width: 90, marginLeft: 8, padding: '6px 8px' }}
                          defaultValue={t.actualMinutes}
                          onBlur={(e) => void updateTaskField(t.id, { actualMinutes: Number(e.target.value) })}
                        />
                      </label>
                      <label style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                        Progress %:
                        <input
                          className="clay-input mono"
                          type="number"
                          min={0}
                          max={100}
                          style={{ width: 80, marginLeft: 8, padding: '6px 8px' }}
                          defaultValue={t.progressPct}
                          onBlur={(e) => void updateTaskField(t.id, { progressPct: Number(e.target.value) })}
                        />
                      </label>
                    </div>

                    <div>
                      <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 4 }}>Personal Notes</div>
                      <textarea
                        className="clay-textarea"
                        rows={2}
                        defaultValue={t.notes}
                        onBlur={(e) => void updateTaskField(t.id, { notes: e.target.value })}
                        placeholder="Write reflections, formulas, or next steps..."
                      />
                    </div>
                  </div>
                )}
              </ClayCard>
            );
          })
        )}
      </div>

      {/* Category-Wise Progress */}
      {(summary?.categoryProgress.length ?? 0) > 0 && (
        <ClayCard>
          <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12 }}>Category-Wise Progress</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
            {summary!.categoryProgress.map((cat) => {
              const pct = cat.total > 0 ? Math.round((cat.completed / cat.total) * 100) : 0;
              return (
                <div key={cat.name} className="clay-inset" style={{ padding: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 6 }}>
                    <span style={{ fontWeight: 600 }}>{cat.name}</span>
                    <span className="mono" style={{ color: 'var(--text-secondary)' }}>
                      {cat.completed}/{cat.total} ({pct}%)
                    </span>
                  </div>
                  <div className="clay-progress-track" style={{ height: 6 }}>
                    <div className="clay-progress-fill" style={{ width: `${pct}%`, background: cat.color }} />
                  </div>
                </div>
              );
            })}
          </div>
        </ClayCard>
      )}
    </div>
  );
}
