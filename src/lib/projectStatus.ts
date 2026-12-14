export type ProjectAvailabilityStatus = 'active' | 'upcoming' | 'paused' | 'closed' | 'ended' | 'hidden';

export function normalizeProjectStatus(status?: string | null): ProjectAvailabilityStatus {
  const value = (status || '').toLowerCase();

  switch (value) {
    case 'paused':
    case 'inactive':
      return 'paused';
    case 'hidden':
      return 'hidden';
    case 'upcoming':
      return 'upcoming';
    case 'ended':
      return 'ended';
    case 'close':
    case 'closed':
    case 'completed':
    case 'finished':
      return 'closed';
    case 'active':
    default:
      return 'active';
  }
}

export function isProjectSlotsFull(project?: Partial<{ slotsFilled: number; slotsTotal: number }> | null): boolean {
  if (!project || project.slotsTotal === undefined) return false;
  return project.slotsTotal <= 0 || (project.slotsFilled || 0) >= project.slotsTotal;
}

export function isProjectOpenForApplications(
  project?: Partial<{ status?: string | null; slotsFilled: number; slotsTotal: number; deadline?: string | null }> | null,
  now = new Date()
): boolean {
  if (normalizeProjectStatus(project?.status) !== 'active' || isProjectSlotsFull(project)) return false;
  if (!project?.deadline) return true;

  const deadline = new Date(`${project.deadline}T23:59:59`);
  return !Number.isNaN(deadline.getTime()) && deadline >= now;
}

export function isProjectVisibleToTesters(project?: Partial<{ status?: string | null }> | null): boolean {
  return normalizeProjectStatus(project?.status) !== 'hidden';
}

export function getProjectAvailabilityLabel(
  status?: string | null,
  startsAt?: string | null,
  slotsFilled?: number,
  slotsTotal?: number
): string {
  const normalizedStatus = normalizeProjectStatus(status);
  if (isProjectSlotsFull({ slotsFilled, slotsTotal })) return 'Full';
  if (normalizedStatus === 'active') return 'Open';
  if (normalizedStatus === 'upcoming') {
    if (!startsAt) return 'Coming soon';
    const parsedDate = new Date(`${startsAt}T00:00:00`);
    const formattedDate = Number.isNaN(parsedDate.getTime())
      ? startsAt
      : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(parsedDate);
    return `Starts at ${formattedDate}`;
  }
  return 'Closed';
}
