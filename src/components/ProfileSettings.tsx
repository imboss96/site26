import React, { useEffect, useState } from 'react';
import {
  User,
  Smartphone,
  Tablet,
  Laptop,
  Tv,
  Watch,
  Gamepad2,
  CreditCard,
  Award,
  Sliders,
  Check,
  Plus,
  Trash2,
  Globe,
  Mail,
  Phone,
  MapPin,
  AlertCircle,
  Save,
  X,
  CheckCircle2,
  ArrowLeft,
  Building,
  Sparkles,
  Layers
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { CryptoNetworkOption, LanguageSkill, PaymentMethodOption } from '../types';
import { isCloudinaryConfigured, uploadToCloudinary } from '../lib/cloudinary';

interface ProfileSettingsProps {
  onBack?: () => void;
}

type SettingsTab = 'personal' | 'devices' | 'skills' | 'payment' | 'preferences' | 'client';
type ProfileEditSection = 'profile' | 'personal' | 'address' | null;

const SETTINGS_NAVIGATION: Array<{ tab: SettingsTab; label: string; icon: React.ReactNode }> = [
  { tab: 'personal', label: 'My Profile', icon: <User className="h-4 w-4" /> },
  { tab: 'skills', label: 'Skills & Expertise', icon: <Award className="h-4 w-4" /> },
  { tab: 'payment', label: 'Payments & Payouts', icon: <CreditCard className="h-4 w-4" /> },
  { tab: 'preferences', label: 'Work Preferences', icon: <Sliders className="h-4 w-4" /> },
  { tab: 'devices', label: 'Devices & Platforms', icon: <Smartphone className="h-4 w-4" /> },
  { tab: 'client', label: 'Business Profile', icon: <Building className="h-4 w-4" /> }
];

const PAYMENT_METHOD_OPTIONS: PaymentMethodOption[] = [
  'PayPal',
  'Airtel Money',
  'Safaricom M-Pesa',
  'Bank Transfer',
  'Crypto'
];

const CRYPTO_NETWORK_OPTIONS: CryptoNetworkOption[] = [
  'Bitcoin',
  'Ethereum (ERC-20)',
  'BNB Smart Chain (BEP-20)',
  'Tron (TRC-20)',
  'Polygon',
  'Solana'
];

const PaymentMethodLogo: React.FC<{ method: PaymentMethodOption; className?: string }> = ({ method, className = 'h-5 w-5' }) => {
  const commonProps = { className, viewBox: '0 0 32 32', fill: 'none' } as const;

  if (method === 'Airtel Money') return <Phone className={className} />;
  if (method === 'Bank Transfer') return <Building className={className} />;
  if (method === 'Crypto') return <Layers className={className} />;

  switch (method) {
    case 'Safaricom M-Pesa':
      return (
        <svg {...commonProps}>
          <rect x="2" y="2" width="28" height="28" rx="8" fill="#087F3E" />
          <path d="M8 10h4l4 12h-4L8 10Zm7 0h4l4 12h-4l-4-12Zm7 0h3l-3 9h-3l3-9Z" fill="white" />
        </svg>
      );
    case 'PayPal':
      return (
        <svg {...commonProps}>
          <rect x="2" y="2" width="28" height="28" rx="8" fill="#0F6BFF"/>
          <path d="M10 18.5C10 15.7 12.1 13.5 15.1 13.5H18.5C21.8 13.5 24.1 15.8 24.1 19.1C24.1 22.5 21.7 25 18.2 25H14.4C13.1 25 12 24 12 22.7L10.7 16.9C10.5 15.9 10.9 15.1 11.7 15.1H15.4C17.8 15.1 19.2 16.3 19.2 18.4C19.2 20.4 17.7 21.6 15.5 21.6H13.7L13.1 18.5H10Z" fill="white"/>
          <path d="M12.9 11.3L13.7 8.8C14 7.9 14.7 7.3 15.8 7.3H19.1C20.8 7.3 22.1 8.4 22.1 10.2C22.1 11.8 21 12.8 19.2 12.8H17.2L16.5 11.3H12.9Z" fill="#A7D1FF"/>
        </svg>
      );
    default:
      return (
        <svg {...commonProps}>
          <rect x="2" y="2" width="28" height="28" rx="8" fill="#0F6BFF"/>
          <path d="M10 18.5C10 15.7 12.1 13.5 15.1 13.5H18.5C21.8 13.5 24.1 15.8 24.1 19.1C24.1 22.5 21.7 25 18.2 25H14.4C13.1 25 12 24 12 22.7L10.7 16.9C10.5 15.9 10.9 15.1 11.7 15.1H15.4C17.8 15.1 19.2 16.3 19.2 18.4C19.2 20.4 17.7 21.6 15.5 21.6H13.7L13.1 18.5H10Z" fill="white"/>
          <path d="M12.9 11.3L13.7 8.8C14 7.9 14.7 7.3 15.8 7.3H19.1C20.8 7.3 22.1 8.4 22.1 10.2C22.1 11.8 21 12.8 19.2 12.8H17.2L16.5 11.3H12.9Z" fill="#A7D1FF"/>
        </svg>
      );
  }
};

export const ProfileSettings: React.FC<ProfileSettingsProps> = ({ onBack }) => {
  const {
    role,
    testerProfile,
    clientProfile,
    updateTesterProfile,
    updateClientProfile,
    addTesterDevice,
    removeTesterDevice,
    toggleTesterDeviceActive,
    setTesterPrimaryDevice,
    setActiveTab
  } = useApp();

  // Active settings tab
  const [currentTab, setCurrentTab] = useState<SettingsTab>(role === 'client' ? 'client' : 'personal');

  // Form states for freelancer profile
  const [name, setName] = useState(testerProfile.name || '');
  const [email, setEmail] = useState(testerProfile.email || '');
  const [phone, setPhone] = useState(testerProfile.phone || '');
  const [country, setCountry] = useState(testerProfile.country || '');
  const [city, setCity] = useState(testerProfile.city || '');
  const [stateOrProvince, setStateOrProvince] = useState(testerProfile.stateOrProvince || '');
  const [postalCode, setPostalCode] = useState(testerProfile.postalCode || '');
  const [timezone, setTimezone] = useState(testerProfile.timezone || '');
  const [headline, setHeadline] = useState(testerProfile.headline || '');
  const [bio, setBio] = useState(testerProfile.bio || '');
  const [avatar, setAvatar] = useState(testerProfile.avatar || '');
  const [clientAvatar, setClientAvatar] = useState(clientProfile.avatar || '');

  // Languages state
  const [languages, setLanguages] = useState<LanguageSkill[]>(testerProfile.languages || []);
  const [newLangName, setNewLangName] = useState('');
  const [newLangProficiency, setNewLangProficiency] = useState<'Native' | 'Fluent' | 'Intermediate' | 'Basic'>('Fluent');

  // Preferences toggles state
  const [availableForCycles, setAvailableForCycles] = useState(testerProfile.preferences?.availableForCycles ?? true);
  const [maxWeeklyHours, setMaxWeeklyHours] = useState(testerProfile.preferences?.maxWeeklyHours ?? 20);
  const [weekendTesting, setWeekendTesting] = useState(testerProfile.preferences?.weekendTesting ?? false);
  const [ndaAgreed, setNdaAgreed] = useState(testerProfile.preferences?.ndaAgreed ?? false);
  const [instantEmailAlerts, setInstantEmailAlerts] = useState(testerProfile.preferences?.instantEmailAlerts ?? true);
  const [instantSmsAlerts, setInstantSmsAlerts] = useState(testerProfile.preferences?.instantSmsAlerts ?? false);
  const [highBountyOnly, setHighBountyOnly] = useState(testerProfile.preferences?.highBountyOnly ?? false);
  const [realMoneyTesting, setRealMoneyTesting] = useState(testerProfile.preferences?.realMoneyTesting ?? true);
  const [apkSideloadingAllowed, setApkSideloadingAllowed] = useState(testerProfile.preferences?.apkSideloadingAllowed ?? false);
  const [selectedCategories, setSelectedCategories] = useState<string[]>(testerProfile.preferences?.interestedCategories || []);

  // Payment Settings state
  const [preferredMethod, setPreferredMethod] = useState<PaymentMethodOption>(
    testerProfile.paymentSettings?.preferredMethod || 'PayPal'
  );
  const [paypalEmail, setPaypalEmail] = useState(testerProfile.paymentSettings?.paypalEmail || '');
  const [mobileMoneyPhone, setMobileMoneyPhone] = useState(
    testerProfile.paymentSettings?.mobileMoneyPhone ||
      (testerProfile.paymentSettings?.preferredMethod === 'Safaricom M-Pesa' ||
      testerProfile.paymentSettings?.preferredMethod === 'Airtel Money'
        ? phone
        : '')
  );
  const [cryptoNetwork, setCryptoNetwork] = useState<CryptoNetworkOption | ''>(testerProfile.paymentSettings?.cryptoNetwork || '');
  const [cryptoAddress, setCryptoAddress] = useState(testerProfile.paymentSettings?.cryptoAddress || '');
  const [payoneerId, setPayoneerId] = useState(testerProfile.paymentSettings?.payoneerId || '');
  const [wiseEmail, setWiseEmail] = useState(testerProfile.paymentSettings?.wiseEmail || '');
  const [bankName, setBankName] = useState(testerProfile.paymentSettings?.bankDetails?.bankName || '');
  const [accountHolder, setAccountHolder] = useState(testerProfile.paymentSettings?.bankDetails?.accountHolder || '');
  const [bankAccountNumber, setBankAccountNumber] = useState(
    testerProfile.paymentSettings?.bankDetails?.accountNumber ||
      testerProfile.paymentSettings?.bankDetails?.ibanOrAccount ||
      ''
  );
  const [swiftBic, setSwiftBic] = useState(testerProfile.paymentSettings?.bankDetails?.swiftBic || '');
  const [autoWithdraw, setAutoWithdraw] = useState(testerProfile.paymentSettings?.autoWithdraw ?? false);
  const [autoWithdrawThreshold, setAutoWithdrawThreshold] = useState(testerProfile.paymentSettings?.autoWithdrawThreshold || 50);

  // Skills state
  const [skills, setSkills] = useState<string[]>(testerProfile.skills || []);
  const [newSkillText, setNewSkillText] = useState('');

  // Device fleet filter
  const [deviceCategoryFilter, setDeviceCategoryFilter] = useState<string>('all');
  const [isAddDeviceOpen, setIsAddDeviceOpen] = useState(false);

  // Add device form state
  const [newDevCategory, setNewDevCategory] = useState<'Smartphone' | 'Tablet' | 'Computer' | 'Smart TV' | 'Wearable' | 'Console'>('Smartphone');
  const [newDevBrand, setNewDevBrand] = useState('Apple');
  const [newDevModel, setNewDevModel] = useState('');
  const [newDevOs, setNewDevOs] = useState('iOS');
  const [newDevOsVersion, setNewDevOsVersion] = useState('');
  const [newDevCarrier, setNewDevCarrier] = useState('Safaricom 5G');
  const [newDevIsp, setNewDevIsp] = useState('Safaricom Fiber');
  const [newDevJailbroken, setNewDevJailbroken] = useState(false);
  const [newDevPrimary, setNewDevPrimary] = useState(false);

  // Client Profile state
  const [clientCompanyName, setClientCompanyName] = useState(clientProfile.company || '');
  const [clientDirectorName, setClientDirectorName] = useState(clientProfile.name || '');
  const [clientEmail, setClientEmail] = useState(clientProfile.email || '');
  const [clientPhone, setClientPhone] = useState(clientProfile.phone || '');
  const [clientIndustry, setClientIndustry] = useState(clientProfile.industry || '');
  const [clientWebsite, setClientWebsite] = useState(clientProfile.website || '');
  const [clientBillingAddress, setClientBillingAddress] = useState(clientProfile.billingAddress || '');
  const [clientNdaRequired, setClientNdaRequired] = useState(clientProfile.ndaRequired ?? false);
  const [clientCriticalBounty, setClientCriticalBounty] = useState(clientProfile.defaultBountyMatrix?.critical || 0);
  const [clientHighBounty, setClientHighBounty] = useState(clientProfile.defaultBountyMatrix?.high || 0);
  const [clientMediumBounty, setClientMediumBounty] = useState(clientProfile.defaultBountyMatrix?.medium || 0);
  const [clientLowBounty, setClientLowBounty] = useState(clientProfile.defaultBountyMatrix?.low || 0);

  // Toast / Save feedback
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [editingSection, setEditingSection] = useState<ProfileEditSection>(null);

  const availableCategoriesList = [
    'Payment & Checkout',
    'Functional',
    'Security',
    'Usability',
    'Localization',
    'Exploratory',
    'Performance & Load',
    'Streaming & Video'
  ];

  useEffect(() => {
    setName(testerProfile.name || '');
    setEmail(testerProfile.email || '');
    setPhone(testerProfile.phone || '');
    setCountry(testerProfile.country || '');
    setCity(testerProfile.city || '');
    setStateOrProvince(testerProfile.stateOrProvince || '');
    setPostalCode(testerProfile.postalCode || '');
    setTimezone(testerProfile.timezone || '');
    setHeadline(testerProfile.headline || '');
    setBio(testerProfile.bio || '');
    setAvatar(testerProfile.avatar || '');
    setLanguages(testerProfile.languages || []);
    setAvailableForCycles(testerProfile.preferences?.availableForCycles ?? true);
    setMaxWeeklyHours(testerProfile.preferences?.maxWeeklyHours ?? 20);
    setWeekendTesting(testerProfile.preferences?.weekendTesting ?? false);
    setNdaAgreed(testerProfile.preferences?.ndaAgreed ?? false);
    setInstantEmailAlerts(testerProfile.preferences?.instantEmailAlerts ?? true);
    setInstantSmsAlerts(testerProfile.preferences?.instantSmsAlerts ?? false);
    setHighBountyOnly(testerProfile.preferences?.highBountyOnly ?? false);
    setRealMoneyTesting(testerProfile.preferences?.realMoneyTesting ?? true);
    setApkSideloadingAllowed(testerProfile.preferences?.apkSideloadingAllowed ?? false);
    setSelectedCategories(testerProfile.preferences?.interestedCategories || []);
    setPreferredMethod(testerProfile.paymentSettings?.preferredMethod || 'PayPal');
    setPaypalEmail(testerProfile.paymentSettings?.paypalEmail || '');
    setMobileMoneyPhone(
      testerProfile.paymentSettings?.mobileMoneyPhone ||
        (testerProfile.paymentSettings?.preferredMethod === 'Safaricom M-Pesa' ||
        testerProfile.paymentSettings?.preferredMethod === 'Airtel Money'
          ? testerProfile.phone || ''
          : '')
    );
    setCryptoNetwork(testerProfile.paymentSettings?.cryptoNetwork || '');
    setCryptoAddress(testerProfile.paymentSettings?.cryptoAddress || '');
    setPayoneerId(testerProfile.paymentSettings?.payoneerId || '');
    setWiseEmail(testerProfile.paymentSettings?.wiseEmail || '');
    setBankName(testerProfile.paymentSettings?.bankDetails?.bankName || '');
    setAccountHolder(testerProfile.paymentSettings?.bankDetails?.accountHolder || '');
    setBankAccountNumber(
      testerProfile.paymentSettings?.bankDetails?.accountNumber ||
        testerProfile.paymentSettings?.bankDetails?.ibanOrAccount ||
        ''
    );
    setSwiftBic(testerProfile.paymentSettings?.bankDetails?.swiftBic || '');
    setAutoWithdraw(testerProfile.paymentSettings?.autoWithdraw ?? false);
    setAutoWithdrawThreshold(testerProfile.paymentSettings?.autoWithdrawThreshold || 50);
    setSkills(testerProfile.skills || []);
  }, [testerProfile]);

  useEffect(() => {
    setClientCompanyName(clientProfile.company || '');
    setClientDirectorName(clientProfile.name || '');
    setClientEmail(clientProfile.email || '');
    setClientPhone(clientProfile.phone || '');
    setClientIndustry(clientProfile.industry || '');
    setClientWebsite(clientProfile.website || '');
    setClientBillingAddress(clientProfile.billingAddress || '');
    setClientNdaRequired(clientProfile.ndaRequired ?? false);
    setClientAvatar(clientProfile.avatar || '');
    setClientCriticalBounty(clientProfile.defaultBountyMatrix?.critical || 0);
    setClientHighBounty(clientProfile.defaultBountyMatrix?.high || 0);
    setClientMediumBounty(clientProfile.defaultBountyMatrix?.medium || 0);
    setClientLowBounty(clientProfile.defaultBountyMatrix?.low || 0);
  }, [clientProfile]);

  const handleAvatarUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      if (!isCloudinaryConfigured) {
        throw new Error('Cloudinary settings are missing in the running app. Set VITE_CLOUDINARY_CLOUD_NAME and VITE_CLOUDINARY_UPLOAD_PRESET in .env or .env.local, then restart the dev server.');
      }

      const result = await uploadToCloudinary(file);
      const secureUrl = result.secure_url;

      if (!secureUrl) {
        throw new Error('Cloudinary returned no image URL.');
      }

      if (role === 'client' || currentTab === 'client') {
        setClientAvatar(secureUrl);
      } else {
        setAvatar(secureUrl);
      }
    } catch (error) {
      console.error('Avatar upload failed:', error);
      window.alert(error instanceof Error ? error.message : 'Unable to upload profile image.');
    } finally {
      event.target.value = '';
    }
  };

  const currentAvatarUrl = role === 'client' ? (clientAvatar || clientProfile.avatar) : (avatar || testerProfile.avatar || clientProfile.avatar);

  const hasPayoutDestination = (() => {
    switch (preferredMethod) {
      case 'PayPal':
        return Boolean(paypalEmail.trim());
      case 'Airtel Money':
      case 'Safaricom M-Pesa':
        return Boolean(mobileMoneyPhone.trim());
      case 'Bank Transfer':
        return Boolean(bankName.trim() && swiftBic.trim() && bankAccountNumber.trim() && accountHolder.trim());
      case 'Crypto':
        return Boolean(cryptoNetwork && cryptoAddress.trim());
    }
  })();

  const handleSaveAll = () => {
    if (role === 'tester' || currentTab !== 'client') {
      updateTesterProfile({
        name,
        email,
        phone,
        country,
        city,
        stateOrProvince,
        postalCode,
        timezone,
        headline,
        bio,
        avatar,
        languages,
        skills,
        preferences: {
          availableForCycles,
          maxWeeklyHours,
          weekendTesting,
          ndaAgreed,
          instantEmailAlerts,
          instantSmsAlerts,
          highBountyOnly,
          realMoneyTesting,
          apkSideloadingAllowed,
          interestedCategories: selectedCategories
        },
        paymentSettings: {
          ...testerProfile.paymentSettings,
          preferredMethod,
          paypalEmail,
          mobileMoneyPhone,
          cryptoNetwork: cryptoNetwork || undefined,
          cryptoAddress,
          payoneerId,
          wiseEmail,
          bankDetails: {
            bankName,
            accountHolder,
            ibanOrAccount: bankAccountNumber,
            accountNumber: bankAccountNumber,
            swiftBic
          },
          autoWithdraw,
          autoWithdrawThreshold,
          taxFormType: testerProfile.paymentSettings?.taxFormType || 'W-8BEN',
          taxStatus: testerProfile.paymentSettings?.taxStatus || 'Pending Review',
          taxIdMasked: testerProfile.paymentSettings?.taxIdMasked || '',
          taxCountry: testerProfile.paymentSettings?.taxCountry || ''
        }
      });
    }

    if (role === 'client' || currentTab === 'client') {
      updateClientProfile({
        company: clientCompanyName,
        name: clientDirectorName,
        email: clientEmail,
        phone: clientPhone,
        industry: clientIndustry,
        website: clientWebsite,
        billingAddress: clientBillingAddress,
        avatar: clientAvatar,
        ndaRequired: clientNdaRequired,
        defaultBountyMatrix: {
          critical: Number(clientCriticalBounty),
          high: Number(clientHighBounty),
          medium: Number(clientMediumBounty),
          low: Number(clientLowBounty)
        }
      });
    }

    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 3500);
  };

  const cancelProfileEdit = (section: Exclude<ProfileEditSection, null>) => {
    if (section === 'profile') {
      setName(testerProfile.name || '');
      setHeadline(testerProfile.headline || '');
      setAvatar(testerProfile.avatar || '');
    } else if (section === 'personal') {
      setName(testerProfile.name || '');
      setEmail(testerProfile.email || '');
      setPhone(testerProfile.phone || '');
      setBio(testerProfile.bio || '');
    } else {
      setCountry(testerProfile.country || '');
      setCity(testerProfile.city || '');
      setStateOrProvince(testerProfile.stateOrProvince || '');
      setPostalCode(testerProfile.postalCode || '');
    }

    setEditingSection(null);
  };

  const saveProfileEdit = () => {
    handleSaveAll();
    setEditingSection(null);
  };

  const beginProfileEdit = (section: Exclude<ProfileEditSection, null>) => {
    if (editingSection) cancelProfileEdit(editingSection);
    setEditingSection(section);
  };

  const handleAddLanguage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLangName.trim()) return;
    if (languages.some(l => l.language.toLowerCase() === newLangName.trim().toLowerCase())) return;
    setLanguages([...languages, { language: newLangName.trim(), proficiency: newLangProficiency }]);
    setNewLangName('');
  };

  const handleRemoveLanguage = (langName: string) => {
    setLanguages(languages.filter(l => l.language !== langName));
  };

  const handleAddSkill = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSkillText.trim()) return;
    if (skills.includes(newSkillText.trim())) return;
    setSkills([...skills, newSkillText.trim()]);
    setNewSkillText('');
  };

  const handleRemoveSkill = (skillText: string) => {
    setSkills(skills.filter(s => s !== skillText));
  };

  const handleToggleCategory = (cat: string) => {
    if (selectedCategories.includes(cat)) {
      setSelectedCategories(selectedCategories.filter(c => c !== cat));
    } else {
      setSelectedCategories([...selectedCategories, cat]);
    }
  };

  const handleAddDeviceSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDevBrand.trim() || !newDevModel.trim()) return;

    addTesterDevice({
      category: newDevCategory,
      brand: newDevBrand.trim(),
      model: newDevModel.trim(),
      os: newDevOs,
      osVersion: newDevOsVersion.trim() || 'Latest',
      carrier: newDevCarrier.trim() || 'WiFi Only',
      isp: newDevIsp.trim() || 'Broadband',
      isJailbroken: newDevJailbroken,
      isPrimary: newDevPrimary,
      isActive: true
    });

    // Reset add device form
    setNewDevModel('');
    setNewDevOsVersion('');
    setIsAddDeviceOpen(false);
  };

  const currentDeviceFleet = testerProfile.deviceFleet || [];
  const filteredDevices = currentDeviceFleet.filter(dev => {
    if (deviceCategoryFilter === 'all') return true;
    return dev.category.toLowerCase() === deviceCategoryFilter.toLowerCase();
  });

  const getDeviceIcon = (cat: string) => {
    switch (cat) {
      case 'Smartphone': return <Smartphone className="w-4 h-4 text-blue-400" />;
      case 'Tablet': return <Tablet className="w-4 h-4 text-emerald-400" />;
      case 'Computer': return <Laptop className="w-4 h-4 text-indigo-400" />;
      case 'Smart TV': return <Tv className="w-4 h-4 text-purple-400" />;
      case 'Wearable': return <Watch className="w-4 h-4 text-amber-400" />;
      case 'Console': return <Gamepad2 className="w-4 h-4 text-rose-400" />;
      default: return <Smartphone className="w-4 h-4 text-blue-400" />;
    }
  };

  return (
    <div className="theme-settings space-y-5 animate-fade-in text-slate-700">
      <header className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          {onBack && (
            <button
              onClick={onBack}
              className="rounded-lg border border-slate-200 p-2 text-slate-600 transition hover:bg-slate-50"
              title="Return to previous view"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
          )}
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Account Settings</h1>
            <p className="mt-1 text-sm text-slate-500">Manage your profile and account preferences.</p>
          </div>
        </div>
      </header>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="grid min-h-[620px] grid-cols-1 lg:grid-cols-[230px_minmax(0,1fr)]">
          <aside className="border-b border-slate-200 bg-white p-3 sm:p-4 lg:border-b-0 lg:border-r">
            <nav aria-label="Settings sections" className="flex gap-1 overflow-x-auto lg:flex-col lg:overflow-visible">
              {SETTINGS_NAVIGATION.map((item) => (
                <button
                  key={item.tab}
                  type="button"
                  onClick={() => {
                    if (editingSection) cancelProfileEdit(editingSection);
                    setCurrentTab(item.tab);
                  }}
                  aria-current={currentTab === item.tab ? 'page' : undefined}
                  className={`flex shrink-0 items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition ${
                    currentTab === item.tab
                      ? 'bg-blue-50 text-blue-700'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                  {item.tab === 'devices' && (
                    <span className="ml-auto rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-500">
                      {currentDeviceFleet.length}
                    </span>
                  )}
                </button>
              ))}
            </nav>
          </aside>

          <section className="min-w-0 p-4 sm:p-6">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <h2 className="text-lg font-semibold text-slate-900">
                {SETTINGS_NAVIGATION.find((item) => item.tab === currentTab)?.label}
              </h2>
              {currentTab !== 'personal' && (
                <button
                  type="button"
                  onClick={handleSaveAll}
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700"
                >
                  <Save className="h-4 w-4" />
                  Save Changes
                </button>
              )}
            </div>

            {saveSuccess && (
              <div className="mb-5 flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span>Settings successfully saved.</span>
                </div>
                <button
                  type="button"
                  onClick={() => setSaveSuccess(false)}
                  className="text-emerald-700 hover:text-emerald-900"
                  aria-label="Dismiss save confirmation"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

      {/* Profile information */}
      {currentTab === 'personal' && (
        <div className="space-y-4">
          {/* Public profile card */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex min-w-0 items-center gap-4">
                <div className="relative shrink-0">
                  <img
                    key={currentAvatarUrl || 'default-avatar'}
                    src={currentAvatarUrl}
                    alt={name || testerProfile.name || 'Profile'}
                    className="h-16 w-16 rounded-full border border-slate-200 object-cover"
                    referrerPolicy="no-referrer"
                  />
                  {editingSection === 'profile' && (
                    <label className="absolute -bottom-1 -right-1 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border-2 border-white bg-blue-600 text-white shadow-sm">
                      <input type="file" accept="image/*" className="hidden" onChange={handleAvatarUpload} />
                      <Plus className="h-4 w-4" />
                      <span className="sr-only">Upload profile photo</span>
                    </label>
                  )}
                </div>
                <div className="min-w-0">
                  <h3 className="truncate text-lg font-semibold text-slate-900">{name || testerProfile.name || 'Your name'}</h3>
                  <p className="mt-1 text-sm text-slate-600">{headline || 'Add a professional title'}</p>
                  <p className="mt-2 flex items-center gap-1.5 text-sm text-slate-500">
                    <MapPin className="h-4 w-4" />
                    {[city, country].filter(Boolean).join(', ') || 'Add your location'}
                  </p>
                </div>
              </div>
              {editingSection !== 'profile' ? (
                <button
                  type="button"
                  onClick={() => beginProfileEdit('profile')}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
                >
                  Edit
                </button>
              ) : null}
            </div>
            {editingSection === 'profile' && (
              <div className="mt-5 grid gap-4 border-t border-slate-100 pt-5 sm:grid-cols-2">
                <label className="text-sm font-medium text-slate-700">
                  Display name
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                  />
                </label>
                <label className="text-sm font-medium text-slate-700">
                  Professional title
                  <input
                    type="text"
                    value={headline}
                    onChange={(e) => setHeadline(e.target.value)}
                    placeholder="e.g. Product designer or web developer"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                  />
                </label>
                <div className="flex justify-end gap-2 sm:col-span-2">
                  <button
                    type="button"
                    onClick={() => cancelProfileEdit('profile')}
                    className="rounded-lg px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={saveProfileEdit}
                    className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700"
                  >
                    Save
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Personal information card */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
            <div className="mb-4 flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <h3 className="text-base font-semibold text-slate-900">Personal Information</h3>
              {editingSection !== 'personal' ? (
                <button
                  type="button"
                  onClick={() => beginProfileEdit('personal')}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
                >
                  Edit
                </button>
              ) : null}
            </div>

            {editingSection === 'personal' ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="text-sm font-medium text-slate-700">
                  Full name
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                  />
                </label>
                <label className="text-sm font-medium text-slate-700">
                  Email address
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                  />
                </label>
                <label className="text-sm font-medium text-slate-700">
                  Phone number
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+254 712 345 678"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                  />
                </label>
                <label className="text-sm font-medium text-slate-700 sm:col-span-2">
                  About me
                  <textarea
                    rows={3}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder="Briefly describe your experience and services."
                    className="mt-1.5 w-full resize-y rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                  />
                </label>
                <div className="flex justify-end gap-2 sm:col-span-2">
                  <button
                    type="button"
                    onClick={() => cancelProfileEdit('personal')}
                    className="rounded-lg px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={saveProfileEdit}
                    className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700"
                  >
                    Save
                  </button>
                </div>
              </div>
            ) : (
              <dl className="grid gap-5 sm:grid-cols-2">
                {[
                  ['Full name', name || testerProfile.name],
                  ['Email address', email || testerProfile.email],
                  ['Phone number', phone || testerProfile.phone],
                  ['About me', bio || testerProfile.bio]
                ].map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</dt>
                    <dd className="mt-1 break-words text-sm text-slate-800">{value || 'Not added'}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>

            {/* Location Card */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
            <div className="mb-4 flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <h3 className="text-base font-semibold text-slate-900">Address</h3>
              {editingSection !== 'address' ? (
                <button
                  type="button"
                  onClick={() => beginProfileEdit('address')}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
                >
                  Edit
                </button>
              ) : null}
            </div>
            {editingSection === 'address' ? (
              <div className="grid gap-4 sm:grid-cols-2">
                {[
                  { label: 'Country', value: country, setter: setCountry },
                  { label: 'City', value: city, setter: setCity },
                  { label: 'State / Province', value: stateOrProvince, setter: setStateOrProvince },
                  { label: 'Postal code', value: postalCode, setter: setPostalCode }
                ].map((field) => (
                  <label key={field.label} className="text-sm font-medium text-slate-700">
                    {field.label}
                    <input
                      type="text"
                      value={field.value}
                      onChange={(e) => field.setter(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                    />
                  </label>
                ))}
                <div className="flex justify-end gap-2 sm:col-span-2">
                  <button
                    type="button"
                    onClick={() => cancelProfileEdit('address')}
                    className="rounded-lg px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={saveProfileEdit}
                    className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700"
                  >
                    Save
                  </button>
                </div>
              </div>
            ) : (
              <dl className="grid gap-5 sm:grid-cols-2">
                {[
                  ['Country', country || testerProfile.country],
                  ['City', city || testerProfile.city],
                  ['State / Province', stateOrProvince || testerProfile.stateOrProvince],
                  ['Postal code', postalCode || testerProfile.postalCode]
                ].map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</dt>
                    <dd className="mt-1 text-sm text-slate-800">{value || 'Not added'}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>

          {/* Languages card */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
              <h3 className="border-b border-slate-100 pb-3 text-base font-semibold text-slate-900">
                Languages
              </h3>
              <p className="text-xs text-slate-400">
                Add the languages you speak and your proficiency to help clients find you.
              </p>

              {/* Language list */}
              <div className="space-y-2">
                {languages.map((lang) => (
                  <div
                    key={lang.language}
                    className="flex items-center justify-between p-2.5 bg-slate-950 rounded-xl border border-slate-800 text-xs"
                  >
                    <div>
                      <span className="font-bold text-white block">{lang.language}</span>
                      <span className="text-[10px] text-blue-400 font-semibold">
                        {lang.proficiency} Proficiency
                      </span>
                    </div>
                    <button
                      onClick={() => handleRemoveLanguage(lang.language)}
                      className="p-1 text-slate-500 hover:text-rose-400 transition"
                      title="Remove Language"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              {/* Add Language Input */}
              <form onSubmit={handleAddLanguage} className="space-y-2 pt-2 border-t border-slate-800">
                <span className="text-xs font-semibold text-slate-300 block">Add Language</span>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newLangName}
                    onChange={(e) => setNewLangName(e.target.value)}
                    placeholder="Language name"
                    className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-hidden focus:border-blue-500"
                  />
                  <select
                    value={newLangProficiency}
                    onChange={(e) => setNewLangProficiency(e.target.value as any)}
                    className="bg-slate-950 border border-slate-800 rounded-xl px-2 py-1.5 text-xs text-slate-300 focus:outline-hidden"
                  >
                    <option value="Native">Native</option>
                    <option value="Fluent">Fluent</option>
                    <option value="Intermediate">Intermediate</option>
                    <option value="Basic">Basic</option>
                  </select>
                </div>
                <button
                  type="submit"
                  className="w-full py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-xl transition flex items-center justify-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Language</span>
                </button>
              </form>
              <div className="flex justify-end border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={handleSaveAll}
                  className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700"
                >
                  Save Languages
                </button>
              </div>
          </div>
        </div>
      )}

          {/* Tab 2: Hardware Fleet */}
      {currentTab === 'devices' && (
        <div className="space-y-6">
          
          {/* Header Controls for Hardware */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-slate-900 p-4 rounded-2xl border border-slate-800">
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-blue-400" />
                Devices & Platforms ({currentDeviceFleet.length} Registered)
              </h3>
              <p className="text-xs text-slate-400">
                Manage the devices and platforms associated with your work.
              </p>
            </div>

            <div className="flex items-center space-x-2">
              <button
                onClick={() => setIsAddDeviceOpen(true)}
                className="flex items-center space-x-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold rounded-xl shadow-md shadow-blue-600/20 transition"
              >
                <Plus className="w-4 h-4" />
                <span>Register New Device</span>
              </button>
            </div>
          </div>

          {/* Category Filter Pills */}
          <div className="flex items-center space-x-2 overflow-x-auto pb-1 text-xs">
            {['all', 'Smartphone', 'Tablet', 'Computer', 'Smart TV', 'Wearable', 'Console'].map((cat) => (
              <button
                key={cat}
                onClick={() => setDeviceCategoryFilter(cat)}
                className={`px-3 py-1.5 rounded-xl capitalize font-semibold transition whitespace-nowrap ${
                  deviceCategoryFilter === cat
                    ? 'bg-slate-800 text-white border border-slate-700'
                    : 'text-slate-400 hover:text-white bg-slate-950 border border-slate-900'
                }`}
              >
                {cat === 'all' ? 'All Hardware' : cat}
              </button>
            ))}
          </div>

          {/* Device Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredDevices.map((dev) => (
              <div
                key={dev.id}
                className={`p-4 rounded-2xl border transition relative flex flex-col justify-between ${
                  dev.isActive
                    ? 'bg-slate-900 border-slate-800 hover:border-slate-700'
                    : 'bg-slate-950/60 border-slate-900 opacity-60'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div className="flex items-center space-x-2.5">
                      <div className="p-2 bg-slate-950 rounded-xl border border-slate-800">
                        {getDeviceIcon(dev.category)}
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5">
                          <h4 className="text-xs font-bold text-white">{dev.brand} {dev.model}</h4>
                          {dev.isPrimary && (
                            <span className="px-1.5 py-0.2 bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[9px] font-black rounded">
                              PRIMARY
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-slate-400 block">
                          {dev.os} {dev.osVersion}
                        </span>
                      </div>
                    </div>

                    {/* Delete device button */}
                    <button
                      onClick={() => removeTesterDevice(dev.id)}
                      className="text-slate-500 hover:text-rose-400 p-1 transition"
                      title="Remove from fleet"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="space-y-1 my-3 text-[11px] text-slate-400 bg-slate-950 p-2.5 rounded-xl border border-slate-850">
                    {dev.carrier && (
                      <div className="flex justify-between">
                        <span className="text-slate-500">Carrier:</span>
                        <span className="text-slate-300 font-medium">{dev.carrier}</span>
                      </div>
                    )}
                    {dev.isp && (
                      <div className="flex justify-between">
                        <span className="text-slate-500">ISP:</span>
                        <span className="text-slate-300 font-medium">{dev.isp}</span>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span className="text-slate-500">Root / Jailbreak:</span>
                      <span className={dev.isJailbroken ? 'text-amber-400 font-bold' : 'text-slate-300'}>
                        {dev.isJailbroken ? 'Yes (Rooted)' : 'No (Stock Clean)'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Bottom Card Controls: Active Toggle & Primary Switch */}
                <div className="flex items-center justify-between pt-2 border-t border-slate-800/80 text-xs">
                  {/* Toggle Active Status in Matchmaking */}
                  <label className="flex items-center space-x-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={dev.isActive}
                      onChange={() => toggleTesterDeviceActive(dev.id)}
                      className="sr-only peer"
                    />
                    <div className="w-8 h-4 bg-[#cbd5e1] peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-emerald-500 relative"></div>
                    <span className="text-[11px] font-semibold text-slate-300">
                      {dev.isActive ? 'Active in Matching' : 'Disabled'}
                    </span>
                  </label>

                  {/* Set Primary Button */}
                  {!dev.isPrimary && (
                    <button
                      onClick={() => setTesterPrimaryDevice(dev.id)}
                      className="text-[11px] text-slate-400 hover:text-amber-400 transition"
                      title="Set as primary device for this category"
                    >
                      Make Primary
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Add Device Modal Dialog */}
          {isAddDeviceOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4 animate-fade-in">
              <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                  <h3 className="text-base font-bold text-white flex items-center gap-2">
                    <Plus className="w-4 h-4 text-blue-400" />
                    Register Hardware Device to Fleet
                  </h3>
                  <button
                    onClick={() => setIsAddDeviceOpen(false)}
                    className="text-slate-400 hover:text-white"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <form onSubmit={handleAddDeviceSubmit} className="space-y-3.5 text-xs">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-slate-300 font-semibold mb-1">Device Category</label>
                      <select
                        value={newDevCategory}
                        onChange={(e) => {
                          const cat = e.target.value as any;
                          setNewDevCategory(cat);
                          if (cat === 'Smartphone' || cat === 'Tablet') {
                            setNewDevOs('iOS');
                          } else if (cat === 'Computer') {
                            setNewDevOs('macOS');
                          } else if (cat === 'Smart TV') {
                            setNewDevOs('tvOS');
                          } else if (cat === 'Wearable') {
                            setNewDevOs('watchOS');
                          }
                        }}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white focus:outline-hidden"
                      >
                        <option value="Smartphone">Smartphone</option>
                        <option value="Tablet">Tablet</option>
                        <option value="Computer">Computer / Laptop</option>
                        <option value="Smart TV">Smart TV / Streamer</option>
                        <option value="Wearable">Wearable / Smartwatch</option>
                        <option value="Console">Gaming Console</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-slate-300 font-semibold mb-1">Manufacturer / Brand</label>
                      <input
                        type="text"
                        required
                        value={newDevBrand}
                        onChange={(e) => setNewDevBrand(e.target.value)}
                        placeholder="e.g. Apple, Samsung, Google, Dell"
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white focus:outline-hidden"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-slate-300 font-semibold mb-1">Model Name / Number</label>
                      <input
                        type="text"
                        required
                        value={newDevModel}
                        onChange={(e) => setNewDevModel(e.target.value)}
                        placeholder="e.g. iPhone 16 Pro, Galaxy S24"
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white focus:outline-hidden"
                      />
                    </div>

                    <div>
                      <label className="block text-slate-300 font-semibold mb-1">Operating System</label>
                      <select
                        value={newDevOs}
                        onChange={(e) => setNewDevOs(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white focus:outline-hidden"
                      >
                        <option value="iOS">iOS</option>
                        <option value="Android">Android</option>
                        <option value="macOS">macOS</option>
                        <option value="Windows">Windows</option>
                        <option value="iPadOS">iPadOS</option>
                        <option value="Linux">Linux</option>
                        <option value="tvOS">tvOS</option>
                        <option value="watchOS">watchOS</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-slate-300 font-semibold mb-1">OS Version / Build</label>
                      <input
                        type="text"
                        value={newDevOsVersion}
                        onChange={(e) => setNewDevOsVersion(e.target.value)}
                        placeholder="e.g. 17.5.1, 14 OneUI 6"
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white focus:outline-hidden"
                      />
                    </div>

                    <div>
                      <label className="block text-slate-300 font-semibold mb-1">Cellular Carrier</label>
                      <input
                        type="text"
                        value={newDevCarrier}
                        onChange={(e) => setNewDevCarrier(e.target.value)}
                        placeholder="e.g. Safaricom 5G, AT&T, WiFi"
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white focus:outline-hidden"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-slate-300 font-semibold mb-1">Home ISP / Network Connection</label>
                    <input
                      type="text"
                      value={newDevIsp}
                      onChange={(e) => setNewDevIsp(e.target.value)}
                      placeholder="e.g. Safaricom Fiber 100Mbps, Zuku Fiber"
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white focus:outline-hidden"
                    />
                  </div>

                  <div className="flex items-center justify-between p-3 bg-slate-950 rounded-xl border border-slate-800">
                    <label className="flex items-center space-x-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newDevJailbroken}
                        onChange={(e) => setNewDevJailbroken(e.target.checked)}
                        className="rounded border-slate-700 text-blue-600 focus:ring-0"
                      />
                      <span className="text-slate-300">Device is Rooted / Jailbroken</span>
                    </label>

                    <label className="flex items-center space-x-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newDevPrimary}
                        onChange={(e) => setNewDevPrimary(e.target.checked)}
                        className="rounded border-slate-700 text-blue-600 focus:ring-0"
                      />
                      <span className="text-amber-400 font-semibold">Make Primary Device</span>
                    </label>
                  </div>

                  <div className="flex justify-end space-x-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setIsAddDeviceOpen(false)}
                      className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold shadow-md shadow-blue-600/20"
                    >
                      Register Device
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

        </div>
      )}

      {/* Skills & expertise */}
      {currentTab === 'skills' && (
        <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5 sm:p-6 space-y-5">
          <div>
            <h3 className="text-sm font-bold text-white">Skills & Expertise</h3>
            <p className="mt-1 text-xs text-slate-400">
              Add skills from any category so clients can find you for the services you offer.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {skills.length > 0 ? skills.map((skill) => (
              <span
                key={skill}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-semibold text-slate-200"
              >
                <span>{skill}</span>
                <button
                  type="button"
                  onClick={() => handleRemoveSkill(skill)}
                  className="ml-1 text-slate-500 transition hover:text-rose-400"
                  aria-label={`Remove ${skill}`}
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            )) : (
              <p className="text-xs text-slate-500">No skills added yet. Add your first skill below.</p>
            )}
          </div>

          <form onSubmit={handleAddSkill} className="flex max-w-xl flex-col gap-2 border-t border-slate-800 pt-4 sm:flex-row">
            <label htmlFor="profile-skill" className="sr-only">Add a skill</label>
            <input
              id="profile-skill"
              type="text"
              value={newSkillText}
              onChange={(e) => setNewSkillText(e.target.value)}
              placeholder="e.g. Graphic design, web development, writing, marketing"
              className="min-w-0 flex-1 rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-white focus:outline-hidden focus:border-blue-500"
            />
            <button
              type="submit"
              className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white shadow-md shadow-blue-600/20 transition hover:bg-blue-500"
            >
              Add Skill
            </button>
          </form>
        </section>
      )}

      {/* Payments & payouts */}
      {currentTab === 'payment' && (
        <div className="grid grid-cols-1 gap-6">
          <div className="space-y-6">
            
            {/* Preferred Payout Method Card */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-5">
              <div className="flex flex-col gap-3 border-b border-slate-800 pb-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <CreditCard className="w-4 h-4 text-emerald-400" />
                    Payment Methods & Payout Details
                  </h3>
                  <p className="mt-1 text-xs text-slate-400">Choose one preferred destination and enter its details.</p>
                </div>
                <span className={`text-[11px] font-bold px-2 py-0.5 rounded-md border ${
                  hasPayoutDestination
                    ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20'
                    : 'text-amber-300 bg-amber-500/10 border-amber-500/20'
                }`}>
                  {hasPayoutDestination ? 'Details complete' : 'Add payout details'}
                </span>
              </div>

              <div>
                <label className="block text-slate-400 font-semibold mb-2 text-xs">
                  Preferred payout method
                </label>
                <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-3 lg:grid-cols-5">
                  {PAYMENT_METHOD_OPTIONS.map((method) => (
                    <button
                      key={method}
                      type="button"
                      onClick={() => {
                        setPreferredMethod(method);
                        if (
                          (method === 'Airtel Money' || method === 'Safaricom M-Pesa') &&
                          !mobileMoneyPhone.trim()
                        ) {
                          setMobileMoneyPhone(phone);
                        }
                      }}
                      aria-pressed={preferredMethod === method}
                      className={`p-3 rounded-xl border font-bold text-center transition ${
                        preferredMethod === method
                          ? 'bg-blue-50 border-blue-300 text-blue-700 shadow-xs'
                          : 'bg-white border-slate-200 text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <span className="flex items-center justify-center gap-2">
                        <PaymentMethodLogo method={method} className="h-5 w-5" />
                        <span>{method}</span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-4 bg-slate-950 rounded-xl border border-slate-800 space-y-3 text-xs">
                {preferredMethod === 'PayPal' && (
                  <div>
                    <label htmlFor="payout-paypal-email" className="block text-slate-300 font-semibold mb-1">
                      PayPal email address
                    </label>
                    <input
                      id="payout-paypal-email"
                      type="email"
                      value={paypalEmail}
                      onChange={(e) => setPaypalEmail(e.target.value)}
                      autoComplete="email"
                      placeholder="name@example.com"
                      className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-slate-900 focus:outline-hidden focus:border-blue-500"
                    />
                  </div>
                )}

                {(preferredMethod === 'Airtel Money' || preferredMethod === 'Safaricom M-Pesa') && (
                  <div>
                    <label htmlFor="payout-mobile-money-phone" className="block text-slate-300 font-semibold mb-1">
                      {preferredMethod} phone number
                    </label>
                    <input
                      id="payout-mobile-money-phone"
                      type="tel"
                      value={mobileMoneyPhone}
                      onChange={(e) => setMobileMoneyPhone(e.target.value)}
                      autoComplete="tel"
                      placeholder="Include country code, e.g. +254 712 345 678"
                      className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-slate-900 focus:outline-hidden focus:border-blue-500"
                    />
                  </div>
                )}

                {preferredMethod === 'Bank Transfer' && (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="payout-bank-name" className="block text-slate-300 font-semibold mb-1">Bank name</label>
                      <input
                        id="payout-bank-name"
                        type="text"
                        value={bankName}
                        onChange={(e) => setBankName(e.target.value)}
                        autoComplete="off"
                        className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-slate-900 focus:outline-hidden focus:border-blue-500"
                      />
                    </div>
                    <div>
                      <label htmlFor="payout-bank-swift" className="block text-slate-300 font-semibold mb-1">SWIFT / BIC code</label>
                      <input
                        id="payout-bank-swift"
                        type="text"
                        value={swiftBic}
                        onChange={(e) => setSwiftBic(e.target.value)}
                        autoComplete="off"
                        className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-slate-900 focus:outline-hidden focus:border-blue-500"
                      />
                    </div>
                    <div>
                      <label htmlFor="payout-bank-account-name" className="block text-slate-300 font-semibold mb-1">Bank account name</label>
                      <input
                        id="payout-bank-account-name"
                        type="text"
                        value={accountHolder}
                        onChange={(e) => setAccountHolder(e.target.value)}
                        autoComplete="name"
                        className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-slate-900 focus:outline-hidden focus:border-blue-500"
                      />
                    </div>
                    <div>
                      <label htmlFor="payout-bank-account-number" className="block text-slate-300 font-semibold mb-1">Account number</label>
                      <input
                        id="payout-bank-account-number"
                        type="text"
                        inputMode="numeric"
                        value={bankAccountNumber}
                        onChange={(e) => setBankAccountNumber(e.target.value)}
                        autoComplete="off"
                        className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-slate-900 focus:outline-hidden focus:border-blue-500"
                      />
                    </div>
                  </div>
                )}

                {preferredMethod === 'Crypto' && (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="payout-crypto-network" className="block text-slate-300 font-semibold mb-1">Network</label>
                      <select
                        id="payout-crypto-network"
                        value={cryptoNetwork}
                        onChange={(e) => setCryptoNetwork(e.target.value as CryptoNetworkOption | '')}
                        className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-slate-900 focus:outline-hidden focus:border-blue-500"
                      >
                        <option value="">Choose a network</option>
                        {CRYPTO_NETWORK_OPTIONS.map((network) => (
                          <option key={network} value={network}>{network}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="payout-crypto-address" className="block text-slate-300 font-semibold mb-1">Wallet address</label>
                      <input
                        id="payout-crypto-address"
                        type="text"
                        value={cryptoAddress}
                        onChange={(e) => setCryptoAddress(e.target.value)}
                        autoComplete="off"
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        placeholder="Paste your wallet address"
                        className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-slate-900 focus:outline-hidden focus:border-blue-500"
                      />
                    </div>
                    <p className="text-[10px] leading-4 text-slate-400 sm:col-span-2">
                      Make sure the address supports the selected network. Crypto transfers sent to the wrong network may be unrecoverable.
                    </p>
                  </div>
                )}
              </div>

              <p className="rounded-xl border border-slate-800 bg-slate-950 p-4 text-[11px] leading-5 text-slate-400">
                Saving a payout destination does not initiate a withdrawal. Payment processing depends on the selected method and Connectfy's payout support.
              </p>

            </div>

          </div>

        </div>
      )}

          {/* Work preferences */}
      {currentTab === 'preferences' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          
          {/* Availability & Capacity Toggles */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-5">
            <h3 className="text-sm font-bold text-white flex items-center gap-2 border-b border-slate-800 pb-3">
              <Sliders className="w-4 h-4 text-blue-400" />
              Availability & Weekly Work Capacity
            </h3>

            {/* Main Availability Toggle */}
            <div className="flex items-center justify-between p-4 bg-slate-950 rounded-xl border border-slate-800">
              <div>
                <h4 className="text-xs font-bold text-white">
                  Available for New Projects
                </h4>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Pause availability when you are not taking on new work.
                </p>
              </div>
              <label className="flex items-center cursor-pointer shrink-0 ml-3">
                <input
                  type="checkbox"
                  checked={availableForCycles}
                  onChange={(e) => setAvailableForCycles(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-[#cbd5e1] peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-500 relative"></div>
              </label>
            </div>

            {/* Weekly Hours Capacity */}
            <div className="p-4 bg-slate-950 rounded-xl border border-slate-800 space-y-2">
              <div className="flex justify-between text-xs">
                <span className="font-semibold text-slate-300">Weekly Work Capacity:</span>
                <span className="font-bold text-blue-400">{maxWeeklyHours} Hours / Week</span>
              </div>
              <input
                type="range"
                min={5}
                max={50}
                step={5}
                value={maxWeeklyHours}
                onChange={(e) => setMaxWeeklyHours(Number(e.target.value))}
                className="w-full accent-blue-500 cursor-pointer"
              />
              <div className="flex justify-between text-[10px] text-slate-500">
                <span>5 hrs (Casual)</span>
                <span>25 hrs (Part-time)</span>
                <span>50 hrs (Full-time)</span>
              </div>
            </div>

            {/* Individual Boolean Toggles */}
            <div className="space-y-2.5">
              <label className="flex items-center justify-between p-3 bg-slate-950 rounded-xl border border-slate-850 cursor-pointer hover:border-slate-750 transition">
                <div>
                  <span className="text-xs font-semibold text-white block">Available on Weekends</span>
                  <span className="text-[11px] text-slate-400">Let clients know you can take on weekend work.</span>
                </div>
                <input
                  type="checkbox"
                  checked={weekendTesting}
                  onChange={(e) => setWeekendTesting(e.target.checked)}
                  className="rounded border-slate-750 text-blue-600 focus:ring-0 w-4 h-4"
                />
              </label>

              <label className="flex items-center justify-between p-3 bg-slate-950 rounded-xl border border-slate-850 cursor-pointer hover:border-slate-750 transition">
                <div>
                  <span className="text-xs font-semibold text-white block">Real-Money Payment Testing Authorized</span>
                  <span className="text-[11px] text-slate-400">Perform sandbox & client-reimbursed live checkout verification</span>
                </div>
                <input
                  type="checkbox"
                  checked={realMoneyTesting}
                  onChange={(e) => setRealMoneyTesting(e.target.checked)}
                  className="rounded border-slate-750 text-blue-600 focus:ring-0 w-4 h-4"
                />
              </label>

              <label className="flex items-center justify-between p-3 bg-slate-950 rounded-xl border border-slate-850 cursor-pointer hover:border-slate-750 transition">
                <div>
                  <span className="text-xs font-semibold text-white block">TestFlight & Android APK Beta Sideloading</span>
                  <span className="text-[11px] text-slate-400">Willing to install enterprise certs and test build APKs</span>
                </div>
                <input
                  type="checkbox"
                  checked={apkSideloadingAllowed}
                  onChange={(e) => setApkSideloadingAllowed(e.target.checked)}
                  className="rounded border-slate-750 text-blue-600 focus:ring-0 w-4 h-4"
                />
              </label>

              <label className="flex items-center justify-between p-3 bg-slate-950 rounded-xl border border-slate-850 cursor-pointer hover:border-slate-750 transition">
                <div>
                  <span className="text-xs font-semibold text-white block">Confidentiality & Master NDA Signed</span>
                  <span className="text-[11px] text-slate-400">Eligible for unannounced products & pre-release prototypes</span>
                </div>
                <input
                  type="checkbox"
                  checked={ndaAgreed}
                  onChange={(e) => setNdaAgreed(e.target.checked)}
                  className="rounded border-slate-750 text-blue-600 focus:ring-0 w-4 h-4"
                />
              </label>
            </div>

          </div>

          {/* Notifications & Category Preferences */}
          <div className="space-y-6">
            
            {/* Notification Toggles */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
              <h3 className="text-sm font-bold text-white flex items-center gap-2 border-b border-slate-800 pb-3">
                <Mail className="w-4 h-4 text-emerald-400" />
              Project Notifications
              </h3>

              <div className="space-y-2.5">
                <label className="flex items-center justify-between p-3 bg-slate-950 rounded-xl border border-slate-850 cursor-pointer">
                  <div>
                    <span className="text-xs font-semibold text-white block">Email Notifications</span>
                    <span className="text-[11px] text-slate-400">Get updates about new work and project activity.</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={instantEmailAlerts}
                    onChange={(e) => setInstantEmailAlerts(e.target.checked)}
                    className="rounded border-slate-750 text-blue-600 focus:ring-0 w-4 h-4"
                  />
                </label>

                <label className="flex items-center justify-between p-3 bg-slate-950 rounded-xl border border-slate-850 cursor-pointer">
                  <div>
                    <span className="text-xs font-semibold text-white block">Urgent SMS / WhatsApp Notifications</span>
                    <span className="text-[11px] text-slate-400">Receive time-sensitive updates about active projects.</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={instantSmsAlerts}
                    onChange={(e) => setInstantSmsAlerts(e.target.checked)}
                    className="rounded border-slate-750 text-blue-600 focus:ring-0 w-4 h-4"
                  />
                </label>

                <label className="flex items-center justify-between p-3 bg-slate-950 rounded-xl border border-slate-850 cursor-pointer">
                  <div>
                    <span className="text-xs font-semibold text-white block">Higher-Paying Opportunities</span>
                    <span className="text-[11px] text-slate-400">Prioritize notifications for higher-budget projects.</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={highBountyOnly}
                    onChange={(e) => setHighBountyOnly(e.target.checked)}
                    className="rounded border-slate-750 text-blue-600 focus:ring-0 w-4 h-4"
                  />
                </label>
              </div>
            </div>

            {/* Preferred Project Categories */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
              <h3 className="text-sm font-bold text-white flex items-center gap-2 border-b border-slate-800 pb-3">
                <Sparkles className="w-4 h-4 text-amber-400" />
                Preferred Work Categories
              </h3>
              <p className="text-xs text-slate-400">
                Select the types of work you prefer:
              </p>

              <div className="flex flex-wrap gap-2">
                {availableCategoriesList.map((cat) => {
                  const isSelected = selectedCategories.includes(cat);
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => handleToggleCategory(cat)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center space-x-1.5 ${
                        isSelected
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'bg-slate-950 text-slate-400 border border-slate-800 hover:text-white'
                      }`}
                    >
                      {isSelected && <Check className="w-3.5 h-3.5" />}
                      <span>{cat}</span>
                    </button>
                  );
                })}
              </div>
            </div>

          </div>
        </div>
      )}

      {/* Business profile */}
      {currentTab === 'client' && (
        <div className="space-y-6">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Building className="w-4 h-4 text-indigo-400" />
                Business Profile & Project Preferences
              </h3>
              <span className="text-xs text-indigo-300 font-bold bg-indigo-500/10 px-2 py-0.5 rounded-md border border-indigo-500/20">
                Business Client
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block text-slate-400 font-semibold mb-1">Company / Organization Name</label>
                <input
                  type="text"
                  value={clientCompanyName}
                  onChange={(e) => setClientCompanyName(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white focus:outline-hidden focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-slate-400 font-semibold mb-1">Primary Contact</label>
                <input
                  type="text"
                  value={clientDirectorName}
                  onChange={(e) => setClientDirectorName(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white focus:outline-hidden focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-slate-400 font-semibold mb-1">Corporate Billing Email</label>
                <input
                  type="email"
                  value={clientEmail}
                  onChange={(e) => setClientEmail(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white focus:outline-hidden focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-slate-400 font-semibold mb-1">Billing Phone</label>
                <input
                  type="tel"
                  value={clientPhone}
                  onChange={(e) => setClientPhone(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white focus:outline-hidden focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-slate-400 font-semibold mb-1">Industry Vertical</label>
                <input
                  type="text"
                  value={clientIndustry}
                  onChange={(e) => setClientIndustry(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white focus:outline-hidden focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-slate-400 font-semibold mb-1">Company Website</label>
                <input
                  type="url"
                  value={clientWebsite}
                  onChange={(e) => setClientWebsite(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white focus:outline-hidden focus:border-indigo-500"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-slate-400 font-semibold mb-1">Billing Address</label>
                <input
                  type="text"
                  value={clientBillingAddress}
                  onChange={(e) => setClientBillingAddress(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white focus:outline-hidden focus:border-indigo-500"
                />
              </div>
            </div>

            {/* Default slot payout rates */}
            <div className="pt-4 border-t border-slate-800">
              <h4 className="text-xs font-bold text-white mb-2">
                Default Project Rates (Applied to new projects)
              </h4>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-3 bg-slate-950 rounded-xl border border-slate-800">
                  <label className="block text-rose-400 font-bold mb-1">Critical Priority ($)</label>
                  <input
                    type="number"
                    value={clientCriticalBounty}
                    onChange={(e) => setClientCriticalBounty(Number(e.target.value))}
                    className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-white font-mono font-bold"
                  />
                </div>
                <div className="p-3 bg-slate-950 rounded-xl border border-slate-800">
                  <label className="block text-amber-400 font-bold mb-1">High Priority ($)</label>
                  <input
                    type="number"
                    value={clientHighBounty}
                    onChange={(e) => setClientHighBounty(Number(e.target.value))}
                    className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-white font-mono font-bold"
                  />
                </div>
                <div className="p-3 bg-slate-950 rounded-xl border border-slate-800">
                  <label className="block text-blue-400 font-bold mb-1">Medium Priority ($)</label>
                  <input
                    type="number"
                    value={clientMediumBounty}
                    onChange={(e) => setClientMediumBounty(Number(e.target.value))}
                    className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-white font-mono font-bold"
                  />
                </div>
                <div className="p-3 bg-slate-950 rounded-xl border border-slate-800">
                  <label className="block text-slate-400 font-bold mb-1">Low Priority ($)</label>
                  <input
                    type="number"
                    value={clientLowBounty}
                    onChange={(e) => setClientLowBounty(Number(e.target.value))}
                    className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-white font-mono font-bold"
                  />
                </div>
              </div>
            </div>

            {/* NDA Mandatory Toggle */}
            <div className="flex items-center justify-between p-4 bg-slate-950 rounded-xl border border-slate-800">
              <div>
                <span className="text-xs font-bold text-white block">Require a Signed NDA</span>
                <span className="text-[11px] text-slate-400">Require contributors to sign an NDA before applying to projects.</span>
              </div>
              <input
                type="checkbox"
                checked={clientNdaRequired}
                onChange={(e) => setClientNdaRequired(e.target.checked)}
                className="rounded border-slate-750 text-indigo-600 focus:ring-0 w-4 h-4"
              />
            </div>
          </div>
        </div>
      )}

          </section>
        </div>
      </div>
    </div>
  );
};
