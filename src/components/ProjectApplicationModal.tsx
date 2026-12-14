import React, { useState } from 'react';
import { AlertCircle, Briefcase, ExternalLink, LoaderCircle, X } from 'lucide-react';
import { Project } from '../types';

interface ProjectApplicationDraft {
  experienceNote: string;
  portfolioUrl?: string;
}

interface ProjectApplicationModalProps {
  project: Project;
  onClose: () => void;
  onSubmit: (draft: ProjectApplicationDraft) => Promise<void>;
}

export const ProjectApplicationModal: React.FC<ProjectApplicationModalProps> = ({ project, onClose, onSubmit }) => {
  const [experienceNote, setExperienceNote] = useState('');
  const [portfolioUrl, setPortfolioUrl] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage('');

    const trimmedNote = experienceNote.trim();
    if (trimmedNote.length < 20 || trimmedNote.length > 4000) {
      setErrorMessage('Your message must be between 20 and 4000 characters.');
      return;
    }

    const trimmedPortfolioUrl = portfolioUrl.trim();
    if (trimmedPortfolioUrl) {
      try {
        const parsedUrl = new URL(trimmedPortfolioUrl);
        if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
          setErrorMessage('Use a portfolio link that starts with http:// or https://.');
          return;
        }
      } catch {
        setErrorMessage('Enter a valid portfolio link.');
        return;
      }
    }

    setIsSubmitting(true);
    try {
      await onSubmit({
        experienceNote: trimmedNote,
        portfolioUrl: trimmedPortfolioUrl || undefined
      });
      onClose();
    } catch (error) {
      const message = error && typeof error === 'object' && 'message' in error && typeof error.message === 'string'
        ? error.message
        : 'Unable to submit your application. Please try again.';
      setErrorMessage(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/70 p-3 backdrop-blur-sm sm:p-5" role="presentation">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="project-application-title"
        className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[#1E2E4E] bg-[#0B132B] text-slate-100 shadow-2xl"
      >
        <header className="flex items-start justify-between gap-4 border-b border-[#1E2E4E] p-5">
          <div className="flex min-w-0 items-start gap-3">
            <span className="rounded-xl border border-[#007AFF]/30 bg-[#007AFF]/10 p-2 text-[#00A3E0]"><Briefcase className="h-5 w-5" /></span>
            <div className="min-w-0">
              <h2 id="project-application-title" className="text-lg font-bold text-white">Apply to {project.title}</h2>
              <p className="mt-1 text-xs text-slate-400">{project.company} · {project.category}</p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close application form" className="rounded-lg p-1.5 text-slate-400 hover:bg-[#111C33] hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </header>

        <form onSubmit={handleSubmit} className="space-y-4 overflow-y-auto p-5">
          {errorMessage && (
            <p role="alert" className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{errorMessage}
            </p>
          )}
          <label className="block text-sm font-semibold text-slate-200">
            Why are you a good fit for this project? *
            <textarea
              value={experienceNote}
              onChange={(event) => setExperienceNote(event.target.value)}
              minLength={20}
              maxLength={4000}
              rows={6}
              required
              placeholder="Describe relevant experience, your approach, and how you would complete the work."
              className="mt-2 w-full rounded-xl border border-[#1E2E4E] bg-[#080D1A] px-3 py-2.5 text-sm text-white outline-none placeholder:text-slate-500 focus:border-[#007AFF]"
            />
            <span className="mt-1 block text-right text-xs font-normal text-slate-500">{experienceNote.trim().length}/4000</span>
          </label>

          <label className="block text-sm font-semibold text-slate-200">
            Portfolio or relevant work link <span className="font-normal text-slate-500">(optional)</span>
            <span className="relative mt-2 block">
              <ExternalLink className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
              <input
                type="url"
                value={portfolioUrl}
                onChange={(event) => setPortfolioUrl(event.target.value)}
                maxLength={2048}
                placeholder="https://"
                className="w-full rounded-xl border border-[#1E2E4E] bg-[#080D1A] py-2.5 pl-9 pr-3 text-sm text-white outline-none placeholder:text-slate-500 focus:border-[#007AFF]"
              />
            </span>
          </label>

          <footer className="flex flex-col-reverse gap-2 border-t border-[#1E2E4E] pt-4 sm:flex-row sm:justify-end">
            <button type="button" onClick={onClose} disabled={isSubmitting} className="rounded-xl border border-[#1E2E4E] px-4 py-2.5 text-sm font-semibold text-slate-300 hover:bg-[#111C33] disabled:opacity-60">
              Cancel
            </button>
            <button type="submit" disabled={isSubmitting} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#007AFF] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#0066EE] disabled:cursor-wait disabled:opacity-60">
              {isSubmitting && <LoaderCircle className="h-4 w-4 animate-spin" />}
              {isSubmitting ? 'Submitting...' : 'Submit application'}
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
};
