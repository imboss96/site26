import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import confetti from 'canvas-confetti';
import {
  UserRole,
  AdminAccessLevel,
  Project,
  ProjectApplication,
  BugReport,
  NotificationItem,
  WalletTransaction,
  TesterProfile,
  ClientProfile,
  PayoutRequest,
  DeviceFleetItem,
  TaskSubmission,
  InviteHistoryEntry
} from '../types';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { approveSubmissionInSupabase, createProjectInSupabase, createSubmissionInSupabase, deleteProjectFromSupabase, fetchApplicationsFromSupabase, fetchPayoutRequestsFromSupabase, fetchProjectsFromSupabase, fetchSubmissionsFromSupabase, submitProjectApplicationInSupabase, updateApplicationInSupabase, updateSubmissionInSupabase, updateTesterApplicationUtestDetailsInSupabase, upsertApplicationInSupabase, upsertApplicationUtestDetailsInSupabase, updateProjectInSupabase } from '../lib/projectRepository';
import { formatProjectEmailType, ProjectEmailType, ProjectEmailPayload, sendProjectEmail } from '../lib/emailService';
import { submitPayoutRequest } from '../lib/mpesaPayoutService';
import { isProjectOpenForApplications, isProjectSlotsFull } from '../lib/projectStatus';
import { calculateTesterRanking } from '../lib/testerRanking';
import { getDefaultAdminTab, getWorkspaceRoleForAuthenticatedAccount } from '../lib/adminPermissions';
import { showBrowserNotification } from '../lib/browserNotifications';

let messageNotificationAudioContext: AudioContext | null = null;

function unlockMessageNotificationAudio() {
  if (typeof window === 'undefined' || !window.AudioContext) return;
  messageNotificationAudioContext ||= new window.AudioContext();
  if (messageNotificationAudioContext.state === 'suspended') {
    void messageNotificationAudioContext.resume().catch(() => undefined);
  }
}

function playMessageNotificationSound() {
  const audioContext = messageNotificationAudioContext;
  if (!audioContext || audioContext.state !== 'running') return;

  const startAt = audioContext.currentTime;
  [880, 1175].forEach((frequency, index) => {
    const start = startAt + index * 0.13;
    const oscillator = audioContext.createOscillator();
    const volume = audioContext.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(frequency, start);
    volume.gain.setValueAtTime(0.0001, start);
    volume.gain.linearRampToValueAtTime(0.12, start + 0.015);
    volume.gain.exponentialRampToValueAtTime(0.0001, start + 0.11);
    oscillator.connect(volume);
    volume.connect(audioContext.destination);
    oscillator.start(start);
    oscillator.stop(start + 0.12);
  });
}

export interface InviteProfileDetails {
  uTestId: string;
  legalName: string;
  dateOfBirth: string;
  uTestEmail: string;
  phone: string;
  ageRange: string;
  country: string;
  smartphone: string;
  hasValidId: boolean;
  willingVoiceRecording: boolean;
  uTestAccountScreenshotUrl: string;
}

const isInviteProfileComplete = (profile: TesterProfile) => {
  const dateOfBirth = profile.dateOfBirth ? new Date(`${profile.dateOfBirth}T00:00:00`) : null;
  const ageRanges = ['18-25', '26-39', '40-59', '60+'];
  return Boolean(
    profile.uTestId?.trim()
    && profile.legalName?.trim()
    && dateOfBirth
    && !Number.isNaN(dateOfBirth.getTime())
    && dateOfBirth < new Date()
    && profile.uTestEmail?.trim()
    && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.uTestEmail)
    && profile.phone?.trim()
    && ageRanges.includes(profile.ageRange || '')
    && profile.country?.trim()
    && profile.smartphone?.trim()
    && profile.hasValidId
    && profile.willingVoiceRecording
    && profile.uTestAccountScreenshotUrl?.trim()
  );
};

interface AppContextType {
  role: UserRole;
  accountRole: UserRole;
  setRole: (role: UserRole) => void;
  toggleAdminTesterMode: () => void;
  adminAccessLevel: AdminAccessLevel;
  setAdminAccessLevel: (level: AdminAccessLevel) => void;
  hasAdminAccess: boolean;
  isOrganizationEmployee: boolean;
  projects: Project[];
  applications: ProjectApplication[];
  bugReports: BugReport[];
  taskSubmissions: TaskSubmission[];
  notifications: NotificationItem[];
  walletTransactions: WalletTransaction[];
  testerProfile: TesterProfile;
  clientProfile: ClientProfile;
  activeWorkspaceProjectId: string | null;
  setActiveWorkspaceProjectId: (id: string | null) => void;
  pendingInviteAcceptanceId: string | null;
  dismissInviteAcceptance: () => void;
  activeAdminProjectId: string | null;
  setActiveAdminProjectId: (id: string | null) => void;
  
  // Navigation tabs
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  isProfileModalOpen: boolean;
  setIsProfileModalOpen: (open: boolean) => void;

  // Profile actions
  updateTesterProfile: (updates: Partial<TesterProfile>) => void;
  saveTesterProfile: (updates: Partial<TesterProfile>) => Promise<void>;
  updateClientProfile: (updates: Partial<ClientProfile>) => void;
  addTesterDevice: (device: Omit<DeviceFleetItem, 'id'>) => void;
  removeTesterDevice: (deviceId: string) => void;
  toggleTesterDeviceActive: (deviceId: string) => void;
  setTesterPrimaryDevice: (deviceId: string) => void;

  // Actions
  inviteTesterToProject: (projectId: string, testerId: string, testerName: string, testerEmail: string) => Promise<void>;
  submitProjectApplication: (projectId: string, experienceNote: string, portfolioUrl?: string) => Promise<void>;
  declineProjectApplication: (applicationId: string) => Promise<void>;
  acceptInvite: (appId: string) => Promise<boolean>;
  completeInviteAcceptance: (appId: string, details: InviteProfileDetails) => Promise<void>;
  declineInvite: (appId: string) => Promise<void>;
  submitBugReport: (bugData: Omit<BugReport, 'id' | 'testerId' | 'testerName' | 'status' | 'bountyEarned' | 'submittedAt'>) => Promise<BugReport>;
  approveBugReport: (bugId: string, customBounty?: number, feedback?: string, rating?: number) => Promise<{ emailSent: boolean; emailError?: string }>;
  rejectBugReport: (bugId: string, feedback: string) => void;
  requestBugRevision: (bugId: string, feedback: string) => void;
  submitTaskDeliverable: (data: Omit<TaskSubmission, 'id' | 'testerId' | 'testerName' | 'status' | 'bountyEarned' | 'submittedAt'>) => Promise<TaskSubmission>;
  approveTaskSubmission: (submissionId: string, customBounty?: number, feedback?: string, rating?: number) => Promise<{ emailSent: boolean; emailError?: string }>;
  rejectTaskSubmission: (submissionId: string, feedback: string) => void;
  requestTaskRevision: (submissionId: string, feedback: string) => void;
  requestPayout: (amount: number, method: PayoutRequest['method'], destination: string) => Promise<PayoutRequest>;
  createProject: (newProject: Omit<Project, 'id' | 'createdAt' | 'budgetDisbursed' | 'slotsFilled'>) => Promise<void>;
  updateProject: (projectId: string, updates: Partial<Project>) => void;
  deleteProject: (projectId: string) => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  dismissNotification: (id: string) => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

const STORAGE_PREFIX = 'utest_crowdqa_';
const ACTIVE_TABS = ['home', 'projects', 'jobs', 'job_applications', 'luna_points', 'tasks', 'wallet', 'ambassador', 'marketplace', 'messages', 'marketplace_settings', 'client_cycles', 'client_submissions', 'profile_settings', 'admin_manager', 'service_listings', 'mass_invites', 'crm', 'project_operations', 'project_tasks', 'payments', 'approval_emails', 'payout_operations', 'referral_operations', 'hr', 'profile_information_requests', 'support_inbox'] as const;
type ActiveTab = typeof ACTIVE_TABS[number];

const isActiveTab = (value: string | null): value is ActiveTab =>
  ACTIVE_TABS.some(tab => tab === value);

const createApplicationId = () => {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return 'app-' + Date.now() + '-' + Math.random().toString(36).slice(2, 9);
};

const createSubmissionId = () => {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (placeholder) => {
    const randomValue = Math.floor(Math.random() * 16);
    const value = placeholder === 'x' ? randomValue : (randomValue & 0x3) | 0x8;
    return value.toString(16);
  });
};

const isUuid = (value: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);

const getInitials = (name?: string, email?: string) => {
  const source = (name || email || 'User').trim();
  if (!source) return 'U';
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return source.slice(0, 2).toUpperCase();
};

