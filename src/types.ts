export type UserRole = 'tester' | 'client' | 'admin';
export type AdminAccessLevel = 'super_admin' | 'project_manager' | 'reviewer';

export type ProjectTrack = 
  | 'general'
  | 'qa_functional' 
  | 'data_collection' 
  | 'ai_evaluation' 
  | 'ux_research' 
  | 'localization' 
  | 'special_field';

export type PaymentModel = 
  | 'per_bug' 
  | 'per_approved_bug'
  | 'per_task'
  | 'per_task_submission' 
  | 'fixed_study' 
  | 'hourly_session';

export type ProjectCategory = 
  | 'General'
  | 'Software Development'
  | 'Research & Surveys'
  | 'Content & Writing'
  | 'Design & Creative'
  | 'Data & Analytics'
  | 'Marketing'
  | 'Translation'
  | 'Other'
  | 'Functional' 
  | 'Usability' 
  | 'Localization' 
  | 'Security' 
  | 'Performance' 
  | 'Payment & Checkout'
  | 'Exploratory'
  | 'AI Data Collection'
  | 'AI Model Evaluation'
  | 'Special In-Field';

export type DeviceType = 
  | 'iOS Mobile' 
  | 'Android Mobile' 
  | 'macOS' 
  | 'Windows' 
  | 'iPad / Tablet' 
  | 'Smart TV' 
  | 'Wearable';

export type BugSeverity = 'Critical' | 'High' | 'Medium' | 'Low';
export type BugType = 'Crash' | 'Functional' | 'UI / Visual' | 'Performance' | 'Content / Localization' | 'Security';
export type BugFrequency = 'Every time (100%)' | 'Frequently (~70%)' | 'Occasionally (~30%)' | 'Once';

export type ApplicationStatus = 'pending' | 'approved' | 'rejected' | 'needs_utest_update';
export type InviteStatus = 'invited' | 'accepted' | 'declined' | 'completed';
export type SubmissionStatus = 'draft' | 'submitted' | 'under_review' | 'changes_requested' | 'approved' | 'rejected';
export type PayoutStatus = 'pending' | 'processing' | 'completed' | 'failed';

export interface InviteHistoryEntry {
  sentAt: string;
  type: 'invite' | 'resend';
  note: string;
}

export interface AttachmentFile {
  id: string;
  name: string;
  size: number;
  type: string; // 'image/png', 'application/pdf', 'text/plain', etc.
  url: string; // base64 or object URL or mock URL
  publicId?: string;
  resourceType?: string;
  uploadedAt: string;
}

export interface ProjectResource {
  label: string;
  url: string;
}

export interface BugReport {
  id: string;
  resubmissionOfId?: string;
  projectId: string;
  testCycleId: string;
  testerId: string;
  testerName: string;
  title: string;
  featureArea: string;
  severity: BugSeverity;
  bugType: BugType;
  frequency: BugFrequency;
  device: string;
  osVersion: string;
  browserOrBuild: string;
  stepsToReproduce: string[];
  expectedResult: string;
  actualResult: string;
  attachments: AttachmentFile[];
  status: SubmissionStatus;
  bountyEarned: number;
  submittedAt: string;
  reviewedAt?: string;
  clientFeedback?: string;
  clientRating?: number; // 1 to 5
}

export interface TestCaseExecution {
  id: string;
  projectId: string;
  testCycleId: string;
  testerId: string;
  title: string;
  status: 'passed' | 'failed' | 'blocked' | 'untested';
  notes?: string;
  attachments: AttachmentFile[];
  completedAt?: string;
  bounty: number;
}

export interface ProjectApplication {
  id: string;
  projectId: string;
  testerId: string;
  testerName: string;
  testerEmail: string;
  uTestId?: string;
  uTestEmail?: string;
  uTestAccountScreenshotUrl?: string;
  testerRating: number;
  testerTier: 'Unrated' | 'Bronze' | 'Silver' | 'Gold' | 'Top Rated';
  appliedDate: string;
  selectedDevices: string[];
  experienceNote: string;
  portfolioUrl?: string;
  status: ApplicationStatus;
  inviteStatus?: InviteStatus;
  acceptedInviteAt?: string;
  lastInviteSentAt?: string;
  inviteHistory?: InviteHistoryEntry[];
}

