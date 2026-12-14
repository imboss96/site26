import React, { useEffect, useState } from 'react';
import { AppProvider, InviteProfileDetails, useApp } from './context/AppContext';
import { canAccessAdminTab, getDefaultAdminTab } from './lib/adminPermissions';
import { isCloudinaryConfigured, uploadToCloudinary } from './lib/cloudinary';
import { Navbar } from './components/Navbar';
import { ProjectBoard } from './components/ProjectBoard';
import { FreelancerPipeline } from './components/FreelancerPipeline';
import { ClientDashboard } from './components/ClientDashboard';
import { TestWorkspace } from './components/TestWorkspace';
import { WalletModal } from './components/WalletModal';
import { ProfileSettings } from './components/ProfileSettings';
import { AdminProjectManager } from './components/AdminProjectManager';
import { MassInviteSection } from './components/MassInviteSection';
import { ProfileInformationRequestsSection } from './components/ProfileInformationRequestsSection';
import { CRMSection } from './components/CRMSection';
import { ProjectOperationsSection } from './components/ProjectOperationsSection';
import { PayoutOperationsSection } from './components/PayoutOperationsSection';
import { AdminReferralOperationsSection } from './components/AdminReferralOperationsSection';
import { PaymentsSection } from './components/PaymentsSection';
import { ApprovalEmailLogSection } from './components/ApprovalEmailLogSection';
import { ProjectManagerActivity } from './components/ProjectManagerActivity';
import { HRSection } from './components/HRSection';
import { AmbassadorDashboard } from './components/AmbassadorDashboard';
import { LandingPage } from './components/LandingPage';
import { TermsAndConditionsPage } from './components/TermsAndConditionsPage';
import { PrivacyPolicyPage } from './components/PrivacyPolicyPage';
import { FreelancerMarketplace } from './components/FreelancerMarketplace';
import { MessagesPage } from './components/MessagesPage';
import { MarketplaceHome } from './components/MarketplaceHome';
import { MarketplaceFeeSettings } from './components/MarketplaceFeeSettings';
import { JobsBoard } from './components/JobsBoard';
import { OrganizationApplicationsPage } from './components/OrganizationApplicationsPage';
import { LunaPointsPage } from './components/LunaPointsPage';
import { PublicJobsPage } from './components/PublicJobsPage';
import { LoginPage } from './components/LoginPage';
import { ResetPasswordPage } from './components/ResetPasswordPage';
import { AdminAuthModal } from './components/AdminAuthModal';
import { CustomerAssistant } from './components/CustomerAssistant';
import { SupportInbox } from './components/SupportInbox';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import {
  Bug,
  DollarSign,
  Smartphone,
  Layers,
  Sliders,
  FileCheck,
  Users,
  Briefcase,
  ArrowRight,
  ShieldCheck,
  Plus,
  CalendarClock,
  MailCheck,
  Mail,
  CheckCircle2,
  UserPlus,
  ClipboardCheck,
  ClipboardList,
  Home,
  Headset
} from 'lucide-react';

interface MainContentProps {
  onLogout: () => void;
  onRequestAdminAccess: () => void;
}

const adminMobileItems = [
  { tab: 'admin_manager', label: 'PM Ops', icon: ShieldCheck },
  { tab: 'project_tasks', label: 'Tasks', icon: FileCheck },
  { tab: 'support_inbox', label: 'Support', icon: Headset },
  { tab: 'hr', label: 'HR', icon: Users },
  { tab: 'crm', label: 'CRM', icon: Users },
  { tab: 'mass_invites', label: 'Invites', icon: Users },
  { tab: 'profile_information_requests', label: 'Profile Updates', icon: Mail },
  { tab: 'project_operations', label: 'Project Ops', icon: Briefcase },
  { tab: 'payments', label: 'Payments', icon: CalendarClock },
  { tab: 'approval_emails', label: 'Email Log', icon: MailCheck },
  { tab: 'payout_operations', label: 'Payouts', icon: DollarSign },
  { tab: 'referral_operations', label: 'Referrals', icon: UserPlus },
  { tab: 'service_listings', label: 'Listings', icon: Briefcase },
  { tab: 'marketplace_settings', label: 'Marketplace', icon: Briefcase },
  { tab: 'client_submissions', label: 'Reviews', icon: FileCheck },
  { tab: 'client_cycles', label: 'Projects', icon: Briefcase },
  { tab: 'profile_settings', label: 'Settings', icon: Sliders }
] as const;
const adminWorkspaceTabs = new Set<string>([
  'admin_manager',
  'mass_invites',
  'profile_information_requests',
  'crm',
  'project_operations',
  'client_submissions',
  'project_tasks',
  'payments',
  'approval_emails',
  'payout_operations',
  'referral_operations',
  'service_listings',
  'marketplace_settings',
  'client_cycles',
  'hr',
  'support_inbox',
]);

