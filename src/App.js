import React, { useState, useEffect, useMemo, useCallback } from "react";
import { auth } from "./components/LoginScreen";
import { signOut, onAuthStateChanged } from "firebase/auth";
import { THEMES, CUSTOM_PRESETS, applyPreset } from "./constants/themes";
import { ASSET_CLASSES, CURRENCIES, RATES,RISK_PROFILES } from "./constants/data";
import { TIERS, getTier } from "./constants/tiers";
import { fMoney, fM, parseVal, getIDR, LS, getWealthSegment, setMoneyFull } from "./utils/helpers";
import { syncPassiveIncome } from "./utils/passiveIncomeSync";
import { saveAccountData, loadAccountData, saveAccountDataCloud, loadAccountDataCloud, registerReferralCode, lookupReferralCode, creditReferrer, DEFAULT_ACCOUNT_STATE } from "./utils/storage";
import { getPreviewData } from "./utils/previewData";
import PreviewBanner from "./components/PreviewBanner";
import { Card, SL, Chip, Bar, TInput, TSelect, TBtn, Donut, InfoBtn, LineChart } from "./components/ui";
import { NAV_ITEMS, Sidebar } from "./components/Sidebar";
import UpgradePanel from "./components/UpgradePanel";
import LoginScreen from "./components/LoginScreen";
import { OnboardingFlow } from "./components/OnboardingFlow";
import { FeaturePopup } from "./components/FeaturePopup";
import ProfileScene from "./scenes/ProfileScene";
import PortfolioScene from "./scenes/PortfolioScene";
import RiskScene from "./scenes/RiskScene";
import RebalanceScene from "./scenes/RebalanceScene";
import CalcScene from "./scenes/CalcScene";
import GoalScene from "./scenes/GoalScene";
import AIScene from "./scenes/AIScene";
import SettingsPopup from "./scenes/SettingsPopup";
import AppSelector from "./components/AppSelector";
import ArthaJourneyApp from "./scenes/ArthaJourneyApp";
import NetWorthTrackerScene from "./scenes/NetWorthScene";
import { DebtIncomeCard, PassiveIncomeSummary, ActiveIncomeSummary, PassiveIncomeScene, FinanceToolsScene } from "./scenes/PassiveScene";
import { DebtScene } from "./scenes/DebtScene";
import { RealAssetsScene } from "./scenes/RealAssetsScene";
import ComingSoonScene from "./scenes/ComingSoonScene";
import InsuranceScene from "./scenes/InsuranceScene";
import { RecurringScene } from "./scenes/RecurringScene";
import QuickTxWidget from "./components/QuickTxWidget";
import PdfExportModal from "./components/PdfExportModal";
import { Watermark } from "./assets/logoSVG";

// CoinCap API credentials
const CC_KEY = '29eb9eb7f921e41d70cb469c1ea9f23bddf88694c9c9873064c38c02183a5234';
const CC_HDR = { 'Authorization': `Bearer ${CC_KEY}` };

// Runs synchronously before React renders — detects PWA quick-launch shortcut
const _pwaQuickOpen = (() => {
  const params = new URLSearchParams(window.location.search);
  if (params.get("action") === "quick") {
    localStorage.setItem("wc_active_app", "arthajourney");
    localStorage.setItem("wc_quick_open", "1");
    window.history.replaceState({}, "", window.location.pathname);
    return true;
  }
  return false;
})();