export interface ProjectBountyStructure {
  critical: number;
  high: number;
  medium: number;
  low: number;
  testCaseBounty: number;
}

export interface DeliverablesGuide {
  overview?: string;
  instructions: string | string[];
  fileFormat?: string;
  sampleFormat?: string;
  sampleCountRequired?: number;
  acceptanceCriteria: string[];
  targetDemographicsOrHardware?: string;
}

export interface TaskSubmission {
  id: string;
  resubmissionOfId?: string;
  projectId: string;
  testerId: string;
  testerName: string;
  testerAvatar?: string;
  taskType: ProjectTrack;
  title: string;
  details: string;
  metadata?: {
    languageOrDialect?: string;
    sampleCount?: number;
    audioEnvironment?: string;
    deviceUsed?: string;
    promptPairRankings?: { prompt: string; responseA: string; responseB: string; preferred: 'A' | 'B' | 'Tie'; reason: string }[];
    storeLocationOrMerchant?: string;
    sessionDurationMinutes?: number;
    meetingUrlOrNotes?: string;
  };
  attachments: AttachmentFile[];
  status: SubmissionStatus;
  bountyEarned: number;
  submittedAt: string;
  reviewedAt?: string;
  clientFeedback?: string;
  clientRating?: number;
}

export interface Project {
  id: string;
  isFeatured?: boolean;
  title: string;
  company: string;
  companyLogo?: string;
  category: ProjectCategory;
  projectTrack?: ProjectTrack;
  paymentModel?: PaymentModel;
  taskUnitName?: string;
  taskRate?: number;
  deliverablesGuide?: DeliverablesGuide;
  shortDescription: string;
  fullOverview: string;
  applicationFormUrl?: string;
  resources?: ProjectResource[];
  inScope: string[];
  outOfScope: string[];
  requiredDevices: DeviceType[];
  supportedCountries: string[];
  slotsTotal: number;
  slotsFilled: number;
  deadline: string;
  status: 'active' | 'upcoming' | 'paused' | 'closed' | 'ended' | 'hidden';
  startsAt?: string;
  bountyStructure: ProjectBountyStructure;
  totalBudget: number;
  budgetDisbursed: number;
  clientId: string;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  userId: string;
  targetRole: UserRole;
  title: string;
  message: string;
  type:
    | 'invite'
    | 'approval'
    | 'earning'
    | 'payout'
    | 'status_update'
    | 'revision'
    | 'marketplace_message'
    | 'marketplace_new_order'
    | 'marketplace_payment_confirmed'
    | 'marketplace_order_accepted'
    | 'marketplace_requirements_submitted'
    | 'marketplace_delivery_submitted'
    | 'marketplace_revision_requested'
    | 'marketplace_deadline_approaching'
    | 'marketplace_order_completed'
    | 'marketplace_cancellation_requested'
    | 'marketplace_cancellation'
    | 'marketplace_refund_completed'
    | 'marketplace_review_received'
    | 'marketplace_custom_offer'
    | 'payout_completed';
  read: boolean;
  createdAt: string;
  relatedProjectId?: string;
  relatedSubmissionId?: string;
  relatedEntityType?: string;
  relatedEntityId?: string;
  actionUrl?: string;
  amount?: number;
}

export interface WalletTransaction {
  id: string;
  testerId: string;
  type: 'credit_bounty' | 'credit_referral' | 'payout_withdrawal';
  amount: number;
  description: string;
  relatedProjectId?: string;
  status: 'completed' | 'processing' | 'pending' | 'failed';
  date: string;
  method?: string;
  referenceId: string;
}

export interface PayoutRequest {
  id: string;
  testerId: string;
  amount: number;
  method: 'PayPal' | 'Safaricom M-Pesa';
  destinationAccount: string;
  status: PayoutStatus;
  requestedAt: string;
  completedAt?: string;
  transactionRef: string;
  currency?: string;
  exchangeRate?: number;
  exchangeRateSource?: string;
  exchangeRateAt?: string;
  kesAmount?: number;
  approvedKesAmount?: number;
  failureReason?: string;
}

export interface PayoutQuote {
  usdAmount: number;
  kesAmount: number;
  exchangeRate: number;
  source: string;
  quotedAt: string;
  expiresAt: string;
}