const MainContent: React.FC<MainContentProps> = ({ onLogout, onRequestAdminAccess }) => {
  const {
    role,
    adminAccessLevel,
    hasAdminAccess,
    activeTab,
    setActiveTab,
    activeWorkspaceProjectId,
    setActiveWorkspaceProjectId,
    pendingInviteAcceptanceId,
    dismissInviteAcceptance,
    testerProfile
  } = useApp();

  const isPrimaryClientTab = role === 'client'
    && ['client_submissions', 'client_cycles'].includes(activeTab);
  const hasAdminTabAccess = !adminWorkspaceTabs.has(activeTab)
    || isPrimaryClientTab
    || (hasAdminAccess && canAccessAdminTab(adminAccessLevel, activeTab));
  const hasHrManagementAccess = (role === 'admin' || hasAdminAccess)
    && canAccessAdminTab(adminAccessLevel, 'hr');

  useEffect(() => {
    if (activeTab === 'hr' && !hasHrManagementAccess) {
      setActiveTab(role === 'admin' ? getDefaultAdminTab(adminAccessLevel) : 'home');
      return;
    }
    if (activeTab === 'support_inbox' && !hasAdminAccess) {
      setActiveTab('home');
      return;
    }
    if (activeTab !== 'marketplace' && (
      (role === 'admin' && !canAccessAdminTab(adminAccessLevel, activeTab))
      || (hasAdminAccess && adminWorkspaceTabs.has(activeTab) && !hasAdminTabAccess)
    )) {
      setActiveTab(getDefaultAdminTab(adminAccessLevel));
    }
  }, [activeTab, adminAccessLevel, hasAdminAccess, hasAdminTabAccess, hasHrManagementAccess, role, setActiveTab]);

  const handleMobileNav = (tab: any) => {
    setActiveWorkspaceProjectId(null);
    setActiveTab(tab);
  };
  const openWallet = () => {
    setActiveWorkspaceProjectId(null);
    setActiveTab('wallet');
  };
  const openMarketplaceFooterView = (view?: 'browse' | 'saved' | 'orders' | 'my-services') => {
    const params = new URLSearchParams(window.location.search);
    if (view && view !== 'browse') params.set('marketplaceView', view);
    else params.delete('marketplaceView');
    const query = params.toString();
    window.history.replaceState({}, document.title, `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`);
    setActiveWorkspaceProjectId(null);
    setActiveTab('marketplace');
  };
  const openMarketplaceFooterCategory = (category: string) => {
    const params = new URLSearchParams(window.location.search);
    params.delete('publicBrowse');
    params.delete('marketplaceView');
    params.set('serviceCategory', category);
    params.delete('serviceSearch');
    const query = params.toString();
    window.history.replaceState({}, document.title, `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`);
    setActiveWorkspaceProjectId(null);
    setActiveTab(role === 'admin' ? 'marketplace' : 'home');
    window.dispatchEvent(new CustomEvent('connectfy-marketplace-search-updated', { detail: '' }));
    window.dispatchEvent(new CustomEvent('connectfy-marketplace-search', { detail: '' }));
    window.dispatchEvent(new CustomEvent('connectfy-marketplace-category', { detail: category }));
    window.dispatchEvent(new CustomEvent('connectfy-marketplace-view', { detail: 'browse' }));
  };
  const returnToMarketplaceHome = () => {
    const params = new URLSearchParams(window.location.search);
    for (const key of ['publicBrowse', 'serviceSearch', 'serviceCategory', 'marketplaceView', 'marketplaceService', 'marketplaceMessage', 'marketplace']) {
      params.delete(key);
    }
    const query = params.toString();
    window.history.replaceState({}, document.title, `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`);
    setActiveWorkspaceProjectId(null);
    setActiveTab(role === 'admin' ? 'admin_manager' : 'home');
    window.dispatchEvent(new Event('connectfy-marketplace-home-request'));
  };
  const isMarketplaceHome = role !== 'admin'
    && activeTab === 'home'
    && !activeWorkspaceProjectId;
  const mainContentClass = isMarketplaceHome
    ? 'flex-1 w-full min-w-0 overflow-x-clip bg-white text-slate-800'
    : activeTab === 'marketplace' || activeTab === 'messages' || activeTab === 'jobs' || activeTab === 'job_applications' || activeTab === 'luna_points'
      ? `flex-1 max-w-none w-full mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-8 pb-24 md:pb-8 min-w-0 overflow-x-clip bg-[#f7f7f7] text-slate-800 ${role === 'admin' ? 'md:ml-64 md:w-[calc(100%-16rem)]' : 'md:ml-0 md:w-full'}`
    : activeTab === 'projects'
      ? `flex-1 max-w-none w-full mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-8 pb-24 md:pb-8 min-w-0 overflow-x-clip bg-[#f7f7f7] text-slate-800 ${role === 'admin' ? 'md:ml-64 md:w-[calc(100%-16rem)]' : 'md:ml-0 md:w-full'}`
    : activeTab === 'profile_settings'
      ? `flex-1 max-w-none w-full mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-8 pb-24 md:pb-8 min-w-0 overflow-x-hidden bg-[#f7f7f7] text-slate-800 ${role === 'admin' ? 'md:ml-64 md:w-[calc(100%-16rem)]' : 'md:ml-0 md:w-full'}`
    : `flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-8 pb-24 md:pb-8 min-w-0 overflow-x-hidden bg-[#f7f7f7] text-slate-800 ${role === 'admin' ? 'md:ml-64 md:w-[calc(100%-16rem)]' : 'md:ml-0 md:w-full'}`;
  return (
    <div className="theme-shell min-h-screen w-full max-w-[100vw] overflow-x-clip bg-[#f7f7f7] text-slate-900 flex flex-col font-sans selection:bg-[#1DBF73] selection:text-white">
      <div className="fixed inset-x-0 top-0 z-40 w-full">
        <Navbar onOpenWallet={openWallet} onLogout={onLogout} onRequestAdminAccess={onRequestAdminAccess} />
      </div>

      <div className={isMarketplaceHome ? 'marketplace-home-top-spacer shrink-0' : 'h-14 shrink-0 sm:h-16'} aria-hidden="true" />

      {/* Main Container with responsive padding and mobile bottom nav space */}
      <main className={mainContentClass}>
        {/* If Active Workspace is open */}
        {activeWorkspaceProjectId && (role !== 'admin' || adminAccessLevel !== 'reviewer') ? (
          <TestWorkspace
            projectId={activeWorkspaceProjectId}
            onBack={() => setActiveWorkspaceProjectId(null)}
          />
        ) : activeTab === 'profile_settings' ? (
          <ProfileSettings
            onBack={() => {
              if (role === 'tester' || role === 'client') setActiveTab('home');
              else if (role === 'admin') setActiveTab('admin_manager');
              else setActiveTab('client_submissions');
            }}
          />
        ) : activeTab === 'hr' ? (
          hasHrManagementAccess ? <HRSection /> : null
        ) : activeTab === 'marketplace' ? (
          <FreelancerMarketplace />
        ) : activeTab === 'messages' ? (
          <MessagesPage />
        ) : activeTab === 'jobs' ? (
          <JobsBoard onManageApplicants={jobId => {
            const params = new URLSearchParams(window.location.search);
            params.set('applicationJob', jobId);
            const query = params.toString();
            window.history.replaceState({}, document.title, `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`);
            setActiveTab('job_applications');
          }} />
        ) : activeTab === 'job_applications' ? (
          <OrganizationApplicationsPage />
        ) : role === 'tester' && activeTab === 'luna_points' ? (
          <LunaPointsPage />
        ) : role === 'tester' && activeTab === 'wallet' ? (
          <WalletModal isOpen isPage onClose={() => setActiveTab('home')} />
        ) : activeTab === 'home' && role !== 'admin' ? (
          <MarketplaceHome />
        ) : activeTab === 'marketplace_settings' && hasAdminAccess && adminAccessLevel === 'super_admin' ? (
          <MarketplaceFeeSettings />
        ) : activeTab === 'support_inbox' && hasAdminAccess && hasAdminTabAccess ? (
          <SupportInbox />
        ) : role === 'tester' && activeTab === 'ambassador' ? (
          <AmbassadorDashboard />
        ) : role === 'admin' && !canAccessAdminTab(adminAccessLevel, activeTab) ? (
          <ClientDashboard reviewOnly={adminAccessLevel === 'reviewer'} />
        ) : hasAdminAccess && hasAdminTabAccess
          && ['client_submissions', 'client_cycles'].includes(activeTab) ? (
          <ClientDashboard reviewOnly={adminAccessLevel === 'reviewer' && activeTab === 'client_submissions'} />
        ) : (activeTab === 'admin_manager' || role === 'admin')
          && (role === 'admin' || hasAdminAccess) ? (
          activeTab === 'crm' ? (
            <CRMSection />
          ) : activeTab === 'project_operations' ? (
            <ProjectOperationsSection />
          ) : activeTab === 'project_tasks' ? (
            <ProjectManagerActivity />
          ) : activeTab === 'mass_invites' ? (
            <MassInviteSection />
          ) : activeTab === 'profile_information_requests' ? (
            <ProfileInformationRequestsSection />
          ) : activeTab === 'payout_operations' ? (
            <PayoutOperationsSection />
          ) : activeTab === 'referral_operations' ? (
            <AdminReferralOperationsSection />
          ) : activeTab === 'payments' ? (
            <PaymentsSection />
          ) : activeTab === 'approval_emails' ? (
            <ApprovalEmailLogSection />
          ) : activeTab === 'service_listings' ? (
            <AdminProjectManager />
          ) : activeTab === 'projects' ? (
            <ProjectBoard
              onOpenWorkspace={(projId) => setActiveWorkspaceProjectId(projId)}
            />
          ) : activeTab === 'client_submissions' ||
            activeTab === 'client_cycles' ? (
              <ClientDashboard reviewOnly={adminAccessLevel === 'reviewer'} />
          ) : (
            <AdminProjectManager />
          )
        ) : role === 'tester' ? (
          activeTab === 'tasks' ? (
            <FreelancerPipeline
              onOpenWorkspace={(projId) => setActiveWorkspaceProjectId(projId)}
              onOpenWallet={openWallet}
              onBrowseProjects={() => setActiveTab('projects')}
            />
          ) : (
            <ProjectBoard
              onOpenWorkspace={(projId) => setActiveWorkspaceProjectId(projId)}
            />
          )
        ) : (
          <ClientDashboard />
        )}
      </main>

      {/* Dedicated Mobile Bottom Navigation Bar (md:hidden) */}
      <nav className={`theme-mobile-nav md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-lg border-t border-[#e4e5e7] px-2 py-1 shadow-lg ${isMarketplaceHome ? 'hidden' : ''}`}>
        <div className={hasAdminAccess || role === 'admin'
          ? 'flex items-center justify-start gap-1 overflow-x-auto [&>button]:min-w-[4.5rem] [&>button]:shrink-0'
          : 'flex items-center justify-start gap-1 overflow-x-auto [&>button]:min-w-[4.25rem] [&>button]:shrink-0'}>
          {role === 'tester' ? (
            <>
              <button
                onClick={() => handleMobileNav('home')}
                className={`flex flex-col items-center justify-center flex-1 py-1.5 min-h-[48px] rounded-xl transition ${
                  activeTab === 'home' ? 'text-[#00A3E0] font-bold' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Home className="w-5 h-5" />
                <span className="text-[10px] mt-0.5">Home</span>
              </button>
              {/* Projects Tab */}
              <button
                onClick={() => handleMobileNav('projects')}
                className={`flex flex-col items-center justify-center flex-1 py-1.5 min-h-[48px] rounded-xl transition ${
                  activeTab === 'projects' && !activeWorkspaceProjectId
                    ? 'text-[#00A3E0] font-bold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Bug className="w-5 h-5" />
                <span className="text-[10px] mt-0.5">Projects</span>
              </button>

              <button
                onClick={() => handleMobileNav('jobs')}
                className={`flex flex-col items-center justify-center flex-1 py-1.5 min-h-[48px] rounded-xl transition ${
                  activeTab === 'jobs' || activeTab === 'job_applications' ? 'text-[#00A3E0] font-bold' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Briefcase className="w-5 h-5" />
                <span className="text-[10px] mt-0.5">Jobs</span>
              </button>

              <button
                onClick={() => handleMobileNav('marketplace')}
                className={`flex flex-col items-center justify-center flex-1 py-1.5 min-h-[48px] rounded-xl transition ${
                  activeTab === 'marketplace' ? 'text-[#00A3E0] font-bold' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Briefcase className="w-5 h-5" />
                <span className="text-[10px] mt-0.5">Services</span>
              </button>
              <button
                onClick={() => handleMobileNav('messages')}
                className={`flex flex-col items-center justify-center flex-1 py-1.5 min-h-[48px] rounded-xl transition ${
                  activeTab === 'messages' ? 'text-[#00A3E0] font-bold' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Mail className="w-5 h-5" />
                <span className="text-[10px] mt-0.5">Messages</span>
              </button>

              {/* My Tasks / Pipeline Tab */}
              <button
                onClick={() => handleMobileNav('tasks')}
                className={`flex flex-col items-center justify-center flex-1 py-1.5 min-h-[48px] rounded-xl transition ${
                  activeTab === 'tasks' && !activeWorkspaceProjectId
                    ? 'text-[#00A3E0] font-bold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Layers className="w-5 h-5" />
                <span className="text-[10px] mt-0.5">Pipeline</span>
              </button>

              <button
                onClick={() => handleMobileNav('ambassador')}
                className={`flex flex-col items-center justify-center flex-1 py-1.5 min-h-[48px] rounded-xl transition ${
                  activeTab === 'ambassador'
                    ? 'text-[#00A3E0] font-bold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <UserPlus className="w-5 h-5" />
                <span className="text-[10px] mt-0.5">Refer</span>
              </button>

              {/* Wallet Tab */}
              <button
                onClick={openWallet}
                className="flex flex-col items-center justify-center flex-1 py-1.5 min-h-[48px] text-emerald-400 hover:text-emerald-300 rounded-xl transition"
              >
                <DollarSign className="w-5 h-5" />
                <span className="text-[10px] mt-0.5 font-bold">
                  ${testerProfile.availableBalance.toFixed(0)}
                </span>
              </button>

              {/* Profile & Fleet Tab */}
              <button
                onClick={() => handleMobileNav('profile_settings')}
                className={`flex flex-col items-center justify-center flex-1 py-1.5 min-h-[48px] rounded-xl transition ${
                  activeTab === 'profile_settings'
                    ? 'text-[#00A3E0] font-bold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Sliders className="w-5 h-5" />
                <span className="text-[10px] mt-0.5">Profile</span>
              </button>
              {hasAdminAccess && adminMobileItems
                .filter(({ tab }) =>
                  canAccessAdminTab(adminAccessLevel, tab)
                  && !['profile_settings', 'client_submissions', 'client_cycles'].includes(tab)
                )
                .map(({ tab, label, icon: Icon }) => (
                  <button
                    key={`additional-${tab}`}
                    onClick={() => handleMobileNav(tab)}
                    className={`flex flex-col items-center justify-center flex-1 py-1.5 min-h-[48px] rounded-xl transition ${
                      activeTab === tab
                        ? 'text-[#00A3E0] font-bold'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                    <span className="text-[10px] mt-0.5">
                      {tab === 'project_tasks' && adminAccessLevel === 'super_admin' ? 'Team Activity' : label}
                    </span>
                  </button>
                ))}
            </>
          ) : role === 'admin' ? (
            adminMobileItems
              .filter(({ tab }) => canAccessAdminTab(adminAccessLevel, tab))
              .map(({ tab, label, icon: Icon }) => (
                <button
                  key={tab}
                  onClick={() => handleMobileNav(tab)}
                  className={`flex flex-col items-center justify-center flex-1 py-1.5 min-h-[48px] rounded-xl transition ${
                    activeTab === tab
                      ? 'text-[#00A3E0] font-bold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  <span className="text-[10px] mt-0.5">
                    {tab === 'project_tasks' && adminAccessLevel === 'super_admin' ? 'Team Activity' : label}
                  </span>
                </button>
              ))
          ) : (
            <>
              <button
                onClick={() => handleMobileNav('home')}
                className={`flex flex-col items-center justify-center flex-1 py-1.5 min-h-[48px] rounded-xl transition ${
                  activeTab === 'home' ? 'text-[#00A3E0] font-bold' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Home className="w-5 h-5" />
                <span className="text-[10px] mt-0.5">Home</span>
              </button>
              <button
                onClick={() => handleMobileNav('jobs')}
                className={`flex flex-col items-center justify-center flex-1 py-1.5 min-h-[48px] rounded-xl transition ${
                  activeTab === 'jobs' || activeTab === 'job_applications' ? 'text-[#00A3E0] font-bold' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Briefcase className="w-5 h-5" />
                <span className="text-[10px] mt-0.5">Jobs</span>
              </button>
              <button
                onClick={() => handleMobileNav('marketplace')}
                className={`flex flex-col items-center justify-center flex-1 py-1.5 min-h-[48px] rounded-xl transition ${
                  activeTab === 'marketplace' ? 'text-[#00A3E0] font-bold' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Briefcase className="w-5 h-5" />
                <span className="text-[10px] mt-0.5">Services</span>
              </button>
              <button
                onClick={() => handleMobileNav('messages')}
                className={`flex flex-col items-center justify-center flex-1 py-1.5 min-h-[48px] rounded-xl transition ${
                  activeTab === 'messages' ? 'text-[#00A3E0] font-bold' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Mail className="w-5 h-5" />
                <span className="text-[10px] mt-0.5">Messages</span>
              </button>

              {/* Submissions Tab */}
              <button
                onClick={() => handleMobileNav('client_submissions')}
                className={`flex flex-col items-center justify-center flex-1 py-1.5 min-h-[48px] rounded-xl transition ${
                  activeTab === 'client_submissions'
                    ? 'text-[#00A3E0] font-bold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <FileCheck className="w-5 h-5" />
                <span className="text-[10px] mt-0.5">Reviews</span>
              </button>

              {/* Cycles Tab */}
              <button
                onClick={() => handleMobileNav('client_cycles')}
                className={`flex flex-col items-center justify-center flex-1 py-1.5 min-h-[48px] rounded-xl transition ${
                  activeTab === 'client_cycles'
                    ? 'text-[#00A3E0] font-bold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Briefcase className="w-5 h-5" />
                <span className="text-[10px] mt-0.5">Cycles</span>
              </button>

              {/* Settings Tab */}
              <button
                onClick={() => handleMobileNav('profile_settings')}
                className={`flex flex-col items-center justify-center flex-1 py-1.5 min-h-[48px] rounded-xl transition ${
                  activeTab === 'profile_settings'
                    ? 'text-[#00A3E0] font-bold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Sliders className="w-5 h-5" />
                <span className="text-[10px] mt-0.5">Org</span>
              </button>
            </>
          )}
        </div>
      </nav>

      {pendingInviteAcceptanceId && (
        <InviteAcceptanceDialog
          applicationId={pendingInviteAcceptanceId}
          onDismiss={dismissInviteAcceptance}
        />
      )}

      <footer className={`landing-footer trainluna-footer connectfy-app-footer ${!isMarketplaceHome ? 'connectfy-app-footer-with-mobile-nav' : ''} ${role === 'admin' ? 'md:ml-64 md:w-[calc(100%-16rem)]' : 'w-full'}`}>
        <div className="trainluna-footer-card">
          <div className="landing-container landing-footer-columns trainluna-footer-columns">
            <div className="trainluna-footer-brand">
              <button type="button" className="landing-logo trainluna-footer-logo" onClick={returnToMarketplaceHome}>
                <span>trainluna</span><i>.</i>
              </button>
              <p>Connecting clients with skilled freelancers and meaningful project work.</p>
            </div>
            <div>
              <h3>Discover</h3>
              <ul>
                <li><button type="button" onClick={() => openMarketplaceFooterView('browse')}>Browse services</button></li>
                <li><button type="button" onClick={() => openMarketplaceFooterView(role === 'tester' ? 'my-services' : 'saved')}>
                  {role === 'tester' ? 'My services' : 'Saved services'}
                </button></li>
              </ul>
            </div>
            <div>
              <h3>Your work</h3>
              <ul>
                {role === 'tester' && <li><button type="button" onClick={() => setActiveTab('tasks')}>My work</button></li>}
                <li><button type="button" onClick={() => openMarketplaceFooterView('orders')}>Orders</button></li>
                <li><button type="button" onClick={() => setActiveTab('profile_settings')}>Profile settings</button></li>
              </ul>
            </div>
            <div>
              <h3>Business services</h3>
              <ul>
                <li><button type="button" onClick={() => openMarketplaceFooterCategory('Software QA')}>Software QA</button></li>
                <li><button type="button" onClick={() => openMarketplaceFooterCategory('UX Research')}>UX Research</button></li>
                <li><button type="button" onClick={() => openMarketplaceFooterCategory('Voice & Data Collection')}>Voice &amp; Data Collection</button></li>
                <li><button type="button" onClick={() => openMarketplaceFooterCategory('Web Development')}>Web Development</button></li>
                <li><button type="button" onClick={() => openMarketplaceFooterCategory('Graphics & Design')}>Graphics &amp; Design</button></li>
                <li><button type="button" onClick={() => openMarketplaceFooterCategory('Digital Marketing')}>Digital Marketing</button></li>
              </ul>
            </div>
          </div>
          <div className="landing-container trainluna-footer-bottom">
            <nav className="trainluna-footer-legal" aria-label="Legal">
              <a href="/terms">Terms &amp; Conditions</a>
              <a href="/privacy">Privacy Policy</a>
            </nav>
            <span className="trainluna-footer-copyright">© Trainluna 2026. All rights reserved.</span>
            <div className="trainluna-footer-locale" aria-label="Language English, seller-set listing currencies">
              <span>English</span>
              <strong>Global pricing</strong>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
};
const InviteAcceptanceDialog: React.FC<{ applicationId: string; onDismiss: () => void }> = ({ applicationId, onDismiss }) => {
  const { applications, projects, testerProfile, completeInviteAcceptance, setActiveTab } = useApp();
  const application = applications.find((item) => item.id === applicationId);
  const project = application && projects.find((item) => item.id === application.projectId);
  const [details, setDetails] = useState<InviteProfileDetails>({
    uTestId: testerProfile.uTestId || '',
    legalName: testerProfile.legalName || '',
    dateOfBirth: testerProfile.dateOfBirth || '',
    uTestEmail: testerProfile.uTestEmail || testerProfile.email || '',
    phone: testerProfile.phone || '',
    ageRange: testerProfile.ageRange || '18-25',
    country: testerProfile.country || '',
    smartphone: testerProfile.smartphone || '',
    hasValidId: Boolean(testerProfile.hasValidId),
    willingVoiceRecording: Boolean(testerProfile.willingVoiceRecording),
    uTestAccountScreenshotUrl: testerProfile.uTestAccountScreenshotUrl || ''
  });
  const [isSaving, setIsSaving] = useState(false);
  const [isUploadingScreenshot, setIsUploadingScreenshot] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    setDetails({
      uTestId: testerProfile.uTestId || '',
      legalName: testerProfile.legalName || '',
      dateOfBirth: testerProfile.dateOfBirth || '',
      uTestEmail: testerProfile.uTestEmail || testerProfile.email || '',
      phone: testerProfile.phone || '',
      ageRange: testerProfile.ageRange || '18-25',
      country: testerProfile.country || '',
      smartphone: testerProfile.smartphone || '',
      hasValidId: Boolean(testerProfile.hasValidId),
      willingVoiceRecording: Boolean(testerProfile.willingVoiceRecording),
      uTestAccountScreenshotUrl: testerProfile.uTestAccountScreenshotUrl || ''
    });
  }, [applicationId, testerProfile]);

  if (!application || !project) return null;

  const dismiss = () => {
    onDismiss();
    setActiveTab('tasks');
    const params = new URLSearchParams(window.location.search);
    params.delete('application');
    params.delete('accept');
    const query = params.toString();
    window.history.replaceState({}, document.title, `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setIsSaving(true);
    setErrorMessage('');
    try {
      await completeInviteAcceptance(applicationId, details);
      const params = new URLSearchParams(window.location.search);
      params.delete('application');
      params.delete('accept');
      const query = params.toString();
      window.history.replaceState({}, document.title, `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Unable to save your details and accept the invitation.');
    } finally {
      setIsSaving(false);
    }
  };

  const updateField = (field: keyof InviteProfileDetails) =>
    (event: React.ChangeEvent<HTMLInputElement>) => setDetails((previous) => ({ ...previous, [field]: event.target.value }));

  const handleScreenshotUpload = async (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMessage('Choose an image file showing your uTest account.');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setErrorMessage('The screenshot must be 8 MB or smaller.');
      return;
    }
    if (!isCloudinaryConfigured) {
      setErrorMessage('Screenshot upload is unavailable right now. Please contact support.');
      return;
    }

    setIsUploadingScreenshot(true);
    setErrorMessage('');
    try {
      const uploaded = await uploadToCloudinary(file);
      setDetails((previous) => ({ ...previous, uTestAccountScreenshotUrl: uploaded.secure_url }));
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Unable to upload the uTest account screenshot.');
    } finally {
      setIsUploadingScreenshot(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-slate-950/70 p-4">
      <div className="my-auto max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl sm:p-7">
        <div className="mb-5">
          <p className="text-xs font-bold uppercase tracking-wider text-[#007AFF]">Project invitation</p>
          <h2 className="mt-1 text-xl font-black text-slate-900">Complete your tester details</h2>
          <p className="mt-2 text-sm text-slate-600">
            To accept <strong>{project.title}</strong>, confirm the information below. Your profile details are prefilled where available.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-1.5 text-xs font-semibold text-slate-700">
              <span>uTest ID</span>
              <input required value={details.uTestId} onChange={updateField('uTestId')} className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-[#007AFF]" />
            </label>
            <label className="space-y-1.5 text-xs font-semibold text-slate-700">
              <span>Full name as shown on your ID</span>
              <input required value={details.legalName} onChange={updateField('legalName')} autoComplete="name" className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-[#007AFF]" />
            </label>
            <label className="space-y-1.5 text-xs font-semibold text-slate-700">
              <span>Date of birth</span>
              <input required type="date" max={new Date().toISOString().slice(0, 10)} value={details.dateOfBirth} onChange={updateField('dateOfBirth')} className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-[#007AFF]" />
            </label>
            <label className="space-y-1.5 text-xs font-semibold text-slate-700">
              <span>Email address</span>
              <input required type="email" autoComplete="email" value={details.uTestEmail} onChange={updateField('uTestEmail')} className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-[#007AFF]" />
            </label>
            <label className="space-y-1.5 text-xs font-semibold text-slate-700">
              <span>Age range</span>
              <select required value={details.ageRange} onChange={(event) => setDetails((previous) => ({ ...previous, ageRange: event.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-[#007AFF]">
                <option value="18-25">18-25</option>
                <option value="26-39">26-39</option>
                <option value="40-59">40-59</option>
                <option value="60+">60+</option>
              </select>
            </label>
            <label className="space-y-1.5 text-xs font-semibold text-slate-700">
              <span>Country</span>
              <input required value={details.country} onChange={updateField('country')} autoComplete="country-name" className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-[#007AFF]" />
            </label>
            <label className="space-y-1.5 text-xs font-semibold text-slate-700 sm:col-span-2">
              <span>Smartphone / device used for this project</span>
              <input required value={details.smartphone} onChange={updateField('smartphone')} placeholder="e.g. iPhone 15 Pro (iOS 17.5)" className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-[#007AFF]" />
            </label>
            <label className="space-y-1.5 text-xs font-semibold text-slate-700 sm:col-span-2">
              <span>Phone number where we can reach you</span>
              <input required type="tel" autoComplete="tel" value={details.phone} onChange={updateField('phone')} className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-[#007AFF]" />
            </label>
          </div>

          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <label className="block space-y-1.5 text-xs font-semibold text-slate-700">
              <span>uTest account screenshot <span className="text-rose-600">*</span></span>
              <span className="block font-normal text-slate-500">Show your uTest profile or account ID. Crop out passwords, recovery codes, and payment details. Image files up to 8 MB.</span>
              <input
                type="file"
                accept="image/*"
                onChange={(event) => {
                  void handleScreenshotUpload(event.target.files?.[0]);
                  event.currentTarget.value = '';
                }}
                disabled={isUploadingScreenshot || isSaving}
                className="block w-full text-xs text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-white file:px-3 file:py-2 file:font-semibold file:text-slate-700 file:ring-1 file:ring-slate-300 disabled:opacity-60"
              />
            </label>
            {isUploadingScreenshot && <p className="text-xs font-medium text-sky-700">Uploading screenshot…</p>}
            {details.uTestAccountScreenshotUrl && (
              <div className="flex items-center gap-3 rounded-lg border border-emerald-200 bg-white p-2">
                <img src={details.uTestAccountScreenshotUrl} alt="Uploaded uTest account screenshot preview" className="h-14 w-20 rounded border border-slate-200 object-cover" />
                <span className="min-w-0 flex-1 text-xs font-semibold text-emerald-800">Screenshot uploaded</span>
                <a href={details.uTestAccountScreenshotUrl} target="_blank" rel="noreferrer" className="text-xs font-semibold text-sky-700 underline">View</a>
              </div>
            )}
          </div>

          <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
            <label className="flex items-start gap-2">
              <input required type="checkbox" checked={details.hasValidId} onChange={(event) => setDetails((previous) => ({ ...previous, hasValidId: event.target.checked }))} className="mt-0.5 h-4 w-4 accent-[#007AFF]" />
              I have a valid government-issued ID available and understand that ID verification is required to participate.
            </label>
            <label className="flex items-start gap-2">
              <input required type="checkbox" checked={details.willingVoiceRecording} onChange={(event) => setDetails((previous) => ({ ...previous, willingVoiceRecording: event.target.checked }))} className="mt-0.5 h-4 w-4 accent-[#007AFF]" />
              I am willing to complete short voice recordings, including recordings in quiet and normal/noisy environments.
            </label>
          </div>

          {errorMessage && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{errorMessage}</p>}

          <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
            <button type="button" onClick={dismiss} disabled={isSaving || isUploadingScreenshot} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
              Not now
            </button>
            <button type="submit" disabled={isSaving || isUploadingScreenshot || !details.uTestAccountScreenshotUrl} className="rounded-lg bg-[#007AFF] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#0066EE] disabled:opacity-50">
              {isUploadingScreenshot ? 'Uploading screenshot…' : isSaving ? 'Saving…' : 'Save details & accept invite'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

const MARKETPLACE_HOME_MIGRATION_KEY = 'connectfy_fiverr_home_v3';

export default function App() {
  return (
    <AppProvider>
      <AppExperience />
      <CustomerAssistant />
    </AppProvider>
  );
}

const AppExperience: React.FC = () => {
  const { setRole, setAdminAccessLevel, role, applications, acceptInvite, testerProfile, activeTab, setActiveTab, setActiveWorkspaceProjectId, pendingInviteAcceptanceId } = useApp();
  const [screen, setScreen] = useState<'landing' | 'jobs' | 'login' | 'reset' | 'app'>('landing');
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [signupAccountType, setSignupAccountType] = useState<'tester' | 'client'>('tester');
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [isAdminAuthOpen, setIsAdminAuthOpen] = useState(false);
  const isLocalOrigin = ['localhost', '127.0.0.1', '::1', '[::1]'].includes(window.location.hostname);
  const appUrl = (
    import.meta.env.DEV || isLocalOrigin
      ? window.location.origin
      : import.meta.env.VITE_APP_URL || window.location.origin || 'http://localhost:5173'
  ).replace(/\/$/, '');
  const isRecoveryUrl = () => {
    const currentUrl = window.location.href;
    const hrefLower = currentUrl.toLowerCase();
    const path = window.location.pathname.toLowerCase();
    const hasRecoveryToken = /(?:[?#].*|^).*?(?:type=recovery|access_token=|refresh_token=)/i.test(currentUrl);

    return path.startsWith('/reset-password')
      || hrefLower.includes('reset=true')
      || hrefLower.includes('type=recovery')
      || hasRecoveryToken;
  };

  useEffect(() => {
    const handleSupportSignInRequest = () => {
      setAuthMode('login');
      setScreen('login');
    };
    window.addEventListener('trainluna-open-login', handleSupportSignInRequest);
    return () => window.removeEventListener('trainluna-open-login', handleSupportSignInRequest);
  }, []);

  const syncScreenFromUrl = () => {
    if (isRecoveryUrl()) {
      setScreen('reset');
      return;
    }

    if (screen === 'reset') {
      setScreen('login');
    }
  };

  useEffect(() => {
    syncScreenFromUrl();
  }, []);

  useEffect(() => {
    if (!isAuthLoading && screen === 'landing' && new URLSearchParams(window.location.search).get('publicJobs') === '1') {
      setScreen('jobs');
    }
  }, [isAuthLoading, screen]);

  useEffect(() => {
    if (screen !== 'app' || isAuthLoading || localStorage.getItem(MARKETPLACE_HOME_MIGRATION_KEY) !== 'done') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('browseJobs') !== '1') return;
    params.delete('browseJobs');
    params.delete('publicJobs');
    const query = params.toString();
    window.history.replaceState({}, document.title, `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`);
    setActiveTab('jobs');
  }, [isAuthLoading, screen, setActiveTab]);

  useEffect(() => {
    if (screen !== 'app' || isAuthLoading || localStorage.getItem(MARKETPLACE_HOME_MIGRATION_KEY) === 'done') return;
    const params = new URLSearchParams(window.location.search);

    if (params.has('application') || params.has('settings')) {
      localStorage.setItem(MARKETPLACE_HOME_MIGRATION_KEY, 'done');
      return;
    }

    if (params.get('browseJobs') === '1') {
      setActiveTab('jobs');
      params.delete('browseJobs');
      params.delete('publicJobs');
      const query = params.toString();
      window.history.replaceState({}, document.title, `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`);
    } else if (params.has('project')) {
      setActiveTab('projects');
    } else if (params.has('marketplaceService') || params.get('marketplace') === '1') {
      setActiveTab('marketplace');
    } else {
      setActiveTab(role === 'admin' ? 'marketplace' : 'home');
    }
    localStorage.setItem(MARKETPLACE_HOME_MIGRATION_KEY, 'done');
  }, [activeTab, isAuthLoading, role, screen, setActiveTab]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const applicationId = params.get('application');
    const shouldAccept = params.get('accept') === '1';
    if (!applicationId || !shouldAccept) return;
    if (!isAuthLoading && screen === 'landing') {
      setAuthMode('login');
      setScreen('login');
      return;
    }
    if (screen !== 'app' || !testerProfile.id || pendingInviteAcceptanceId === applicationId) return;

    const application = applications.find((item) => item.id === applicationId);
    if (!application || application.testerId !== testerProfile.id) return;

    void acceptInvite(application.id).then((accepted) => {
      if (!accepted) return;
      params.delete('application');
      params.delete('accept');
      const query = params.toString();
      window.history.replaceState({}, document.title, `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`);
    });
  }, [applications, acceptInvite, testerProfile.id, screen, isAuthLoading, pendingInviteAcceptanceId]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const requestedSettingsTab = params.get('settings');
    if (requestedSettingsTab === 'utest') {
      setActiveTab('profile_settings');
      params.delete('settings');
      const query = params.toString();
      window.history.replaceState({}, document.title, `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`);
    }
  }, [setActiveTab]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.has('project')) setActiveTab('projects');
  }, [setActiveTab]);

  useEffect(() => {
    if (screen !== 'app') return;
    const params = new URLSearchParams(window.location.search);
    if (params.has('conversationId')) {
      setActiveTab('messages');
      return;
    }
    if (params.get('marketplace') !== '1') return;
    setActiveTab('marketplace');
    params.delete('marketplace');
    const query = params.toString();
    window.history.replaceState({}, document.title, `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`);
  }, [screen, setActiveTab]);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setIsAuthLoading(false);
      return;
    }
    const client = supabase;
    const syncSession = async (session: { user: { id: string } } | null) => {
      if (isRecoveryUrl()) {
        setScreen('reset');
        setIsAuthLoading(false);
        return;
      }

      if (!session) {
        setScreen(current => current === 'app' ? 'landing' : current);
        setIsAuthLoading(false);
        return;
      }

      setScreen('app');
      if (session) {
        const callbackParams = new URLSearchParams(window.location.search);
        const signupType = callbackParams.get('signup_type');
        if (signupType === 'tester' || signupType === 'client') {
          const organizationName = callbackParams.get('signup_company')?.trim() || null;
          const { error: accountTypeError } = await client.rpc('complete_signup_account_type', {
            p_account_type: signupType,
            p_organization_name: signupType === 'client' ? organizationName : null
          });
          if (accountTypeError) {
            console.error('Unable to finish account setup:', accountTypeError);
          } else {
            setRole(signupType);
            setActiveTab(signupType === 'client' ? 'jobs' : 'home');
          }
          callbackParams.delete('signup_type');
          callbackParams.delete('signup_company');
          const query = callbackParams.toString();
          window.history.replaceState({}, document.title, `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`);
        }
        if (callbackParams.get('oauth_signup') === '1') {
          const referralCode = callbackParams.get('ref')?.trim().toUpperCase();
          if (referralCode) {
            const { error: referralError } = await client.rpc('link_google_signup_referral', {
              p_referral_code: referralCode
            });
            if (referralError) {
              console.error('Unable to record Google signup referral:', referralError);
            } else {
              callbackParams.delete('oauth_signup');
              callbackParams.delete('ref');
              const query = callbackParams.toString();
              window.history.replaceState({}, document.title, `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`);
            }
          } else {
            callbackParams.delete('oauth_signup');
            const query = callbackParams.toString();
            window.history.replaceState({}, document.title, `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`);
          }
        }

      }
      setIsAuthLoading(false);
    };
    client.auth.getSession().then(({ data }) => void syncSession(data.session));
    const { data: listener } = client.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY' || event === 'SIGNED_IN' && isRecoveryUrl()) {
        setScreen('reset');
        setIsAuthLoading(false);
        return;
      }
      void syncSession(session);
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  const resetLocalUserState = () => {
    localStorage.removeItem('utest_crowdqa_role');
    localStorage.removeItem('utest_crowdqa_accountRole');
    localStorage.removeItem('utest_crowdqa_adminAccessLevel');
    localStorage.removeItem('utest_crowdqa_testerProfile');
    localStorage.removeItem('utest_crowdqa_clientProfile');
    localStorage.removeItem('utest_crowdqa_projects');
    localStorage.removeItem('utest_crowdqa_applications');
    localStorage.removeItem('utest_crowdqa_bugReports');
    localStorage.removeItem('utest_crowdqa_taskSubmissions');
    localStorage.removeItem('utest_crowdqa_notifications');
    localStorage.removeItem('utest_crowdqa_walletTransactions');
    localStorage.removeItem('utest_crowdqa_activeTab');
  };

  const handleLandingApply = (projectId?: string, accountType: 'tester' | 'client' = 'tester') => {
    if (projectId) {
      const params = new URLSearchParams(window.location.search);
      params.set('project', projectId);
      params.set('apply', '1');
      window.history.replaceState({}, document.title, `${window.location.pathname}?${params.toString()}${window.location.hash}`);
    }
    setSignupAccountType(accountType);
    setAuthMode('signup');
    setScreen('login');
  };

  const handleBrowseJobs = () => {
    const params = new URLSearchParams(window.location.search);
    params.set('publicJobs', '1');
    const query = params.toString();
    window.history.replaceState({}, document.title, `${window.location.pathname}?${query}${window.location.hash}`);
    setScreen('jobs');
  };

  const handleSignInToApplyForJob = (mode: 'login' | 'signup' = 'login', accountType: 'tester' | 'client' = 'tester') => {
    const params = new URLSearchParams(window.location.search);
    params.delete('publicJobs');
    params.set('browseJobs', '1');
    const query = params.toString();
    window.history.replaceState({}, document.title, `${window.location.pathname}?${query}${window.location.hash}`);
    setSignupAccountType(accountType);
    setAuthMode(mode);
    setScreen('login');
  };

  const handleMarketplaceRequest = (serviceId: string) => {
    const params = new URLSearchParams(window.location.search);
    params.set('marketplace', '1');
    params.set('marketplaceService', serviceId);
    window.history.replaceState({}, document.title, `${window.location.pathname}?${params.toString()}${window.location.hash}`);
    setAuthMode('login');
    setScreen('login');
  };

  const handleMarketplaceMessage = (serviceId: string) => {
    const params = new URLSearchParams(window.location.search);
    params.set('marketplace', '1');
    params.set('marketplaceService', serviceId);
    params.set('marketplaceMessage', '1');
    window.history.replaceState({}, document.title, `${window.location.pathname}?${params.toString()}${window.location.hash}`);
    setAuthMode('login');
    setScreen('login');
  };

  const handleLogin = async (email: string, password: string) => {
    if (!isSupabaseConfigured || !supabase) throw new Error('Authentication is not configured. Add your Supabase URL and anon key to .env.local.');
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
    if (error) throw error;
    const params = new URLSearchParams(window.location.search);
    const returnToMarketplace = params.get('marketplace') === '1';
    const returnToJobs = params.get('browseJobs') === '1';
    const returnToProject = Boolean(params.get('project') && (params.get('apply') === '1' || params.get('reapply') === '1'));
    params.delete('marketplace');
    const query = params.toString();
    window.history.replaceState({}, document.title, `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`);
    resetLocalUserState();
    setActiveTab(returnToJobs ? 'jobs' : returnToProject && !returnToMarketplace ? 'projects' : returnToMarketplace ? 'marketplace' : 'home');
    setScreen('app');
  };

  const handleGoogleAuth = async (intent: 'login' | 'signup', accountType: 'tester' | 'client' = 'tester', organizationName = '') => {
    if (!isSupabaseConfigured || !supabase) throw new Error('Authentication is not configured. Add your Supabase URL and anon key to .env.local.');

    const returnUrl = new URL(appUrl);
    const currentParams = new URLSearchParams(window.location.search);
    const returnToProject = Boolean(currentParams.get('project') && (currentParams.get('apply') === '1' || currentParams.get('reapply') === '1'));
    const returnToJobs = currentParams.get('browseJobs') === '1';
    setActiveTab(returnToJobs ? 'jobs' : returnToProject ? 'projects' : currentParams.get('marketplace') === '1' ? 'marketplace' : 'home');
    for (const key of ['project', 'apply', 'ref', 'application', 'accept', 'settings', 'marketplace', 'marketplaceService', 'marketplaceMessage', 'browseJobs', 'publicJobs']) {
      const value = currentParams.get(key);
      if (value) returnUrl.searchParams.set(key, value);
    }
    if (intent === 'signup') returnUrl.searchParams.set('oauth_signup', '1');
    if (intent === 'signup') {
      returnUrl.searchParams.set('signup_type', accountType);
      if (accountType === 'client' && organizationName.trim()) returnUrl.searchParams.set('signup_company', organizationName.trim());
    }

    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: returnUrl.toString(),
        queryParams: { access_type: 'offline', prompt: 'select_account' }
      }
    });
    if (error) throw error;
  };

  const handleResetPassword = async (email: string) => {
    if (!isSupabaseConfigured || !supabase) throw new Error('Supabase authentication is not configured.');
    const redirectUrl = `${appUrl}/reset-password`;
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: redirectUrl });
    if (error) throw error;
  };

  const handleResetPasswordSubmit = async (newPassword: string) => {
    if (!isSupabaseConfigured || !supabase) throw new Error('Supabase authentication is not configured.');

    const url = new URL(window.location.href);
    const recoveryCode = url.searchParams.get('code');

    if (recoveryCode) {
      const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(recoveryCode);
      if (exchangeError) throw exchangeError;
    }

    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw error;

    await supabase.auth.signOut();
    setScreen('login');
    setAuthMode('login');
  };

  const handleSignUp = async (name: string, email: string, password: string, accountType: 'tester' | 'client', organizationName: string) => {
    if (!isSupabaseConfigured || !supabase) throw new Error('Account registration is not configured. Add your Supabase URL and anon key to .env.local.');
    resetLocalUserState();
    const returnUrl = new URL(appUrl);
    const currentParams = new URLSearchParams(window.location.search);
    const projectId = currentParams.get('project');
    const returnToMarketplace = currentParams.get('marketplace') === '1';
    const returnToJobs = currentParams.get('browseJobs') === '1';
    const referralCode = currentParams.get('ref')?.trim().toUpperCase();
    if (projectId) {
      returnUrl.searchParams.set('project', projectId);
      if (currentParams.get('apply') === '1') returnUrl.searchParams.set('apply', '1');
    }
    if (referralCode) returnUrl.searchParams.set('ref', referralCode);
    if (returnToMarketplace) {
      returnUrl.searchParams.set('marketplace', '1');
      const serviceId = currentParams.get('marketplaceService');
      if (serviceId) returnUrl.searchParams.set('marketplaceService', serviceId);
      if (currentParams.get('marketplaceMessage') === '1') returnUrl.searchParams.set('marketplaceMessage', '1');
    }
    if (returnToJobs) returnUrl.searchParams.set('browseJobs', '1');
    returnUrl.searchParams.set('signup_type', accountType);
    if (accountType === 'client' && organizationName.trim()) returnUrl.searchParams.set('signup_company', organizationName.trim());
    const { data, error } = await supabase.auth.signUp({
      email: email.trim().toLowerCase(),
      password,
      options: {
        data: {
          full_name: name,
          signup_account_type: accountType,
          ...(accountType === 'client' && organizationName.trim() ? { company_name: organizationName.trim() } : {}),
          ...(referralCode ? { referral_code: referralCode } : {})
        },
        emailRedirectTo: returnUrl.toString()
      }
    });
    if (error) throw error;
    if (!data.session) throw new Error('Account created. Check your email to confirm your account, then sign in.');
    const { error: accountTypeError } = await supabase.rpc('complete_signup_account_type', {
      p_account_type: accountType,
      p_organization_name: accountType === 'client' ? organizationName.trim() || null : null
    });
    if (accountTypeError) throw accountTypeError;
    setRole(accountType);
    setActiveTab(returnToJobs || accountType === 'client' ? 'jobs' : projectId && !returnToMarketplace ? 'projects' : returnToMarketplace ? 'marketplace' : 'home');
    setScreen('app');
  };

  const handleLogout = () => {
    if (supabase) void supabase.auth.signOut();
    resetLocalUserState();
    setActiveWorkspaceProjectId(null);
    setScreen('landing');
    setActiveTab('home');
    setRole('tester');
  };

  const handleAdminAuth = async (email: string, password: string) => {
    if (!isSupabaseConfigured || !supabase) throw new Error('Supabase authentication is not configured.');
    const { error: authError } = await supabase.auth.signInWithPassword({ email, password });
    if (authError) throw authError;
    const { data: profile, error: profileError } = await supabase.from('profiles').select('role,admin_access_level').eq('id', (await supabase.auth.getUser()).data.user?.id || '').maybeSingle();
    if (profileError) throw profileError;
    if (profile?.role !== 'admin') {
      await supabase.auth.signOut();
      throw new Error('This account does not have admin access.');
    }
    setScreen('app');
    setRole('admin');
    setActiveTab('marketplace');
    setAdminAccessLevel(
      profile.admin_access_level === 'project_manager' || profile.admin_access_level === 'reviewer'
        ? profile.admin_access_level
        : 'super_admin'
    );
    setIsAdminAuthOpen(false);
  };

  const publicPath = window.location.pathname.replace(/\/+$/, '').toLowerCase();
  if (publicPath === '/terms') return <TermsAndConditionsPage />;
  if (publicPath === '/privacy') return <PrivacyPolicyPage />;
  if (isAuthLoading) return <div className="login-loading">Connecting securely to Trainluna...</div>;
  if (screen === 'landing') return <LandingPage onGetStarted={handleLandingApply} onLogin={() => { setAuthMode('login'); setScreen('login'); }} onBrowseJobs={handleBrowseJobs} onRequestService={handleMarketplaceRequest} onMessageService={handleMarketplaceMessage} />;
  if (screen === 'jobs') return <PublicJobsPage
    onBack={() => { const params = new URLSearchParams(window.location.search); params.delete('publicJobs'); const query = params.toString(); window.history.replaceState({}, document.title, `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`); setScreen('landing'); }}
    onApply={() => handleSignInToApplyForJob('login')}
    onSignIn={() => handleSignInToApplyForJob('login')}
    onJoin={(accountType = 'tester') => handleSignInToApplyForJob('signup', accountType)}
  />;
  if (screen === 'login') return <LoginPage initialMode={authMode} initialAccountType={signupAccountType} onLogin={handleLogin} onSignUp={handleSignUp} onGoogleAuth={handleGoogleAuth} onResetPassword={handleResetPassword} onBackToLanding={() => { setScreen('landing'); }} />;
  if (screen === 'reset') return <ResetPasswordPage onSubmit={handleResetPasswordSubmit} onBackToLogin={() => { setScreen('login'); setAuthMode('login'); }} />;

  return (
    <>
      <MainContent onLogout={handleLogout} onRequestAdminAccess={() => setIsAdminAuthOpen(true)} />
      <AdminAuthModal isOpen={isAdminAuthOpen} onClose={() => setIsAdminAuthOpen(false)} onSubmit={handleAdminAuth} />
    </>
  );
};
