import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, ExternalLink, Mail, UserCheck, UserX } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { fetchProjectApplicationFormOpens, ProjectApplicationFormOpen } from '../lib/projectRepository';
import { Project } from '../types';

interface ProjectApplicationsSectionProps {
  project: Project;
}

export const ProjectApplicationsSection: React.FC<ProjectApplicationsSectionProps> = ({ project }) => {
  const { applications, inviteTesterToProject, declineProjectApplication } = useApp();
  const [workingApplicationId, setWorkingApplicationId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [notice, setNotice] = useState('');
  const [formOpens, setFormOpens] = useState<ProjectApplicationFormOpen[]>([]);
  const [formOpensLoading, setFormOpensLoading] = useState(false);
  const [formOpensError, setFormOpensError] = useState('');
  const [selectedFormOpenTesterIds, setSelectedFormOpenTesterIds] = useState<string[]>([]);
  const [workingFormOpenTesterId, setWorkingFormOpenTesterId] = useState<string | null>(null);
  const [isSendingSelectedFormInvites, setIsSendingSelectedFormInvites] = useState(false);
  const [formOpenInviteError, setFormOpenInviteError] = useState('');
  const [formOpenInviteNotice, setFormOpenInviteNotice] = useState('');
  const projectApplications = useMemo(
    () => applications
      .filter((application) => application.projectId === project.id)
      .sort((left, right) => Date.parse(right.appliedDate) - Date.parse(left.appliedDate)),
    [applications, project.id]
  );
  const getFormOpenApplication = (formOpen: ProjectApplicationFormOpen) =>
    projectApplications.find((application) => application.testerId === formOpen.testerId);
  const getFormOpenEmail = (formOpen: ProjectApplicationFormOpen) =>
    formOpen.testerEmail || getFormOpenApplication(formOpen)?.testerEmail || '';
  const selectableFormOpens = formOpens.filter((formOpen) =>
    Boolean(getFormOpenEmail(formOpen)) && getFormOpenApplication(formOpen)?.inviteStatus !== 'accepted'
  );
  const selectedFormOpenCount = selectableFormOpens.filter((formOpen) =>
    selectedFormOpenTesterIds.includes(formOpen.testerId)
  ).length;

  useEffect(() => {
    let active = true;
    if (!project.applicationFormUrl) {
      setFormOpens([]);
      setFormOpensError('');
      setFormOpensLoading(false);
      return () => {
        active = false;
      };
    }

    setFormOpensLoading(true);
    setFormOpensError('');
    void fetchProjectApplicationFormOpens(project.id)
      .then((rows) => {
        if (active) setFormOpens(rows);
      })
      .catch((error: unknown) => {
        console.error('Unable to load Google Form open history:', error);
        if (active) {
          setFormOpensError(error && typeof error === 'object' && 'message' in error && typeof error.message === 'string'
            ? error.message
            : 'Could not load Google Form open history.');
        }
      })
      .finally(() => {
        if (active) setFormOpensLoading(false);
      });

    return () => {
      active = false;
    };
  }, [project.id, project.applicationFormUrl]);

  const sendInvitation = async (applicationId: string) => {
    const application = projectApplications.find((item) => item.id === applicationId);
    if (!application) return;
    setWorkingApplicationId(applicationId);
    setErrorMessage('');
    setNotice('');
    try {
      await inviteTesterToProject(project.id, application.testerId, application.testerName, application.testerEmail);
      setNotice(`Invitation sent to ${application.testerName}.`);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Unable to send the invitation.');
    } finally {
      setWorkingApplicationId(null);
    }
  };

  const declineApplication = async (applicationId: string) => {
    const application = projectApplications.find((item) => item.id === applicationId);
    if (!application) return;
    setWorkingApplicationId(applicationId);
    setErrorMessage('');
    setNotice('');
    try {
      await declineProjectApplication(applicationId);
      setNotice(`${application.testerName}'s application was declined.`);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Unable to decline this application.');
    } finally {
      setWorkingApplicationId(null);
    }
  };

  const sendFormOpenInvitation = async (formOpen: ProjectApplicationFormOpen) => {
    const application = getFormOpenApplication(formOpen);
    await inviteTesterToProject(
      project.id,
      formOpen.testerId,
      application?.testerName || formOpen.testerName,
      getFormOpenEmail(formOpen)
    );
  };

  const inviteFormOpen = async (formOpen: ProjectApplicationFormOpen) => {
    setWorkingFormOpenTesterId(formOpen.testerId);
    setFormOpenInviteError('');
    setFormOpenInviteNotice('');
    try {
      await sendFormOpenInvitation(formOpen);
      setFormOpenInviteNotice(`Invitation email sent to ${formOpen.testerName}.`);
    } catch (error) {
      setFormOpenInviteError(error instanceof Error ? error.message : `Unable to invite ${formOpen.testerName}.`);
    } finally {
      setWorkingFormOpenTesterId(null);
    }
  };

  const inviteSelectedFormOpeners = async () => {
    const selected = selectableFormOpens.filter((formOpen) => selectedFormOpenTesterIds.includes(formOpen.testerId));
    if (selected.length === 0) return;

    setIsSendingSelectedFormInvites(true);
    setFormOpenInviteError('');
    setFormOpenInviteNotice('');
    const failed: Array<{ name: string; reason: string }> = [];
    const successfulIds: string[] = [];

    for (const formOpen of selected) {
      try {
        await sendFormOpenInvitation(formOpen);
        successfulIds.push(formOpen.testerId);
      } catch (error) {
        console.error(`Unable to invite form opener ${formOpen.testerId} to project ${project.id}:`, error);
        failed.push({
          name: formOpen.testerName,
          reason: error instanceof Error ? error.message : 'Unknown email error'
        });
      }
    }

    setSelectedFormOpenTesterIds((selectedIds) => selectedIds.filter((id) => !successfulIds.includes(id)));
    if (successfulIds.length > 0) {
      setFormOpenInviteNotice(`Invitation emails sent to ${successfulIds.length} freelancer${successfulIds.length === 1 ? '' : 's'}.`);
    }
    if (failed.length > 0) {
      setFormOpenInviteError(`Could not send ${failed.length} invitation${failed.length === 1 ? '' : 's'}: ${failed.map(({ name, reason }) => `${name} (${reason})`).join('; ')}`);
    }
    setIsSendingSelectedFormInvites(false);
  };

  return (
    <section className="space-y-4">
      <header className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-wide text-[#007AFF]">Applicant review</p>
        <h2 className="mt-1 text-lg font-bold text-slate-900">{projectApplications.length} application{projectApplications.length === 1 ? '' : 's'}</h2>
        <p className="mt-1 text-sm text-slate-500">Review completed Trainluna applications here. Google Form opens are tracked separately and do not confirm form submission.</p>
      </header>

      {errorMessage && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{errorMessage}</p>}
      {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</p>}

      {projectApplications.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <p className="text-sm font-semibold text-slate-800">No Trainluna applications yet</p>
          <p className="mt-1 text-sm text-slate-500">Applications submitted through Trainluna will appear here.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {projectApplications.map((application) => {
            const isWorking = workingApplicationId === application.id;
            const isPending = application.status === 'pending' && !application.inviteStatus;
            const isInvited = application.inviteStatus === 'invited';
            const isAccepted = application.inviteStatus === 'accepted';
            const isDeclined = application.status === 'rejected';
            const canInvite = !isDeclined && !isAccepted;
            const status = isDeclined ? 'Declined' : isAccepted ? 'Accepted' : isInvited ? 'Invitation sent' : application.status === 'approved' ? 'Approved' : 'Awaiting review';

            return (
              <article key={application.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-slate-900">{application.testerName}</h3>
                      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                        isDeclined ? 'bg-slate-100 text-slate-600' : isAccepted ? 'bg-emerald-100 text-emerald-800' : isInvited ? 'bg-blue-100 text-blue-800' : 'bg-amber-100 text-amber-800'
                      }`}>{status}</span>
                    </div>
                    <a href={`mailto:${application.testerEmail}`} className="mt-1 inline-flex items-center gap-1 text-sm text-[#007AFF] hover:underline">
                      <Mail className="h-3.5 w-3.5" />{application.testerEmail || 'Email unavailable'}
                    </a>
                    <p className="mt-1 text-xs text-slate-500">Applied {application.appliedDate || 'date unavailable'}</p>
                  </div>

                  {(isPending || isInvited || (application.status === 'approved' && !application.inviteStatus)) && (
                    <div className="flex shrink-0 flex-wrap gap-2">
                      {canInvite && (
                        <button
                          type="button"
                          disabled={isWorking || !application.testerEmail}
                          onClick={() => void sendInvitation(application.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#007AFF] px-3 py-2 text-xs font-bold text-white hover:bg-[#0066EE] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <UserCheck className="h-3.5 w-3.5" />{isInvited ? 'Resend invite' : 'Invite'}
                        </button>
                      )}
                      {isPending && (
                        <button
                          type="button"
                          disabled={isWorking}
                          onClick={() => void declineApplication(application.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                        >
                          <UserX className="h-3.5 w-3.5" />Decline
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="mt-4 rounded-xl bg-slate-50 p-4">
                  <p className="whitespace-pre-wrap text-sm leading-6 text-slate-700">{application.experienceNote || 'No application message provided.'}</p>
                  {application.portfolioUrl && (
                    <a href={application.portfolioUrl} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-[#007AFF] hover:underline">
                      <ExternalLink className="h-4 w-4" />View portfolio
                    </a>
                  )}
                </div>

                {isAccepted && <p className="mt-3 flex items-center gap-1.5 text-xs font-semibold text-emerald-700"><CheckCircle2 className="h-4 w-4" />This freelancer accepted the project invitation.</p>}
              </article>
            );
          })}
        </div>
      )}

      {project.applicationFormUrl && (
        <section className="space-y-3">
          <header className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-[#007AFF]">Google Form activity</p>
            <h2 className="mt-1 text-lg font-bold text-slate-900">{formOpens.length} unique form open{formOpens.length === 1 ? '' : 's'}</h2>
            <p className="mt-1 text-sm text-slate-500">These freelancers opened the form link; an open does not prove a submission. Check the linked Google Form or response sheet, then invite the confirmed applicants below.</p>
          </header>

          {formOpensError && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">Could not load Google Form activity: {formOpensError}</p>}
          {formOpenInviteError && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{formOpenInviteError}</p>}
          {formOpenInviteNotice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{formOpenInviteNotice}</p>}
          {formOpensLoading ? (
            <p className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-500">Loading form activity...</p>
          ) : formOpens.length > 0 ? (
            <div className="space-y-3">
              <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
                <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={selectableFormOpens.length > 0 && selectableFormOpens.every((formOpen) => selectedFormOpenTesterIds.includes(formOpen.testerId))}
                    onChange={() => {
                      const allSelected = selectableFormOpens.length > 0
                        && selectableFormOpens.every((formOpen) => selectedFormOpenTesterIds.includes(formOpen.testerId));
                      setSelectedFormOpenTesterIds((selectedIds) => allSelected
                        ? selectedIds.filter((id) => !selectableFormOpens.some((formOpen) => formOpen.testerId === id))
                        : Array.from(new Set([...selectedIds, ...selectableFormOpens.map((formOpen) => formOpen.testerId)])));
                    }}
                    disabled={isSendingSelectedFormInvites || selectableFormOpens.length === 0}
                    className="h-4 w-4 rounded border-slate-300 text-[#007AFF] focus:ring-[#007AFF]"
                  />
                  Select eligible form openers ({selectableFormOpens.length})
                </label>
                <button
                  type="button"
                  onClick={() => void inviteSelectedFormOpeners()}
                  disabled={isSendingSelectedFormInvites || selectedFormOpenCount === 0}
                  className="inline-flex items-center justify-center rounded-lg bg-[#007AFF] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#0066EE] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isSendingSelectedFormInvites ? 'Sending invites...' : `Send invite emails (${selectedFormOpenCount})`}
                </button>
              </div>
              <div className="space-y-2">
                {formOpens.map((formOpen) => {
                  const application = getFormOpenApplication(formOpen);
                  const alreadyAccepted = application?.inviteStatus === 'accepted';
                  const alreadyInvited = application?.inviteStatus === 'invited';
                  const testerEmail = getFormOpenEmail(formOpen);
                  const isWorking = workingFormOpenTesterId === formOpen.testerId;

                  return (
                    <article key={formOpen.testerId} className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center">
                      <input
                        type="checkbox"
                        aria-label={`Select ${formOpen.testerName} for a project invitation`}
                        checked={selectedFormOpenTesterIds.includes(formOpen.testerId)}
                        onChange={() => setSelectedFormOpenTesterIds((selectedIds) => selectedIds.includes(formOpen.testerId)
                          ? selectedIds.filter((id) => id !== formOpen.testerId)
                          : [...selectedIds, formOpen.testerId])}
                        disabled={!testerEmail || alreadyAccepted || isSendingSelectedFormInvites || isWorking}
                        className="h-4 w-4 shrink-0 rounded border-slate-300 text-[#007AFF] focus:ring-[#007AFF]"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-bold text-slate-900">{formOpen.testerName}</h3>
                          {alreadyAccepted && <span className="rounded-full bg-emerald-50 px-2 py-1 text-[10px] font-semibold text-emerald-700">Accepted</span>}
                          {alreadyInvited && <span className="rounded-full bg-sky-50 px-2 py-1 text-[10px] font-semibold text-sky-700">Invited</span>}
                        </div>
                        {testerEmail && <p className="mt-1 break-all text-sm text-slate-600">{testerEmail}</p>}
                        {!testerEmail && <p className="mt-1 text-xs text-rose-700">Email unavailable; an invitation cannot be sent.</p>}
                        <p className="mt-1 text-xs text-slate-500">Opened {new Date(formOpen.openedAt).toLocaleString()}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void inviteFormOpen(formOpen)}
                        disabled={!testerEmail || alreadyAccepted || isSendingSelectedFormInvites || isWorking}
                        className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <UserCheck className="h-3.5 w-3.5" />
                        {isWorking ? 'Sending...' : alreadyInvited ? 'Resend invite' : 'Invite'}
                      </button>
                    </article>
                  );
                })}
              </div>
            </div>
          ) : !formOpensError ? (
            <p className="rounded-xl border border-dashed border-slate-300 bg-white p-5 text-sm text-slate-500">No freelancers have opened this form yet.</p>
          ) : null}
        </section>
      )}
    </section>
  );
};
