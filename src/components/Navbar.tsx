import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Briefcase,
  Bug,
  FileCheck,
  Layers,
  Menu,
  ShieldCheck,
  Sliders,
  Users,
  Wallet,
  Banknote,
  CalendarClock,
  MailCheck,
  Mail,
  ClipboardList,
  ClipboardPenLine,
  ClipboardCheck,
  Send,
  Coins,
  CheckCircle2,
  UserPlus,
  X,
  LogOut,
  ArrowRightLeft,
  Heart,
  Home,
  ShoppingBag,
  Search,
  Headset
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { NotificationCenter } from './NotificationCenter';
import { ConnectfyLogo } from './UTestLogo';
import { canAccessAdminTab } from '../lib/adminPermissions';

interface NavbarProps {
  onOpenWallet: () => void;
  onLogout: () => void;
  onRequestAdminAccess: () => void;
}

type NavItem = {
  label: string;
  tab: string;
  icon: React.ComponentType<{ className?: string }>;
  section?: string;
  description?: string;
};

const headerCategories = [
  'Software QA',
  'Web Development',
  'AI Evaluation',
  'Graphics & Design',
  'Digital Marketing',
  'Writing & Translation',
  'Video & Animation',
  'Business'
];

export const Navbar: React.FC<NavbarProps> = ({ onOpenWallet, onLogout, onRequestAdminAccess }) => {
  const {
    role,
    accountRole,
    toggleAdminTesterMode,
    adminAccessLevel,
    hasAdminAccess,
    testerProfile,
    clientProfile,
    activeTab,
    setActiveTab,
    notifications,
    activeWorkspaceProjectId,
    setActiveWorkspaceProjectId
  } = useApp();
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const [logoTaps, setLogoTaps] = useState(0);
  const [serviceSearch, setServiceSearch] = useState('');
  const [activeServiceCategory, setActiveServiceCategory] = useState(
    () => new URLSearchParams(window.location.search).get('serviceCategory') || 'all'
  );
  const notifRef = useRef<HTMLDivElement>(null);
  const profileMenuRef = useRef<HTMLDivElement>(null);
  const profileButtonRef = useRef<HTMLButtonElement>(null);
  const logoTapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(event.target as Node)) setIsNotifOpen(false);
      if (profileMenuRef.current && !profileMenuRef.current.contains(event.target as Node)) setIsProfileMenuOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        const shouldRestoreProfileFocus = Boolean(profileMenuRef.current?.querySelector('[role="menu"]'));
        setIsProfileMenuOpen(false);
        setIsNotifOpen(false);
        if (shouldRestoreProfileFocus) profileButtonRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 768) setIsMobileMenuOpen(false);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    const handleMarketplaceSearchUpdate = (event: Event) => {
      setServiceSearch((event as CustomEvent<string>).detail);
    };
    window.addEventListener('connectfy-marketplace-search-updated', handleMarketplaceSearchUpdate);
    return () => window.removeEventListener('connectfy-marketplace-search-updated', handleMarketplaceSearchUpdate);
  }, []);

  useEffect(() => {
    const handleMarketplaceCategoryChange = (event: Event) => {
      setActiveServiceCategory((event as CustomEvent<string>).detail || 'all');
    };
    const handlePopState = () => {
      setActiveServiceCategory(new URLSearchParams(window.location.search).get('serviceCategory') || 'all');
    };
    window.addEventListener('connectfy-marketplace-category', handleMarketplaceCategoryChange);
    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('connectfy-marketplace-category', handleMarketplaceCategoryChange);
      window.removeEventListener('popstate', handlePopState);
    };
  }, []);

  const unreadCount = notifications.filter(
    notification => (
      notification.targetRole === role
      || notification.targetRole === 'tester'
      || (hasAdminAccess && notification.targetRole === 'admin')
    ) && !notification.read
  ).length;

  const navigateTo = (tab: string) => {
    setIsProfileMenuOpen(false);
    if (tab === 'job_applications' && activeTab !== 'job_applications') {
      const params = new URLSearchParams(window.location.search);
      params.delete('applicationJob');
      const query = params.toString();
      window.history.replaceState({}, document.title, `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`);
    }
    if (tab === 'marketplace') {
      openMarketplaceView('browse');
      return;
    }
    if (tab === 'home') {
      const params = new URLSearchParams(window.location.search);
      for (const key of ['publicBrowse', 'serviceSearch', 'serviceCategory', 'marketplaceView', 'marketplaceService', 'marketplace']) {
        params.delete(key);
      }
      setActiveServiceCategory('all');
      const query = params.toString();
      window.history.replaceState({}, document.title, `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`);
      window.dispatchEvent(new Event('connectfy-marketplace-home-request'));
    }
    setActiveWorkspaceProjectId(null);
    setActiveTab(tab as any);
    setIsMobileMenuOpen(false);
  };

  const openMarketplaceView = (view: 'browse' | 'saved' | 'orders' | 'my-services') => {
    setIsProfileMenuOpen(false);
    const params = new URLSearchParams(window.location.search);
    if (view === 'browse') params.delete('marketplaceView');
    else params.set('marketplaceView', view);
    const query = params.toString();
    window.history.replaceState({}, document.title, `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`);
    setActiveWorkspaceProjectId(null);
    setActiveTab('marketplace');
    setIsMobileMenuOpen(false);
    window.dispatchEvent(new CustomEvent('connectfy-marketplace-view', { detail: view }));
  };

  const openMarketplaceCategory = (category: string) => {
    const params = new URLSearchParams(window.location.search);
    params.delete('publicBrowse');
    params.delete('marketplaceView');
    params.set('serviceCategory', category);
    params.delete('serviceSearch');
    const query = params.toString();
    const pathname = window.location.pathname.startsWith('/services/') || window.location.pathname.startsWith('/freelancers/')
      ? '/'
      : window.location.pathname;
    window.history.replaceState({}, document.title, `${pathname}${query ? `?${query}` : ''}${window.location.hash}`);
    setActiveWorkspaceProjectId(null);
    setActiveTab('home');
    window.dispatchEvent(new CustomEvent('connectfy-marketplace-search', { detail: '' }));
    window.dispatchEvent(new CustomEvent('connectfy-marketplace-category', { detail: category }));
    window.dispatchEvent(new CustomEvent('connectfy-marketplace-view', { detail: 'browse' }));
  };

  const submitMarketplaceSearch = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const query = serviceSearch.trim();
    const params = new URLSearchParams(window.location.search);
    if (query) params.set('serviceSearch', query);
    else params.delete('serviceSearch');
    params.delete('serviceCategory');
    params.delete('marketplaceView');
    const search = params.toString();
    window.history.replaceState({}, document.title, `${window.location.pathname}${search ? `?${search}` : ''}${window.location.hash}`);
    setActiveWorkspaceProjectId(null);
    setActiveTab(activeTab === 'home' ? 'home' : 'marketplace');
    setIsMobileMenuOpen(false);
    window.dispatchEvent(new CustomEvent('connectfy-marketplace-search', { detail: query }));
    window.dispatchEvent(new CustomEvent('connectfy-marketplace-category', { detail: 'all' }));
    window.dispatchEvent(new CustomEvent('connectfy-marketplace-view', { detail: 'browse' }));
  };

  const handleLogoTap = () => {
    const nextTapCount = logoTaps + 1;
    setLogoTaps(nextTapCount);
    if (logoTapTimer.current) clearTimeout(logoTapTimer.current);
    logoTapTimer.current = setTimeout(() => setLogoTaps(0), 900);
    if (nextTapCount === 4) {
      setLogoTaps(0);
      onRequestAdminAccess();
      setIsMobileMenuOpen(false);
    }
  };

  const userNavItems: NavItem[] = role === 'tester'
    ? [
        { label: 'Home', tab: 'home', icon: Home },
        { label: 'Browse Projects', tab: 'projects', icon: Bug, description: 'Platform-managed project opportunities' },
        { label: 'Freelance Jobs', tab: 'jobs', icon: Briefcase, description: 'Roles posted by organizations' },
        { label: 'Luna Points', tab: 'luna_points', icon: Coins, description: 'Buy points and track application activity' },
        { label: 'Service Marketplace', tab: 'marketplace', icon: ShoppingBag, description: 'Sell services and manage client orders' },
        { label: 'My Work', tab: 'tasks', icon: Layers, description: 'Platform projects and client service orders' },
        { label: 'Messages', tab: 'messages', icon: Mail },
        { label: 'Profile & Fleet', tab: 'profile_settings', icon: Sliders },
        { label: 'Refer & Earn', tab: 'ambassador', icon: UserPlus },
      ]
      : [
          { label: 'Home', tab: 'home', icon: Home },
          { label: 'Freelance Jobs', tab: 'jobs', icon: Briefcase, description: 'Post roles and review candidates' },
          { label: 'Application Pipeline', tab: 'job_applications', icon: ClipboardList, description: 'Review applicants, send offers, and manage assigned work' },
          { label: 'Service Marketplace', tab: 'marketplace', icon: ShoppingBag, description: 'Find and hire freelancers' },
          { label: 'Messages', tab: 'messages', icon: Mail },
          { label: 'Cycles & Budgets', tab: 'client_cycles', icon: Briefcase },
          { label: 'Review Submissions', tab: 'client_submissions', icon: FileCheck },
          { label: 'Organization', tab: 'profile_settings', icon: Sliders }
        ];
  const adminNavItems: NavItem[] = [
    { label: 'Service Listings', tab: 'service_listings', icon: Briefcase, section: 'Services' },
    { label: 'Marketplace Settings', tab: 'marketplace_settings', icon: ShoppingBag, section: 'Services' },
    { label: 'Support Inbox', tab: 'support_inbox', icon: Headset, section: 'Support' },
    { label: 'PM Operations', tab: 'admin_manager', icon: ShieldCheck, section: 'Operations' },
    { label: adminAccessLevel === 'super_admin' ? 'Team Activity' : 'My Tasks', tab: 'project_tasks', icon: ClipboardList, section: 'Operations' },
    { label: 'Mass Invitations', tab: 'mass_invites', icon: Send, section: 'Operations' },
    { label: 'Profile Updates', tab: 'profile_information_requests', icon: Mail, section: 'Operations' },
    { label: 'CRM & Members', tab: 'crm', icon: Users, section: 'Operations' },
    { label: 'Project Operations', tab: 'project_operations', icon: Briefcase, section: 'Operations' },
    { label: 'Referrals', tab: 'referral_operations', icon: UserPlus, section: 'Operations' },
    { label: 'Submission Reviews', tab: 'client_submissions', icon: FileCheck, section: 'Operations' },
    { label: 'Settings', tab: 'profile_settings', icon: Sliders, section: 'Operations' },
    { label: 'Payments & Schedules', tab: 'payments', icon: CalendarClock, section: 'Finance' },
    { label: 'Approval Email Log', tab: 'approval_emails', icon: MailCheck, section: 'Finance' },
    { label: 'Payout Review', tab: 'payout_operations', icon: Banknote, section: 'Finance' },
    { label: 'HR Management', tab: 'hr', icon: Users, section: 'People' }
  ].filter(({ tab }) => canAccessAdminTab(adminAccessLevel, tab));
  const primaryTabs = new Set(userNavItems.map(({ tab }) => tab));
  const navItems: NavItem[] = role === 'admin'
    ? [
        { label: 'Browse Services', tab: 'marketplace', icon: ShoppingBag, section: 'Services' },
        ...adminNavItems,
      ]
    : [
        ...userNavItems,
        ...(hasAdminAccess ? adminNavItems.filter(({ tab }) => !primaryTabs.has(tab)) : [])
      ];
  const activePageLabel = activeWorkspaceProjectId
    ? 'Project workspace'
    : navItems.find(({ tab }) => tab === activeTab)?.label || 'Your dashboard';

  const personName = role === 'tester' || role === 'admin' ? (testerProfile.name || clientProfile.name) : clientProfile.name;
  const personEmail = role === 'tester' || role === 'admin' ? (testerProfile.email || clientProfile.email) : clientProfile.email;
  const personSubtitle = role === 'tester'
    ? `Freelancer${hasAdminAccess ? ` · ${adminAccessLevel === 'project_manager' ? 'Project Manager' : 'Reviewer'}` : ''}`
    : role === 'client' && hasAdminAccess
      ? `${clientProfile.company || 'Client'} · ${adminAccessLevel === 'project_manager' ? 'Project Manager' : 'Reviewer'}`
    : role === 'admin'
        ? adminAccessLevel === 'super_admin'
          ? 'Super Admin'
          : adminAccessLevel === 'project_manager'
            ? 'Project Manager'
            : 'Submission Reviewer'
        : clientProfile.company || 'Client';
  const personAvatar = role === 'tester' || role === 'admin'
    ? (testerProfile.avatar || clientProfile.avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(personName || 'User')}&background=random`)
    : (clientProfile.avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(personName || 'User')}&background=random`);

  const renderNavItems = () => (
    <nav className="min-h-0 space-y-1 overflow-y-auto" aria-label="Primary navigation">
      {!hasAdminAccess && <span className="block px-3 pb-2 text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500">Workspace</span>}
      {navItems.map(({ label, tab, icon: Icon, section, description }, index) => (
        <React.Fragment key={tab}>
          {section && navItems[index - 1]?.section !== section && (
            <span className="block px-3 pb-1 pt-3 text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500">{section}</span>
          )}
          <button
            onClick={() => navigateTo(tab)}
            title={description}
            className={`group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-xs font-semibold transition ${
              activeTab === tab ? 'bg-[#007AFF] text-white shadow-lg shadow-[#007AFF]/20' : 'text-slate-300 hover:bg-emerald-50 hover:text-emerald-800'
            }`}
          >
            <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${activeTab === tab ? 'text-white' : 'text-[#38BDF8]'}`} />
            <span className="min-w-0">
              <span className="block">{label}</span>
              {description && <span className={`mt-0.5 block text-[10px] font-normal leading-4 ${activeTab === tab ? 'text-white/80' : 'text-slate-500'}`}>{description}</span>}
            </span>
          </button>
          {role === 'tester' && tab === 'messages' && (
            <button
              onClick={() => { setIsMobileMenuOpen(false); onOpenWallet(); }}
              className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-xs font-semibold text-slate-300 transition hover:bg-[#131E35] hover:text-white"
            >
              <span className="flex items-center gap-3"><Wallet className="h-4 w-4 text-emerald-400" />Wallet & Payouts</span>
              <span className="font-black text-emerald-400">${testerProfile.availableBalance.toFixed(0)}</span>
            </button>
          )}
        </React.Fragment>
      ))}
    </nav>
  );

  return (
    <>
      {role === 'admin' && <aside className="theme-sidebar fixed inset-y-0 left-0 z-50 hidden w-64 flex-col border-r border-[#1E2E4E] bg-[#0B132B] px-4 py-5 md:flex">
        <button onClick={handleLogoTap} className="mb-8 text-left" aria-label="Trainluna home">
          <ConnectfyLogo size="sm" />
        </button>
        <div className="mb-6 rounded-2xl border border-[#1E2E4E] bg-[#111C33] p-3">
          <div className="flex items-center gap-3">
            <img src={personAvatar} alt="Profile" className="h-10 w-10 rounded-xl border border-[#00A3E0]/40 object-cover" referrerPolicy="no-referrer" />
            <div className="min-w-0"><p className="truncate text-xs font-bold text-white">{personName}</p><p className="truncate text-[10px] text-slate-400">{personSubtitle}</p></div>
          </div>
        </div>
        <div className="flex min-h-0 flex-1 flex-col">{renderNavItems()}</div>
        <div className="mt-auto border-t border-[#1E2E4E] pt-4">
          <button onClick={onLogout} className="mt-1 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-semibold text-slate-500 transition hover:bg-[#131E35] hover:text-slate-300"><LogOut className="h-4 w-4" />Log out</button>
        </div>
      </aside>}

      <header className={`theme-topbar relative z-40 w-full border-b border-[#1E2E4E] bg-[#0B132B]/95 text-slate-100 backdrop-blur-md ${role === 'admin' ? 'md:ml-64 md:w-[calc(100%-16rem)]' : ''}`}>
        <div className="flex h-14 items-center justify-between gap-3 px-3 sm:h-16 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-2">
            {role === 'admin' ? (
              <>
                <button onClick={handleLogoTap} className="md:hidden" aria-label="Trainluna home"><ConnectfyLogo size="sm" showSubtitle={false} /></button>
                <div className="hidden min-w-0 sm:block"><p className="text-xs font-semibold text-slate-500">Trainluna marketplace</p><p className="truncate text-sm font-bold text-slate-900">{activePageLabel}</p></div>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-700 transition hover:bg-slate-100"
                  aria-label={isMobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
                >
                  {isMobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
                </button>
                <button type="button" onClick={() => navigateTo('home')} className="shrink-0" aria-label="Trainluna home">
                  <img src="/trainluna-logo.svg" alt="Trainluna" className="h-8 w-auto" />
                </button>
              </>
            )}
          </div>
          <form className={`theme-workspace-search hidden min-w-0 max-w-xl flex-1 items-center ${role === 'admin' ? 'md:flex' : 'sm:flex'}`} role="search" onSubmit={submitMarketplaceSearch}>
            <input
              aria-label="Search services"
              value={serviceSearch}
              onChange={event => setServiceSearch(event.target.value)}
              placeholder="Find services, skills, or freelancers"
            />
            <button type="submit" aria-label="Search marketplace"><Search className="h-4 w-4" /></button>
          </form>
          <div className="flex shrink-0 items-center gap-2">
            <div className="relative" ref={notifRef}>
              <button onClick={() => setIsNotifOpen(!isNotifOpen)} className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-[#1E2E4E] bg-[#131E35] text-slate-300 transition hover:text-white" title="Notifications" aria-label="Notifications">
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-rose-500 text-[10px] font-bold text-white">{unreadCount}</span>}
              </button>
              <NotificationCenter
                isOpen={isNotifOpen}
                onClose={() => setIsNotifOpen(false)}
                onActionClick={(item) => {
                  setIsNotifOpen(false);
                  if (item.relatedEntityType === 'conversation') {
                    navigateTo('messages');
                  } else if (item.actionUrl) {
                    window.location.assign(item.actionUrl);
                  }
                }}
              />
            </div>
            {role !== 'admin' && (
              <>
                <button
                  type="button"
                  onClick={() => navigateTo('messages')}
                  className={`hidden h-9 w-9 items-center justify-center rounded-lg transition hover:bg-slate-100 hover:text-[#1DBF73] md:flex ${
                    activeTab === 'messages' ? 'text-emerald-700' : 'text-slate-600'
                  }`}
                  aria-label="Messages"
                  title="Messages"
                >
                  <Mail className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() => openMarketplaceView('saved')}
                  className="hidden h-9 w-9 items-center justify-center rounded-lg text-slate-600 transition hover:bg-slate-100 hover:text-[#1DBF73] md:flex"
                  aria-label="Saved services"
                  title="Saved services"
                >
                  <Heart className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() => openMarketplaceView('orders')}
                  className="hidden items-center gap-1.5 rounded-lg px-2 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 md:flex"
                  aria-label="Orders and service requests"
                >
                  <ShoppingBag className="h-4 w-4" /> <span className="hidden lg:inline">Orders</span>
                </button>
                <div className="relative" ref={profileMenuRef}>
                  <button
                    ref={profileButtonRef}
                    type="button"
                    onClick={() => setIsProfileMenuOpen(open => !open)}
                    className="flex h-9 w-9 items-center justify-center gap-1 overflow-hidden rounded-full border border-slate-200 bg-slate-100"
                    aria-label="Open profile menu"
                    aria-haspopup="menu"
                    aria-expanded={isProfileMenuOpen}
                    aria-controls="connectfy-profile-menu"
                    title={personName || 'Your profile'}
                  >
                    <img src={personAvatar} alt="" className="h-full w-full object-cover" referrerPolicy="no-referrer" />
                  </button>
                  {isProfileMenuOpen && (
                    <div id="connectfy-profile-menu" role="menu" aria-label="Profile menu" className="absolute right-0 top-full z-[70] mt-2 w-64 overflow-hidden rounded-xl border border-slate-200 bg-white py-2 text-[#222325] shadow-xl">
                      <div className="border-b border-slate-100 px-4 pb-3 pt-2">
                        <p className="truncate text-sm font-bold">{personName || 'Trainluna user'}</p>
                        {personEmail && <p className="mt-0.5 truncate text-xs text-slate-500">{personEmail}</p>}
                      </div>
                      <div className="py-1">
                        <button type="button" role="menuitem" onClick={() => navigateTo('profile_settings')} className="w-full px-4 py-2 text-left text-sm hover:bg-slate-50">Profile</button>
                        <button type="button" role="menuitem" onClick={() => navigateTo('profile_settings')} className="w-full px-4 py-2 text-left text-sm hover:bg-slate-50">Account settings</button>
                      </div>
                      <div className="border-t border-slate-100 py-1">
                        <button type="button" role="menuitem" onClick={() => navigateTo('messages')} className="w-full px-4 py-2 text-left text-sm hover:bg-slate-50">Messages</button>
                        {role === 'tester' ? (
                          <>
                            <button type="button" role="menuitem" onClick={() => openMarketplaceView('my-services')} className="w-full px-4 py-2 text-left text-sm hover:bg-slate-50">My services</button>
                            <button type="button" role="menuitem" onClick={() => openMarketplaceView('saved')} className="w-full px-4 py-2 text-left text-sm hover:bg-slate-50">Saved services</button>
                            <button type="button" role="menuitem" onClick={() => { setIsProfileMenuOpen(false); onOpenWallet(); }} className="w-full px-4 py-2 text-left text-sm hover:bg-slate-50">Wallet & payouts</button>
                          </>
                        ) : (
                          <button type="button" role="menuitem" onClick={() => openMarketplaceView('saved')} className="w-full px-4 py-2 text-left text-sm hover:bg-slate-50">Saved services</button>
                        )}
                        <button type="button" role="menuitem" onClick={() => openMarketplaceView('orders')} className="w-full px-4 py-2 text-left text-sm hover:bg-slate-50">Orders & requests</button>
                      </div>
                      <div className="border-t border-slate-100 pt-1">
                        <button type="button" role="menuitem" onClick={() => { setIsProfileMenuOpen(false); onLogout(); }} className="w-full px-4 py-2 text-left text-sm text-slate-600 hover:bg-slate-50">Sign out</button>
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}
            {accountRole === 'admin' && (
              <button
                type="button"
                onClick={toggleAdminTesterMode}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#00A3E0]/40 bg-[#00A3E0]/10 px-2.5 text-xs font-semibold text-[#38BDF8] transition hover:bg-[#00A3E0]/20 sm:px-3"
                title={`Switch to ${role === 'admin' ? 'Tester' : 'Admin'} workspace`}
                aria-label={`Switch to ${role === 'admin' ? 'Tester' : 'Admin'} workspace`}
              >
                <ArrowRightLeft className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{role === 'admin' ? 'Tester mode' : 'Admin mode'}</span>
              </button>
            )}
            {role === 'admin' && <button onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)} className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#1E2E4E] bg-[#131E35] text-slate-300 md:hidden" aria-label="Toggle navigation menu">{isMobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}</button>}
          </div>
        </div>
      </header>

      {role !== 'admin' && activeTab === 'home' && !activeWorkspaceProjectId && (
        <nav className="theme-category-bar" aria-label="Marketplace categories">
          <div className="theme-category-bar-inner">
            {headerCategories.map(category => (
              <button
                type="button"
                key={category}
                onClick={() => openMarketplaceCategory(category)}
                aria-pressed={activeServiceCategory === category}
              >
                {category}
              </button>
            ))}
          </div>
        </nav>
      )}

      {isMobileMenuOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/25" onClick={() => setIsMobileMenuOpen(false)}>
          <div
            className={`theme-mobile-menu fixed flex flex-col gap-4 overflow-y-auto border-[#1E2E4E] bg-[#0B132B] p-4 shadow-2xl ${role === 'admin' ? 'inset-x-0 bottom-0 top-14 border-b sm:top-16 md:hidden' : 'inset-y-0 left-0 z-[60] w-[320px] max-w-[88vw] border-r'}`}
            onClick={event => event.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-xl font-black tracking-tight text-[#222325]">trainluna<span className="text-[#1DBF73]">.</span></span>
              <button type="button" onClick={() => setIsMobileMenuOpen(false)} className="rounded-lg p-2 text-slate-600 hover:bg-slate-100" aria-label="Close navigation menu"><X className="h-5 w-5" /></button>
            </div>
            <div className="flex items-center gap-3 rounded-xl border border-[#1E2E4E] bg-[#111C33] p-3"><img src={personAvatar} alt="" className="h-10 w-10 rounded-full object-cover" referrerPolicy="no-referrer" /><div className="min-w-0"><p className="truncate text-sm font-bold text-white">{personName}</p><p className="truncate text-xs text-slate-400">{personSubtitle}</p></div></div>
            {renderNavItems()}
            <button onClick={onLogout} className="mt-auto flex w-full items-center gap-3 rounded-xl border-t border-[#1E2E4E] px-3 pt-4 text-xs font-semibold text-slate-500"><LogOut className="h-4 w-4" />Log out</button>
          </div>
        </div>
      )}
    </>
  );
};
