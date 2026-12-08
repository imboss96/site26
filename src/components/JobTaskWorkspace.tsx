import React, { FormEvent, useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Clock3, Plus, RefreshCw, Send } from 'lucide-react';
import {
  createJobTask,
  fetchJobApplicationTasks,
  JobTask,
  JobTaskStatus,
  subscribeToJobApplicationTasks,
  updateJobTaskStatus
} from '../lib/jobBoardService';

const taskStatusLabels: Record<JobTaskStatus, string> = {
  not_started: 'Not started',
  in_progress: 'In progress',
  submitted: 'Submitted for review',
  changes_requested: 'Changes requested',
  completed: 'Completed'
};

const taskEventLabels: Record<JobTask['events'][number]['event_type'], string> = {
  created: 'Task assigned',
  in_progress: 'Work started',
  submitted: 'Submitted for review',
  changes_requested: 'Changes requested',
  completed: 'Approved and completed'
};

const formatTaskDate = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString();
};

type JobTaskWorkspaceProps = {
  applicationId: string;
  canManage: boolean;
};

export const JobTaskWorkspace: React.FC<JobTaskWorkspaceProps> = ({ applicationId, canManage }) => {
  const [tasks, setTasks] = useState<JobTask[]>([]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [workingTaskId, setWorkingTaskId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const refreshTasks = useCallback(async () => {
    try {
      setTasks(await fetchJobApplicationTasks(applicationId));
      setError('');
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Tasks could not be loaded.');
    } finally {
      setIsLoading(false);
    }
  }, [applicationId]);

  useEffect(() => {
    setIsLoading(true);
    void refreshTasks();

    let unsubscribe = () => {};
    try {
      unsubscribe = subscribeToJobApplicationTasks(applicationId, () => {
        void refreshTasks();
      }, subscriptionError => {
        setError(subscriptionError.message);
      });
    } catch (subscriptionError) {
      setError(subscriptionError instanceof Error ? subscriptionError.message : 'Live task updates are unavailable.');
    }

    return () => unsubscribe();
  }, [applicationId, refreshTasks]);

  const handleCreateTask = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsCreating(true);
    setError('');
    setNotice('');
    try {
      await createJobTask(applicationId, title, description, dueDate || null);
      setTitle('');
      setDescription('');
      setDueDate('');
      setShowCreateForm(false);
      setNotice('Task assigned to the accepted freelancer.');
      await refreshTasks();
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : 'The task could not be assigned.');
    } finally {
      setIsCreating(false);
    }
  };

  const changeTaskStatus = async (task: JobTask, status: JobTaskStatus) => {
    setWorkingTaskId(task.id);
    setError('');
    setNotice('');
    try {
      await updateJobTaskStatus(task.id, status, notes[task.id] || '');
      setNotes(current => ({ ...current, [task.id]: '' }));
      setNotice(status === 'completed' ? 'Task approved and marked complete.' : 'Task status updated.');
      await refreshTasks();
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : 'The task status could not be updated.');
    } finally {
      setWorkingTaskId('');
    }
  };

  return (
    <section className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-sm font-bold text-slate-900">Task workspace</h4>
          <p className="mt-0.5 text-xs text-slate-600">
            {canManage ? 'Assign work and review submissions.' : 'Track assigned work and submit it for review.'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {canManage && (
            <button
              type="button"
              onClick={() => setShowCreateForm(value => !value)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-800"
            >
              <Plus className="h-3.5 w-3.5" />{showCreateForm ? 'Close' : 'Assign task'}
            </button>
          )}
          <button
            type="button"
            onClick={() => void refreshTasks()}
            aria-label="Refresh tasks"
            title="Refresh tasks"
            className="grid h-8 w-8 place-items-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      <p className="mt-3 rounded-lg bg-white px-3 py-2 text-[11px] leading-5 text-slate-600">
        Task completion records work status only. Follow the payment terms agreed in the offer; this workspace does not transfer funds.
      </p>

      {error && <p role="alert" className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-800">{error}</p>}
      {notice && <p role="status" className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-800">{notice}</p>}

      {showCreateForm && canManage && (
        <form onSubmit={event => void handleCreateTask(event)} className="mt-3 space-y-3 rounded-lg border border-slate-200 bg-white p-3">
          <label className="block text-xs font-semibold text-slate-700">
            Task title
            <input
              required
              minLength={3}
              maxLength={120}
              value={title}
              onChange={event => setTitle(event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
              placeholder="e.g. Prepare the first project draft"
            />
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            Scope and completion criteria
            <textarea
              required
              minLength={10}
              maxLength={5000}
              rows={3}
              value={description}
              onChange={event => setDescription(event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
              placeholder="Describe the deliverable and how it will be reviewed."
            />
          </label>
          <label className="block max-w-xs text-xs font-semibold text-slate-700">
            Due date <span className="font-normal text-slate-500">(optional)</span>
            <input
              type="date"
              min={new Date().toISOString().slice(0, 10)}
              value={dueDate}
              onChange={event => setDueDate(event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
            />
          </label>
          <button
            type="submit"
            disabled={isCreating}
            className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
          >
            {isCreating ? 'Assigning…' : 'Assign task'}
          </button>
        </form>
      )}

      {isLoading ? (
        <p className="mt-4 text-xs text-slate-500">Loading tasks…</p>
      ) : tasks.length === 0 ? (
        <p className="mt-4 rounded-lg border border-dashed border-slate-300 bg-white px-3 py-4 text-center text-xs text-slate-500">
          {canManage ? 'No tasks assigned yet. Add the first task after agreeing on the offer terms.' : 'The organization has not assigned any tasks yet.'}
        </p>
      ) : (
        <div className="mt-3 space-y-3">
          {tasks.map(task => {
            const note = notes[task.id] || '';
            const canSubmit = task.status === 'in_progress' || task.status === 'changes_requested';
            const canReview = task.status === 'submitted';
            return (
              <article key={task.id} className="rounded-lg border border-slate-200 bg-white p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h5 className="text-sm font-bold text-slate-900">{task.title}</h5>
                    <p className="mt-1 whitespace-pre-wrap text-xs leading-5 text-slate-700">{task.description}</p>
                  </div>
                  <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-bold text-slate-700">
                    {taskStatusLabels[task.status]}
                  </span>
                </div>
                {task.due_date && (
                  <p className="mt-2 inline-flex items-center gap-1 text-[11px] text-slate-500">
                    <Clock3 className="h-3 w-3" />Due {formatTaskDate(task.due_date)}
                  </p>
                )}

                {task.status === 'completed' ? (
                  <p className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-emerald-800">
                    <CheckCircle2 className="h-3.5 w-3.5" />Approved and complete
                  </p>
                ) : canManage && canReview ? (
                  <div className="mt-3 space-y-2">
                    <label className="block text-xs font-semibold text-slate-700">
                      Review note <span className="font-normal text-slate-500">(required for changes)</span>
                      <textarea
                        maxLength={3000}
                        rows={2}
                        value={note}
                        onChange={event => setNotes(current => ({ ...current, [task.id]: event.target.value }))}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-normal"
                        placeholder="Explain requested changes, or leave blank to approve."
                      />
                    </label>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => void changeTaskStatus(task, 'changes_requested')}
                        disabled={workingTaskId === task.id || note.trim().length < 10}
                        className="rounded-lg border border-amber-300 px-3 py-2 text-xs font-bold text-amber-900 hover:bg-amber-50 disabled:opacity-50"
                      >
                        Request changes
                      </button>
                      <button
                        type="button"
                        onClick={() => void changeTaskStatus(task, 'completed')}
                        disabled={workingTaskId === task.id}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />Approve &amp; complete
                      </button>
                    </div>
                  </div>
                ) : !canManage && task.status === 'not_started' ? (
                  <button
                    type="button"
                    onClick={() => void changeTaskStatus(task, 'in_progress')}
                    disabled={workingTaskId === task.id}
                    className="mt-3 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
                  >
                    {workingTaskId === task.id ? 'Updating…' : 'Start task'}
                  </button>
                ) : !canManage && canSubmit ? (
                  <div className="mt-3 space-y-2">
                    <label className="block text-xs font-semibold text-slate-700">
                      Submission note <span className="font-normal text-slate-500">(at least 10 characters)</span>
                      <textarea
                        maxLength={3000}
                        rows={2}
                        value={note}
                        onChange={event => setNotes(current => ({ ...current, [task.id]: event.target.value }))}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-normal"
                        placeholder="Summarize your work and any files or links you are sharing."
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => void changeTaskStatus(task, 'submitted')}
                      disabled={workingTaskId === task.id || note.trim().length < 10}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
                    >
                      <Send className="h-3.5 w-3.5" />{workingTaskId === task.id ? 'Submitting…' : 'Submit for review'}
                    </button>
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-slate-500">
                    {task.status === 'submitted' ? 'Waiting for organization review.' : 'Waiting for the freelancer to start or submit this task.'}
                  </p>
                )}

                {task.events.length > 0 && (
                  <ol className="mt-3 space-y-2 border-t border-slate-100 pt-3">
                    {task.events.map(taskEvent => (
                      <li key={taskEvent.id} className="text-[11px] leading-4 text-slate-500">
                        <span className="font-semibold text-slate-700">
                          {taskEvent.actor_role === 'organization' ? 'Organization' : 'Freelancer'} · {taskEventLabels[taskEvent.event_type]}
                        </span>
                        <span className="ml-1">{formatTaskDate(taskEvent.created_at)}</span>
                        {taskEvent.note && <p className="mt-0.5 whitespace-pre-wrap text-slate-600">{taskEvent.note}</p>}
                      </li>
                    ))}
                  </ol>
                )}
              </article>
            );
          })}
        </div>
      )}
      {!canManage && !isLoading && tasks.length > 0 && tasks.some(task => task.status === 'submitted') && (
        <p className="mt-3 rounded-lg bg-sky-50 px-3 py-2 text-xs text-sky-900">Submitted work is waiting for the organization to review it.</p>
      )}
    </section>
  );
};
