import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import { User } from "firebase/auth";
import { setDoc, doc, serverTimestamp, getDoc } from "firebase/firestore";
import {
  RecaptchaVerifier,
  signInWithPhoneNumber,
  ConfirmationResult,
  linkWithPhoneNumber,
  PhoneAuthProvider,
  PhoneMultiFactorGenerator,
} from "firebase/auth";
import { db, auth, handleFirestoreError, OperationType } from "../lib/firebase";
import { DAYS_OF_WEEK, getCitiesForWilaya, SPECIALTIES, ALGERIA_STATES } from '../types';
import toast from 'react-hot-toast';
import { useNavigate, Link } from "react-router-dom";
import PageLoader from '../components/PageLoader';
import {
  CheckCircle,
  AlertCircle,
  Phone,
  MapPin,
  Clock,
  Calendar,
  Siren,
  Briefcase,
  Mail,
  Shield,
  AlertTriangle,
  ExternalLink,
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import firebaseConfig from "../../firebase-applet-config.json";

export default function RegisterDoctorPage({ user, isAdmin }: { user: User | null, isAdmin?: boolean }) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();

  React.useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  if (isAdmin) {
    return (
      <div className="max-w-xl mx-auto py-20 px-4">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-[3rem] shadow-2xl p-10 text-center space-y-8"
        >
          <div className="w-20 h-20 bg-amber-500/10 rounded-3xl flex items-center justify-center text-amber-500 mx-auto mb-6">
            <Shield size={40} />
          </div>
          <div className="space-y-4">
            <h2 className="text-3xl font-black text-slate-900 dark:text-white leading-tight">
              {t('admin_cannot_register')}
            </h2>
            <p className="text-slate-500 dark:text-slate-400 font-bold leading-relaxed">
              {t('admin_cannot_register_desc') || t('admin_cannot_register')}
            </p>
          </div>
          <div className="pt-6">
            <Link 
              to="/admin" 
              className="w-full py-5 bg-brand-primary text-white rounded-[2rem] font-black text-lg flex items-center justify-center gap-3 hover:scale-[1.02] active:scale-[0.98] transition-all shadow-xl shadow-brand-primary/20"
            >
              {t('admin_panel')}
            </Link>
          </div>
          <Link to="/" className="block text-xs font-black text-slate-400 hover:text-brand-primary transition-colors uppercase tracking-widest">
            {t('back_to_home')}
          </Link>
        </motion.div>
      </div>
    );
  }
  const [step, setStep] = useState(1); // 1: Info, 2: Working Hours, 3: Phone Verify, 4: Success

  // Scroll to top of the page on step changes (e.g., when moving to working hours or phone verification)
  React.useEffect(() => {
    window.scrollTo(0, 0);
  }, [step]);
  const [formData, setFormData] = useState({
    firstName: "",
    lastName: "",
    specialty: "",
    address: "",
    city: "",
    state: "",
    googleMapsUrl: "",
    clinicPhone: "",
    clinicPhone2: "",
    yearsExperience: 0,
    isEmergencyAvailable: false,
    workingHours: DAYS_OF_WEEK.reduce(
      (acc, day) => ({ ...acc, [day.id]: "" }),
      {},
    ),
    consultationFee: "",
    restDays: [] as string[],
    qualifications: [] as string[],
    expertises: [] as string[],
  });
  const [otp, setOtp] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmationResult, setConfirmationResult] =
    useState<ConfirmationResult | null>(null);
  const [resendTimer, setResendTimer] = useState(0);
  const [isMockVerify, setIsMockVerify] = useState(false);
  const [phoneConfigError, setPhoneConfigError] = useState(false);
  const [phoneBillingError, setPhoneBillingError] = useState(false);
  const [checkingExisting, setCheckingExisting] = useState(true);

  React.useEffect(() => {
    const checkExisting = async () => {
      if (!user) {
        setCheckingExisting(false);
        return;
      }
      try {
        const docRef = doc(db, "doctors", user.uid);
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
          navigate("/dashboard");
          toast.error(t("already_registered_error") || "You are already registered");
        }
      } catch (err) {
        console.error("Error checking existing doctor:", err);
      } finally {
        setCheckingExisting(false);
      }
    };
    checkExisting();
  }, [user, navigate, t]);

  const normalizePhoneNumber = (phone: string) => {
    let normalized = phone.replace(/\s+/g, "");
    if (normalized.startsWith("0")) {
      normalized = "+213" + normalized.substring(1);
    } else if (normalized.startsWith("213") && !normalized.startsWith("+")) {
      normalized = "+" + normalized;
    } else if (!normalized.startsWith("+")) {
      normalized = "+213" + normalized;
    }
    return normalized;
  };

  const setupRecaptcha = () => {
    if ((window as any).recaptchaVerifier) {
      try {
        (window as any).recaptchaVerifier.clear();
      } catch (e) {
        console.warn("Error clearing verifier:", e);
      }
      delete (window as any).recaptchaVerifier;
    }

    const container = document.getElementById("recaptcha-container");
    if (!container) {
      console.error("Recaptcha container not found in DOM");
      return null;
    }

    try {
      (window as any).recaptchaVerifier = new RecaptchaVerifier(
        auth,
        container,
        {
          size: "invisible",
          callback: () => {
          },
          "expired-callback": () => {
            setError(t("something_went_wrong"));
          },
        },
      );
      return (window as any).recaptchaVerifier;
    } catch (err) {
      console.error("Recaptcha initialization error:", err);
      return null;
    }
  };

  const sendOtp = async () => {
    if (!formData.clinicPhone) {
      setError(t("fill_all_fields_error"));
      return;
    }

    setLoading(true);
    setError(null);
    try {
      if (isMockVerify) {
        // Mock success for resend
        await new Promise(resolve => setTimeout(resolve, 500));
        setResendTimer(60);
        setLoading(false);
        return;
      }

      const verifier = setupRecaptcha();
      if (!verifier) {
        throw new Error(t("recaptcha_failed_error"));
      }
      const phoneNumber = normalizePhoneNumber(formData.clinicPhone);

      // Use signInWithPhoneNumber for simplicity in this demo environment,
      // though linkWithPhoneNumber is better for existing users.
      const result = await signInWithPhoneNumber(auth, phoneNumber, verifier);
      setConfirmationResult(result);
      setStep(3);
      setResendTimer(60);
    } catch (err: any) {
      console.error("SMS Error:", err);
      const errStr = err.toString() || err.message || '';
      const errorCode = err.code || (err.message?.includes('(') ? err.message.split('(')[1].split(')')[0] : '');
      
      const isConfigError = 
        errorCode === "auth/operation-not-allowed" || 
        errStr.includes("auth/operation-not-allowed") ||
        errStr.toLowerCase().includes("region enabled") ||
        errStr.toLowerCase().includes("sms unable to be sent") ||
        errStr.toLowerCase().includes("operation-not-allowed");

      const isBillingError = 
        errorCode === "auth/billing-not-enabled" ||
        errStr.includes("auth/billing-not-enabled") ||
        errStr.toLowerCase().includes("billing-not-enabled") ||
        errStr.toLowerCase().includes("billing not enabled");

      if (isConfigError || isBillingError) {
        if (isBillingError) {
          setPhoneBillingError(true);
        } else {
          setPhoneConfigError(true);
        }
        setIsMockVerify(true);
        setStep(3);
        setResendTimer(60);
      } else if (err.code === "auth/too-many-requests" || errStr.includes("auth/too-many-requests")) {
        setError(t("too_many_requests_error"));
      } else {
        setError(err.message || t("something_went_wrong"));
      }
    } finally {
      setLoading(false);
    }
  };

  React.useEffect(() => {
    let interval: any;
    if (resendTimer > 0) {
      interval = setInterval(() => setResendTimer((prev) => prev - 1), 1000);
    }
    return () => clearInterval(interval);
  }, [resendTimer]);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      setError(t("must_login_first"));
      return;
    }

    // Basic validation
    if (
      !formData.firstName ||
      !formData.lastName ||
      !formData.specialty ||
      !formData.state ||
      !formData.city ||
      !formData.address ||
      !formData.clinicPhone
    ) {
      setError(t("fill_all_fields_error"));
      return;
    }

    if (formData.clinicPhone.length < 9) {
      setError(t("invalid_clinic_phone"));
      return;
    }

    setError(null);
    setStep(2); // Move to "working hours" step
  };

  const handleNextToVerification = async () => {
    if (!user) {
      setError(t("must_login_first"));
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const doctorId = user.uid;
      await setDoc(doc(db, "doctors", doctorId), {
        ...formData,
        id: doctorId,
        ownerId: user.uid,
        email: user.email || "",
        isActive: false,
        isPhoneVerified: true,
        recommendations: 0,
        latitude: null,
        longitude: null,
        vacations: [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setStep(3); // Go to success step (previously 4)
    } catch (err: any) {
      console.error("Registration error:", err);
      try {
        handleFirestoreError(err, OperationType.CREATE, "doctors");
      } catch (e: any) {
        setError(e.message || t("something_went_wrong"));
      }
    } finally {
      setLoading(false);
    }
  };

  if (checkingExisting && user) {
    return <PageLoader />;
  }

  if (!user) {
    return (
      <div className="max-w-xl mx-auto py-10 px-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-[3rem] shadow-2xl p-10 text-center">
          <div className="w-20 h-20 bg-brand-primary/10 rounded-3xl flex items-center justify-center text-brand-primary mx-auto mb-6">
            <Briefcase size={40} />
          </div>
          <h2 className="text-3xl font-black text-slate-900 dark:text-white mb-4 transition-colors">
            {t("register_doctor_title") || t("register_doctor")}
          </h2>
          <p className="text-slate-500 dark:text-slate-400 font-bold mb-10 leading-relaxed transition-colors">
            {t("register_doctor_desc") || t("login_google_msg")}
          </p>

          <div className="space-y-4">
            <button
              onClick={() => navigate("/login?redirect=/register")}
              className="w-full py-5 bg-brand-primary text-white rounded-[2rem] font-black text-lg flex items-center justify-center gap-3 hover:scale-[1.02] active:scale-[0.98] transition-all shadow-xl shadow-brand-primary/20"
            >
              <Mail size={20} />
              {t("signup_with_email")}
            </button>

            <div className="flex items-center gap-4 py-2">
              <div className="flex-grow h-px bg-slate-100 dark:bg-slate-800" />
              <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{t('or')}</span>
              <div className="flex-grow h-px bg-slate-100 dark:bg-slate-800" />
            </div>

            <button
              onClick={async () => {
                const { GoogleAuthProvider, signInWithPopup } = await import('firebase/auth');
                const provider = new GoogleAuthProvider();
                try {
                  await signInWithPopup(auth, provider);
                  toast.success(t('login_success'));
                } catch (err: any) {
                  if (err.code !== 'auth/popup-closed-by-user') {
                    toast.error(t('auth_error'));
                  }
                }
              }}
              className="w-full py-5 bg-white dark:bg-slate-900 border-2 border-slate-100 dark:border-slate-800 rounded-[2rem] font-black text-slate-700 dark:text-slate-300 flex items-center justify-center gap-3 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all shadow-sm"
            >
              <svg className="w-5 h-5" viewBox="0 0 24 24">
                <path fill="currentColor" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" />
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
              </svg>
              {t('login_with_google')}
            </button>
          </div>

          <div className="mt-10 pt-6 border-t border-slate-100 dark:border-slate-800">
             <Link to="/search" className="text-xs font-black text-slate-400 hover:text-brand-primary transition-colors uppercase tracking-widest">
               {t('back_to_search')}
             </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto py-10 px-4">
      {/* Progress Stepper */}
      <div className="flex items-center justify-center mb-12">
        <div
          className={`w-10 h-10 rounded-full flex items-center justify-center font-bold ${step >= 1 ? "bg-brand-primary text-white" : "bg-slate-200 dark:bg-slate-800 dark:text-slate-500"}`}
        >
          1
        </div>
        <div
          className={`h-1 w-12 ${step >= 2 ? "bg-brand-primary" : "bg-slate-200 dark:bg-slate-800"}`}
        />
        <div
          className={`w-10 h-10 rounded-full flex items-center justify-center font-bold ${step >= 2 ? "bg-brand-primary text-white" : "bg-slate-200 dark:bg-slate-800 dark:text-slate-500"}`}
        >
          2
        </div>
        <div
          className={`h-1 w-12 ${step >= 3 ? "bg-brand-primary" : "bg-slate-200 dark:bg-slate-800"}`}
        />
        <div
          className={`w-10 h-10 rounded-full flex items-center justify-center font-bold ${step >= 3 ? "bg-brand-primary text-white" : "bg-slate-200 dark:bg-slate-800 dark:text-slate-500"}`}
        >
          3
        </div>
      </div>

      <AnimatePresence mode="wait">
        {step === 1 && (
          <motion.form
            key="step1"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            onSubmit={handleRegister}
            className="bg-white dark:bg-slate-900 p-8 rounded-3xl shadow-sm border border-slate-100 dark:border-slate-800 transition-all duration-300"
          >
            <h2 className="text-2xl font-bold mb-6 text-brand-primary border-b border-slate-100 dark:border-slate-800 pb-4 transition-colors">
              {t("register_doctor")}
            </h2>

            {error && (
              <div className="mb-6 p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800/50 rounded-2xl flex items-center gap-3 text-red-600 dark:text-red-400 text-sm font-medium">
                <AlertCircle size={18} className="shrink-0" />
                <p>{error}</p>
              </div>
            )}

            <div className="grid md:grid-cols-2 gap-6 mb-8">
              <div>
                <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-2 transition-colors">
                  {t("first_name")}
                </label>
                <input
                  required
                  onInvalid={(e) => (e.target as HTMLInputElement).setCustomValidity(t('please_fill_field'))}
                  onInput={(e) => (e.target as HTMLInputElement).setCustomValidity('')}
                  type="text"
                  className="input-field"
                  value={formData.firstName}
                  onChange={(e) =>
                    setFormData({ ...formData, firstName: e.target.value })
                  }
                  placeholder={t("first_name_placeholder")}
                />
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-2 transition-colors">
                  {t("last_name")}
                </label>
                <input
                  required
                  onInvalid={(e) => (e.target as HTMLInputElement).setCustomValidity(t('please_fill_field'))}
                  onInput={(e) => (e.target as HTMLInputElement).setCustomValidity('')}
                  type="text"
                  className="input-field"
                  value={formData.lastName}
                  onChange={(e) =>
                    setFormData({ ...formData, lastName: e.target.value })
                  }
                  placeholder={t("last_name_placeholder")}
                />
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-2 transition-colors">
                  {t("specialty")}
                </label>
                <select
                  required
                  onInvalid={(e) => (e.target as HTMLSelectElement).setCustomValidity(t('please_fill_field'))}
                  onInput={(e) => (e.target as HTMLSelectElement).setCustomValidity('')}
                  className="input-field"
                  value={formData.specialty}
                  onChange={(e) =>
                    setFormData({ ...formData, specialty: e.target.value })
                  }
                >
                  <option value="" className="dark:bg-slate-900">
                    {t("select_specialty")}
                  </option>
                  {SPECIALTIES.map((s) => (
                    <option
                      key={`reg-spec-${s.id}`}
                      value={i18n.language === "ar" ? s.nameAr : s.nameFr}
                      className="dark:bg-slate-900"
                    >
                      {i18n.language === "ar" ? s.nameAr : s.nameFr}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-2 transition-colors">
                  {t("state")}
                </label>
                <select
                  required
                  onInvalid={(e) => (e.target as HTMLSelectElement).setCustomValidity(t('please_fill_field'))}
                  onInput={(e) => (e.target as HTMLSelectElement).setCustomValidity('')}
                  className="input-field"
                  value={formData.state}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      state: e.target.value,
                      city: "",
                    })
                  }
                >
                  <option value="" className="dark:bg-slate-900">
                    {t("select_state")}
                  </option>
                  {ALGERIA_STATES.map((s) => (
                    <option
                      key={`reg-state-${s.id}`}
                      value={i18n.language === "ar" ? s.nameAr : s.nameFr}
                      className="dark:bg-slate-900"
                    >
                      {i18n.language === "ar" ? s.nameAr : s.nameFr}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-2 transition-colors">
                  {t("city")}
                </label>
                {formData.state ? (
                  <select
                    required
                    onInvalid={(e) => (e.target as HTMLSelectElement).setCustomValidity(t('please_fill_field'))}
                    onInput={(e) => (e.target as HTMLSelectElement).setCustomValidity('')}
                    className="input-field"
                    value={formData.city}
                    onChange={(e) =>
                      setFormData({ ...formData, city: e.target.value })
                    }
                  >
                    <option value="" className="dark:bg-slate-900">
                      {t("select_city")}
                    </option>
                    {getCitiesForWilaya(formData.state).map((c) => (
                      <option
                        key={`reg-city-${c.nameFr}`}
                        value={i18n.language === "ar" ? c.nameAr : c.nameFr}
                        className="dark:bg-slate-900"
                      >
                        {i18n.language === "ar" ? c.nameAr : c.nameFr}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    required
                    onInvalid={(e) => (e.target as HTMLInputElement).setCustomValidity(t('please_fill_field'))}
                    onInput={(e) => (e.target as HTMLInputElement).setCustomValidity('')}
                    type="text"
                    className="input-field"
                    value={formData.city}
                    onChange={(e) =>
                      setFormData({ ...formData, city: e.target.value })
                    }
                    placeholder={t("city_placeholder")}
                  />
                )}
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-2 transition-colors">
                  {t("address")}
                </label>
                <input
                  required
                  onInvalid={(e) => (e.target as HTMLInputElement).setCustomValidity(t('please_fill_field'))}
                  onInput={(e) => (e.target as HTMLInputElement).setCustomValidity('')}
                  type="text"
                  className="input-field"
                  value={formData.address}
                  onChange={(e) =>
                    setFormData({ ...formData, address: e.target.value })
                  }
                  placeholder={t("address_placeholder")}
                />
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-2 transition-colors">
                  {t("clinic_phone")}
                </label>
                <input
                  required
                  onInvalid={(e) => (e.target as HTMLInputElement).setCustomValidity(t('please_fill_field'))}
                  onInput={(e) => (e.target as HTMLInputElement).setCustomValidity('')}
                  type="tel"
                  className="input-field"
                  value={formData.clinicPhone}
                  onChange={(e) =>
                    setFormData({ ...formData, clinicPhone: e.target.value })
                  }
                  placeholder={t("phone_placeholder")}
                />
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-2 transition-colors">
                  {t("clinic_phone_2")}
                </label>
                <input
                  type="tel"
                  className="input-field"
                  value={formData.clinicPhone2}
                  onChange={(e) =>
                    setFormData({ ...formData, clinicPhone2: e.target.value })
                  }
                  placeholder={t("phone_placeholder")}
                />
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-2 transition-colors">
                  {t("years_experience")}
                </label>
                <input
                  type="number"
                  className="input-field"
                  value={formData.yearsExperience}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      yearsExperience: parseInt(e.target.value) || 0,
                    })
                  }
                  placeholder="0"
                />
              </div>
              <div className="md:col-span-2 flex flex-wrap gap-6 py-2">
                <label className="flex items-center gap-3 cursor-pointer group">
                  <div className="relative w-8 h-8">
                    <input
                      type="checkbox"
                      className="peer sr-only"
                      checked={formData.isEmergencyAvailable}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          isEmergencyAvailable: e.target.checked,
                        })
                      }
                    />
                    <div className="w-full h-full bg-slate-100 dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 rounded-xl transition-all peer-checked:bg-red-500 peer-checked:border-red-500 group-hover:scale-110" />
                    <CheckCircle
                      className="absolute inset-0 m-auto text-white opacity-0 peer-checked:opacity-100 transition-opacity"
                      size={16}
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <Siren size={20} className="text-red-500" />
                    <span className="font-bold text-slate-700 dark:text-slate-300 transition-colors uppercase text-sm tracking-tight">
                      {t("emergency_status")}
                    </span>
                  </div>
                </label>
              </div>
              <div className="md:col-span-2">
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 transition-colors">
                    {t("qualifications")}
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setFormData({
                        ...formData,
                        qualifications: [...formData.qualifications, ""],
                      })
                    }
                    className={`text-xs font-black text-brand-primary uppercase ${i18n.language !== "ar" ? "tracking-widest" : ""} hover:opacity-80 transition-all`}
                  >
                    + {t("add_qualification")}
                  </button>
                </div>
                <div className="space-y-3">
                  {formData.qualifications.map((q, idx) => (
                    <input
                      key={`reg-qual-item-${idx}`}
                      type="text"
                      className="input-field"
                      placeholder={t("qualification_placeholder")}
                      value={q}
                      onChange={(e) => {
                        const newQ = [...formData.qualifications];
                        newQ[idx] = e.target.value;
                        setFormData({ ...formData, qualifications: newQ });
                      }}
                    />
                  ))}
                  {formData.qualifications.length === 0 && (
                    <p className="text-xs text-slate-400 dark:text-slate-500 italic transition-colors">
                      {t("no_qualifications_added")}
                    </p>
                  )}
                </div>
              </div>
              <div className="md:col-span-2">
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 transition-colors">
                    {t("expertises")}
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setFormData({
                        ...formData,
                        expertises: [...formData.expertises, ""],
                      })
                    }
                    className={`text-xs font-black text-brand-primary uppercase ${i18n.language !== "ar" ? "tracking-widest" : ""} hover:opacity-80 transition-all`}
                  >
                    + {t("add_expertise")}
                  </button>
                </div>
                <div className="space-y-3">
                  {formData.expertises.map((ex, idx) => (
                    <input
                      key={`reg-expertise-item-${idx}`}
                      type="text"
                      className="input-field"
                      placeholder={t("expertise_placeholder")}
                      value={ex}
                      onChange={(e) => {
                        const newEx = [...formData.expertises];
                        newEx[idx] = e.target.value;
                        setFormData({ ...formData, expertises: newEx });
                      }}
                    />
                  ))}
                  {formData.expertises.length === 0 && (
                    <p className="text-xs text-slate-400 dark:text-slate-500 italic transition-colors">
                      {t("no_expertises_added")}
                    </p>
                  )}
                </div>
              </div>
              <div className="md:col-span-2">
                <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-2 transition-colors">
                  {t("google_maps")}
                </label>
                <input
                  type="url"
                  className="input-field"
                  value={formData.googleMapsUrl}
                  onChange={(e) =>
                    setFormData({ ...formData, googleMapsUrl: e.target.value })
                  }
                  placeholder={t("google_maps_placeholder")}
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-2 transition-colors">
                  {t("consultation_fee")}
                </label>
                <input
                  type="text"
                  className="input-field"
                  value={formData.consultationFee}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      consultationFee: e.target.value,
                    })
                  }
                  placeholder={t("dzd")}
                />
              </div>
            </div>

            <button
              type="submit"
              className="btn-primary w-full py-3 text-lg flex items-center justify-center gap-2"
            >
              {t("continue")}
            </button>
          </motion.form>
        )}

        {step === 2 && (
          <motion.div
            key="step2"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            className="bg-white dark:bg-slate-900 p-8 rounded-3xl shadow-sm border border-slate-100 dark:border-slate-800 transition-all duration-300"
          >
            <div className="flex items-center gap-3 mb-6 border-b border-slate-100 dark:border-slate-800 pb-4">
              <Clock className="text-brand-primary" size={24} />
              <h2 className="text-2xl font-bold dark:text-white transition-colors">
                {t("working_hours")}
              </h2>
            </div>

            <div className="space-y-6 mb-8">
              <p className="text-sm text-slate-500 dark:text-slate-400 font-medium">
                {t("hours_per_day")}
              </p>
              <div className="grid gap-6">
                {DAYS_OF_WEEK.map((day) => {
                  const isRestDay = formData.restDays.includes(day.id);

                  // Parse current sessions
                  let sessions = {
                    morning: { from: "", to: "" },
                    afternoon: { from: "", to: "" },
                    continuous: { from: "", to: "" },
                    isContinuous: false,
                  };
                  try {
                    const data =
                      formData.workingHours[
                        day.id as keyof typeof formData.workingHours
                      ];
                    if (
                      data &&
                      typeof data === "object" &&
                      !Array.isArray(data)
                    ) {
                      sessions = {
                        morning: {
                          from: (data as any).morning?.from || "",
                          to: (data as any).morning?.to || "",
                        },
                        afternoon: {
                          from: (data as any).afternoon?.from || "",
                          to: (data as any).afternoon?.to || "",
                        },
                        continuous: {
                          from: (data as any).continuous?.from || "",
                          to: (data as any).continuous?.to || "",
                        },
                        isContinuous: (data as any).isContinuous || false,
                      };
                    }
                  } catch (e) {}

                  const allHours = [
                    "06:00",
                    "07:00",
                    "08:00",
                    "09:00",
                    "10:00",
                    "11:00",
                    "12:00",
                    "13:00",
                    "14:00",
                    "15:00",
                    "16:00",
                    "17:00",
                    "18:00",
                    "19:00",
                    "20:00",
                    "21:00",
                    "22:00",
                    "23:00",
                    "00:00",
                  ];
                  const morningHours = [
                    "06:00",
                    "07:00",
                    "08:00",
                    "09:00",
                    "10:00",
                    "11:00",
                    "12:00",
                    "13:00",
                  ];
                  const afternoonHours = [
                    "13:00",
                    "14:00",
                    "15:00",
                    "16:00",
                    "17:00",
                    "18:00",
                    "19:00",
                    "20:00",
                    "21:00",
                    "22:00",
                    "23:00",
                    "00:00",
                  ];

                  const updateSession = (
                    session: "morning" | "afternoon" | "continuous",
                    field: "from" | "to",
                    val: string,
                  ) => {
                    const newHours = { ...formData.workingHours };
                    const currentSession = (sessions as any)[session];
                    const updatedDayHours = {
                      ...sessions,
                      [session]: { ...currentSession, [field]: val },
                    };

                    // Auto-fill other days if we are updating the first day
                    if (day.id === DAYS_OF_WEEK[0].id) {
                      const previousDayHoursStr = JSON.stringify(sessions);
                      DAYS_OF_WEEK.slice(1).forEach((otherDay) => {
                        const otherDayHours = (newHours as any)[otherDay.id];
                        if (
                          !otherDayHours ||
                          JSON.stringify(otherDayHours) === previousDayHoursStr
                        ) {
                          (newHours as any)[otherDay.id] = JSON.parse(
                            JSON.stringify(updatedDayHours),
                          );
                        }
                      });
                    }

                    (newHours as any)[day.id] = updatedDayHours;
                    setFormData({ ...formData, workingHours: newHours });
                  };

                  const toggleContinuous = () => {
                    const newHours = { ...formData.workingHours };
                    const updatedDayHours = {
                      ...sessions,
                      isContinuous: !sessions.isContinuous,
                    };

                    // Auto-fill other days if we are updating the first day
                    if (day.id === DAYS_OF_WEEK[0].id) {
                      const previousDayHoursStr = JSON.stringify(sessions);
                      DAYS_OF_WEEK.slice(1).forEach((otherDay) => {
                        const otherDayHours = (newHours as any)[otherDay.id];
                        if (
                          !otherDayHours ||
                          JSON.stringify(otherDayHours) === previousDayHoursStr
                        ) {
                          (newHours as any)[otherDay.id] = JSON.parse(
                            JSON.stringify(updatedDayHours),
                          );
                        }
                      });
                    }

                    (newHours as any)[day.id] = updatedDayHours;
                    setFormData({ ...formData, workingHours: newHours });
                  };

                  return (
                    <div
                      key={`reg-day-${day.id}`}
                      className={`bg-slate-50 dark:bg-slate-800/50 p-6 rounded-[2rem] border transition-all ${isRestDay ? "border-amber-100 dark:border-amber-900/20" : "border-slate-100 dark:border-slate-800"}`}
                    >
                      <div className="flex flex-col xl:flex-row xl:items-start justify-between gap-6">
                        <div className="flex flex-col gap-2 shrink-0">
                          <span className="font-black text-slate-900 dark:text-white text-lg">
                            {i18n.language === "ar" ? day.ar : day.fr}
                          </span>
                          <label
                            className={`flex items-center gap-3 cursor-pointer p-2 px-3 rounded-xl border transition-all w-fit ${isRestDay ? "bg-amber-500 text-white border-amber-600" : "bg-white dark:bg-slate-700 border-transparent shadow-sm"}`}
                          >
                            <input
                              type="checkbox"
                              className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-brand-primary"
                              checked={isRestDay}
                              onChange={(e) => {
                                let newRestDays = [...formData.restDays];
                                if (e.target.checked) {
                                  newRestDays.push(day.id);
                                  setFormData({
                                    ...formData,
                                    restDays: newRestDays,
                                    workingHours: {
                                      ...formData.workingHours,
                                      [day.id]: {
                                        morning: { from: "", to: "" },
                                        afternoon: { from: "", to: "" },
                                      },
                                    },
                                  });
                                } else {
                                  newRestDays = newRestDays.filter(
                                    (id) => id !== day.id,
                                  );
                                  setFormData({
                                    ...formData,
                                    restDays: newRestDays,
                                  });
                                }
                              }}
                            />
                            <span className="text-[10px] font-black uppercase tracking-wider">
                              {t("is_rest_day")}
                            </span>
                          </label>
                        </div>

                        <div
                          className={`flex-1 grid grid-cols-1 lg:grid-cols-2 gap-6 transition-all ${isRestDay ? "pointer-events-none opacity-20" : ""}`}
                        >
                          {/* Type Toggles */}
                          <div className="lg:col-span-2 flex items-center gap-4 mb-2">
                            <button
                              type="button"
                              onClick={() =>
                                sessions.isContinuous && toggleContinuous()
                              }
                              className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all border ${!sessions.isContinuous ? "bg-brand-primary text-white border-brand-primary" : "bg-white dark:bg-slate-900 text-slate-400 border-slate-200 dark:border-slate-800"}`}
                            >
                              {t("morning_session")} / {t("afternoon_session")}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                !sessions.isContinuous && toggleContinuous()
                              }
                              className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all border ${sessions.isContinuous ? "bg-brand-primary text-white border-brand-primary" : "bg-white dark:bg-slate-900 text-slate-400 border-slate-200 dark:border-slate-800"}`}
                            >
                              {t("continuous_session")}
                            </button>
                          </div>

                          {!sessions.isContinuous ? (
                            <>
                              {/* Morning Session */}
                              <div className="space-y-4">
                                <div className="flex items-center gap-2">
                                  <div className="w-1.5 h-1.5 bg-brand-primary rounded-full" />
                                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                                    {t("morning_session")}
                                  </p>
                                </div>
                                <div className="flex items-center gap-2">
                                  <div className="flex-1 flex items-center gap-2 px-3 py-2.5 bg-white dark:bg-slate-900/50 rounded-xl border border-slate-100 dark:border-slate-700">
                                    <span className="text-[10px] font-bold text-slate-400 uppercase">
                                      {t("from")}
                                    </span>
                                    <select
                                      className="flex-1 bg-transparent font-black text-slate-900 dark:text-white outline-none text-xs"
                                      value={sessions.morning.from}
                                      onChange={(e) =>
                                        updateSession(
                                          "morning",
                                          "from",
                                          e.target.value,
                                        )
                                      }
                                    >
                                      <option value="">--:--</option>
                                      {morningHours.map((h) => (
                                        <option
                                          key={`reg-day-${day.id}-morn-from-${h}`}
                                          value={h}
                                        >
                                          {h}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                  <div className="flex-1 flex items-center gap-2 px-3 py-2.5 bg-white dark:bg-slate-900/50 rounded-xl border border-slate-100 dark:border-slate-700">
                                    <span className="text-[10px] font-bold text-slate-400 uppercase">
                                      {t("to")}
                                    </span>
                                    <select
                                      className="flex-1 bg-transparent font-black text-slate-900 dark:text-white outline-none text-xs"
                                      value={sessions.morning.to}
                                      onChange={(e) =>
                                        updateSession(
                                          "morning",
                                          "to",
                                          e.target.value,
                                        )
                                      }
                                    >
                                      <option value="">--:--</option>
                                      {morningHours.map((h) => (
                                        <option
                                          key={`reg-day-${day.id}-morn-to-${h}`}
                                          value={h}
                                        >
                                          {h}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                </div>
                              </div>

                              {/* Afternoon Session */}
                              <div className="space-y-4">
                                <div className="flex items-center gap-2">
                                  <div className="w-1.5 h-1.5 bg-brand-secondary rounded-full" />
                                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                                    {t("afternoon_session")}
                                  </p>
                                </div>
                                <div className="flex items-center gap-2">
                                  <div className="flex-1 flex items-center gap-2 px-3 py-2.5 bg-white dark:bg-slate-900/50 rounded-xl border border-slate-100 dark:border-slate-700">
                                    <span className="text-[10px] font-bold text-slate-400 uppercase">
                                      {t("from")}
                                    </span>
                                    <select
                                      className="flex-1 bg-transparent font-black text-slate-900 dark:text-white outline-none text-xs"
                                      value={sessions.afternoon.from}
                                      onChange={(e) =>
                                        updateSession(
                                          "afternoon",
                                          "from",
                                          e.target.value,
                                        )
                                      }
                                    >
                                      <option value="">--:--</option>
                                      {afternoonHours.map((h) => (
                                        <option
                                          key={`reg-day-${day.id}-aft-from-${h}`}
                                          value={h}
                                        >
                                          {h}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                  <div className="flex-1 flex items-center gap-2 px-3 py-2.5 bg-white dark:bg-slate-900/50 rounded-xl border border-slate-100 dark:border-slate-700">
                                    <span className="text-[10px] font-bold text-slate-400 uppercase">
                                      {t("to")}
                                    </span>
                                    <select
                                      className="flex-1 bg-transparent font-black text-slate-900 dark:text-white outline-none text-xs"
                                      value={sessions.afternoon.to}
                                      onChange={(e) =>
                                        updateSession(
                                          "afternoon",
                                          "to",
                                          e.target.value,
                                        )
                                      }
                                    >
                                      <option value="">--:--</option>
                                      {afternoonHours.map((h) => (
                                        <option
                                          key={`reg-day-${day.id}-aft-to-${h}`}
                                          value={h}
                                        >
                                          {h}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                </div>
                              </div>
                            </>
                          ) : (
                            /* Continuous Session */
                            <div className="lg:col-span-2 space-y-4">
                              <div className="flex items-center gap-2">
                                <div className="w-1.5 h-1.5 bg-amber-500 rounded-full" />
                                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                                  {t("continuous_session")}
                                </p>
                              </div>
                              <div className="flex items-center gap-2">
                                <div className="flex-1 flex items-center gap-2 px-3 py-2.5 bg-white dark:bg-slate-900/50 rounded-xl border border-slate-100 dark:border-slate-700">
                                  <span className="text-[10px] font-bold text-slate-400 uppercase">
                                    {t("from")}
                                  </span>
                                  <select
                                    className="flex-1 bg-transparent font-black text-slate-900 dark:text-white outline-none text-xs"
                                    value={sessions.continuous.from}
                                    onChange={(e) =>
                                      updateSession(
                                        "continuous",
                                        "from",
                                        e.target.value,
                                      )
                                    }
                                  >
                                    <option value="">--:--</option>
                                    {allHours.map((h) => (
                                      <option
                                        key={`reg-day-${day.id}-cont-from-${h}`}
                                        value={h}
                                      >
                                        {h}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                                <div className="flex-1 flex items-center gap-2 px-3 py-2.5 bg-white dark:bg-slate-900/50 rounded-xl border border-slate-100 dark:border-slate-700">
                                  <span className="text-[10px] font-bold text-slate-400 uppercase">
                                    {t("to")}
                                  </span>
                                  <select
                                    className="flex-1 bg-transparent font-black text-slate-900 dark:text-white outline-none text-xs"
                                    value={sessions.continuous.to}
                                    onChange={(e) =>
                                      updateSession(
                                        "continuous",
                                        "to",
                                        e.target.value,
                                      )
                                    }
                                  >
                                    <option value="">--:--</option>
                                    {allHours.map((h) => (
                                      <option
                                        key={`reg-day-${day.id}-cont-to-${h}`}
                                        value={h}
                                      >
                                        {h}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex gap-4">
              <button
                onClick={() => setStep(1)}
                className="flex-1 px-4 py-3 bg-slate-100 dark:bg-slate-800 dark:text-white rounded-xl font-bold transition-colors"
              >
                {t("back")}
              </button>
              <button
                onClick={handleNextToVerification}
                className="flex-[2] btn-primary"
              >
                {t("continue_verification")}
              </button>
            </div>
          </motion.div>
        )}

        {step === 3 && (
          <motion.div
            key="step3"
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-white dark:bg-slate-900 p-10 rounded-3xl shadow-sm border border-slate-100 dark:border-slate-800 text-center max-w-xl mx-auto transition-all"
          >
            <CheckCircle size={64} className="text-emerald-500 mx-auto mb-6" />
            <h2 className="text-3xl font-bold mb-4 dark:text-white transition-colors">
              {t("registration_success")}
            </h2>
            <p className="text-xl text-slate-600 dark:text-slate-400 mb-8 transition-colors">
              {t("registration_pending_review")}
            </p>

            <div className="bg-slate-50 dark:bg-slate-800 p-6 rounded-2xl mb-8 border border-slate-100 dark:border-slate-700 text-start transition-all">
              <p
                className={`text-sm font-bold text-slate-400 dark:text-slate-500 mb-2 uppercase ${i18n.language !== "ar" ? "tracking-wide" : ""}`}
              >
                {t("what_happens_now")}
              </p>
              <ul className="space-y-3">
                <li className="flex items-center gap-3 text-slate-700 dark:text-slate-300 transition-colors">
                  <div className="w-2 h-2 bg-brand-primary rounded-full" />
                  {t("admin_reviewing_request")}
                </li>
                <li className="flex items-center gap-3 text-slate-700 dark:text-slate-300 transition-colors">
                  <div className="w-2 h-2 bg-brand-primary rounded-full" />
                  {t("activation_email_msg")}
                </li>
                <li className="flex items-center gap-3 text-slate-700 dark:text-slate-300 transition-colors">
                  <div className="w-2 h-2 bg-brand-primary rounded-full" />
                  {t("clinic_visibility_msg")}
                </li>
              </ul>
            </div>

            <button
              onClick={() => navigate("/dashboard")}
              className="btn-primary w-full py-3"
            >
              {t("go_to_dashboard")}
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