const createLetterAvatar = (name?: string, email?: string) => {
  const initials = getInitials(name, email);
  const palette = ['0F766E', '2563EB', '7C3AED', 'F59E0B', 'DC2626', '0EA5E9'];
  const color = palette[Math.abs(initials.split('').reduce((sum, char) => sum + char.charCodeAt(0), 0)) % palette.length];
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">
      <rect width="128" height="128" rx="32" fill="#${color}"/>
      <text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" fill="white" font-size="48" font-weight="700" font-family="Arial, sans-serif">${initials}</text>
    </svg>
  `;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
};

const normalizeInviteHistory = (value: unknown): InviteHistoryEntry[] => {
  if (!Array.isArray(value)) return [];

  return value
    .filter((entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === 'object'))
    .map((entry) => ({
      sentAt: String(entry.sentAt || ''),
      type: (entry.type === 'resend' ? 'resend' : 'invite') as 'invite' | 'resend',
      note: String(entry.note || 'Invite sent')
    }))
    .filter((entry) => entry.sentAt);
};

const emptyTesterProfile: TesterProfile = {
  id: '',
  name: '',
  email: '',
  uTestId: '',
  uTestEmail: '',
  legalName: '',
  dateOfBirth: '',
  phone: '',
  ageRange: '',
  smartphone: '',
  hasValidId: false,
  willingVoiceRecording: false,
  uTestAccountScreenshotUrl: '',
  avatar: createLetterAvatar('', ''),
  country: '',
  city: '',
  stateOrProvince: '',
  postalCode: '',
  timezone: '',
  headline: '',
  bio: '',
  languages: [],
  tier: 'Unrated',
  rating: 0,
  totalReviews: 0,
  acceptanceRate: 0,
  availableBalance: 0,
  pendingEscrow: 0,
  lifetimeEarnings: 0,
  approvedBugsCount: 0,
  completedCyclesCount: 0,
  devices: [],
  deviceFleet: [],
  badges: [],
  academyBadges: [],
  skills: [],
  paymentSettings: {
    preferredMethod: 'PayPal',
    paypalEmail: '',
    payoneerId: '',
    wiseEmail: '',
    bankDetails: {
      bankName: '',
      accountHolder: '',
      ibanOrAccount: '',
      swiftBic: ''
    },
    autoWithdraw: false,
    autoWithdrawThreshold: 50,
    taxFormType: 'W-8BEN',
    taxStatus: 'Pending Review',
    taxIdMasked: '',
    taxCountry: ''
  },
  preferences: {
    availableForCycles: true,
    maxWeeklyHours: 20,
    weekendTesting: false,
    ndaAgreed: false,
    instantEmailAlerts: true,
    instantSmsAlerts: false,
    highBountyOnly: false,
    realMoneyTesting: true,
    apkSideloadingAllowed: false,
    interestedCategories: []
  }
};

const emptyClientProfile: ClientProfile = {
  id: '',
  name: '',
  company: '',
  companyLogo: '',
  contactPerson: '',
  email: '',
  phone: '',
  avatar: createLetterAvatar('', ''),
  industry: '',
  website: '',
  billingAddress: '',
  totalProjects: 0,
  activeCycles: 0,
  testersEngaged: 0,
  totalPaidOut: 0,
  escrowBalance: 0,
  defaultBountyMatrix: {
    critical: 0,
    high: 0,
    medium: 0,
    low: 0
  },
  ndaRequired: false
};

const isDemoWalletTransaction = (tx: Partial<WalletTransaction>) => {
  if (!tx) return false;
  return (
    tx.testerId === 'tester-ezra-01' ||
    tx.referenceId === 'REF-BTY-89421' ||
    tx.referenceId === 'REF-BTY-77312' ||
    tx.referenceId === 'PAY-OUT-66109' ||
    tx.description?.includes('Ezra') ||
    tx.description?.includes('FinFlow') ||
    tx.description?.includes('HealthPulse')
  );
};

const isDemoProject = (project: Partial<Project>) => {
  if (!project) return false;
  return (
    project.id === 'proj-fintech-01' ||
    project.id === 'proj-ai-voice-05' ||
    project.id === 'proj-ai-redteam-06' ||
    project.id === 'proj-field-pos-07' ||
    project.company === 'Trainluna' ||
    project.company === 'Connectfy' ||
    project.title?.includes('Demo') ||
    project.title?.includes('Sample') ||
    project.title?.includes('FinFlow') ||
    project.title?.includes('HealthPulse')
  );
};

const isDemoApplication = (application: Partial<ProjectApplication>) => {
  if (!application) return false;
  return (
    application.testerId === 'tester-ezra-01' ||
    application.testerName === 'Ezra Bosire' ||
    application.testerEmail === 'ezrahbosire1@gmail.com' ||
    application.projectId === 'proj-fintech-01' ||
    application.projectId === 'proj-ai-voice-05' ||
    application.projectId === 'proj-ai-redteam-06' ||
    application.projectId === 'proj-field-pos-07'
  );
};

const isDemoSubmission = (submission: Partial<BugReport | TaskSubmission>) => {
  if (!submission) return false;
  return (
    submission.testerId === 'tester-ezra-01' ||
    submission.testerName === 'Ezra Bosire' ||
    submission.projectId === 'proj-fintech-01' ||
    submission.projectId === 'proj-ai-voice-05' ||
    submission.projectId === 'proj-ai-redteam-06' ||
    submission.projectId === 'proj-field-pos-07' ||
    submission.title?.includes('3DS') ||
    submission.title?.includes('Currency conversion') ||
    submission.title?.includes('Voice Utterances') ||
    submission.title?.includes('Jailbreak Prompt') ||
    submission.title?.includes('Store Audit')
  );
};

const sanitizeSavedState = () => {
  const savedWallet = localStorage.getItem(STORAGE_PREFIX + 'walletTransactions');
  if (savedWallet) {
    try {
      const parsed = JSON.parse(savedWallet);
      if (Array.isArray(parsed)) {
        const clean = parsed.filter(tx => !isDemoWalletTransaction(tx));
        localStorage.setItem(STORAGE_PREFIX + 'walletTransactions', JSON.stringify(clean));
      }
    } catch {
      localStorage.removeItem(STORAGE_PREFIX + 'walletTransactions');
    }
  }

  const savedBugReports = localStorage.getItem(STORAGE_PREFIX + 'bugReports');
  if (savedBugReports) {
    try {
      const parsed = JSON.parse(savedBugReports);
      if (Array.isArray(parsed)) {
        const clean = parsed.filter(item => !isDemoSubmission(item));
        localStorage.setItem(STORAGE_PREFIX + 'bugReports', JSON.stringify(clean));
      }
    } catch {
      localStorage.removeItem(STORAGE_PREFIX + 'bugReports');
    }
  }

  const savedTaskSubmissions = localStorage.getItem(STORAGE_PREFIX + 'taskSubmissions');
  if (savedTaskSubmissions) {
    try {
      const parsed = JSON.parse(savedTaskSubmissions);
      if (Array.isArray(parsed)) {
        const clean = parsed.filter(item => !isDemoSubmission(item));
        localStorage.setItem(STORAGE_PREFIX + 'taskSubmissions', JSON.stringify(clean));
      }
    } catch {
      localStorage.removeItem(STORAGE_PREFIX + 'taskSubmissions');
    }
  }

  const savedNotifications = localStorage.getItem(STORAGE_PREFIX + 'notifications');
  if (savedNotifications) {
    try {
      const parsed = JSON.parse(savedNotifications);
      if (Array.isArray(parsed)) {
        const clean = parsed.filter(item => item.userId !== 'tester-ezra-01');
        localStorage.setItem(STORAGE_PREFIX + 'notifications', JSON.stringify(clean));
      }
    } catch {
      localStorage.removeItem(STORAGE_PREFIX + 'notifications');
    }
  }

  const savedProjects = localStorage.getItem(STORAGE_PREFIX + 'projects');
  if (savedProjects) {
    try {
      const parsed = JSON.parse(savedProjects);
      if (Array.isArray(parsed)) {
        const clean = parsed.filter(project => !isDemoProject(project));
        localStorage.setItem(STORAGE_PREFIX + 'projects', JSON.stringify(clean));
      }
    } catch {
      localStorage.removeItem(STORAGE_PREFIX + 'projects');
    }
  }

  const savedApplications = localStorage.getItem(STORAGE_PREFIX + 'applications');
  if (savedApplications) {
    try {
      const parsed = JSON.parse(savedApplications);
      if (Array.isArray(parsed)) {
        const clean = parsed.filter(app => !isDemoApplication(app));
        localStorage.setItem(STORAGE_PREFIX + 'applications', JSON.stringify(clean));
      }
    } catch {
      localStorage.removeItem(STORAGE_PREFIX + 'applications');
    }
  }
};

export const AppProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  sanitizeSavedState();
  const [role, setRoleState] = useState<UserRole>(() => {
    const saved = localStorage.getItem(STORAGE_PREFIX + 'role');
    return (saved === 'client' || saved === 'tester' || saved === 'admin') ? (saved as UserRole) : 'tester';
  });
  const [accountRole, setAccountRoleState] = useState<UserRole>(() => {
    const savedAccountRole = localStorage.getItem(STORAGE_PREFIX + 'accountRole');
    if (savedAccountRole === 'client' || savedAccountRole === 'tester' || savedAccountRole === 'admin') {
      return savedAccountRole;
    }
    return role;
  });
  const [adminAccessLevel, setAdminAccessLevelState] = useState<AdminAccessLevel>(() => {
    const saved = localStorage.getItem(STORAGE_PREFIX + 'adminAccessLevel');
    return saved === 'project_manager' || saved === 'reviewer' ? saved : 'super_admin';
  });

  const [activeTab, setActiveTab] = useState<ActiveTab>(() => {
    const saved = localStorage.getItem(STORAGE_PREFIX + 'activeTab');
    return isActiveTab(saved) ? saved : 'home';
  });
  const [activeWorkspaceProjectId, setActiveWorkspaceProjectId] = useState<string | null>(null);
  const [pendingInviteAcceptanceId, setPendingInviteAcceptanceId] = useState<string | null>(null);
  const [activeAdminProjectId, setActiveAdminProjectId] = useState<string | null>(null);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState<boolean>(false);

  const [projects, setProjects] = useState<Project[]>(() => {
    const saved = localStorage.getItem(STORAGE_PREFIX + 'projects');
    return saved ? JSON.parse(saved) : [];
  });

  const [applications, setApplications] = useState<ProjectApplication[]>(() => {
    const saved = localStorage.getItem(STORAGE_PREFIX + 'applications');
    return saved ? JSON.parse(saved) : [];
  });

  const [bugReports, setBugReports] = useState<BugReport[]>(() => {
    const saved = localStorage.getItem(STORAGE_PREFIX + 'bugReports');
    if (!saved) return [];
    try {
      const parsed = JSON.parse(saved);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(item => !isDemoSubmission(item));
    } catch {
      return [];
    }
  });

  const [taskSubmissions, setTaskSubmissions] = useState<TaskSubmission[]>(() => {
    const saved = localStorage.getItem(STORAGE_PREFIX + 'taskSubmissions');
    if (!saved) return [];
    try {
      const parsed = JSON.parse(saved);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(item => !isDemoSubmission(item));
    } catch {
      return [];
    }
  });

  const [currentUserId, setCurrentUserId] = useState<string>('');
  const [isOrganizationEmployee, setIsOrganizationEmployee] = useState(false);

  useEffect(() => {
    const unlockAudio = () => unlockMessageNotificationAudio();
    window.addEventListener('pointerdown', unlockAudio);
    window.addEventListener('keydown', unlockAudio);
    return () => {
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
    };
  }, []);

  const getActiveUserContext = async () => {
    if (!isSupabaseConfigured || !supabase) return { userId: testerProfile.id || '', email: testerProfile.email || '' };

    const { data: { user }, error } = await supabase.auth.getUser();
    if (error || !user) {
      return { userId: testerProfile.id || '', email: testerProfile.email || '' };
    }

    return {
      userId: user.id,
      email: user.email || testerProfile.email || ''
    };
  };

  const resolveTesterEmail = async (testerId: string, fallbackEmail = ''): Promise<string> => {
    const normalizedFallback = fallbackEmail;
    if (!testerId) return normalizedFallback;

    if (normalizedFallback && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedFallback)) {
      return normalizedFallback;
    }

    if (!isSupabaseConfigured || !supabase) return normalizedFallback;

    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('email')
        .eq('id', testerId)
        .maybeSingle();

      if (!error && data?.email) {
        return data.email;
      }
    } catch (error) {
      console.error('Unable to resolve tester email from profile:', error);
    }

    return normalizedFallback;
  };

  const [notifications, setNotifications] = useState<NotificationItem[]>(() => {
    const saved = localStorage.getItem(STORAGE_PREFIX + 'notifications');
    if (!saved) return [];
    try {
      const parsed = JSON.parse(saved);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(item => item.userId !== 'tester-ezra-01');
    } catch {
      return [];
    }
  });

  const [walletTransactions, setWalletTransactions] = useState<WalletTransaction[]>(() => {
    const saved = localStorage.getItem(STORAGE_PREFIX + 'walletTransactions');
    if (!saved) return [];
    try {
      const parsed = JSON.parse(saved);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(tx => !isDemoWalletTransaction(tx));
    } catch {
      return [];
    }
  });

  const [testerProfile, setTesterProfile] = useState<TesterProfile>(() => {
    const saved = localStorage.getItem(STORAGE_PREFIX + 'testerProfile');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        return {
          ...emptyTesterProfile,
          ...parsed,
          deviceFleet: parsed.deviceFleet && parsed.deviceFleet.length > 0 ? parsed.deviceFleet : emptyTesterProfile.deviceFleet,
          skills: parsed.skills && parsed.skills.length > 0 ? parsed.skills : emptyTesterProfile.skills,
          academyBadges: parsed.academyBadges && parsed.academyBadges.length > 0 ? parsed.academyBadges : emptyTesterProfile.academyBadges,
          paymentSettings: {
            ...emptyTesterProfile.paymentSettings,
            ...(parsed.paymentSettings || {})
          },
          preferences: {
            ...emptyTesterProfile.preferences,
            ...(parsed.preferences || {})
          },
          languages: parsed.languages && parsed.languages.length > 0 ? parsed.languages : emptyTesterProfile.languages
        };
      } catch {
        return emptyTesterProfile;
      }
    }
    return emptyTesterProfile;
  });

  const [clientProfile, setClientProfile] = useState<ClientProfile>(() => {
    const saved = localStorage.getItem(STORAGE_PREFIX + 'clientProfile');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        return {
          ...emptyClientProfile,
          ...parsed,
          defaultBountyMatrix: {
            ...emptyClientProfile.defaultBountyMatrix,
            ...(parsed.defaultBountyMatrix || {})
          }
        };
      } catch {
        return emptyClientProfile;
      }
    }
    return emptyClientProfile;
  });

  const persistProfileToSupabase = async (profileData: Record<string, any>, throwOnError = false) => {
    if (!isSupabaseConfigured || !supabase) {
      if (throwOnError) throw new Error('Your profile database is not configured.');
      return;
    }

    try {
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError) throw userError;
      if (!user) {
        if (throwOnError) throw new Error('Sign in to save your profile.');
        return;
      }

      const testerSnapshot = profileData.testerProfile || testerProfile;
      const clientSnapshot = profileData.clientProfile || clientProfile;

      const fullProfileData = {
        testerProfile: {
          ...emptyTesterProfile,
          ...testerSnapshot,
          paymentSettings: {
            ...emptyTesterProfile.paymentSettings,
            ...(testerSnapshot.paymentSettings || {})
          },
          preferences: {
            ...emptyTesterProfile.preferences,
            ...(testerSnapshot.preferences || {})
          },
          deviceFleet: testerSnapshot.deviceFleet || emptyTesterProfile.deviceFleet,
          devices: testerSnapshot.devices || emptyTesterProfile.devices,
          skills: testerSnapshot.skills || emptyTesterProfile.skills,
          languages: testerSnapshot.languages || emptyTesterProfile.languages,
          academyBadges: testerSnapshot.academyBadges || emptyTesterProfile.academyBadges
        },
        clientProfile: {
          ...emptyClientProfile,
          ...clientSnapshot,
          defaultBountyMatrix: {
            ...emptyClientProfile.defaultBountyMatrix,
            ...(clientSnapshot.defaultBountyMatrix || {})
          }
        }
      };

      const { data: savedProfile, error: profileSaveError } = await supabase
        .from('profiles')
        .update({
          email: profileData.email || testerSnapshot.email || clientSnapshot.email || user.email || '',
          name: profileData.name || testerSnapshot.name || clientSnapshot.name || '',
          company: profileData.company || clientSnapshot.company || '',
          avatar_url: profileData.avatar || testerSnapshot.avatar || clientSnapshot.avatar || null,
          country: profileData.country || testerSnapshot.country || '',
          city: profileData.city || testerSnapshot.city || '',
          profile_data: fullProfileData
        })
        .eq('id', user.id)
        .select('id')
        .maybeSingle();

      if (profileSaveError) throw profileSaveError;
      if (!savedProfile) {
        throw new Error('Your Supabase profile is missing. Please sign out and sign in again so the profile can be created.');
      }
    } catch (error) {
      console.error('Unable to save profile to Supabase:', error);
      if (throwOnError) throw error;
    }
  };

  // Sync to localStorage
  useEffect(() => {
    localStorage.setItem(STORAGE_PREFIX + 'role', role);
  }, [role]);

  useEffect(() => {
    localStorage.setItem(STORAGE_PREFIX + 'activeTab', activeTab);
  }, [activeTab]);

  useEffect(() => {
    localStorage.setItem(STORAGE_PREFIX + 'projects', JSON.stringify(projects));
  }, [projects]);

  useEffect(() => {
    localStorage.setItem(STORAGE_PREFIX + 'applications', JSON.stringify(applications));
  }, [applications]);

  useEffect(() => {
    localStorage.setItem(STORAGE_PREFIX + 'bugReports', JSON.stringify(bugReports));
  }, [bugReports]);

  useEffect(() => {
    localStorage.setItem(STORAGE_PREFIX + 'taskSubmissions', JSON.stringify(taskSubmissions));
  }, [taskSubmissions]);

  useEffect(() => {
    localStorage.setItem(STORAGE_PREFIX + 'notifications', JSON.stringify(notifications));
  }, [notifications]);

  useEffect(() => {
    localStorage.setItem(STORAGE_PREFIX + 'walletTransactions', JSON.stringify(walletTransactions));
  }, [walletTransactions]);

  useEffect(() => {
    localStorage.setItem(STORAGE_PREFIX + 'testerProfile', JSON.stringify(testerProfile));
  }, [testerProfile]);

  useEffect(() => {
    localStorage.setItem(STORAGE_PREFIX + 'clientProfile', JSON.stringify(clientProfile));
  }, [clientProfile]);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;

    const client = supabase;
    let mounted = true;

    const loadNotifications = async (userId: string) => {
      if (!userId) {
        setNotifications([]);
        return;
      }

      try {
        const { data, error } = await client
          .from('notifications')
          .select('*')
          .eq('user_id', userId)
          .order('created_at', { ascending: false });

        if (error) throw error;

        const mapped = (data || []).map((item: any) => ({
          id: item.id,
          userId: item.user_id,
          targetRole: item.target_role || 'tester',
          title: item.title,
          message: item.message,
          type: item.type,
          read: Boolean(item.read),
          createdAt: item.created_at ? new Date(item.created_at).toISOString().replace('T', ' ').substring(0, 16) : '',
          relatedProjectId: item.project_id || undefined,
          relatedSubmissionId: item.submission_id || undefined,
          relatedEntityType: item.marketplace_entity_type || undefined,
          relatedEntityId: item.marketplace_entity_id || undefined,
          actionUrl: item.action_url || undefined,
          amount: item.amount ?? undefined
        } as NotificationItem));

        setNotifications(mapped);
      } catch (error) {
        console.error('Unable to load notifications from Supabase:', error);
      }
    };

    const syncAuthProfile = async (userId: string) => {
      setCurrentUserId(userId);
      setIsOrganizationEmployee(false);
      try {
        const { data: employeeRecord, error: employeeError } = await client
          .from('hr_employees')
          .select('id')
          .eq('profile_id', userId)
          .maybeSingle();
        if (employeeError) {
          console.error('Unable to load employee HR access:', employeeError);
        } else if (mounted) {
          setIsOrganizationEmployee(Boolean(employeeRecord));
        }

        const savedTester = localStorage.getItem(STORAGE_PREFIX + 'testerProfile');
        const savedClient = localStorage.getItem(STORAGE_PREFIX + 'clientProfile');
        const persistedTesterProfile = savedTester ? JSON.parse(savedTester) : null;
        const persistedClientProfile = savedClient ? JSON.parse(savedClient) : null;

        const { data: profile, error } = await client
          .from('profiles')
          .select('id, name, email, role, admin_access_level, company, avatar_url, country, city, profile_data')
          .eq('id', userId)
          .maybeSingle();

        if (error) throw error;
        if (!profile || !mounted) return;
        if (profile.role !== 'admin' && profile.role !== 'client' && profile.role !== 'tester') {
          throw new Error(`The authenticated profile has an unsupported role: ${profile.role}`);
        }
        const workspaceRole = getWorkspaceRoleForAuthenticatedAccount(
          profile.role,
          localStorage.getItem(STORAGE_PREFIX + 'accountRole'),
          localStorage.getItem(STORAGE_PREFIX + 'role')
        );
        setAccountRoleState(profile.role);
        setRoleState(workspaceRole);
        localStorage.setItem(STORAGE_PREFIX + 'accountRole', profile.role);
        localStorage.setItem(STORAGE_PREFIX + 'role', workspaceRole);

        const accessLevel = profile.admin_access_level;
        setAdminAccessLevelState(
          accessLevel === 'project_manager' || accessLevel === 'reviewer'
            ? accessLevel
            : 'super_admin'
        );
        localStorage.setItem(
          STORAGE_PREFIX + 'adminAccessLevel',
          accessLevel === 'project_manager' || accessLevel === 'reviewer'
            ? accessLevel
            : 'super_admin'
        );

        const displayName = profile.name || profile.email?.split('@')[0] || 'User';
        const displayEmail = profile.email || '';
        const displayAvatar = profile.avatar_url || createLetterAvatar(displayName, displayEmail);
        const savedProfileData = (profile.profile_data && typeof profile.profile_data === 'object' && Object.keys(profile.profile_data as Record<string, any>).length > 0)
          ? profile.profile_data as Record<string, any>
          : {};
        const savedTesterProfile = savedProfileData.testerProfile || persistedTesterProfile || {};
        const savedClientProfile = savedProfileData.clientProfile || persistedClientProfile || {};

        setTesterProfile({
          ...emptyTesterProfile,
          ...(persistedTesterProfile || {}),
          ...savedTesterProfile,
          id: userId,
          name: savedTesterProfile.name || displayName,
          email: savedTesterProfile.email || displayEmail,
          avatar: savedTesterProfile.avatar || displayAvatar,
          country: savedTesterProfile.country || profile.country || '',
          city: savedTesterProfile.city || profile.city || '',
          tier: savedTesterProfile.tier || 'Unrated',
          rating: Number(savedTesterProfile.rating || 0),
          totalReviews: Number(savedTesterProfile.totalReviews || 0),
          acceptanceRate: Number(savedTesterProfile.acceptanceRate || 0),
          availableBalance: Number(savedTesterProfile.availableBalance || 0),
          pendingEscrow: Number(savedTesterProfile.pendingEscrow || 0),
          lifetimeEarnings: Number(savedTesterProfile.lifetimeEarnings || 0),
          approvedBugsCount: Number(savedTesterProfile.approvedBugsCount || 0),
          completedCyclesCount: Number(savedTesterProfile.completedCyclesCount || 0),
          badges: [],
          skills: Array.isArray(savedTesterProfile.skills) && savedTesterProfile.skills.length > 0 ? savedTesterProfile.skills : emptyTesterProfile.skills,
          deviceFleet: Array.isArray(savedTesterProfile.deviceFleet) && savedTesterProfile.deviceFleet.length > 0 ? savedTesterProfile.deviceFleet : emptyTesterProfile.deviceFleet,
          devices: Array.isArray(savedTesterProfile.devices) && savedTesterProfile.devices.length > 0 ? savedTesterProfile.devices : emptyTesterProfile.devices,
          paymentSettings: {
            ...emptyTesterProfile.paymentSettings,
            ...(savedTesterProfile.paymentSettings || {})
          },
          preferences: {
            ...emptyTesterProfile.preferences,
            ...(savedTesterProfile.preferences || {})
          },
          languages: Array.isArray(savedTesterProfile.languages) && savedTesterProfile.languages.length > 0 ? savedTesterProfile.languages : emptyTesterProfile.languages
        });

        setClientProfile({
          ...emptyClientProfile,
          ...(persistedClientProfile || {}),
          ...savedClientProfile,
          id: userId,
          name: savedClientProfile.name || (profile.role === 'client' || profile.role === 'admin' ? displayName : ''),
          company: savedClientProfile.company || profile.company || '',
          email: savedClientProfile.email || displayEmail,
          avatar: savedClientProfile.avatar || displayAvatar,
          totalProjects: 0,
          activeCycles: 0,
          testersEngaged: 0,
          totalPaidOut: 0,
          escrowBalance: 0,
          defaultBountyMatrix: {
            ...emptyClientProfile.defaultBountyMatrix,
            ...(savedClientProfile.defaultBountyMatrix || {})
          }
        });
      } catch (error) {
        console.error('Unable to sync user profile from Supabase:', error);
      }
    };

    const loadProjects = async () => {
      try {
        const fetchedProjects = await fetchProjectsFromSupabase();
        const serverProjects = fetchedProjects.map(project =>
          project.status === 'active' && project.slotsTotal <= project.slotsFilled
            ? { ...project, status: 'closed' as const }
            : project
        );
        if (mounted) setProjects(serverProjects);
        const fullProjects = serverProjects.filter((project, index) => project.status === 'closed' && fetchedProjects[index].status === 'active');
        await Promise.all(fullProjects.map(project =>
          updateProjectInSupabase(project.id, project).catch(error => {
            console.error('Unable to persist automatic closure for a full project:', { projectId: project.id, error });
          })
        ));
      } catch (error) {
        console.error('Unable to load projects from Supabase:', error);
      }
    };

    const loadApplications = async () => {
      try {
        const serverApplications = await fetchApplicationsFromSupabase();
        if (!mounted) return;

        const mapped = serverApplications.map((app: any) => {
          const storedUtestDetails = Array.isArray(app.application_utest_details)
            ? app.application_utest_details[0]
            : app.application_utest_details;

          return {
            id: app.id,
          projectId: app.project_id,
          testerId: app.tester_id,
          testerName: app.profiles?.name || app.tester_name || 'Tester',
          testerEmail: app.profiles?.email || app.tester_email || '',
          uTestId: storedUtestDetails?.utest_id || app.profiles?.profile_data?.testerProfile?.uTestId || '',
          uTestEmail: storedUtestDetails?.utest_email || app.profiles?.profile_data?.testerProfile?.uTestEmail || '',
          uTestAccountScreenshotUrl: storedUtestDetails?.utest_account_screenshot_url || '',
          testerRating: Number(app.profiles?.profile_data?.testerProfile?.rating || app.tester_rating || 0),
          testerTier: app.profiles?.profile_data?.testerProfile?.tier || app.tester_tier || 'Unrated',
          appliedDate: app.applied_at ? new Date(app.applied_at).toISOString().replace('T', ' ').substring(0, 16) : '',
          selectedDevices: Array.isArray(app.selected_devices) ? app.selected_devices : [],
          experienceNote: app.experience_note || '',
          portfolioUrl: app.portfolio_url || undefined,
          status: app.status || 'pending',
          inviteStatus: app.invite_status || undefined,
          acceptedInviteAt: app.accepted_invite_at ? new Date(app.accepted_invite_at).toISOString().replace('T', ' ').substring(0, 16) : undefined,
          lastInviteSentAt: app.last_invite_sent_at ? new Date(app.last_invite_sent_at).toISOString().replace('T', ' ').substring(0, 16) : undefined,
          inviteHistory: normalizeInviteHistory(app.invite_history),
          projectTitle: app.project?.title || undefined,
            projectCompany: app.project?.company || undefined
          };
        });

        setApplications(mapped);
      } catch (error) {
        console.error('Unable to load applications from Supabase:', error);
      }
    };

    const loadSubmissions = async (userId: string, email?: string) => {
      try {
        let serverRows = await fetchSubmissionsFromSupabase();
        const knownSubmissionIds = new Set(serverRows.map((row: any) => String(row.id)));
        const matchesLocalTester = Boolean(email && testerProfile.email && email.toLowerCase() === testerProfile.email.toLowerCase());
        const localTesterIds = new Set([userId, ...(matchesLocalTester && testerProfile.id ? [testerProfile.id] : [])]);
        const localBugReports = bugReports.filter((report) => localTesterIds.has(report.testerId));
        const localTaskSubmissions = taskSubmissions.filter((submission) => localTesterIds.has(submission.testerId));

        for (const report of localBugReports) {
          if (!isUuid(report.projectId) || (isUuid(report.id) && knownSubmissionIds.has(report.id))) continue;
          const submissionId = isUuid(report.id) ? report.id : createSubmissionId();
          try {
            await createSubmissionInSupabase({
              id: submissionId,
              projectId: report.projectId,
              testerId: userId,
              kind: 'bug',
              title: report.title,
              details: report.actualResult,
              status: report.status,
              bountyEarned: report.bountyEarned,
              submittedAt: report.submittedAt,
              payload: { ...report, testerId: userId, attachments: undefined },
              attachments: report.attachments || []
            });
            knownSubmissionIds.add(submissionId);
          } catch (migrationError) {
            console.error('Unable to sync a saved local defect submission:', migrationError);
          }
        }

        for (const submission of localTaskSubmissions) {
          if (!isUuid(submission.projectId) || (isUuid(submission.id) && knownSubmissionIds.has(submission.id))) continue;
          const submissionId = isUuid(submission.id) ? submission.id : createSubmissionId();
          try {
            await createSubmissionInSupabase({
              id: submissionId,
              projectId: submission.projectId,
              testerId: userId,
              kind: 'task',
              title: submission.title,
              details: submission.details,
              status: submission.status,
              bountyEarned: submission.bountyEarned,
              submittedAt: submission.submittedAt,
              payload: { ...submission, testerId: userId, attachments: undefined },
              attachments: submission.attachments || []
            });
            knownSubmissionIds.add(submissionId);
          } catch (migrationError) {
            console.error('Unable to sync a saved local task submission:', migrationError);
          }
        }

        serverRows = await fetchSubmissionsFromSupabase();
        if (!mounted) return;

        const mapAttachments = (rows: any[] = []) => rows.map((attachment) => ({
          id: attachment.id,
          name: attachment.name || 'Attachment',
          size: Number(attachment.bytes || 0),
          type: attachment.mime_type || 'application/octet-stream',
          url: attachment.secure_url || '',
          publicId: attachment.public_id || undefined,
          resourceType: attachment.resource_type || undefined,
          uploadedAt: attachment.created_at ? new Date(attachment.created_at).toISOString().replace('T', ' ').substring(0, 16) : ''
        }));
        const mappedBugReports: BugReport[] = [];
        const mappedTaskSubmissions: TaskSubmission[] = [];

        serverRows.forEach((row: any) => {
          const payload = row.payload && typeof row.payload === 'object' ? row.payload : {};
          const common = {
            id: row.id,
            resubmissionOfId: row.resubmission_of || undefined,
            projectId: row.project_id,
            testerId: row.tester_id,
            testerName: payload.testerName || 'Tester',
            title: row.title,
            status: row.status || 'under_review',
            bountyEarned: Number(row.bounty_earned || 0),
            submittedAt: row.submitted_at ? new Date(row.submitted_at).toISOString().replace('T', ' ').substring(0, 16) : '',
            reviewedAt: row.reviewed_at ? new Date(row.reviewed_at).toISOString().replace('T', ' ').substring(0, 16) : undefined,
            clientFeedback: row.client_feedback || undefined,
            clientRating: row.client_rating || undefined,
            attachments: mapAttachments(row.attachments)
          };

          if (row.kind === 'bug') {
            mappedBugReports.push({
              ...payload,
              ...common,
              testCycleId: payload.testCycleId || row.project_id,
              featureArea: payload.featureArea || '',
              severity: payload.severity || 'Medium',
              bugType: payload.bugType || 'Functional',
              frequency: payload.frequency || 'Every time (100%)',
              device: payload.device || '',
              osVersion: payload.osVersion || '',
              browserOrBuild: payload.browserOrBuild || '',
              stepsToReproduce: Array.isArray(payload.stepsToReproduce) ? payload.stepsToReproduce : [],
              expectedResult: payload.expectedResult || '',
              actualResult: payload.actualResult || row.details || ''
            } as BugReport);
          } else if (row.kind === 'task') {
            const project = projects.find((item) => item.id === row.project_id);
            mappedTaskSubmissions.push({
              ...payload,
              ...common,
              testerAvatar: payload.testerAvatar || undefined,
              taskType: payload.taskType || project?.projectTrack || 'data_collection',
              details: row.details || '',
              metadata: payload.metadata || {}
            } as TaskSubmission);
          }
        });

        setBugReports(mappedBugReports);
        setTaskSubmissions(mappedTaskSubmissions);

        if (role === 'tester') {
          const testerRows = serverRows.filter((row: any) => row.tester_id === userId);
          const approvedRows = testerRows.filter((row: any) => row.status === 'approved');
          const pendingRows = testerRows.filter((row: any) => row.status === 'submitted' || row.status === 'under_review');
          const ranking = calculateTesterRanking(testerRows);
          const payoutRows = await fetchPayoutRequestsFromSupabase(userId);
          let payrollRows: any[] = [];
          if (supabase) {
            const { data, error: payrollError } = await supabase
              .from('project_payroll_schedule')
              .select('project_id,source_key,amount,status,scheduled_date,updated_at')
              .eq('profile_id', userId);
            if (payrollError) throw payrollError;
            payrollRows = data || [];
          }
          let referralRewardRows: any[] = [];
          if (supabase) {
            const { data, error: referralRewardsError } = await supabase
              .from('wallet_transactions')
              .select('id,tester_id,amount,description,project_id,status,created_at,reference_id')
              .eq('tester_id', userId)
              .eq('type', 'credit_referral')
              .eq('status', 'completed');
            if (referralRewardsError) throw referralRewardsError;
            referralRewardRows = data || [];
          }
          const earnedPayrollRows = payrollRows.filter((row) => row.status === 'scheduled' || row.status === 'paid');
          const availablePayrollRows = payrollRows.filter((row) => row.status === 'scheduled');
          const deductedPayoutRows = payoutRows.filter((row: any) => row.status !== 'failed');
          const referralEarnings = referralRewardRows.reduce((total, row) => total + Number(row.amount || 0), 0);
          const lifetimeEarnings = approvedRows.reduce((total: number, row: any) => total + Number(row.bounty_earned || 0), 0)
            + earnedPayrollRows.reduce((total, row) => total + Number(row.amount || 0), 0)
            + referralEarnings;
          const availableEarnings = approvedRows.reduce((total: number, row: any) => total + Number(row.bounty_earned || 0), 0)
            + availablePayrollRows.reduce((total, row) => total + Number(row.amount || 0), 0)
            + referralEarnings;
          const totalWithdrawn = deductedPayoutRows.reduce((total: number, row: any) => total + Number(row.amount || 0), 0);
          const pendingEscrow = pendingRows.reduce((total: number, row: any) => total + Number(row.bounty_earned || 0), 0);

          setTesterProfile((previous) => ({
            ...previous,
            availableBalance: Math.max(0, Number((availableEarnings - totalWithdrawn).toFixed(2))),
            lifetimeEarnings: Number(lifetimeEarnings.toFixed(2)),
            pendingEscrow: Number(pendingEscrow.toFixed(2)),
            approvedBugsCount: approvedRows.filter((row: any) => row.kind === 'bug').length,
            ...ranking
          }));

          const creditTransactions: WalletTransaction[] = approvedRows.map((row: any) => ({
            id: `submission-${row.id}`,
            testerId: row.tester_id,
            type: 'credit_bounty',
            amount: Number(row.bounty_earned || 0),
            description: `Slot payout: ${row.title}`,
            relatedProjectId: row.project_id,
            status: 'completed',
            date: row.reviewed_at || row.submitted_at,
            referenceId: `SUB-${String(row.id).slice(-8).toUpperCase()}`
          }));
          const projectPayrollTransactions: WalletTransaction[] = earnedPayrollRows.map((row) => {
            const projectTitle = projects.find((project) => project.id === row.project_id)?.title || 'Project';
            return {
              id: `project-payroll-${row.project_id}-${row.source_key}`,
              testerId: userId,
              type: 'credit_bounty',
              amount: Number(row.amount || 0),
              description: `Project completion approval: ${projectTitle}`,
              relatedProjectId: row.project_id,
              status: 'completed',
              date: row.updated_at || row.scheduled_date,
              referenceId: `APPL-${String(row.project_id).slice(-8).toUpperCase()}-${row.source_key}`
            };
          });
          const referralTransactions: WalletTransaction[] = referralRewardRows.map((row) => ({
            id: row.id,
            testerId: row.tester_id,
            type: 'credit_referral',
            amount: Number(row.amount || 0),
            description: row.description || 'Ambassador referral reward',
            relatedProjectId: row.project_id || undefined,
            status: 'completed',
            date: row.created_at,
            referenceId: row.reference_id
          }));
          const withdrawalTransactions: WalletTransaction[] = payoutRows.map((row: any) => ({
            id: row.id,
            testerId: row.tester_id,
            type: 'payout_withdrawal',
            amount: Number(row.amount || 0),
            description: `Withdrawal to ${row.method}`,
            status: row.status === 'completed' || row.status === 'processing' || row.status === 'failed' ? row.status : 'pending',
            date: row.requested_at,
            method: row.method,
            referenceId: row.transaction_ref
          }));
          setWalletTransactions([...creditTransactions, ...projectPayrollTransactions, ...referralTransactions, ...withdrawalTransactions].sort((left, right) => right.date.localeCompare(left.date)));
        }
      } catch (error) {
        console.error('Unable to load submissions from Supabase:', error);
      }
    };

    const loadAuthenticatedData = async (userId: string, email?: string) => {
      setCurrentUserId(userId);
      await syncAuthProfile(userId);
      void loadNotifications(userId);
      void loadProjects();
      void loadApplications();
      void loadSubmissions(userId, email);
    };

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) {
        setTimeout(() => {
          if (mounted) void loadAuthenticatedData(session.user.id, session.user.email);
        }, 0);
      } else if (_event === 'SIGNED_OUT') {
        setCurrentUserId('');
        setIsOrganizationEmployee(false);
        setNotifications([]);
        setProjects([]);
        setApplications([]);
      }
    });

    supabase.auth.getSession().then(({ data }) => {
      if (mounted && data.session) void loadAuthenticatedData(data.session.user.id, data.session.user.email);
    });

    const realtimeChannel = supabase.channel('live-notifications');
    realtimeChannel.on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'notifications'
      },
      (payload: any) => {
        if (!currentUserId) return;

        const row = payload.new || payload.old;
        if (!row || row.user_id !== currentUserId) return;

        if (payload.eventType === 'INSERT') {
          if (row.type === 'marketplace_message') playMessageNotificationSound();
          const notification: NotificationItem = {
            id: row.id,
            userId: row.user_id,
            targetRole: row.target_role || 'tester',
            title: row.title,
            message: row.message,
            type: row.type,
            read: Boolean(row.read),
            createdAt: row.created_at ? new Date(row.created_at).toISOString().replace('T', ' ').substring(0, 16) : '',
            relatedProjectId: row.project_id || undefined,
            relatedSubmissionId: row.submission_id || undefined,
            relatedEntityType: row.marketplace_entity_type || undefined,
            relatedEntityId: row.marketplace_entity_id || undefined,
            actionUrl: row.action_url || undefined,
            amount: row.amount ?? undefined
          };
          setNotifications(prev => [notification, ...prev.filter(n => n.id !== row.id)]);
          try {
            showBrowserNotification(currentUserId, notification);
          } catch (error) {
            console.error('Unable to show browser notification:', error);
          }
        }

        if (payload.eventType === 'UPDATE') {
          setNotifications(prev => prev.map(n => n.id === row.id ? { ...n, read: Boolean(row.read) } : n));
        }

        if (payload.eventType === 'DELETE') {
          setNotifications(prev => prev.filter(n => n.id !== row.id));
        }
      }
    );

    realtimeChannel.subscribe();

    return () => {
      mounted = false;
      realtimeChannel.unsubscribe();
      listener.subscription.unsubscribe();
    };
  }, [currentUserId]);

  const setRole = (newRole: UserRole) => {
    const preserveTesterWorkspace = newRole === 'admin' && accountRole === 'admin' && role === 'tester';
    const workspaceRole = preserveTesterWorkspace ? 'tester' : newRole;
    setAccountRoleState(newRole);
    localStorage.setItem(STORAGE_PREFIX + 'accountRole', newRole);
    setRoleState(workspaceRole);
    localStorage.setItem(STORAGE_PREFIX + 'role', workspaceRole);
    if (newRole !== 'admin') setAdminAccessLevel('super_admin');
  };

  const toggleAdminTesterMode = () => {
    if (accountRole !== 'admin') return;
    const workspaceRole = role === 'admin' ? 'tester' : 'admin';
    setRoleState(workspaceRole);
    localStorage.setItem(STORAGE_PREFIX + 'role', workspaceRole);
    setActiveWorkspaceProjectId(null);
    setActiveTab(workspaceRole === 'tester' ? 'projects' : getDefaultAdminTab(adminAccessLevel));
  };

  const setAdminAccessLevel = (level: AdminAccessLevel) => {
    setAdminAccessLevelState(level);
    localStorage.setItem(STORAGE_PREFIX + 'adminAccessLevel', level);
  };

  const addNotification = (item: Omit<NotificationItem, 'id' | 'createdAt' | 'read'>) => {
    const recipientId = item.userId || currentUserId || testerProfile.id || clientProfile.id;
    const normalizedTargetRole = item.targetRole || role;
    const newNotif: NotificationItem = {
      ...item,
      userId: recipientId,
      targetRole: normalizedTargetRole,
      id: 'notif-' + Date.now() + '-' + Math.random().toString(36).substring(2, 5),
      read: false,
      createdAt: new Date().toISOString().replace('T', ' ').substring(0, 16)
    };

    setNotifications(prev => [newNotif, ...prev.filter(n => n.id !== newNotif.id)]);

    if (isSupabaseConfigured && supabase && recipientId) {
      void supabase.from('notifications').insert({
        user_id: recipientId,
        target_role: normalizedTargetRole,
        title: newNotif.title,
        message: newNotif.message,
        type: newNotif.type,
        read: false,
        project_id: newNotif.relatedProjectId || null,
        submission_id: newNotif.relatedSubmissionId || null,
        amount: newNotif.amount ?? null,
        created_at: new Date().toISOString()
      });
    }
  };

  const sendSubmissionApprovalEmail = async (
    submissionId: string,
    projectId: string,
    testerId: string,
    testerName: string,
    submissionTitle: string,
    amount: number,
    project?: Project
  ): Promise<{ emailSent: boolean; emailError?: string }> => {
    if (!isSupabaseConfigured || !isUuid(submissionId) || !isUuid(projectId) || !isUuid(testerId)) {
      return { emailSent: false, emailError: 'Approval email requires a saved Trainluna submission and tester account.' };
    }

    try {
      const testerEmail = await resolveTesterEmail(testerId);
      if (!testerEmail) throw new Error('The tester does not have an email address on their account.');

      await sendProjectEmail({
        type: 'submission_approved',
        toEmail: testerEmail,
        toName: testerName,
        projectId,
        submissionId,
        testerId,
        submissionTitle,
        approvedAmount: amount,
        projectTitle: project?.title || 'Trainluna project',
        projectCompany: project?.company || 'Trainluna',
        projectDescription: '',
        actionUrl: typeof window !== 'undefined' ? window.location.origin : 'https://trainluna.com'
      });
      return { emailSent: true };
    } catch (error) {
      console.error('Submission was approved, but its confirmation email could not be sent:', error);
      return {
        emailSent: false,
        emailError: error instanceof Error ? error.message : 'The approval email could not be sent.'
      };
    }
  };

  const triggerProjectEmail = async (type: ProjectEmailType, projectId: string, testerId: string, testerName: string, testerEmail: string, applicationId?: string, emailDetails?: Pick<ProjectEmailPayload, 'applicantCountry' | 'applicantDevice' | 'uTestId' | 'uTestEmail' | 'applicationReference' | 'submittedAt'>) => {
    const resolvedTesterEmail = await resolveTesterEmail(testerId, testerEmail);

    if (!resolvedTesterEmail) {
      console.warn('Project email blocked: missing tester email in profile.', { projectId, testerId, testerName });
      return;
    }

    let project = projects.find(p => p.id === projectId);

    if (!project && isSupabaseConfigured && supabase) {
      try {
        const { data, error } = await supabase
          .from('projects')
          .select('*, project_resources(label,url,sort_order)')
          .eq('id', projectId)
          .maybeSingle();

        if (!error && data) {
          project = {
            id: data.id,
            title: data.title || 'Project Opportunity',
            company: data.company || 'Trainluna',
            category: data.category || 'Functional',
            projectTrack: data.project_track || undefined,
            paymentModel: data.payment_model || undefined,
            status: data.status || 'active',
            deadline: data.deadline || '',
            slotsTotal: Number(data.slots_total || 0),
            slotsFilled: Number(data.slots_filled || 0),
            totalBudget: Number(data.total_budget || 0),
            budgetDisbursed: Number(data.budget_disbursed || 0),
            clientId: data.client_id || '',
            createdAt: data.created_at || new Date().toISOString(),
            taskUnitName: data.project_data?.taskUnitName,
            taskRate: data.project_data?.taskRate,
            deliverablesGuide: data.project_data?.deliverablesGuide,
            companyLogo: data.project_data?.companyLogo,
            resources: Array.isArray(data.project_data?.resources) ? data.project_data.resources : [],
            fullOverview: data.full_overview || data.project_data?.fullOverview || '',
            shortDescription: data.short_description || data.project_data?.shortDescription || '',
            requiredDevices: Array.isArray(data.project_data?.requiredDevices) ? data.project_data.requiredDevices : [],
            supportedCountries: Array.isArray(data.project_data?.supportedCountries) ? data.project_data.supportedCountries : [],
            inScope: Array.isArray(data.project_data?.inScope) ? data.project_data.inScope : [],
            outOfScope: Array.isArray(data.project_data?.outOfScope) ? data.project_data.outOfScope : [],
            bountyStructure: data.project_data?.bountyStructure || { critical: 0, high: 0, medium: 0, low: 0, testCaseBounty: 0 }
          } as Project;
          project.resources = Array.isArray(data.project_resources)
            ? data.project_resources.sort((a: any, b: any) => Number(a.sort_order || 0) - Number(b.sort_order || 0)).map((resource: any) => ({ label: resource.label, url: resource.url }))
            : project.resources;
        }
      } catch (fetchError) {
        console.error('Project email trigger failed while fetching project details:', fetchError);
      }
    }

    const resolvedProjectTitle = project?.title || 'Project Opportunity';
    const resolvedProjectCompany = project?.company || 'Trainluna';
    const resolvedProjectDescription = project?.shortDescription || project?.fullOverview || 'A project opportunity is ready for review.';
    if (project && isSupabaseConfigured && supabase && (!project.resources || project.resources.length === 0)) {
      let savedResources: Array<{ label: string; url: string }> = [];
      try {
        const { data: resourceRows, error: resourceError } = await supabase
          .from('project_resources')
          .select('label,url,sort_order')
          .eq('project_id', project.id)
          .order('sort_order', { ascending: true });

        savedResources = !resourceError && Array.isArray(resourceRows)
          ? resourceRows.map((resource: any) => ({ label: resource.label, url: resource.url }))
          : [];
      } catch (resourceFetchError) {
        console.warn('Unable to refresh project resources before email:', resourceFetchError);
      }

      if (savedResources.length === 0) {
        try {
          const { data: projectRow } = await supabase
            .from('projects')
            .select('project_data')
            .eq('id', project.id)
            .maybeSingle();
          const projectDataResources = projectRow?.project_data?.resources;
          savedResources = Array.isArray(projectDataResources) ? projectDataResources : [];
        } catch (projectDataError) {
          console.warn('Unable to load stored project resources before email:', projectDataError);
        }
      }

      if (savedResources.length > 0) {
        project = {
          ...project,
          resources: savedResources
        };
      }
    }
    const actionUrl = type === 'invite' && applicationId
      ? `${window.location.origin}?project=${projectId}&application=${applicationId}&accept=1`
      : type === 'utest_update_required'
        ? `${window.location.origin}?project=${projectId}&reapply=1`
        : `${window.location.origin}?project=${projectId}`;
    const normalizedType = formatProjectEmailType(type);
    let emailSent = false;

    try {
      emailSent = await sendProjectEmail({
        type: normalizedType,
        toEmail: resolvedTesterEmail,
        toName: testerName || 'Tester',
        projectTitle: resolvedProjectTitle,
        projectCompany: resolvedProjectCompany,
        projectDescription: resolvedProjectDescription,
        projectDeadline: project?.deadline,
        projectCategory: project?.category || 'Functional',
        reason: project?.shortDescription || '',
        actionUrl,
        projectLink: actionUrl,
        projectResources: project?.resources || [],
        ...emailDetails,
        supportEmail: 'support@trainluna.com'
      });

    } catch (error) {
      console.error('Project email trigger failed:', error);
      const message = error instanceof Error ? error.message : 'Email backend request failed.';
      if (typeof window !== 'undefined') {
        window.alert(`Project email failed: ${message}`);
      }
    }

    addNotification({
      userId: testerId,
      targetRole: 'tester',
      title: !emailSent
        ? 'Project Email Failed'
        : normalizedType === 'application' ? 'Application Received' : normalizedType === 'invite' ? 'Project Invite Sent' : normalizedType === 'accepted' ? 'Invite Accepted' : normalizedType === 'rejected' ? 'Application Update' : 'Invite Declined',
      message: !emailSent
        ? `The project email could not be sent. Please contact support or try again.`
        : normalizedType === 'application'
        ? `Your application for "${resolvedProjectTitle}" has been received and the client has been notified.`
        : normalizedType === 'invite'
          ? `A project invite for "${resolvedProjectTitle}" was sent to your email.`
          : normalizedType === 'accepted'
            ? `You accepted the invite for "${resolvedProjectTitle}".`
            : normalizedType === 'rejected'
              ? `Your application for "${resolvedProjectTitle}" was not selected for this cycle.`
              : `You declined the invite for "${resolvedProjectTitle}".`,
      type: normalizedType === 'application' ? 'status_update' : normalizedType === 'invite' ? 'invite' : 'status_update',
      relatedProjectId: projectId
    });
    return emailSent;
  };

  const inviteTesterToProject = async (projectId: string, testerId: string, testerName: string, testerEmail: string) => {
    const project = projects.find((item) => item.id === projectId);
    if (!project) throw new Error('Select a valid project before sending an invitation.');
    if (!testerId || !testerEmail) throw new Error('Select a registered tester with an email address.');

    const existing = applications.find((item) => item.projectId === projectId && item.testerId === testerId);
    if (existing?.inviteStatus === 'accepted') {
      throw new Error('This tester has already accepted the project invitation.');
    }
    const reservesSlot = !existing;
    if (reservesSlot && isProjectSlotsFull(project)) {
      throw new Error('This project has no remaining slots. Increase the slot capacity before sending another invitation.');
    }

    const invitedAt = new Date().toISOString();
    const history = [
      ...(existing?.inviteHistory || []),
      { sentAt: invitedAt, type: existing ? 'resend' as const : 'invite' as const, note: existing ? 'Project invitation resent' : 'Direct project invitation sent' }
    ];
    const app: ProjectApplication = {
      ...(existing || {}),
      id: existing?.id || createApplicationId(),
      projectId,
      testerId,
      testerName,
      testerEmail,
      testerRating: existing?.testerRating || 0,
      testerTier: existing?.testerTier || 'Unrated',
      appliedDate: existing?.appliedDate || invitedAt.replace('T', ' ').substring(0, 16),
      selectedDevices: existing?.selectedDevices || [],
      experienceNote: existing?.experienceNote || '',
      status: 'approved',
      inviteStatus: 'invited',
      lastInviteSentAt: invitedAt.replace('T', ' ').substring(0, 16),
      inviteHistory: history
    };

    if (isSupabaseConfigured && supabase) {
      if (existing) {
        await updateApplicationInSupabase(app.id, {
          status: 'approved',
          invite_status: 'invited',
          last_invite_sent_at: invitedAt,
          invite_history: history,
          updated_at: invitedAt
        });
      } else {
        await upsertApplicationInSupabase({
          id: app.id,
          project_id: projectId,
          tester_id: testerId,
          status: 'approved',
          invite_status: 'invited',
          selected_devices: [],
          experience_note: '',
          applied_at: invitedAt,
          last_invite_sent_at: invitedAt,
          invite_history: history
        });
      }
    }

    setApplications((previous) => [app, ...previous.filter((item) => item.id !== app.id)]);
    addNotification({
      userId: testerId,
      targetRole: 'tester',
      title: 'Project Invitation',
      message: `You have been invited to "${project.title}". Accept the invite to enter the project workspace.`,
      type: 'invite',
      relatedProjectId: projectId
    });
    const emailSent = await triggerProjectEmail('invite', projectId, testerId, testerName, testerEmail, app.id);
    if (!emailSent) {
      throw new Error('The invitation was saved, but the email could not be sent. You can resend it from the application pipeline.');
    }
  };

  const submitProjectApplication = async (
    projectId: string,
    experienceNote: string,
    portfolioUrl?: string
  ) => {
    if (role !== 'tester') throw new Error('Sign in with a freelancer account to apply.');
    const project = projects.find((item) => item.id === projectId);
    if (!project) throw new Error('This project could not be found.');
    if (!isProjectOpenForApplications(project)) throw new Error('This project is no longer accepting applications.');
    if (applications.some((item) => item.projectId === projectId && item.testerId === testerProfile.id)) {
      throw new Error('You have already applied to this project.');
    }
    const appliedAt = new Date().toISOString();
    const savedApplication = await submitProjectApplicationInSupabase({
      projectId,
      experienceNote: experienceNote.trim(),
      portfolioUrl: portfolioUrl?.trim() || undefined
    });
    const application: ProjectApplication = {
      id: savedApplication?.id || createApplicationId(),
      projectId,
      testerId: testerProfile.id,
      testerName: testerProfile.name || 'Freelancer',
      testerEmail: testerProfile.email || '',
      testerRating: testerProfile.rating || 0,
      testerTier: testerProfile.tier || 'Unrated',
      appliedDate: (savedApplication?.applied_at || appliedAt).replace('T', ' ').substring(0, 16),
      selectedDevices: [],
      experienceNote: savedApplication?.experience_note || experienceNote.trim(),
      portfolioUrl: savedApplication?.portfolio_url || portfolioUrl?.trim() || undefined,
      status: savedApplication?.status || 'pending'
    };

    setApplications((previous) => [application, ...previous.filter((item) => item.id !== application.id)]);
    addNotification({
      userId: project.clientId,
      targetRole: 'client',
      title: 'New project application',
      message: `${application.testerName} applied to "${project.title}". Review the application in project operations.`,
      type: 'status_update',
      relatedProjectId: projectId
    });
    await triggerProjectEmail('application', projectId, application.testerId, application.testerName, application.testerEmail, application.id);
  };

  const declineProjectApplication = async (applicationId: string) => {
    const application = applications.find((item) => item.id === applicationId);
    if (!application) throw new Error('This application could not be found.');
    const project = projects.find((item) => item.id === application.projectId);
    if (!project) throw new Error('The project for this application could not be found.');
    if (role !== 'admin' && project.clientId !== clientProfile.id) {
      throw new Error('Only the project owner or a project administrator can decline an application.');
    }
    if (application.status !== 'pending' || application.inviteStatus) {
      throw new Error('Only applications awaiting review can be declined.');
    }

    await updateApplicationInSupabase(applicationId, {
      status: 'rejected',
      updated_at: new Date().toISOString()
    });
    setApplications((previous) => previous.map((item) => item.id === applicationId
      ? { ...item, status: 'rejected' }
      : item));

    const emailSent = await triggerProjectEmail(
      'rejected',
      project.id,
      application.testerId,
      application.testerName,
      application.testerEmail,
      application.id
    );
    if (!emailSent) {
      throw new Error('The application was declined, but the notification email could not be sent.');
    }
  };

  const saveInviteProfileDetails = async (details: InviteProfileDetails) => {
    const updatedProfile = {
      ...testerProfile,
      ...details,
      name: details.legalName,
      country: details.country,
      devices: Array.from(new Set([...(testerProfile.devices || []), details.smartphone]))
    };

    if (isSupabaseConfigured && supabase) {
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError) throw userError;
      if (!user || user.id !== testerProfile.id) {
        throw new Error('Sign in to the account that received this project invitation.');
      }

      const { data: storedProfile, error: loadError } = await supabase
        .from('profiles')
        .select('profile_data')
        .eq('id', user.id)
        .maybeSingle();
      if (loadError) throw loadError;
      if (!storedProfile) throw new Error('Your profile could not be loaded. Please try again.');

      const storedData = storedProfile.profile_data && typeof storedProfile.profile_data === 'object'
        ? storedProfile.profile_data as Record<string, any>
        : {};
      const { data: savedProfile, error: saveError } = await supabase
        .from('profiles')
        .update({
          name: updatedProfile.name,
          email: updatedProfile.email,
          country: updatedProfile.country,
          profile_data: {
            ...storedData,
            testerProfile: {
              ...(storedData.testerProfile || {}),
              ...updatedProfile
            }
          },
          updated_at: new Date().toISOString()
        })
        .eq('id', user.id)
        .select('id')
        .maybeSingle();
      if (saveError) throw saveError;
      if (!savedProfile) throw new Error('Your profile could not be saved. Please try again.');
    }

    setTesterProfile(updatedProfile);
    return updatedProfile;
  };

  const persistInviteAcceptance = async (app: ProjectApplication, details?: InviteProfileDetails) => {
    const project = projects.find((item) => item.id === app.projectId);
    const acceptedAt = new Date().toISOString();

    if (isSupabaseConfigured && supabase) {
      if (details) {
        await upsertApplicationUtestDetailsInSupabase({
          application_id: app.id,
          tester_id: app.testerId,
          full_name: details.legalName,
          utest_id: details.uTestId,
          utest_email: details.uTestEmail,
          date_of_birth: details.dateOfBirth,
          age_range: details.ageRange,
          country: details.country,
          smartphone: details.smartphone,
          phone_number: details.phone,
          device_confirmation: details.smartphone,
          has_valid_id: details.hasValidId,
          willing_voice_recording: details.willingVoiceRecording,
          utest_account_screenshot_url: details.uTestAccountScreenshotUrl
        });
      }
      await updateApplicationInSupabase(app.id, {
        invite_status: 'accepted',
        accepted_invite_at: acceptedAt,
        ...(details && { selected_devices: [details.smartphone] }),
        updated_at: acceptedAt
      });
    }

    setApplications((previous) => previous.map((item) => item.id === app.id
      ? {
        ...item,
        inviteStatus: 'accepted',
        ...(details && { selectedDevices: [details.smartphone] }),
        acceptedInviteAt: acceptedAt.replace('T', ' ').substring(0, 16)
      }
      : item));
    setPendingInviteAcceptanceId(null);

    addNotification({
      userId: project?.clientId || 'client-default',
      targetRole: 'client',
      title: 'Tester Accepted Invite',
      message: `${app.testerName} has accepted the invitation and started testing for "${project?.title}".`,
      type: 'status_update',
      relatedProjectId: app.projectId
    });

    setActiveWorkspaceProjectId(app.projectId);
    setActiveTab('tasks');
  };

  // Client rejects application
  const acceptInvite = async (appId: string) => {
    const app = applications.find(a => a.id === appId);
    if (!app) return false;
    if (app.testerId !== testerProfile.id) {
      window.alert('Sign in to the tester account that received this invitation.');
      return false;
    }
    if (app.inviteStatus === 'accepted') {
      setActiveWorkspaceProjectId(app.projectId);
      setActiveTab('tasks');
      return true;
    }
    if (app.inviteStatus !== 'invited') return false;
    const project = projects.find((item) => item.id === app.projectId);
    const requiresQaProfile = !project?.projectTrack || project.projectTrack === 'qa_functional';
    if (requiresQaProfile && !isInviteProfileComplete(testerProfile)) {
      setPendingInviteAcceptanceId(appId);
      return false;
    }

    try {
      if (requiresQaProfile) {
        const details: InviteProfileDetails = {
          uTestId: testerProfile.uTestId || '',
          legalName: testerProfile.legalName || '',
          dateOfBirth: testerProfile.dateOfBirth || '',
          uTestEmail: testerProfile.uTestEmail || '',
          phone: testerProfile.phone || '',
          ageRange: testerProfile.ageRange || '',
          country: testerProfile.country || '',
          smartphone: testerProfile.smartphone || '',
          hasValidId: Boolean(testerProfile.hasValidId),
          willingVoiceRecording: Boolean(testerProfile.willingVoiceRecording),
          uTestAccountScreenshotUrl: testerProfile.uTestAccountScreenshotUrl || ''
        };
        await persistInviteAcceptance(app, details);
      } else {
        await persistInviteAcceptance(app);
      }
      return true;
    } catch (error) {
      console.error('Unable to persist accepted invite:', error);
      window.alert(error instanceof Error ? error.message : 'Unable to accept this project invitation. Please try again.');
      return false;
    }
  };

  const completeInviteAcceptance = async (appId: string, details: InviteProfileDetails) => {
    const app = applications.find((item) => item.id === appId);
    if (!app || app.testerId !== testerProfile.id || app.inviteStatus !== 'invited' || pendingInviteAcceptanceId !== appId) {
      throw new Error('This invitation is no longer available for your account.');
    }
    const dateOfBirth = new Date(`${details.dateOfBirth}T00:00:00`);
    const allowedAgeRanges = ['18-25', '26-39', '40-59', '60+'];
    const invalidFields: string[] = [];
    if (!details.uTestId.trim()) invalidFields.push('uTest ID');
    if (!details.legalName.trim()) invalidFields.push('full name');
    if (!details.dateOfBirth || Number.isNaN(dateOfBirth.getTime()) || dateOfBirth >= new Date()) {
      invalidFields.push('a valid date of birth');
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(details.uTestEmail.trim())) invalidFields.push('a valid email address');
    if (!allowedAgeRanges.includes(details.ageRange)) invalidFields.push('age range');
    if (!details.country.trim()) invalidFields.push('country');
    if (!details.smartphone.trim()) invalidFields.push('device used for the project');
    if (!details.phone.trim()) invalidFields.push('phone number');
    if (!details.hasValidId) invalidFields.push('confirmation that you have a valid government-issued ID');
    if (!details.willingVoiceRecording) invalidFields.push('confirmation that you are willing to complete voice recordings');
    if (!details.uTestAccountScreenshotUrl.trim()) invalidFields.push('uTest account screenshot');
    if (invalidFields.length > 0) {
      throw new Error(`Please complete or correct: ${invalidFields.join(', ')} before accepting the invitation.`);
    }

    const normalizedDetails: InviteProfileDetails = {
      ...details,
      uTestId: details.uTestId.trim(),
      legalName: details.legalName.trim(),
      uTestEmail: details.uTestEmail.trim(),
      phone: details.phone.trim(),
      ageRange: details.ageRange.trim(),
      country: details.country.trim(),
      smartphone: details.smartphone.trim(),
      uTestAccountScreenshotUrl: details.uTestAccountScreenshotUrl.trim()
    };
    await saveInviteProfileDetails(normalizedDetails);
    await persistInviteAcceptance(app, normalizedDetails);
  };

  const dismissInviteAcceptance = () => setPendingInviteAcceptanceId(null);

  const declineInvite = async (appId: string) => {
    const app = applications.find(a => a.id === appId);
    if (!app) return;
    const project = projects.find(p => p.id === app.projectId);

    if (isSupabaseConfigured && supabase) {
      try {
        await updateApplicationInSupabase(app.id, {
          invite_status: 'declined',
          updated_at: new Date().toISOString()
        });
      } catch (error) {
        console.error('Unable to decline project invitation in Supabase:', error);
        if (typeof window !== 'undefined') {
          window.alert(error instanceof Error ? error.message : 'Unable to decline this project invitation. Please try again.');
        }
        return;
      }
    }

    setApplications(prev => prev.map(a => {
      if (a.id === appId) {
        return { ...a, inviteStatus: 'declined' };
      }
      return a;
    }));

    if (project && app.testerEmail) {
      void triggerProjectEmail('declined', app.projectId, app.testerId, app.testerName, app.testerEmail);
    }
  };

  // 4. Tester submits bug report with attachments
  const submitBugReport = async (bugData: Omit<BugReport, 'id' | 'testerId' | 'testerName' | 'status' | 'bountyEarned' | 'submittedAt'>): Promise<BugReport> => {
    const userContext = await getActiveUserContext();
    const project = projects.find(p => p.id === bugData.projectId);
    let calculatedBounty = 20;
    if (project) {
      if (bugData.severity === 'Critical') calculatedBounty = project.bountyStructure.critical;
      else if (bugData.severity === 'High') calculatedBounty = project.bountyStructure.high;
      else if (bugData.severity === 'Medium') calculatedBounty = project.bountyStructure.medium;
      else calculatedBounty = project.bountyStructure.low;
    }

    const newBug: BugReport = {
      ...bugData,
      id: createSubmissionId(),
      testerId: userContext.userId || testerProfile.id,
      testerName: testerProfile.name,
      status: 'under_review',
      bountyEarned: calculatedBounty,
      submittedAt: new Date().toISOString().replace('T', ' ').substring(0, 16)
    };

    if (isSupabaseConfigured && isUuid(newBug.projectId) && isUuid(newBug.testerId)) {
      await createSubmissionInSupabase({
        id: newBug.id,
        resubmissionOfId: newBug.resubmissionOfId,
        projectId: newBug.projectId,
        testerId: newBug.testerId,
        kind: 'bug',
        title: newBug.title,
        details: newBug.actualResult,
        status: newBug.status,
        bountyEarned: newBug.bountyEarned,
        submittedAt: newBug.submittedAt,
        payload: { ...newBug, attachments: undefined },
        attachments: newBug.attachments
      });
    }

    setBugReports(prev => [newBug, ...prev]);

    // Notify client
    addNotification({
      userId: project?.clientId || 'client-default',
      targetRole: 'client',
      title: `New ${bugData.severity} Defect Logged`,
      message: `${testerProfile.name} submitted "${bugData.title}" on ${bugData.device} for review.`,
      type: 'status_update',
      relatedProjectId: bugData.projectId,
      relatedSubmissionId: newBug.id
    });

    return newBug;
  };

  const persistSubmissionReview = (submissionId: string, updates: Parameters<typeof updateSubmissionInSupabase>[1]) => {
    if (!isSupabaseConfigured || !isUuid(submissionId)) return;
    void updateSubmissionInSupabase(submissionId, updates).catch((error) => {
      console.error('Unable to save submission review to Supabase:', error);
    });
  };

  // 5. Client approves bug -> CREDITS EARNINGS INTO ONE ACCOUNT AUTOMATICALLY!
  const approveBugReport = async (bugId: string, customBounty?: number, feedback?: string, rating: number = 5): Promise<{ emailSent: boolean; emailError?: string }> => {
    const bug = bugReports.find(b => b.id === bugId);
    if (!bug) throw new Error('The bug submission could not be found.');
    if (bug.status !== 'under_review') throw new Error('This submission has already been reviewed.');

    const finalBounty = customBounty !== undefined ? customBounty : bug.bountyEarned;
    if (!Number.isFinite(finalBounty) || finalBounty <= 0) throw new Error('The approved payout must be greater than zero.');
    const project = projects.find(p => p.id === bug.projectId);
    const reviewTime = new Date().toISOString();
    const reviewFeedback = feedback || 'Approved. Great reproduction steps and clear documentation.';
    if (isSupabaseConfigured && isUuid(bugId)) {
      await approveSubmissionInSupabase(bugId, {
        bountyEarned: finalBounty,
        clientFeedback: reviewFeedback,
        clientRating: rating,
        reviewedAt: reviewTime
      });
    }

    // Update bug status
    setBugReports(prev => prev.map(b => {
      if (b.id === bugId) {
        return {
          ...b,
          status: 'approved',
          bountyEarned: finalBounty,
          reviewedAt: reviewTime.replace('T', ' ').substring(0, 16),
          clientFeedback: reviewFeedback,
          clientRating: rating
        };
      }
      return b;
    }));

    // Credit bounty into Tester's Account immediately
    setTesterProfile(prev => {
      const newRating = Number(((prev.rating * prev.totalReviews + rating) / (prev.totalReviews + 1)).toFixed(2));
      return {
        ...prev,
        availableBalance: Number((prev.availableBalance + finalBounty).toFixed(2)),
        lifetimeEarnings: Number((prev.lifetimeEarnings + finalBounty).toFixed(2)),
        approvedBugsCount: prev.approvedBugsCount + 1,
        totalReviews: prev.totalReviews + 1,
        rating: newRating
      };
    });

    // Create wallet transaction record
    const newTx: WalletTransaction = {
      id: 'tx-' + Date.now(),
      testerId: bug.testerId,
      type: 'credit_bounty',
      amount: finalBounty,
      description: `Slot payout approved: "${bug.title.substring(0, 38)}..." (${bug.severity})`,
      relatedProjectId: bug.projectId,
      status: 'completed',
      date: new Date().toISOString().replace('T', ' ').substring(0, 16),
      referenceId: 'REF-BTY-' + Math.floor(10000 + Math.random() * 90000)
    };

    setWalletTransactions(prev => [newTx, ...prev]);

    // Update Client disbursed budget
    setClientProfile(prev => ({
      ...prev,
      totalPaidOut: Number((prev.totalPaidOut + finalBounty).toFixed(2))
    }));

    if (project) {
      setProjects(prev => prev.map(p => {
        if (p.id === project.id) {
          return {
            ...p,
            budgetDisbursed: Number((p.budgetDisbursed + finalBounty).toFixed(2))
          };
        }
        return p;
      }));
    }

    // Push notification to tester
    addNotification({
      userId: bug.testerId,
      targetRole: 'tester',
      title: `Slot payout credited: +$${finalBounty.toFixed(2)}`,
      message: `Your defect report "${bug.title}" was approved by the client! A $${finalBounty.toFixed(2)} slot payout has been credited to your available balance.`,
      type: 'earning',
      amount: finalBounty,
      relatedProjectId: bug.projectId,
      relatedSubmissionId: bug.id
    });

    // Confetti burst for satisfaction!
    try {
      confetti({
        particleCount: 80,
        spread: 70,
        origin: { y: 0.6 }
      });
    } catch {
      // safe fallback
    }

    return sendSubmissionApprovalEmail(bug.id, bug.projectId, bug.testerId, bug.testerName, bug.title, finalBounty, project);
  };

  const rejectBugReport = (bugId: string, feedback: string) => {
    const bug = bugReports.find(b => b.id === bugId);
    if (!bug) return;
    const reviewTime = new Date().toISOString();
    const reviewFeedback = feedback || 'Rejected: Does not meet in-scope reproduction criteria.';
    persistSubmissionReview(bugId, { status: 'rejected', clientFeedback: reviewFeedback, reviewedAt: reviewTime });

    setBugReports(prev => prev.map(b => {
      if (b.id === bugId) {
        return {
          ...b,
          status: 'rejected',
          reviewedAt: reviewTime.replace('T', ' ').substring(0, 16),
          clientFeedback: reviewFeedback
        };
      }
      return b;
    }));

    addNotification({
      userId: bug.testerId,
      targetRole: 'tester',
      title: `Bug Report Rejected`,
      message: `Defect "${bug.title}" was rejected by client: ${feedback || 'Does not match cycle guidelines.'}`,
      type: 'status_update',
      relatedProjectId: bug.projectId,
      relatedSubmissionId: bug.id
    });
  };

  const requestBugRevision = (bugId: string, feedback: string) => {
    const bug = bugReports.find(b => b.id === bugId);
    if (!bug) return;
    persistSubmissionReview(bugId, { status: 'changes_requested', clientFeedback: feedback });

    setBugReports(prev => prev.map(b => {
      if (b.id === bugId) {
        return {
          ...b,
          status: 'changes_requested',
          clientFeedback: feedback
        };
      }
      return b;
    }));

      addNotification({
        userId: bug.testerId,
        targetRole: 'tester',
        title: 'Action Required: Changes Requested',
        message: `The client requested clarification on "${bug.title}": ${feedback}`,
        type: 'revision',
        relatedProjectId: bug.projectId,
        relatedSubmissionId: bug.id
      });
    };

  // 5b. Task Deliverable Submissions (Data Collection, AI Prompt Eval, UX Studies, In-Field Mystery Shopping)
  const submitTaskDeliverable = async (data: Omit<TaskSubmission, 'id' | 'testerId' | 'testerName' | 'status' | 'bountyEarned' | 'submittedAt'>): Promise<TaskSubmission> => {
    const userContext = await getActiveUserContext();
    const project = projects.find(p => p.id === data.projectId);
    const rate = project?.taskRate || 40.00;

    const newSubmission: TaskSubmission = {
      ...data,
      id: createSubmissionId(),
      testerId: userContext.userId || testerProfile.id,
      testerName: testerProfile.name,
      testerAvatar: testerProfile.avatar,
      status: 'under_review',
      bountyEarned: rate,
      submittedAt: new Date().toISOString().replace('T', ' ').substring(0, 16)
    };

    if (isSupabaseConfigured && isUuid(newSubmission.projectId) && isUuid(newSubmission.testerId)) {
      await createSubmissionInSupabase({
        id: newSubmission.id,
        resubmissionOfId: newSubmission.resubmissionOfId,
        projectId: newSubmission.projectId,
        testerId: newSubmission.testerId,
        kind: 'task',
        title: newSubmission.title,
        details: newSubmission.details,
        status: newSubmission.status,
        bountyEarned: newSubmission.bountyEarned,
        submittedAt: newSubmission.submittedAt,
        payload: { ...newSubmission, attachments: undefined },
        attachments: newSubmission.attachments
      });
    }

    setTaskSubmissions(prev => [newSubmission, ...prev]);

    // Notify client
    addNotification({
      userId: project?.clientId || 'client-default',
      targetRole: 'client',
      title: 'New Deliverable Submitted',
      message: `${testerProfile.name} submitted "${data.title}" for "${project?.title || 'Project'}" (slot payout: $${rate.toFixed(2)} if approved).`,
      type: 'status_update',
      relatedProjectId: data.projectId,
      relatedSubmissionId: newSubmission.id
    });

    return newSubmission;
  };

  const approveTaskSubmission = async (submissionId: string, customBounty?: number, feedback?: string, rating: number = 5): Promise<{ emailSent: boolean; emailError?: string }> => {
    const sub = taskSubmissions.find(s => s.id === submissionId);
    if (!sub) throw new Error('The task submission could not be found.');
    if (sub.status !== 'under_review') throw new Error('This submission has already been reviewed.');

    const finalBounty = customBounty !== undefined ? customBounty : sub.bountyEarned;
    if (!Number.isFinite(finalBounty) || finalBounty <= 0) throw new Error('The approved payout must be greater than zero.');
    const project = projects.find(p => p.id === sub.projectId);
    const reviewTime = new Date().toISOString();
    const reviewFeedback = feedback || 'Deliverable accepted and verified. High-quality submission!';
    if (isSupabaseConfigured && isUuid(submissionId)) {
      await approveSubmissionInSupabase(submissionId, {
        bountyEarned: finalBounty,
        clientFeedback: reviewFeedback,
        clientRating: rating,
        reviewedAt: reviewTime
      });
    }

    // 1. Update task submission status
    setTaskSubmissions(prev => prev.map(s => {
      if (s.id === submissionId) {
        return {
          ...s,
          status: 'approved',
          bountyEarned: finalBounty,
          reviewedAt: reviewTime.replace('T', ' ').substring(0, 16),
          clientFeedback: reviewFeedback,
          clientRating: rating
        };
      }
      return s;
    }));

    // 2. CREDIT EARNINGS DIRECTLY INTO TESTER'S WALLET ACCOUNT
    setTesterProfile(prev => ({
      ...prev,
      availableBalance: Number((prev.availableBalance + finalBounty).toFixed(2)),
      lifetimeEarnings: Number((prev.lifetimeEarnings + finalBounty).toFixed(2))
    }));

    // 3. Record transaction in wallet
    const newTx: WalletTransaction = {
      id: 'tx-task-' + Date.now(),
      testerId: sub.testerId,
      type: 'credit_bounty',
      amount: finalBounty,
      description: `Slot payout approved: "${sub.title}" (${project?.company || 'Client'})`,
      relatedProjectId: sub.projectId,
      status: 'completed',
      date: new Date().toISOString().replace('T', ' ').substring(0, 16),
      referenceId: 'SUB-' + sub.id.toUpperCase().slice(-6)
    };
    setWalletTransactions(prev => [newTx, ...prev]);

    // 4. Update client profile (deduct escrow, record paid out)
    setClientProfile(prev => ({
      ...prev,
      escrowBalance: Math.max(0, Number((prev.escrowBalance - finalBounty).toFixed(2))),
      totalPaidOut: Number((prev.totalPaidOut + finalBounty).toFixed(2))
    }));

    // 5. Update project budget disbursed
    if (project) {
      setProjects(prev => prev.map(p => {
        if (p.id === project.id) {
          return {
            ...p,
            budgetDisbursed: Number((p.budgetDisbursed + finalBounty).toFixed(2))
          };
        }
        return p;
      }));
    }

    // 6. Push notification to tester
    addNotification({
      userId: sub.testerId,
      targetRole: 'tester',
      title: `Slot payout credited: +$${finalBounty.toFixed(2)}`,
      message: `Your task deliverable "${sub.title}" was approved by the client! A $${finalBounty.toFixed(2)} slot payout has been credited to your wallet balance.`,
      type: 'earning',
      amount: finalBounty,
      relatedProjectId: sub.projectId,
      relatedSubmissionId: sub.id
    });

    // Confetti burst!
    try {
      confetti({
        particleCount: 80,
        spread: 70,
        origin: { y: 0.6 }
      });
    } catch {
      // safe fallback
    }

    return sendSubmissionApprovalEmail(sub.id, sub.projectId, sub.testerId, sub.testerName, sub.title, finalBounty, project);
  };

  const rejectTaskSubmission = (submissionId: string, feedback: string) => {
    const sub = taskSubmissions.find(s => s.id === submissionId);
    if (!sub) return;
    const reviewTime = new Date().toISOString();
    const reviewFeedback = feedback || 'Rejected: Deliverable does not meet project guidelines.';
    persistSubmissionReview(submissionId, { status: 'rejected', clientFeedback: reviewFeedback, reviewedAt: reviewTime });

    setTaskSubmissions(prev => prev.map(s => {
      if (s.id === submissionId) {
        return {
          ...s,
          status: 'rejected',
          reviewedAt: reviewTime.replace('T', ' ').substring(0, 16),
          clientFeedback: reviewFeedback
        };
      }
      return s;
    }));

    addNotification({
      userId: sub.testerId,
      targetRole: 'tester',
      title: `Task Deliverable Rejected`,
      message: `Submission "${sub.title}" was rejected by client: ${feedback || 'Does not match criteria.'}`,
      type: 'status_update',
      relatedProjectId: sub.projectId,
      relatedSubmissionId: sub.id
    });
  };

  const requestTaskRevision = (submissionId: string, feedback: string) => {
    const sub = taskSubmissions.find(s => s.id === submissionId);
    if (!sub) return;
    persistSubmissionReview(submissionId, { status: 'changes_requested', clientFeedback: feedback });

    setTaskSubmissions(prev => prev.map(s => {
      if (s.id === submissionId) {
        return {
          ...s,
          status: 'changes_requested',
          clientFeedback: feedback
        };
      }
      return s;
    }));

    addNotification({
      userId: sub.testerId,
      targetRole: 'tester',
      title: 'Action Required: Deliverable Revision',
      message: `Client requested clarification on "${sub.title}": ${feedback}`,
      type: 'revision',
      relatedProjectId: sub.projectId,
      relatedSubmissionId: sub.id
    });
  };

  // 6. Secure Payout processing
  const requestPayout = async (
    amount: number,
    method: PayoutRequest['method'],
    destination: string
  ): Promise<PayoutRequest> => {
    if (amount > testerProfile.availableBalance) {
      throw new Error('Requested amount exceeds available balance.');
    }
    if (amount < 10 || !Number.isFinite(amount)) {
      throw new Error('Payout amount must be at least $10.00.');
    }

    const payoutReq = await submitPayoutRequest({ amount, method, destinationAccount: destination });
    const requestedAt = payoutReq.requestedAt;

    setTesterProfile(prev => ({
      ...prev,
      availableBalance: Number((prev.availableBalance - amount).toFixed(2))
    }));

    const newTx: WalletTransaction = {
      id: payoutReq.id,
      testerId: testerProfile.id,
      type: 'payout_withdrawal',
      amount,
      description: `Payout request to ${method} (${destination})`,
      status: payoutReq.status === 'completed' ? 'completed' : 'pending',
      date: requestedAt,
      method,
      referenceId: payoutReq.transactionRef
    };

    setWalletTransactions(prev => [newTx, ...prev]);

    addNotification({
      userId: testerProfile.id,
      targetRole: 'tester',
      title: `Payout request submitted: $${amount.toFixed(2)}`,
      message: `Your ${method} payout request for $${amount.toFixed(2)} is awaiting administrator review. Reference: ${payoutReq.transactionRef}`,
      type: 'payout',
      amount
    });

    return payoutReq;
  };

  const createProject = async (newProjectData: Omit<Project, 'id' | 'createdAt' | 'budgetDisbursed' | 'slotsFilled'>) => {
    if (role === 'tester') throw new Error('Only clients and project administrators can publish projects.');

    const newProj: Project = {
      ...newProjectData,
      id: createApplicationId(),
      createdAt: new Date().toISOString().split('T')[0],
      budgetDisbursed: 0,
      slotsFilled: 0,
      status: 'active'
    };

    if (isSupabaseConfigured && supabase) {
      await createProjectInSupabase(newProj);
    }

    setProjects(prev => [newProj, ...prev]);

    setClientProfile(prev => ({
      ...prev,
      totalProjects: prev.totalProjects + 1,
      activeCycles: prev.activeCycles + 1
    }));

    addNotification({
      userId: testerProfile.id,
      targetRole: 'tester',
      title: `New Project Available: "${newProj.title}"`,
      message: `${newProj.company} posted a ${newProj.category} opportunity with a total budget of $${newProj.totalBudget}. Apply now!`,
      type: 'status_update',
      relatedProjectId: newProj.id
    });

    try {
      confetti({
        particleCount: 80,
        spread: 70,
        origin: { y: 0.6 }
      });
    } catch {
      // safe
    }
  };

  const updateProject = (projectId: string, updates: Partial<Project>) => {
    const currentProject = projects.find(p => p.id === projectId);
    const adjustedUpdates = { ...updates };
    if (currentProject) {
      const updatedSlotsTotal = updates.slotsTotal ?? currentProject.slotsTotal;
      const updatedSlotsFilled = updates.slotsFilled ?? currentProject.slotsFilled;
      const capacityIncreasedAfterFull =
        updates.slotsTotal !== undefined &&
        updates.slotsTotal > currentProject.slotsTotal &&
        currentProject.slotsFilled >= currentProject.slotsTotal &&
        updatedSlotsTotal > updatedSlotsFilled;

      if (updatedSlotsTotal <= updatedSlotsFilled) {
        adjustedUpdates.status = 'closed';
      } else if (
        capacityIncreasedAfterFull &&
        updates.status === undefined &&
        currentProject.status === 'closed'
      ) {
        adjustedUpdates.status = 'active';
      }
    }
    const mergedProject = currentProject ? { ...currentProject, ...adjustedUpdates } : adjustedUpdates;

    setProjects(prev => prev.map(p => p.id === projectId ? { ...p, ...adjustedUpdates } : p));

    if (isSupabaseConfigured) {
      void updateProjectInSupabase(projectId, mergedProject).catch(error => console.error('Unable to update project in Supabase:', error));
    }
  };

  const deleteProject = (projectId: string) => {
    setProjects(prev => prev.filter(p => p.id !== projectId));
    if (isSupabaseConfigured) {
      void deleteProjectFromSupabase(projectId).catch(error => console.error('Unable to delete project in Supabase:', error));
    }
  };

  const updateTesterProfile = (updates: Partial<TesterProfile>) => {
    setTesterProfile(prev => {
      const updated = { ...prev, ...updates };
      if (updates.deviceFleet) {
        updated.devices = updates.deviceFleet
          .filter(d => d.isActive)
          .map(d => `${d.brand} ${d.model} (${d.os} ${d.osVersion})`);
      }

      void persistProfileToSupabase({
        role: 'tester',
        name: updated.name,
        email: updated.email,
        avatar: updated.avatar,
        country: updated.country,
        city: updated.city,
        testerProfile: updated,
        clientProfile,
        profile_data: {
          testerProfile: {
            ...emptyTesterProfile,
            ...updated,
            paymentSettings: {
              ...emptyTesterProfile.paymentSettings,
              ...(updated.paymentSettings || {})
            },
            preferences: {
              ...emptyTesterProfile.preferences,
              ...(updated.preferences || {})
            },
            deviceFleet: updated.deviceFleet || emptyTesterProfile.deviceFleet,
            skills: updated.skills || emptyTesterProfile.skills,
            languages: updated.languages || emptyTesterProfile.languages,
            academyBadges: updated.academyBadges || emptyTesterProfile.academyBadges
          },
          clientProfile: {
            ...emptyClientProfile,
            ...clientProfile,
            defaultBountyMatrix: {
              ...emptyClientProfile.defaultBountyMatrix,
              ...(clientProfile.defaultBountyMatrix || {})
            }
          }
        }
      });

      void updateTesterApplicationUtestDetailsInSupabase(updated.id, {
        full_name: updated.legalName,
        utest_id: updated.uTestId,
        utest_email: updated.uTestEmail,
        date_of_birth: updated.dateOfBirth,
        country: updated.country,
        phone_number: updated.phone
      }).catch(error => console.error('Unable to update application uTest details:', error));

      return updated;
    });
    addNotification({
      userId: testerProfile.id,
      targetRole: 'tester',
      title: 'Profile Settings Saved',
      message: 'Your tester profile information, hardware fleet, and cycle preferences have been updated.',
      type: 'status_update'
    });
  };

  const saveTesterProfile = async (updates: Partial<TesterProfile>) => {
    const updated = { ...testerProfile, ...updates };
    if (updates.deviceFleet) {
      updated.devices = updates.deviceFleet
        .filter(device => device.isActive)
        .map(device => `${device.brand} ${device.model} (${device.os} ${device.osVersion})`);
    }
    setTesterProfile(updated);
    await persistProfileToSupabase({
      role: 'tester',
      name: updated.name,
      email: updated.email,
      avatar: updated.avatar,
      country: updated.country,
      city: updated.city,
      testerProfile: updated,
      clientProfile
    }, true);
    void updateTesterApplicationUtestDetailsInSupabase(updated.id, {
      full_name: updated.legalName,
      utest_id: updated.uTestId,
      utest_email: updated.uTestEmail,
      date_of_birth: updated.dateOfBirth,
      country: updated.country,
      phone_number: updated.phone
    }).catch(error => console.error('Unable to update application uTest details:', error));
    addNotification({
      userId: updated.id,
      targetRole: 'tester',
      title: 'Profile Settings Saved',
      message: 'Your profile details and portfolio have been updated.',
      type: 'status_update'
    });
  };

  const updateClientProfile = (updates: Partial<ClientProfile>) => {
    setClientProfile(prev => {
      const updated = { ...prev, ...updates };

      void persistProfileToSupabase({
        role: 'client',
        name: updated.name,
        email: updated.email,
        company: updated.company,
        avatar: updated.avatar,
        country: '',
        city: '',
        testerProfile,
        clientProfile: updated,
        profile_data: {
          testerProfile: {
            ...emptyTesterProfile,
            ...testerProfile,
            paymentSettings: {
              ...emptyTesterProfile.paymentSettings,
              ...(testerProfile.paymentSettings || {})
            },
            preferences: {
              ...emptyTesterProfile.preferences,
              ...(testerProfile.preferences || {})
            },
            deviceFleet: testerProfile.deviceFleet || emptyTesterProfile.deviceFleet,
            skills: testerProfile.skills || emptyTesterProfile.skills,
            languages: testerProfile.languages || emptyTesterProfile.languages,
            academyBadges: testerProfile.academyBadges || emptyTesterProfile.academyBadges
          },
          clientProfile: {
            ...emptyClientProfile,
            ...updated,
            defaultBountyMatrix: {
              ...emptyClientProfile.defaultBountyMatrix,
              ...(updated.defaultBountyMatrix || {})
            }
          }
        }
      });

      return updated;
    });
    addNotification({
      userId: clientProfile.id,
      targetRole: 'client',
      title: 'Client Settings Saved',
      message: 'Your company profile, billing, and QA cycle criteria have been updated.',
      type: 'status_update'
    });
  };

  const addTesterDevice = (deviceData: Omit<DeviceFleetItem, 'id'>) => {
    const newId = 'dev-' + Date.now();
    const newDevice: DeviceFleetItem = {
      ...deviceData,
      id: newId
    };
    setTesterProfile(prev => {
      const currentFleet = prev.deviceFleet || [];
      const updatedFleet = [newDevice, ...currentFleet];
      const updatedDevices = updatedFleet
        .filter(d => d.isActive)
        .map(d => `${d.brand} ${d.model} (${d.os} ${d.osVersion})`);
      return {
        ...prev,
        deviceFleet: updatedFleet,
        devices: updatedDevices
      };
    });
    addNotification({
      userId: testerProfile.id,
      targetRole: 'tester',
      title: 'New Hardware Device Registered',
      message: `"${deviceData.brand} ${deviceData.model} (${deviceData.os} ${deviceData.osVersion})" added to your testing fleet.`,
      type: 'status_update'
    });
  };

  const removeTesterDevice = (deviceId: string) => {
    setTesterProfile(prev => {
      const currentFleet = prev.deviceFleet || [];
      const updatedFleet = currentFleet.filter(d => d.id !== deviceId);
      const updatedDevices = updatedFleet
        .filter(d => d.isActive)
        .map(d => `${d.brand} ${d.model} (${d.os} ${d.osVersion})`);
      return {
        ...prev,
        deviceFleet: updatedFleet,
        devices: updatedDevices
      };
    });
  };

  const toggleTesterDeviceActive = (deviceId: string) => {
    setTesterProfile(prev => {
      const currentFleet = prev.deviceFleet || [];
      const updatedFleet = currentFleet.map(d => d.id === deviceId ? { ...d, isActive: !d.isActive } : d);
      const updatedDevices = updatedFleet
        .filter(d => d.isActive)
        .map(d => `${d.brand} ${d.model} (${d.os} ${d.osVersion})`);
      return {
        ...prev,
        deviceFleet: updatedFleet,
        devices: updatedDevices
      };
    });
  };

  const setTesterPrimaryDevice = (deviceId: string) => {
    setTesterProfile(prev => {
      const currentFleet = prev.deviceFleet || [];
      const target = currentFleet.find(d => d.id === deviceId);
      if (!target) return prev;
      const updatedFleet = currentFleet.map(d => ({
        ...d,
        isPrimary: d.category === target.category ? d.id === deviceId : d.isPrimary
      }));
      return {
        ...prev,
        deviceFleet: updatedFleet
      };
    });
  };

  const markNotificationRead = (id: string) => {
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, read: true } : n));

    if (isSupabaseConfigured && supabase && currentUserId) {
      void supabase.from('notifications').update({ read: true }).eq('id', id).eq('user_id', currentUserId);
    }
  };

  const markAllNotificationsRead = () => {
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));

    if (isSupabaseConfigured && supabase && currentUserId) {
      void supabase.from('notifications').update({ read: true }).eq('user_id', currentUserId);
    }
  };

  const dismissNotification = (id: string) => {
    setNotifications(prev => prev.filter(notification => notification.id !== id));

    if (isSupabaseConfigured && supabase && currentUserId && isUuid(id)) {
      void supabase.from('notifications').delete().eq('id', id).eq('user_id', currentUserId);
    }
  };

  const hasAdminAccess = role === 'admin'
    || (accountRole !== 'admin'
      && (adminAccessLevel === 'project_manager' || adminAccessLevel === 'reviewer'));

  return (
    <AppContext.Provider
      value={{
        role,
        accountRole,
        setRole,
        toggleAdminTesterMode,
        adminAccessLevel,
        setAdminAccessLevel,
        hasAdminAccess,
        isOrganizationEmployee,
        projects,
        applications,
        bugReports,
        taskSubmissions,
        notifications,
        walletTransactions,
        testerProfile,
        clientProfile,
        activeWorkspaceProjectId,
        setActiveWorkspaceProjectId,
        pendingInviteAcceptanceId,
        dismissInviteAcceptance,
        activeAdminProjectId,
        setActiveAdminProjectId,
        activeTab,
        setActiveTab,
        isProfileModalOpen,
        setIsProfileModalOpen,
        updateTesterProfile,
        saveTesterProfile,
        updateClientProfile,
        addTesterDevice,
        removeTesterDevice,
        toggleTesterDeviceActive,
        setTesterPrimaryDevice,
        inviteTesterToProject,
        submitProjectApplication,
        declineProjectApplication,
        acceptInvite,
        completeInviteAcceptance,
        declineInvite,
        submitBugReport,
        approveBugReport,
        rejectBugReport,
        requestBugRevision,
        submitTaskDeliverable,
        approveTaskSubmission,
        rejectTaskSubmission,
        requestTaskRevision,
        requestPayout,
        createProject,
        updateProject,
        deleteProject,
        markNotificationRead,
        markAllNotificationsRead,
        dismissNotification
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