function WealthPulseV7() {
  // -- ALL STATE DECLARATIONS FIRST (handlers reference these via closure) -----
  const [user, setUser] = useState(null);
  const [isPreview, setIsPreview] = useState(false); // guest browsing mode — no auth, no persistence
  const [loginInitialMode, setLoginInitialMode] = useState('login'); // which tab LoginScreen opens on
  const isPreviewRef = React.useRef(false);
  const cloudLoadDone = React.useRef(false);
  const isLoggingOut = React.useRef(false);
  // Always-current ref for logout save — avoids stale closure capturing old state
  const latestSaveState = React.useRef({});
  const [logoutSaving, setLogoutSaving] = useState(false);
  const [authChecking, setAuthChecking] = useState(true);
  const [keepSignIn, setKeepSignIn] = useState(() => localStorage.getItem('wc_keep_signin') !== 'false');
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem("wc_theme") || "dark";
    } catch {
      return "dark";
    }
  });
  const [customPresetId, setCustomPresetId] = useState(() => {
    try {
      return localStorage.getItem("wc_custom_theme") || "midnight";
    } catch {
      return "midnight";
    }
  });
  const [tab, setTab] = useState("profile");
  const [riskProfile, setRiskProfile] = useState(null);
  const [dispCur, setDispCur] = useState("IDR");
  const [isPro, setIsPro] = useState(false);
  const [isProPlus, setIsProPlus] = useState(false);
  const [uploadCount, setUploadCount] = useState(0);
  const [monthlyUploadCount, setMonthlyUploadCount] = useState(0);
  const [monthlyUploadMonth, setMonthlyUploadMonth] = useState("");
  const [pulseCredits, setPulseCredits] = useState(5);
  const [debts, setDebts] = useState([]);
  const [goals, setGoals] = useState([]);
  const [showPdfExport, setShowPdfExport] = useState(false);
  const [upgradePanelTab, setUpgradePanelTab] = useState("subscription");
  const [sideOpen, setSideOpen] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showUpgrade, setShowUpgrade] = useState(false);
  const [hideValues, setHideValues] = useState(false);
  const [monthlyExpense, setMonthlyExpense] = useState("");
  const [monthlyFixedIncome, setMonthlyFixedIncome] = useState("");
  const [fontScale, setFontScale] = useState(1.0);
  const [settings, setSettings] = useState({
    language: "id",
    notifications: true,
    userName: "",
    modules: { realAssets: false },
    moneyFormat: "abbreviated",
  });
  const [proExpiry, setProExpiry] = useState(null);
  const [livePrices, setLivePrices] = useState({
    crypto: {},
    gold: 1500000,
    silver: 18000,
  });
  const [priceLoading, setPriceLoading] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [assets, setAssets] = useState([]);
  const [activeIncomes, setActiveIncomes] = useState([]);
  const [insurances, setInsurances] = useState([]);
  const [recurringItems, setRecurringItems] = useState([]);
  const [activeApp, setActiveApp] = useState(_pwaQuickOpen ? "arthajourney" : null); // null | 'wealthcompass' | 'arthajourney'
  const [bonusPulse, setBonusPulse] = useState([]); // [{id,amount,expiresAt,source,earnedAt}]
  const [referrals, setReferrals] = useState([]);   // users referred by this account
  const [referredBy, setReferredBy] = useState(""); // referral code this user came from
  const [networthSnapshots, setNetworthSnapshots] = useState([]); // [{ts, val}] — cloud-synced
  const [ajWallets, setAjWallets] = useState([]);
  const [ajTransactions, setAjTransactions] = useState([]);
  const [ajBudgets, setAjBudgets] = useState([]);
  // false = new user, must complete onboarding. Existing users default to true (loaded from cloud).
  const [onboardingComplete, setOnboardingComplete] = useState(false);

  // -- DERIVED PULSE VALUES ---------------------------------------------------
  const _now = new Date();
  const activeBonusPulse = bonusPulse
    .filter(b => new Date(b.expiresAt) > _now && b.amount > 0)
    .reduce((sum, b) => sum + b.amount, 0);
  const totalAvailablePulse = pulseCredits + activeBonusPulse;

  // Migrate saved risk profile keys from old names to new names
  // (data.js was updated: low_moderate→moderate, moderate_aggressive→growth)
  const RISK_KEY_MIGRATION = { low_moderate: "moderate", moderate_aggressive: "growth" };
  const migrateRiskKey = (k) => (k ? (RISK_KEY_MIGRATION[k] || k) : k);

  // Referral code = deterministic from uid (WC + first 6 chars of uid, no dashes)
  const referralCode = user?.uid
    ? ("WC" + user.uid.replace(/-/g, "").toUpperCase()).slice(0, 8)
    : "";

  // consumePulse: deducts bonus (earliest expiry first) then regular pulse
  const consumePulse = (amount) => {
    const now = new Date();
    const active = bonusPulse
      .filter(b => new Date(b.expiresAt) > now && b.amount > 0)
      .sort((a, b) => new Date(a.expiresAt) - new Date(b.expiresAt));
    let remaining = amount;
    const newBonus = bonusPulse.map(b => ({ ...b }));
    for (const entry of active) {
      if (remaining <= 0) break;
      const item = newBonus.find(b => b.id === entry.id);
      if (!item) continue;
      const take = Math.min(item.amount, remaining);
      item.amount -= take;
      remaining -= take;
    }
    setBonusPulse(newBonus.filter(b => b.amount > 0));
    if (remaining > 0) setPulseCredits(prev => Math.max(0, prev - remaining));
  };

  // addBonusPulse: create new 30-day expiry bonus entry
  const addBonusPulse_fn = (amount, source) => {
    const entry = {
      id: Date.now().toString(),
      amount,
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
      source,
      earnedAt: new Date().toISOString(),
    };
    setBonusPulse(prev => [...prev, entry]);
  };

  // consumePulse_compat: drop-in for setPulseCredits, bonus-first on deduction
  const consumePulse_compat = (updater) => {
    if (typeof updater === "function") {
      const total = pulseCredits + activeBonusPulse;
      const newTotal = updater(total);
      const delta = total - newTotal;
      if (delta > 0) consumePulse(delta);
      else if (delta < 0) setPulseCredits(prev => prev + Math.abs(delta));
    } else {
      setPulseCredits(updater);
    }
  };

  // -- ALWAYS-CURRENT STATE REF (updated synchronously on every render) --------
  // This prevents stale-closure bugs in async handlers like handleLogout
  latestSaveState.current = {
    assets, debts, goals, riskProfile,
    isPro, isProPlus, uploadCount, monthlyUploadCount, monthlyUploadMonth,
    pulseCredits, proExpiry, dispCur, settings, theme, customPresetId,
    activeIncomes, insurances, recurringItems, monthlyExpense, monthlyFixedIncome,
    bonusPulse, referrals, referredBy, networthSnapshots,
    ajWallets, ajTransactions, ajBudgets,
    onboardingComplete,
  };

  // -- AUTH HANDLERS (safe to reference state now) ----------------------------
  const handleLogin = (userData) => {
    isLoggingOut.current = false; // reset logout flag so onAuthStateChanged works after re-login
    cloudLoadDone.current = false; // block auto-save until cloud load done
    // Load from localStorage immediately (fast, works offline)
    const localSaved = loadAccountData(userData.email);
    const d = localSaved || DEFAULT_ACCOUNT_STATE;
    setUser(userData);
    setAssets(d.assets?.length ? d.assets : []);
    setDebts(d.debts || []);
    setGoals(d.goals || []);
    setRiskProfile(migrateRiskKey(d.riskProfile || null));
    setIsPro(d.isPro || false);
    setIsProPlus(d.isProPlus || false);
    setUploadCount(d.uploadCount || 0);
    setMonthlyUploadCount(d.monthlyUploadCount || 0);
    setMonthlyUploadMonth(d.monthlyUploadMonth || "");
    setPulseCredits(d.pulseCredits ?? 5);
    setProExpiry(d.proExpiry || null);
    setDispCur(d.dispCur || "IDR");
    setSettings({
      language: d.settings?.language || "id",
      notifications: d.settings?.notifications !== false,
      userName:
        d.settings?.userName ||
        userData.name ||
        userData.email?.split("@")[0] ||
        "",
      modules: d.settings?.modules || { realAssets: false },
      moneyFormat: d.settings?.moneyFormat || "abbreviated",
    });
    setTab("profile");
    setTheme(d.theme || "dark");
    setCustomPresetId(d.customPresetId || "midnight");
    setActiveIncomes(d.activeIncomes || []);
    setInsurances(d.insurances || []);
    setRecurringItems(d.recurringItems || []);
    setMonthlyExpense(d.monthlyExpense || "");
    setMonthlyFixedIncome(d.monthlyFixedIncome || "");
    setBonusPulse(d.bonusPulse || []);
    setReferrals(d.referrals || []);
    setReferredBy(d.referredBy || "");
    setNetworthSnapshots(d.networthSnapshots || []);
    setAjWallets(d.ajWallets || []);
    setAjTransactions(d.ajTransactions || []);
    setAjBudgets(d.ajBudgets || []);
    // Existing users (localSaved exists) are treated as onboarding-complete.
    // Brand new users (no saved data) start with onboardingComplete: false.
    setOnboardingComplete(localSaved ? (d.onboardingComplete !== false) : false);
    // Always redirect to AppSelector on every login (post_login_redirect rule)
    // Exception: preserve arthajourney selection when PWA quick-open shortcut is active
    if (!localStorage.getItem("wc_quick_open")) {
      setActiveApp(null);
    }
    // Read pending referral code — do NOT remove from localStorage yet;
    // the cloud callback will process it authoritatively after loading cloud data
    const pendingRef = localStorage.getItem("wc_pending_ref");
    if (pendingRef && !d.referredBy) {
      setReferredBy(pendingRef); // optimistic local-first update
    }

    // Then try Firestore (async - always authoritative source of truth)
    if (userData.uid) {
      // Compute this user's referral code (deterministic from uid)
      const myCode = "WC" + userData.uid.replace(/-/g, "").slice(0, 6).toUpperCase();
      // Always register this user's code so others can look them up
      registerReferralCode(userData.uid, myCode).catch(() => {});

      loadAccountDataCloud(userData.uid).then(async cloud => {
        if (!cloud) {
          // Firestore empty — new user. Push local data and process referral
          const localData = loadAccountData(userData.email);
          // Process referral for genuinely new user (no cloud record yet)
          const pRef = localStorage.getItem("wc_pending_ref");
          if (pRef && pRef !== myCode) {
            localStorage.removeItem("wc_pending_ref");
            setReferredBy(pRef);
            const referrerUid = await lookupReferralCode(pRef).catch(() => null);
            if (referrerUid && referrerUid !== userData.uid) {
              creditReferrer(referrerUid, userData.email || userData.uid).catch(() => {});
            }
            // Save referredBy to cloud immediately
            const payload = { ...(localData || {}), referredBy: pRef };
            saveAccountDataCloud(userData.uid, payload).catch(() => {});
          } else if (localData) {
            saveAccountDataCloud(userData.uid, localData).catch(() => {});
          }
          setTimeout(() => { cloudLoadDone.current = true; }, 300);
          return;
        }
        // Use cloud data (single source of truth)
        setAssets(cloud.assets?.length ? cloud.assets : []);
        setDebts(cloud.debts || []);
        setGoals(cloud.goals || []);
        setRiskProfile(migrateRiskKey(cloud.riskProfile || null));
        setIsPro(cloud.isPro || false);
        setIsProPlus(cloud.isProPlus || false);
        setUploadCount(cloud.uploadCount || 0);
        setMonthlyUploadCount(cloud.monthlyUploadCount || 0);
        setMonthlyUploadMonth(cloud.monthlyUploadMonth || "");
        setPulseCredits(cloud.pulseCredits ?? 5);
        setProExpiry(cloud.proExpiry || null);
        setDispCur(cloud.dispCur || "IDR");
        setSettings({
          language: cloud.settings?.language || "id",
          notifications: cloud.settings?.notifications !== false,
          userName: cloud.settings?.userName || userData.name || userData.email?.split("@")[0] || "",
          modules: cloud.settings?.modules || { realAssets: false },
          moneyFormat: cloud.settings?.moneyFormat || "abbreviated",
        });
        setTheme(cloud.theme || "dark");
        setCustomPresetId(cloud.customPresetId || "midnight");
        setActiveIncomes(cloud.activeIncomes || []);
        setInsurances(cloud.insurances || []);
        setRecurringItems(cloud.recurringItems || []);
        setMonthlyExpense(cloud.monthlyExpense || "");
        setMonthlyFixedIncome(cloud.monthlyFixedIncome || "");
        setBonusPulse(cloud.bonusPulse || []);
        setReferrals(cloud.referrals || []);

        // Process referral: only if cloud doesn't already have referredBy recorded
        const pRef = localStorage.getItem("wc_pending_ref");
        if (pRef && !cloud.referredBy && pRef !== myCode) {
          localStorage.removeItem("wc_pending_ref");
          setReferredBy(pRef);
          const referrerUid = await lookupReferralCode(pRef).catch(() => null);
          if (referrerUid && referrerUid !== userData.uid) {
            creditReferrer(referrerUid, userData.email || userData.uid).catch(() => {});
          }
          // Persist referredBy to cloud
          saveAccountDataCloud(userData.uid, { ...cloud, referredBy: pRef }).catch(() => {});
        } else {
          setReferredBy(cloud.referredBy || "");
          // Clean up stale pending ref (user already has referredBy in cloud)
          if (pRef) localStorage.removeItem("wc_pending_ref");
        }

        setNetworthSnapshots(cloud.networthSnapshots || []);
        setAjWallets(cloud.ajWallets || []);
        setAjTransactions(cloud.ajTransactions || []);
        setAjBudgets(cloud.ajBudgets || []);
        // Existing cloud users default to onboarding complete if field is missing
        setOnboardingComplete(cloud.onboardingComplete !== false);
        // Mirror cloud data to localStorage as offline cache
        saveAccountData(userData.email, cloud);
        // Delay cloudLoadDone agar React flush semua setState sebelum auto-save
        setTimeout(() => { cloudLoadDone.current = true; }, 300);
      }).catch(() => {
        // Cloud load failed — clean up pending ref optimistically processed above
        setTimeout(() => { cloudLoadDone.current = true; }, 300);
      });
    }
  };

  // Guest browsing: load dummy data, skip auth/onboarding entirely.
  // cloudLoadDone.current is deliberately never set to true here, which blocks
  // the auto-save effect below — nothing typed during preview ever persists.
  const handlePreviewStart = () => {
    isPreviewRef.current = true;
    cloudLoadDone.current = false;
    const d = getPreviewData();
    setUser({ email: "preview@wealthpulse.local", name: "Tamu", photo: null, uid: null, isPreview: true });
    setIsPreview(true);
    setAssets(d.assets);
    setDebts(d.debts);
    setGoals(d.goals);
    setRiskProfile(d.riskProfile);
    setIsPro(false);
    setIsProPlus(false);
    setUploadCount(0);
    setMonthlyUploadCount(0);
    setMonthlyUploadMonth("");
    setPulseCredits(d.pulseCredits);
    setProExpiry(null);
    setDispCur("IDR");
    setSettings(d.settings);
    setTheme("dark");
    setCustomPresetId("midnight");
    setActiveIncomes(d.activeIncomes);
    setInsurances(d.insurances);
    setRecurringItems(d.recurringItems);
    setMonthlyExpense(d.monthlyExpense);
    setMonthlyFixedIncome(d.monthlyFixedIncome);
    setBonusPulse([]);
    setReferrals([]);
    setReferredBy("");
    setNetworthSnapshots(d.networthSnapshots);
    setAjWallets(d.ajWallets);
    setAjTransactions(d.ajTransactions);
    setAjBudgets(d.ajBudgets);
    setOnboardingComplete(true);
    setTab("profile");
    setActiveApp(null);
  };

  const handleLogout = async () => {
    isLoggingOut.current = true;
    // Read from the always-current ref — avoids stale closure capturing old state
    const currentUser = user;
    if (currentUser?.uid) {
      // latestSaveState.current is updated on every render, so it's always fresh
      const savePayload = { ...latestSaveState.current };
      // Await Firestore save so data is committed before the next login loads it
      setLogoutSaving(true);
      try {
        await saveAccountDataCloud(currentUser.uid, savePayload);
      } catch (e) {
        console.error("[WC] Logout cloud save failed:", e.message);
      }
      // Keep localStorage in sync as offline cache
      if (currentUser?.email) saveAccountData(currentUser.email, savePayload);
    }
    localStorage.removeItem("wc_session");
    localStorage.removeItem("wc_theme");
    localStorage.removeItem("wc_custom_theme");
    // Sign out from Firebase FIRST — LoginScreen mounts an onAuthStateChanged listener
    // and will immediately re-login the user if Firebase still shows them authenticated.
    try { await signOut(auth); } catch {}
    setLogoutSaving(false);
    isPreviewRef.current = false;
    setIsPreview(false);
    setUser(null);
    setAssets([]);
    setDebts([]);
    setGoals([]);
    setRiskProfile(null);
    setIsPro(false);
    setIsProPlus(false);
    setUploadCount(0);
    setMonthlyUploadCount(0);
    setMonthlyUploadMonth("");
    setPulseCredits(5);
    setProExpiry(null);
    setActiveIncomes([]);
    setInsurances([]);
    setRecurringItems([]);
    setMonthlyExpense("");
    setMonthlyFixedIncome("");
    setBonusPulse([]);
    setReferrals([]);
    setReferredBy("");
    setAjWallets([]);
    setAjTransactions([]);
    setAjBudgets([]);
    setHideValues(false);
    setTheme("dark");
    setCustomPresetId("midnight");
    setActiveApp(null);
    setNetworthSnapshots([]);
  };

  // Regular logout keeps the login tab; the preview banner's CTA jumps straight to Daftar.
  const handleLogoutToLogin = () => { setLoginInitialMode('login'); handleLogout(); };
  const handleExitToRegister = () => { setLoginInitialMode('register'); handleLogout(); };

  const handleUpgrade = (tierChoice = "pro", planId = "monthly") => {
    const planDays = { monthly: 30, biannual: 180, annual: 365 };
    const durationDays = planDays[planId] || 30;
    const months = Math.max(1, Math.round(durationDays / 30));

    // Pro → Pro+ upgrade: keep the same expiry, only add incremental Pulse
    if (tierChoice === "proplus" && isPro && !isProPlus && proExpiry?.expiryDate) {
      const msLeft = new Date(proExpiry.expiryDate) - Date.now();
      const remainingMonths = Math.max(1, Math.ceil(msLeft / (30 * 24 * 60 * 60 * 1000)));
      // Pro+ gives 80/mo, Pro gives 20/mo → user already has Pro Pulse, add only the 60/mo difference
      setPulseCredits(prev => prev + 60 * remainingMonths);
      setIsProPlus(true);
      return; // keep same expiry date
    }

    setIsPro(true);
    if (tierChoice === "proplus") setIsProPlus(true);
    const pulsePerMonth = tierChoice === "proplus" ? 80 : 20;
    setPulseCredits(prev => prev + pulsePerMonth * months);
    const expDate = new Date();
    expDate.setDate(expDate.getDate() + durationDays);
    setProExpiry({
      expiryDate: expDate.toISOString(),
      daysLeft: durationDays,
      dateStr: expDate.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" }),
    });
  };

  const tier = getTier(isPro, isProPlus);

  const T = useMemo(() => {
    if (theme === "custom") {
      const preset = CUSTOM_PRESETS.find((p) => p.id === customPresetId);
      return preset ? applyPreset(preset) : THEMES.custom;
    }
    return THEMES[theme] || THEMES.dark;
  }, [theme, customPresetId]);

  // Persist theme choice
  const handleSetTheme = (t) => {
    setTheme(t);
    try {
      localStorage.setItem("wc_theme", t);
    } catch {}
  };

  // Persist keepSignIn preference
  const handleSetKeepSignIn = (val) => {
    setKeepSignIn(val);
    try { localStorage.setItem('wc_keep_signin', val ? 'true' : 'false'); } catch {}
  };

  // Global notifications toggle — master ON/OFF flag (does not modify per-feature settings)
  const handleToggleGlobalNotif = (val) => {
    setSettings(p => ({ ...p, notifications: val }));
  };

  // Sync money format singleton so fMoney respects the setting without prop drilling
  useEffect(() => {
    setMoneyFull(settings.moneyFormat === "full");
  }, [settings.moneyFormat]);

  // Auto-logout after 1 hour inactivity when keepSignIn is false
  useEffect(() => {
    if (!user || keepSignIn) return;
    const TIMEOUT = 60 * 60 * 1000; // 1 hour
    let timer = null;
    const reset = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        handleLogout();
      }, TIMEOUT);
    };
    const events = ['mousemove', 'keydown', 'click', 'scroll', 'touchstart'];
    events.forEach(e => window.addEventListener(e, reset, { passive: true }));
    reset(); // start timer immediately
    return () => {
      if (timer) clearTimeout(timer);
      events.forEach(e => window.removeEventListener(e, reset));
    };
  }, [user, keepSignIn]); // handleLogout is stable (defined once in component body)

  // -- Fetch crypto + metals + USD/IDR via CoinCap (60 menit) -------
  const fetchCryptoAndMetals = useCallback(async () => {
    setPriceLoading(true);
    const CACHE_KEY = 'wc_cache_crypto';
    const TTL = 60 * 60 * 1000;
    try {
      const cached = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
      if (cached && Date.now() - cached.ts < TTL) {
        setLivePrices(p => ({ ...p, crypto: cached.crypto, gold: cached.gold, silver: cached.silver }));
        // Only restore USD from crypto cache — EUR/CNY/SGD are managed by fetchForex
        if (cached.rates?.USD) RATES.USD = cached.rates.USD;
        setAssets(prev => prev.map(a => {
          // Only update liveValue for legacy assets without manual pricePerCoin
          if (a.coinId && cached.crypto?.[a.coinId] && !a.pricePerCoin)
            return { ...a, liveValue: a.quantity * cached.crypto[a.coinId].idr };
          return a;
        }));
        setPriceLoading(false);
        return;
      }
    } catch {}
    try {
      const COIN_MAP = { bitcoin: 'bitcoin', ethereum: 'ethereum', binancecoin: 'binance-coin', solana: 'solana', ripple: 'ripple' };
      const ccIds = Object.values(COIN_MAP).join(',');
      const [cryptoRes, goldRes, silverRes, idrRes] = await Promise.all([
        fetch(`https://api.coincap.io/v2/assets?ids=${ccIds}&limit=10`, { headers: CC_HDR }),
        fetch('https://api.coincap.io/v2/rates/tether-gold', { headers: CC_HDR }),
        fetch('https://api.coincap.io/v2/rates/silver', { headers: CC_HDR }),
        fetch('https://api.coincap.io/v2/rates/indonesian-rupiah', { headers: CC_HDR }),
      ]);
      const [cryptoRaw, goldRaw, silverRaw, idrRaw] = await Promise.all([
        cryptoRes.json(), goldRes.json(), silverRes.json(), idrRes.json()
      ]);

      const idrRateUsd = parseFloat(idrRaw?.data?.rateUsd || 0);
      const usdToIdr = idrRateUsd > 0 ? Math.round(1 / idrRateUsd) : 16800;

      const cryptoData = {};
      (cryptoRaw?.data || []).forEach(coin => {
        const priceUsd = parseFloat(coin.priceUsd || 0);
        const geckoId = Object.keys(COIN_MAP).find(k => COIN_MAP[k] === coin.id) || coin.id;
        cryptoData[geckoId] = { idr: Math.round(priceUsd * usdToIdr), usd: priceUsd };
      });

      const goldUsdOz = parseFloat(goldRaw?.data?.rateUsd || 0);
      const silverUsdOz = parseFloat(silverRaw?.data?.rateUsd || 0);
      const goldPerGram = goldUsdOz > 0 ? Math.round((goldUsdOz * usdToIdr) / 31.1035) : 1580000;
      const silverPerGram = silverUsdOz > 0 ? Math.round((silverUsdOz * usdToIdr) / 31.1035) : 20000;

      // Only update USD from CoinCap — EUR/CNY/SGD are managed exclusively by fetchForex
      // to avoid race condition overwriting freshly-fetched forex rates with stale cache values
      RATES.USD = usdToIdr;

      const toSave = { ts: Date.now(), crypto: cryptoData, gold: goldPerGram, silver: silverPerGram };
      localStorage.setItem(CACHE_KEY, JSON.stringify(toSave));

      setLivePrices(p => ({ ...p, crypto: cryptoData, gold: goldPerGram, silver: silverPerGram }));
      setLastUpdated(new Date().toLocaleTimeString('id-ID'));
      setAssets(prev => prev.map(a => {
        // Only update liveValue for legacy assets without manual pricePerCoin
        if (a.coinId && cryptoData[a.coinId] && !a.pricePerCoin)
          return { ...a, liveValue: a.quantity * cryptoData[a.coinId].idr };
        return a;
      }));
    } catch (e) {
      console.warn('CoinCap fetch failed:', e.message);
      setLivePrices(p => ({ ...p, gold: p.gold || 1580000, silver: p.silver || 20000 }));
    }
    setPriceLoading(false);
  }, []);

  // -- Fetch USD/EUR/CNY/SGD: server proxy → CDN fallback ------------------
  const fetchForex = useCallback(async (forceRefresh = false) => {
    const CACHE_KEY = 'wc_cache_forex';
    const TTL = 30 * 60 * 1000; // 30 minutes

    // Only apply valid (non-null, non-NaN, positive) rate values
    const applyRates = (rates, cacheKey) => {
      const valid = {};
      Object.entries(rates).forEach(([k, v]) => {
        if (v != null && typeof v === 'number' && !isNaN(v) && v > 0) valid[k] = v;
      });
      try { localStorage.setItem(cacheKey, JSON.stringify({ ts: Date.now(), rates: valid })); } catch {}
      Object.assign(RATES, valid);
      setLivePrices(p => ({ ...p })); // trigger re-render so UI reads updated RATES
    };

    if (!forceRefresh) {
      try {
        const cached = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
        if (cached && Date.now() - cached.ts < TTL) {
          applyRates(cached.rates, CACHE_KEY);
          return;
        }
      } catch {}
    }

    // Layer 1: server-side proxy (/api/rates tries 3 REST APIs + CDN internally)
    try {
      const res = await fetch('/api/rates');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (data.rates && data.source !== 'fallback') {
        applyRates(data.rates, CACHE_KEY);
        return;
      }
    } catch (e) { console.warn('[fetchForex] Server failed:', e.message); }

    // Layer 2: browser → jsDelivr CDN per-currency direct endpoints (no cross-rate math)
    const CDN = 'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies';
    try {
      const [usdRes, eurRes, cnyRes, sgdRes] = await Promise.all([
        fetch(`${CDN}/usd.json`),
        fetch(`${CDN}/eur.json`),
        fetch(`${CDN}/cny.json`),
        fetch(`${CDN}/sgd.json`),
      ]);
      if (!usdRes.ok || !eurRes.ok || !cnyRes.ok || !sgdRes.ok) throw new Error('CDN fetch failed');
      const [usdD, eurD, cnyD, sgdD] = await Promise.all([usdRes.json(), eurRes.json(), cnyRes.json(), sgdRes.json()]);
      if (!usdD?.usd?.idr) throw new Error('CDN: usd.idr missing');
      if (!eurD?.eur?.idr) throw new Error('CDN: eur.idr missing');
      if (!cnyD?.cny?.idr) throw new Error('CDN: cny.idr missing');
      if (!sgdD?.sgd?.idr) throw new Error('CDN: sgd.idr missing');
      const rates = {
        IDR: 1,
        USD: Math.round(usdD.usd.idr),
        EUR: Math.round(eurD.eur.idr),
        CNY: Math.round(cnyD.cny.idr),
        SGD: Math.round(sgdD.sgd.idr),
      };
      applyRates(rates, CACHE_KEY);
    } catch (e) { console.warn('[fetchForex] CDN fallback failed:', e.message); }
  }, []);

  useEffect(() => {
    // Force-fetch fresh rates on startup — ignore stale cache
    fetchCryptoAndMetals();
    fetchForex(true);
    const t1 = setInterval(fetchCryptoAndMetals, 60 * 60 * 1000);
    const t2 = setInterval(fetchForex, 30 * 60 * 1000); // refresh every 30 min
    return () => { clearInterval(t1); clearInterval(t2); };
  }, [fetchCryptoAndMetals, fetchForex]);

  const total = useMemo(
    () => assets.reduce((s, a) => s + getIDR(a), 0),
    [assets]
  );
  const profile = riskProfile ? (RISK_PROFILES[riskProfile] ?? null) : null;
  const profileColor = profile?.color ?? T.accent;
  // seg for header: based on NET worth (gross - debts) for accurate wealth positioning
  const totalLiabilities = debts.reduce(
    (s, d) => s + parseVal(d.outstanding),
    0
  );
  const netWorth = total - totalLiabilities;
  const seg = getWealthSegment(Math.max(0, netWorth)); // segment from NET
  const grossSeg = getWealthSegment(total); // gross segment (for reference)

  // Masked value display
  const displayMoney = (val, cur) => (hideValues ? "••••••" : fMoney(val, cur));

  const handleSetTab = (t) => {
    if (t === "settings") {
      setShowSettings(true); // open popup, keep current tab unchanged
      return;
    }
    setTab(t);
  };
  const FONT_FAMILIES = {
    dm: "'DM Sans', system-ui, sans-serif",
    playfair: "'Playfair Display', Georgia, serif",
    georgia: "Georgia, serif",
    arial: "Arial, sans-serif",
    calibri: "Calibri, Candara, sans-serif",
    times: "'Times New Roman', Times, serif",
    comic: "'Comic Sans MS', cursive",
    system: "system-ui, sans-serif",
  };
  const activeFontFamily = FONT_FAMILIES[settings.fontFamily || "dm"];

  const tabProps = { assets, riskProfile, dispCur, livePrices, T, hideValues };

  // Expiry enforcement
  useEffect(() => {
    const checkExpiry = () => {
      if (!proExpiry) return;
      if (proExpiry.expiryDate) {
        const now = new Date();
        const expDate = new Date(proExpiry.expiryDate);
        const msLeft = expDate - now;
        const daysLeft = Math.ceil(msLeft / (1000 * 60 * 60 * 24));
        if (msLeft <= 0) {
          setIsPro(false);
          setIsProPlus(false);
          setProExpiry(null);
          if (user?.email && cloudLoadDone.current) {
            saveAccountData(user.email, {
              assets, debts, goals, riskProfile,
              isPro: false, isProPlus: false,
              uploadCount, monthlyUploadCount, monthlyUploadMonth,
              pulseCredits, proExpiry: null,
              dispCur, settings, theme, customPresetId,
              activeIncomes, insurances, monthlyExpense, monthlyFixedIncome,
            });
          }
        } else if (daysLeft !== proExpiry.daysLeft) {
          setProExpiry(p => ({ ...p, daysLeft }));
        }
      }
    };
    checkExpiry();
    const t = setInterval(checkExpiry, 60 * 1000);
    return () => clearInterval(t);
  }, [proExpiry, user, assets, debts, goals, riskProfile, uploadCount, dispCur, settings, theme, customPresetId]);

  // Auto-save to localStorage (instant) AND Firestore (cloud sync)
  useEffect(() => {
    if (!user?.email) return;
    if (!cloudLoadDone.current) return; // wait for cloud load before saving
    const payload = {
      assets,
      debts,
      goals,
      riskProfile,
      isPro,
      isProPlus,
      uploadCount,
      monthlyUploadCount,
      monthlyUploadMonth,
      pulseCredits,
      proExpiry,
      dispCur,
      settings,
      theme,
      customPresetId,
      activeIncomes,
      insurances,
      recurringItems,
      monthlyExpense,
      monthlyFixedIncome,
      bonusPulse,
      referrals,
      referredBy,
      networthSnapshots,
      ajWallets,
      ajTransactions,
      ajBudgets,
    };
    saveAccountData(user.email, payload);
    if (user?.uid) {
      saveAccountDataCloud(user.uid, payload)
        .then(() => console.log("[WC] Firestore save OK uid:", user.uid))
        .catch(e => console.error("[WC] Firestore save FAILED:", e.message));
    } else {
      console.warn("[WC] No uid - Firestore skip");
    }
  }, [
    assets,
    debts,
    goals,
    riskProfile,
    isPro,
    isProPlus,
    uploadCount,
    monthlyUploadCount,
    monthlyUploadMonth,
    pulseCredits,
    proExpiry,
    dispCur,
    settings,
    activeIncomes,
    insurances,
    recurringItems,
    monthlyExpense,
    monthlyFixedIncome,
    bonusPulse,
    referrals,
    referredBy,
    networthSnapshots,
    ajWallets,
    ajTransactions,
    ajBudgets,
  ]);

  // Reconcile activeIncomes with assets — auto-remove stale "biz_*" entries when
  // a business asset is deleted so Finance Tools never shows a ghost entry.
  useEffect(() => {
    if (!activeIncomes.length) return;
    const assetIds = new Set(assets.map(a => String(a.id)));
    const valid = activeIncomes.filter(ai => {
      if (!ai.id?.startsWith("biz_")) return true; // non-biz entries (salary, etc.) keep
      return assetIds.has(ai.id.slice(4)); // remove if matching asset no longer exists
    });
    if (valid.length !== activeIncomes.length) {
      setActiveIncomes(valid);
    }
  }, [assets]); // eslint-disable-line

  useEffect(() => {
  // Guard 1: tunggu cloud load selesai (hindari race condition Firestore)
  if (!cloudLoadDone.current) return;
  // Guard 2: data belum siap
  if (!assets.length || !ajWallets.length) return;
 
  const walletId = ajWallets[0]?.id;
  if (!walletId) return;
 
  const { newTransactions, updatedAssets } = syncPassiveIncome(
    assets,
    ajTransactions,
    walletId
  );
 
  if (newTransactions.length === 0) return;
 
  setAjTransactions(prev => [...prev, ...newTransactions]);
  setAssets(updatedAssets); // update incomeSchedule.lastPaid + nextDate
}, [cloudLoadDone.current, assets, ajWallets]); // eslint-disable-line
  
  // handleLoginRef: always points to the latest handleLogin so onAuthStateChanged
  // (which runs inside a useEffect([], []) closure) never calls a stale version.
  const handleLoginRef = React.useRef(null);
  handleLoginRef.current = handleLogin;

  // -- Firebase session check on mount ----------------------------------------
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      if (firebaseUser && !isLoggingOut.current && !isPreviewRef.current) {
        const isGoogle = firebaseUser.providerData?.some(p => p.providerId === 'google.com');
        if (firebaseUser.emailVerified || isGoogle) {
          // Guard: if cloud data is already loaded for this user, skip re-init.
          // Firebase can re-fire onAuthStateChanged for token refresh etc., and
          // calling handleLogin again resets cloudLoadDone.current which blocks saves.
          if (cloudLoadDone.current) return;
          const cached = (() => { try { return JSON.parse(localStorage.getItem('wc_session') || 'null'); } catch { return null; } })();
          if (cached?.email === firebaseUser.email) {
            handleLoginRef.current(cached);
          } else {
            const userData = { email: firebaseUser.email, name: firebaseUser.displayName || firebaseUser.email.split('@')[0], photo: firebaseUser.photoURL, uid: firebaseUser.uid };
            handleLoginRef.current(userData);
          }
        }
      }
      setAuthChecking(false);
    });
    return () => unsub();
  }, []);

  // Capture ?ref= referral code from URL before login (store in localStorage)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const ref = params.get("ref");
    if (ref) {
      localStorage.setItem("wc_pending_ref", ref);
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, []);

  // -- Show login if not authenticated ----------------------------------------
  if (authChecking) return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: T.bg }}>
      <div style={{ color: T.muted, fontSize: 13 }}>Memuat...</div>
    </div>
  );
  if (!user) return <LoginScreen onLogin={handleLogin} T={T} keepSignIn={keepSignIn} setKeepSignIn={handleSetKeepSignIn} onPreview={handlePreviewStart} initialMode={loginInitialMode} />;

  // Onboarding — hard lock for new users until 13-step tutorial is complete
  if (!onboardingComplete) {
    return (
      <OnboardingFlow
        T={T}
        onComplete={() => setOnboardingComplete(true)}
        setAjWallets={setAjWallets}
        setAjBudgets={setAjBudgets}
        setRiskProfile={setRiskProfile}
        setAssets={setAssets}
        setGoals={setGoals}
        setMonthlyIncome={setMonthlyFixedIncome}
        setDebts={setDebts}
      />
    );
  }

  // App selector — shown on every login after onboarding (post_login_redirect rule)
  const handleSetActiveApp = (app) => {
    localStorage.setItem("wc_active_app", app);
    setActiveApp(app);
  };

  if (!activeApp) {
    return (
      <>
        {isPreview && <PreviewBanner onRegister={handleExitToRegister} />}
        <AppSelector
          user={user}
          T={T}
          onSelect={handleSetActiveApp}
          onLogout={handleLogoutToLogin}
          logoutSaving={logoutSaving}
        />
      </>
    );
  }

  // Artha Journey shell
  if (activeApp === "arthajourney") {
    return (
      <>
        {isPreview && <PreviewBanner onRegister={handleExitToRegister} />}
        <ArthaJourneyApp
          user={user}
          T={T}
          isPro={isPro}
          isProPlus={isProPlus}
          pulseCredits={totalAvailablePulse}
          assets={assets}
          debts={debts}
          setDebts={setDebts}
          activeIncomes={activeIncomes}
          monthlyFixedIncome={monthlyFixedIncome}
          settings={settings}
          setSettings={setSettings}
          theme={theme}
          setTheme={handleSetTheme}
          dispCur={dispCur}
          setDispCur={setDispCur}
          fontScale={fontScale}
          setFontScale={setFontScale}
          customPresetId={customPresetId}
          setCustomPresetId={setCustomPresetId}
          setShowUpgrade={setShowUpgrade}
          activeApp={activeApp}
          setActiveApp={handleSetActiveApp}
          onLogout={handleLogoutToLogin}
          logoutSaving={logoutSaving}
          ajWallets={ajWallets}
          setAjWallets={setAjWallets}
          ajTransactions={ajTransactions}
          setAjTransactions={setAjTransactions}
          ajBudgets={ajBudgets}
          setAjBudgets={setAjBudgets}
          setPulseCredits={consumePulse_compat}
        />
        {/* UpgradePanel shared with WP — triggered by header badge or settings */}
        <UpgradePanel
          show={showUpgrade}
          onClose={() => setShowUpgrade(false)}
          onUpgrade={handleUpgrade}
          isPro={isPro}
          isProPlus={isProPlus}
          proExpiry={proExpiry}
          pulseCredits={totalAvailablePulse}
          setPulseCredits={consumePulse_compat}
          user={user}
          T={T}
          initialTab={upgradePanelTab}
          bonusPulse={bonusPulse}
          activeBonusPulse={activeBonusPulse}
          referralCode={referralCode}
          referrals={referrals}
          addBonusPulse={addBonusPulse_fn}
        />
        <QuickTxWidget
          wallets={ajWallets}
          setAjTransactions={setAjTransactions}
          T={T}
          visible={activeApp === "arthajourney"}
          budgets={ajBudgets}
        />
      </>
    );
  }

  return (
    <>
    {isPreview && <PreviewBanner onRegister={handleExitToRegister} />}
    <div
      style={{
        display: "flex",
        minHeight: "100vh",
        background: T.bg,
        fontFamily: activeFontFamily,
        zoom: fontScale,
        color: T.text,
      }}
    >
      <style>{`@import url('https://fonts.googleapis.com/css2?family=Playfair+Display:wght@400;600;700&family=DM+Sans:ital,opsz,wght@0,9..40,300;0,9..40,400;0,9..40,500;0,9..40,600&display=swap');:root{--fs:${fontScale}rem}*{box-sizing:border-box;margin:0;padding:0}input::placeholder{color:${T.muted}}select option{background:${T.card}}::-webkit-scrollbar{width:3px}::-webkit-scrollbar-thumb{background:${T.border};border-radius:2px}input[type=range]{height:4px}`}</style>

      {/* Sidebar */}
      <Sidebar
        tab={tab}
        setTab={handleSetTab}
        T={T}
        isPro={isPro}
        isProPlus={isProPlus}
        sideOpen={sideOpen}
        setSideOpen={setSideOpen}
        modules={settings.modules}
        setShowUpgrade={setShowUpgrade}
        activeApp={activeApp}
        setActiveApp={handleSetActiveApp}
      />

      {/* Main */}
      <div
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          minWidth: 0,
        }}
      >
        {/* Top header bar */}
        <div
          style={{
            borderBottom: `1px solid ${T.border}`,
            padding: "10px 16px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            background: T.surface,
            position: "sticky",
            top: 0,
            zIndex: 90,
          }}
        >
          <div>
            <div
              style={{
                color: T.text,
                fontSize: 14,
                fontWeight: "bold",
                fontFamily: "'Playfair Display', Georgia, serif",
                textTransform: "capitalize",
              }}
            >
              {tab === "profile"
                ? `${settings.userName || "Profil"} ◎`
                : NAV_ITEMS.find((n) => n.id === tab)?.label || tab}
            </div>
            <div style={{ color: T.muted, fontSize: 9, letterSpacing: 1.5 }}>
              WEALTH◎PULSE · v7
              {priceLoading
                ? " · ↻"
                : lastUpdated
                ? ` · live ${lastUpdated}`
                : ""}
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <div style={{ textAlign: "right" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <div style={{ textAlign: "right" }}>
                  <div style={{ color: T.accent, fontSize: 15, fontWeight: "bold" }}>
                    {displayMoney(total, dispCur)}
                  </div>
                  {dispCur !== "IDR" && RATES[dispCur] && (
                    <div style={{ color: T.muted, fontSize: 10, marginTop: 1 }}>
                      1 {dispCur} = Rp{RATES[dispCur].toLocaleString("id-ID")}
                    </div>
                  )}
                </div>
                {/* Hide/show toggle */}
                <button
                  onClick={() => setHideValues((p) => !p)}
                  style={{
                    background: "none",
                    border: "none",
                    cursor: "pointer",
                    fontSize: 14,
                    color: T.muted,
                    padding: "2px 4px",
                    lineHeight: 1,
                  }}
                  title={hideValues ? "Tampilkan nilai" : "Sembunyikan nilai"}
                >
                  {hideValues ? "👁" : "🙈"}
                </button>
              </div>
              <div
                style={{
                  display: "flex",
                  gap: 5,
                  justifyContent: "flex-end",
                  alignItems: "center",
                  marginTop: 1,
                }}
              >
                {profile && (
                  <span
                    style={{
                      fontSize: 9,
                      padding: "1px 6px",
                      borderRadius: 3,
                      background: profileColor + "1a",
                      color: profileColor,
                      fontWeight: 700,
                    }}
                  >
                    {profile.emoji} {profile.label}
                  </span>
                )}
                <span
                  style={{
                    fontSize: 9,
                    padding: "1px 5px",
                    borderRadius: 3,
                    background: seg.color + "18",
                    color: seg.color,
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                  title={`Net: ${fMoney(netWorth)} | Gross: ${fMoney(total)}`}
                >
                  {seg.icon} {seg.short}
                  {grossSeg.short !== seg.short && (
                    <span
                      style={{
                        color: seg.color,
                        fontSize: 8,
                        marginLeft: 3,
                      }}
                    >
                      (G:{grossSeg.short})
                    </span>
                  )}
                </span>
              </div>
            </div>
            {/* Free/Pro badge */}
            {isPro ? (
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "flex-end",
                  gap: 2,
                }}
              >
                <span
                  style={{
                    fontSize: 10,
                    padding: "4px 9px",
                    borderRadius: 6,
                    background: T.accentDim,
                    color: isProPlus ? "#9b7ef8" : T.accent,
                    fontWeight: "bold",
                    border: `1px solid ${
                      isProPlus ? "#9b7ef833" : T.accentSoft
                    }`,
                    cursor: "pointer",
                  }}
                  onClick={() => setShowUpgrade(true)}
                >
                  {isProPlus ? "💎 PRO+" : "⭐ PRO"}
                </span>
                {proExpiry && proExpiry.daysLeft <= 7 && proExpiry.daysLeft > 0 && (
                  <span style={{ fontSize: 9, color: proExpiry.daysLeft <= 3 ? T.red : T.orange }}>
                    {"⚠"} Berakhir{" "}
                    {proExpiry.daysLeft === 1 ? "besok" : proExpiry.daysLeft + " hari lagi"}
                  </span>
                )}
                {proExpiry && proExpiry.daysLeft === 0 && (
                  <span style={{ fontSize: 9, color: T.red }}>
                    {"⚠"} Berakhir hari ini
                  </span>
                )}
                {proExpiry && proExpiry.daysLeft > 7 && (
                  <span style={{ fontSize: 9, color: T.muted }}>
                    s/d {proExpiry.dateStr}
                  </span>
                )}
              </div>
            ) : (
              <button
                onClick={() => setShowUpgrade(true)}
                style={{
                  fontSize: 10,
                  padding: "4px 9px",
                  borderRadius: 6,
                  background: T.redDim,
                  color: T.red,
                  border: `1px solid ${T.red}33`,
                  cursor: "pointer",
                  fontWeight: "bold",
                }}
              >
                FREE · Upgrade
              </button>
            )}
          </div>
        </div>

        {/* Content */}
        <div style={{ flex: 1, overflowY: "auto", padding: "0 0 80px", position: "relative" }}>
            <Watermark app="wp" />
          <div style={{ maxWidth: 640, margin: "0 auto" }}>
            {/* First-time feature popup — show once per WP tab, keyed so it resets per tab */}
            {(() => {
              const WP_POPUPS = {
                profile:       { icon: "👤", title: "Profil Keuangan",      content: "Di halaman ini Anda dapat melihat ringkasan kekayaan bersih, segmen keuangan, alokasi aset saat ini, serta skor kesehatan keuangan Anda secara keseluruhan." },
                portfolio:     { icon: "💼", title: "Portofolio Aset",       content: "Di halaman ini Anda dapat mencatat dan memantau semua aset investasi Anda — saham, obligasi, reksa dana, properti, kripto, dan lainnya." },
                rebalance:     { icon: "⚖️", title: "Rebalance Portofolio",  content: "Di halaman ini Anda dapat melihat deviasi antara alokasi aset saat ini dengan target profil risiko, dan mendapatkan rekomendasi rebalancing." },
                goal:          { icon: "🎯", title: "Goals Keuangan",        content: "Di halaman ini Anda dapat menetapkan dan melacak tujuan keuangan jangka panjang — dari dana darurat, DP rumah, hingga dana pensiun." },
                "finance-tools": { icon: "📊", title: "Finance Tools",       content: "Di halaman ini tersedia berbagai kalkulator keuangan: simulasi investasi, DCA, cicilan KPR, dana pensiun, dan analisis keuangan lainnya." },
                debt:          { icon: "💳", title: "Manajemen Hutang",      content: "Di halaman ini Anda dapat mencatat, memantau, dan merencanakan pelunasan semua hutang — dari KPR, kartu kredit, hingga pinjaman personal." },
                networth:      { icon: "📈", title: "Net Worth Tracker",     content: "Di halaman ini Anda dapat melacak pertumbuhan kekayaan bersih dari waktu ke waktu, lengkap dengan grafik historis dan proyeksi." },
                "real-assets": { icon: "🏡", title: "Properti & Bisnis",    content: "Di halaman ini Anda dapat mencatat aset riil seperti properti dan kepemilikan bisnis, termasuk estimasi nilai pasar dan arus kas." },
                insurance:     { icon: "🛡️", title: "Asuransi",             content: "Di halaman ini Anda dapat mencatat polis asuransi yang dimiliki — jiwa, kesehatan, kendaraan — dan memantau kecukupan proteksi Anda." },
                risk:          { icon: "🎲", title: "Profil Risiko",         content: "Di halaman ini Anda dapat mengisi kuesioner profil risiko untuk mendapatkan rekomendasi alokasi aset yang sesuai dengan tujuan investasi Anda." },
                ai:            { icon: "✦",  title: "AI Advisor",            content: "Di halaman ini Anda dapat berkonsultasi dengan AI Advisor untuk analisis portofolio, perencanaan keuangan, dan rekomendasi investasi personal." },
                peers:         { icon: "👥", title: "Peer Benchmark",        content: "Di halaman ini Anda dapat membandingkan kondisi keuangan Anda dengan peer group yang serupa — segera hadir!" },
                family:        { icon: "👨‍👩‍👧", title: "Family Wealth",      content: "Di halaman ini Anda dapat mengelola keuangan keluarga secara kolaboratif — segera hadir!" },
                community:     { icon: "🤝", title: "Komunitas",             content: "Di halaman ini Anda dapat terhubung dengan komunitas investor dan berbagi insight keuangan — segera hadir!" },
              };
              const cfg = WP_POPUPS[tab];
              if (!cfg) return null;
              return <FeaturePopup key={tab} T={T} featureKey={"wp_" + tab} icon={cfg.icon} title={cfg.title} content={cfg.content} />;
            })()}
            {tab === "profile" && (
              <ProfileScene
                {...tabProps}
                settings={settings}
                setSettings={setSettings}
                setTab={handleSetTab}
                debts={debts || []}
                goals={goals || []}
                insurances={insurances}
                isPro={isPro}
                isProPlus={isProPlus}
                monthlyExpense={monthlyExpense}
                monthlyFixedIncome={monthlyFixedIncome}
                activeIncomes={activeIncomes}
                userEmail={user?.email || ""}
                userPhoto={user?.photo || ""}
              />
            )}
            {tab === "risk" && (
              <RiskScene
                riskProfile={riskProfile}
                setRiskProfile={setRiskProfile}
                T={T}
                onDone={() => handleSetTab("profile")}
              />
            )}
            {tab === "portfolio" && (
              <>
                <PassiveIncomeSummary
                  assets={assets}
                  setAssets={setAssets}
                  dispCur={dispCur}
                  T={T}
                  hideValues={hideValues}
                  activeIncomes={activeIncomes}
                />
                <ActiveIncomeSummary
                  activeIncomes={activeIncomes}
                  monthlyFixedIncome={monthlyFixedIncome}
                  dispCur={dispCur}
                  T={T}
                  hideValues={hideValues}
                  setTab={handleSetTab}
                />
                {/* Debt vs Passive Income Summary Card */}
                <DebtIncomeCard
                  assets={assets}
                  debts={debts || []}
                  dispCur={dispCur}
                  isPro={isPro}
                  T={T}
                  hideValues={hideValues}
                  setShowUpgrade={setShowUpgrade}
                  recurringItems={recurringItems}
                  activeIncomes={activeIncomes}
                  monthlyFixedIncome={monthlyFixedIncome}
                  insurances={insurances}
                />
                <PortfolioScene
                  {...tabProps}
                  setAssets={setAssets}
                  priceLoading={priceLoading}
                  isPro={isPro}
                  tier={tier}
                  uploadCount={uploadCount}
                  setUploadCount={setUploadCount}
                  monthlyUploadCount={monthlyUploadCount}
                  setMonthlyUploadCount={setMonthlyUploadCount}
                  monthlyUploadMonth={monthlyUploadMonth}
                  setMonthlyUploadMonth={setMonthlyUploadMonth}
                  pulseCredits={totalAvailablePulse}
                  setPulseCredits={consumePulse_compat}
                  onBuyPulse={() => { setUpgradePanelTab("pulse"); setShowUpgrade(true); }}
                />
              </>
            )}
            {tab === "rebalance" && (
              <RebalanceScene
                {...tabProps}
                setTab={handleSetTab}
                hideValues={hideValues}
                isPro={isPro}
                setShowUpgrade={setShowUpgrade}
              />
            )}
            {tab === "networth" && (
              <>
                <NetWorthTrackerScene
                  assets={assets}
                  debts={debts}
                  dispCur={dispCur}
                  isPro={isPro}
                  isProPlus={isProPlus}
                  tier={tier}
                  T={T}
                  hideValues={hideValues}
                  snapshots={networthSnapshots}
                  setSnapshots={setNetworthSnapshots}
                />
                {isProPlus && (
                  <div style={{ padding: "0 16px 24px" }}>
                    <button
                      onClick={() => setShowPdfExport(true)}
                      style={{
                        width: "100%", padding: "13px 16px", borderRadius: 12,
                        border: `1px solid #9b7ef844`, background: "#9b7ef811",
                        color: "#9b7ef8", cursor: "pointer", fontWeight: "bold",
                        fontSize: 13, display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
                      }}
                    >
                      📄 Export Laporan Portofolio
                      <span style={{ fontSize: 10, background: "#9b7ef822", borderRadius: 6, padding: "2px 8px" }}>3 Pulse</span>
                    </button>
                  </div>
                )}
              </>
            )}
            {tab === "finance-tools" && (
              <FinanceToolsScene
                assets={assets}
                setAssets={setAssets}
                debts={debts || []}
                dispCur={dispCur}
                T={T}
                hideValues={hideValues}
                activeIncomes={activeIncomes}
                setActiveIncomes={setActiveIncomes}
                isPro={isPro}
                isProPlus={isProPlus}
                recurringItems={recurringItems}
                setRecurringItems={setRecurringItems}
                monthlyFixedIncome={monthlyFixedIncome}
                setMonthlyFixedIncome={setMonthlyFixedIncome}
                insurances={insurances}
                setTab={handleSetTab}
              />
            )}
            {tab === "calc" && (
              <FinanceToolsScene
                assets={assets}
                setAssets={setAssets}
                debts={debts || []}
                dispCur={dispCur}
                T={T}
                hideValues={hideValues}
                activeIncomes={activeIncomes}
                setActiveIncomes={setActiveIncomes}
                isPro={isPro}
                isProPlus={isProPlus}
                recurringItems={recurringItems}
                setRecurringItems={setRecurringItems}
                monthlyFixedIncome={monthlyFixedIncome}
                setMonthlyFixedIncome={setMonthlyFixedIncome}
                insurances={insurances}
                setTab={handleSetTab}
              />
            )}
            {tab === "real-assets" &&
              (isPro ? (
                <RealAssetsScene
                  assets={assets}
                  setAssets={setAssets}
                  debts={debts}
                  setDebts={setDebts}
                  dispCur={dispCur}
                  T={T}
                  hideValues={hideValues}
                  activeIncomes={activeIncomes}
                  setActiveIncomes={setActiveIncomes}
                  setTab={handleSetTab}
                />
              ) : (
                <div style={{ textAlign: "center", padding: "60px 24px" }}>
                  <div style={{ fontSize: 40, marginBottom: 12 }}>🏡</div>
                  <div
                    style={{
                      color: T.accent,
                      fontSize: 16,
                      fontWeight: "bold",
                      marginBottom: 8,
                    }}
                  >
                    Fitur Pro
                  </div>
                  <div
                    style={{
                      color: T.textSoft,
                      fontSize: 13,
                      lineHeight: 1.7,
                      marginBottom: 20,
                    }}
                  >
                    Modul Properti & Bisnis hanya tersedia untuk pengguna Pro
                    dan Pro+.
                  </div>
                  <button
                    onClick={() => setShowUpgrade(true)}
                    style={{
                      padding: "11px 24px",
                      borderRadius: 10,
                      border: "none",
                      background: T.accent,
                      color: "#000",
                      cursor: "pointer",
                      fontWeight: "bold",
                      fontSize: 13,
                    }}
                  >
                    Upgrade Pro →
                  </button>
                </div>
              ))}
            {tab === "goal" && (
              <GoalScene
                assets={assets}
                goals={goals}
                setGoals={setGoals}
                dispCur={dispCur}
                T={T}
                tier={tier}
                hideValues={hideValues}
              />
            )}
            {tab === "debt" && (
              <DebtScene
                hideValues={hideValues}
                debts={debts}
                setDebts={setDebts}
                assets={assets}
                dispCur={dispCur}
                tier={tier}
                T={T}
                isPro={isPro}
                isProPlus={isProPlus}
                ajWallets={ajWallets}
                ajTransactions={ajTransactions}
                pulseCredits={totalAvailablePulse}
                setPulseCredits={consumePulse_compat}
              />
            )}
            {tab === "ai" && (
              <AIScene
                {...tabProps}
                debts={debts}
                tier={tier}
                pulseCredits={totalAvailablePulse}
                setPulseCredits={consumePulse_compat}
                onBuyPulse={() => { setUpgradePanelTab("pulse"); setShowUpgrade(true); }}
              />
            )}
            {tab === "insurance" && (
              <InsuranceScene
                assets={assets}
                debts={debts || []}
                goals={goals || []}
                dispCur={dispCur}
                T={T}
                hideValues={hideValues}
                isPro={isPro}
                isProPlus={isProPlus}
                setShowUpgrade={setShowUpgrade}
                insurances={insurances}
                setInsurances={setInsurances}
                pulseCredits={totalAvailablePulse}
                setPulseCredits={consumePulse_compat}
              />
            )}
            {tab === "recurring" && (
              <RecurringScene
                recurringItems={recurringItems}
                setRecurringItems={setRecurringItems}
                T={T}
                dispCur={dispCur}
                hideValues={hideValues}
              />
            )}
            {tab === "peers" && (
              <ComingSoonScene
                T={T}
                title="Portfolio vs Peers"
                icon="👥"
                proPlus={true}
                description="Bandingkan alokasi portofolio kamu dengan investor lain di segmen wealth yang sama. Anonymized & aggregated untuk privasi."
                features={[
                  {
                    icon: "📊",
                    label: "Benchmark Alokasi Aset",
                    desc: "Lihat alokasi rata-rata peer di segment Mass, Affluent, HNW",
                  },
                  {
                    icon: "📈",
                    label: "Return Comparison",
                    desc: "Performa portofolio kamu vs median peer (anonymized)",
                  },
                  {
                    icon: "🎯",
                    label: "Gap Analysis",
                    desc: "Instrumen apa yang dimiliki peer tapi belum kamu punya",
                  },
                  {
                    icon: "🔒",
                    label: "100% Anonymized",
                    desc: "Tidak ada data personal yang dibagikan - hanya persentase alokasi",
                  },
                ]}
              />
            )}
            {tab === "family" && (
              <ComingSoonScene
                T={T}
                title="Family Wealth"
                icon="👨‍👩‍👧"
                proPlus={true}
                description="Kelola keuangan keluarga bersama. Lihat total Net Worth gabungan, pantau aset & hutang anggota keluarga, dan capai tujuan finansial bersama."
                features={[
                  {
                    icon: "👥",
                    label: "Multi-Member (Pro: 2 · Pro+: 5)",
                    desc: "Undang pasangan atau anggota keluarga. Masing-masing member minimal berlangganan Pro.",
                  },
                  {
                    icon: "📊",
                    label: "Net Worth Gabungan",
                    desc: "Hitung total kekayaan keluarga: jumlahkan aset & hutang semua member yang disepakati.",
                  },
                  {
                    icon: "🔒",
                    label: "Data Sharing Selektif",
                    desc: "Setiap member kontrol data mana yang dibagikan ke keluarga — aset, hutang, atau tujuan tertentu saja.",
                  },
                  {
                    icon: "👁️",
                    label: "View Only untuk Member",
                    desc: "Anggota keluarga hanya bisa melihat data yang di-share, tidak bisa mengedit.",
                  },
                  {
                    icon: "🎯",
                    label: "Tujuan Keuangan Bersama",
                    desc: "Buat goal bersama (beli rumah, dana pendidikan anak, pensiun) dan pantau progress kontribusi masing-masing.",
                  },
                ]}
              />
            )}
            {tab === "community" && (
              <ComingSoonScene
                T={T}
                title="Komunitas WealthPulse"
                icon="🤝"
                proPlus={true}
                description="Jalin relasi dengan sesama investor. Diskusi strategi, share insight, dan tumbuh bersama komunitas wealth-conscious Indonesia."
                features={[
                  {
                    icon: "💬",
                    label: "Forum Diskusi",
                    desc: "Thread per topik: saham, properti, kripto, bisnis, perencanaan pensiun",
                  },
                  {
                    icon: "🎓",
                    label: "Wealth Masterclass",
                    desc: "Sesi eksklusif dari praktisi wealth management Indonesia",
                  },
                  {
                    icon: "🤝",
                    label: "Networking HNW+",
                    desc: "Connect dengan investor level Affluent ke atas (verified)",
                  },
                  {
                    icon: "📰",
                    label: "Market Insights",
                    desc: "Analisa mingguan dari AI + kurator konten finansial pilihan",
                  },
                ]}
              />
            )}
          </div>
        </div>
      </div>

      {/* Settings popup */}
      <SettingsPopup
        show={showSettings}
        onClose={() => setShowSettings(false)}
        settings={settings}
        setSettings={setSettings}
        theme={theme}
        setTheme={handleSetTheme}
        dispCur={dispCur}
        setDispCur={setDispCur}
        isPro={isPro}
        setIsPro={setIsPro}
        setShowUpgrade={setShowUpgrade}
        T={T}
        onLogout={handleLogoutToLogin}
        logoutSaving={logoutSaving}
        fontScale={fontScale}
        setFontScale={setFontScale}
        customPresetId={customPresetId}
        setCustomPresetId={setCustomPresetId}
        activeApp={activeApp}
        setActiveApp={handleSetActiveApp}
        onToggleGlobalNotif={handleToggleGlobalNotif}
      />

      {/* PDF Export Modal */}
      {showPdfExport && (
        <PdfExportModal
          assets={assets}
          debts={debts || []}
          insurances={insurances || []}
          dispCur={dispCur}
          pulseCredits={totalAvailablePulse}
          setPulseCredits={consumePulse_compat}
          T={T}
          userEmail={user?.email || ""}
          userName={settings?.userName || user?.email || ""}
          onClose={() => setShowPdfExport(false)}
        />
      )}

      {/* Floating zoom control */}
      <div
        style={{
          position: "fixed",
          bottom: 80,
          right: 16,
          zIndex: 200,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 6,
        }}
      >
        <div
          style={{
            background: T.card,
            border: `1px solid ${T.border}`,
            borderRadius: 24,
            boxShadow: `0 2px 12px ${T.shadow}`,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            overflow: "hidden",
          }}
        >
          <button
            onClick={() =>
              setFontScale((s) =>
                Math.min(1.4, parseFloat((s + 0.05).toFixed(2)))
              )
            }
            style={{
              width: 32,
              height: 28,
              border: "none",
              borderBottom: `1px solid ${T.border}`,
              background: "none",
              color: T.text,
              cursor: "pointer",
              fontSize: 13,
              fontWeight: "bold",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            A+
          </button>
          <div
            style={{
              fontSize: 8,
              color: T.muted,
              padding: "2px 0",
              lineHeight: 1,
            }}
          >
            {Math.round(fontScale * 100)}%
          </div>
          <button
            onClick={() =>
              setFontScale((s) =>
                Math.max(0.8, parseFloat((s - 0.05).toFixed(2)))
              )
            }
            style={{
              width: 32,
              height: 28,
              border: "none",
              borderTop: `1px solid ${T.border}`,
              background: "none",
              color: T.text,
              cursor: "pointer",
              fontSize: 12,
              fontWeight: "bold",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            A-
          </button>
          {fontScale !== 1.0 && (
            <button
              onClick={() => setFontScale(1.0)}
              style={{
                width: 32,
                height: 18,
                border: "none",
                borderTop: `1px solid ${T.border}`,
                background: T.accentDim,
                color: T.accent,
                cursor: "pointer",
                fontSize: 7,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              1:1
            </button>
          )}
        </div>
      </div>
      {/* Upgrade panel */}
      <UpgradePanel
        show={showUpgrade}
        onClose={() => setShowUpgrade(false)}
        onUpgrade={handleUpgrade}
        isPro={isPro}
        isProPlus={isProPlus}
        proExpiry={proExpiry}
        pulseCredits={totalAvailablePulse}
        setPulseCredits={consumePulse_compat}
        user={user}
        T={T}
        initialTab={upgradePanelTab}
        bonusPulse={bonusPulse}
        activeBonusPulse={activeBonusPulse}
        referralCode={referralCode}
        referrals={referrals}
        addBonusPulse={addBonusPulse_fn}
      />
      <QuickTxWidget
        wallets={ajWallets}
        setAjTransactions={setAjTransactions}
        T={T}
        visible={activeApp === "arthajourney"}
        budgets={ajBudgets}
      />
    </div>
    </>
  );
}

export default WealthPulseV7;
