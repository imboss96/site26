import { useEffect, useState } from 'react';
import { CalendarDays, Clock3, LoaderCircle, Plus, RefreshCw, Trash2 } from 'lucide-react';
import {
  fetchMyMarketplaceSellerAvailability,
  saveMarketplaceSellerAvailability
} from '../lib/freelancerMarketplaceService';
import type { MarketplaceAvailabilityWindow } from '../lib/freelancerMarketplaceService';

type DaySchedule = {
  weekday: number;
  enabled: boolean;
  startTime: string;
  endTime: string;
};

const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const emptySchedule = (): DaySchedule[] => weekdays.map((_, weekday) => ({
  weekday,
  enabled: false,
  startTime: '09:00',
  endTime: '17:00'
}));

function localDateString(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export default function MarketplaceSellerAvailabilitySettings() {
  const [schedule, setSchedule] = useState<DaySchedule[]>(emptySchedule);
  const [timeOffDates, setTimeOffDates] = useState<string[]>([]);
  const [newTimeOffDate, setNewTimeOffDate] = useState('');
  const [timezone, setTimezone] = useState<string | null>(null);
  const [availabilityStatus, setAvailabilityStatus] = useState<'available' | 'limited' | 'unavailable'>('available');
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');

  async function loadAvailability() {
    setIsLoading(true);
    setLoadError('');
    try {
      const availability = await fetchMyMarketplaceSellerAvailability();
      const nextSchedule = emptySchedule();
      for (const window of availability?.weekly_schedule || []) {
        const day = nextSchedule[window.weekday];
        if (!day) continue;
        day.enabled = true;
        day.startTime = window.start_time.slice(0, 5);
        day.endTime = window.end_time.slice(0, 5);
      }
      setSchedule(nextSchedule);
      setTimeOffDates(availability?.time_off_dates || []);
      setTimezone(availability?.timezone || null);
      setAvailabilityStatus(availability?.availability_status || 'available');
    } catch (error) {
      console.error('Marketplace seller availability could not be loaded:', error);
      setLoadError('Your marketplace availability could not be loaded. Refresh before editing to avoid replacing saved settings.');
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    void loadAvailability();
  }, []);

  function updateDay(weekday: number, patch: Partial<DaySchedule>) {
    setSchedule(current => current.map(day => day.weekday === weekday ? { ...day, ...patch } : day));
  }

  function addTimeOffDate() {
    setActionError('');
    setNotice('');
    if (!newTimeOffDate || newTimeOffDate < localDateString(new Date())) {
      setActionError('Choose today or a future date.');
      return;
    }
    if (timeOffDates.includes(newTimeOffDate)) {
      setActionError('That time-off date is already on your calendar.');
      return;
    }
    if (timeOffDates.length >= 366) {
      setActionError('You can add up to 366 time-off dates.');
      return;
    }
    setTimeOffDates(current => [...current, newTimeOffDate].sort());
    setNewTimeOffDate('');
  }

  async function saveAvailability() {
    const windows: MarketplaceAvailabilityWindow[] = schedule
      .filter(day => day.enabled)
      .map(day => ({ weekday: day.weekday, start_time: day.startTime, end_time: day.endTime }));
    if (windows.some(window => !window.start_time || !window.end_time || window.start_time >= window.end_time)) {
      setActionError('Choose a start and end time for each enabled day, with the end later than the start.');
      return;
    }
    setIsSaving(true);
    setActionError('');
    setNotice('');
    try {
      await saveMarketplaceSellerAvailability(windows, timeOffDates);
      setNotice('Your marketplace availability calendar was saved.');
    } catch (error) {
      console.error('Marketplace seller availability could not be saved:', error);
      setActionError('Your availability calendar could not be saved. Check the entries and try again.');
    } finally {
      setIsSaving(false);
    }
  }

  return <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div className="flex items-start gap-3">
        <span className="rounded-lg bg-blue-50 p-2 text-blue-700"><CalendarDays className="h-5 w-5" /></span>
        <div>
          <h3 className="font-semibold text-slate-900">Marketplace availability calendar</h3>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">Share your usual weekly hours and upcoming full days off. Buyers can view this schedule but cannot reserve a time slot.</p>
        </div>
      </div>
      <button type="button" onClick={() => void loadAvailability()} disabled={isLoading || isSaving} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 disabled:opacity-50">
        <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} /> Refresh
      </button>
    </header>

    {availabilityStatus === 'unavailable' && <p className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">Your overall profile is marked unavailable. This calendar is still visible to buyers as a guide.</p>}
    <p className="mt-3 text-xs text-slate-500">Times are shown as entered in your profile time zone: <strong>{timezone || 'not set'}</strong>. They are not converted or booked.</p>
    {loadError && <p role="alert" className="mt-3 text-sm text-rose-700">{loadError}</p>}
    {actionError && <p role="alert" className="mt-3 text-sm text-rose-700">{actionError}</p>}
    {notice && <p role="status" className="mt-3 text-sm text-emerald-700">{notice}</p>}

    {isLoading ? <p className="mt-4 text-sm text-slate-500">Loading your calendar...</p> : <>
      <div className="mt-4 divide-y divide-slate-100 rounded-lg border border-slate-200">
        {schedule.map(day => <div key={day.weekday} className="grid gap-3 p-3 sm:grid-cols-[minmax(130px,1fr)_1fr_1fr] sm:items-center">
          <label className="flex items-center gap-2 text-sm font-medium text-slate-800">
            <input type="checkbox" checked={day.enabled} onChange={event => updateDay(day.weekday, { enabled: event.target.checked })} disabled={isSaving} />
            {weekdays[day.weekday]}
          </label>
          <label className="text-xs font-semibold text-slate-600">From
            <span className="relative mt-1 block"><Clock3 className="pointer-events-none absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input type="time" step="900" value={day.startTime} onChange={event => updateDay(day.weekday, { startTime: event.target.value })} disabled={!day.enabled || isSaving} className="w-full rounded-lg border border-slate-300 py-2 pl-8 pr-2 text-sm disabled:bg-slate-100" />
            </span>
          </label>
          <label className="text-xs font-semibold text-slate-600">Until
            <input type="time" step="900" value={day.endTime} onChange={event => updateDay(day.weekday, { endTime: event.target.value })} disabled={!day.enabled || isSaving} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-2 text-sm disabled:bg-slate-100" />
          </label>
        </div>)}
      </div>

      <div className="mt-5">
        <h4 className="text-sm font-semibold text-slate-900">Upcoming time off</h4>
        <p className="mt-1 text-xs text-slate-500">Add full dates in your local calendar when you will not be available. Dates are not converted, and the reason is not collected or shown.</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <input type="date" min={localDateString(new Date())} value={newTimeOffDate} onChange={event => setNewTimeOffDate(event.target.value)} disabled={isSaving} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <button type="button" onClick={addTimeOffDate} disabled={isSaving || !newTimeOffDate} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 disabled:opacity-50"><Plus className="h-4 w-4" /> Add date</button>
        </div>
        {timeOffDates.length > 0 ? <ul className="mt-3 flex flex-wrap gap-2">{timeOffDates.map(date => <li key={date} className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1.5 text-xs text-slate-700">
          {new Date(`${date}T00:00:00`).toLocaleDateString()}
          <button type="button" onClick={() => setTimeOffDates(current => current.filter(item => item !== date))} disabled={isSaving} aria-label={`Remove time off on ${date}`} className="text-slate-500 hover:text-rose-700 disabled:opacity-50"><Trash2 className="h-3.5 w-3.5" /></button>
        </li>)}</ul> : <p className="mt-2 text-xs text-slate-500">No time-off dates listed.</p>}
      </div>

      <div className="mt-5 flex justify-end">
        <button type="button" onClick={() => void saveAvailability()} disabled={isSaving || !!loadError} className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
          {isSaving ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <CalendarDays className="h-4 w-4" />}
          {isSaving ? 'Saving calendar...' : 'Save availability'}
        </button>
      </div>
    </>}
  </section>;
}