export interface DeviceFleetItem {
  id: string;
  category: 'Smartphone' | 'Tablet' | 'Computer' | 'Smart TV' | 'Wearable' | 'Console';
  brand: string;
  model: string;
  os: string;
  osVersion: string;
  carrier?: string;
  isp?: string;
  isJailbroken: boolean;
  isPrimary: boolean;
  isActive: boolean;
}

export interface LanguageSkill {
  language: string;
  proficiency: 'Native' | 'Fluent' | 'Intermediate' | 'Basic';
}

export interface AcademyBadge {
  id: string;
  title: string;
  description: string;
  completionDate: string;
  score: string;
  icon: string;
}

export type PaymentMethodOption =
  | 'PayPal'
  | 'Airtel Money'
  | 'Safaricom M-Pesa'
  | 'Bank Transfer'
  | 'Crypto';

export type CryptoNetworkOption =
  | 'Bitcoin'
  | 'Ethereum (ERC-20)'
  | 'BNB Smart Chain (BEP-20)'
  | 'Tron (TRC-20)'
  | 'Polygon'
  | 'Solana';

export interface TesterPaymentSettings {
  preferredMethod: PaymentMethodOption;
  paypalEmail: string;
  mobileMoneyPhone?: string;
  cryptoNetwork?: CryptoNetworkOption;
  cryptoAddress?: string;
  payoneerId: string;
  wiseEmail: string;
  bankDetails: {
    bankName: string;
    accountHolder: string;
    ibanOrAccount: string;
    accountNumber?: string;
    swiftBic: string;
  };
  autoWithdraw: boolean;
  autoWithdrawThreshold: number;
  taxFormType: 'W-8BEN' | 'W-9';
  taxStatus: 'Verified' | 'Pending Review' | 'Not Submitted';
  taxIdMasked: string;
  taxCountry: string;
}

export interface TesterPreferences {
  availableForCycles: boolean;
  maxWeeklyHours: number;
  weekendTesting: boolean;
  ndaAgreed: boolean;
  instantEmailAlerts: boolean;
  instantSmsAlerts: boolean;
  highBountyOnly: boolean;
  realMoneyTesting: boolean;
  apkSideloadingAllowed: boolean;
  interestedCategories: string[];
}

export interface TesterProfile {
  id: string;
  name: string;
  email: string;
  uTestId?: string;
  uTestEmail?: string;
  legalName?: string;
  dateOfBirth?: string;
  phone?: string;
  ageRange?: string;
  smartphone?: string;
  hasValidId?: boolean;
  willingVoiceRecording?: boolean;
  uTestAccountScreenshotUrl?: string;
  avatar: string;
  country: string;
  city?: string;
  stateOrProvince?: string;
  postalCode?: string;
  timezone?: string;
  bio?: string;
  headline?: string;
  availabilityStatus?: 'available' | 'limited' | 'unavailable';
  portfolio?: Array<{ title: string; url?: string; description?: string }>;
  certifications?: Array<{ name: string; issuer?: string; url?: string }>;
  languages?: LanguageSkill[];
  tier: 'Unrated' | 'Bronze' | 'Silver' | 'Gold' | 'Top Rated';
  rankingScore?: number;
  rankingQualityScore?: number;
  rankingReliabilityScore?: number;
  rankingVolumeScore?: number;
  rankingApprovedCount?: number;
  rankingReviewedCount?: number;
  rating: number; // 4.92
  totalReviews: number;
  acceptanceRate: number; // 96%
  availableBalance: number;
  pendingEscrow: number;
  lifetimeEarnings: number;
  approvedBugsCount: number;
  completedCyclesCount: number;
  devices: string[];
  deviceFleet?: DeviceFleetItem[];
  badges: string[];
  academyBadges?: AcademyBadge[];
  skills?: string[];
  paymentSettings?: TesterPaymentSettings;
  preferences?: TesterPreferences;
}

export interface ClientProfile {
  id: string;
  name: string;
  company: string;
  companyLogo?: string;
  contactPerson?: string;
  email: string;
  phone?: string;
  avatar: string;
  industry?: string;
  website?: string;
  billingAddress?: string;
  totalProjects: number;
  activeCycles: number;
  testersEngaged: number;
  totalPaidOut: number;
  escrowBalance: number;
  defaultBountyMatrix?: {
    critical: number;
    high: number;
    medium: number;
    low: number;
  };
  ndaRequired?: boolean;
}
