import React, { useState, useEffect, Suspense, lazy } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
import {
  UserCircle,
  Calendar,
  Clock,
  DollarSign,
  CheckCircle,
  Plus,
  Trash2,
  Save,
  MapPin,
  Stethoscope,
  AlertCircle,
  ShieldCheck,
  ChevronRight,
  Users,
  Activity,
  Map,
  PlusCircle,
  Award,
  ThumbsUp,
  Phone,
  MessageCircle,
  Printer,
  Share2,
  Siren,
  UserPlus,
  AlertTriangle,
  Download,
  ExternalLink,
  Eye,
  Hash,
  SunMoon,
  LayoutDashboard,
  Megaphone,
  Cpu,
  Home,
  Bell,
} from "lucide-react";
import { auth, db } from "../lib/firebase";
import {
  doc,
  getDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
  collection,
  query,
  where,
  getDocs,
  addDoc,
} from "firebase/firestore";
import {
  RecaptchaVerifier,
  signInWithPhoneNumber,
  ConfirmationResult,
  sendEmailVerification,
  deleteUser,
} from "firebase/auth";
import { motion, AnimatePresence } from "motion/react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import firebaseConfig from "../../firebase-applet-config.json";
import { handleFirestoreError, OperationType } from "../lib/firebase";
import { DAYS_OF_WEEK, formatDate } from "../types";
import { Appointment } from "../types";
import NotificationCenter from "../components/NotificationCenter";
import TabibiLogo from "../components/TabibiLogo";
import PageLoader from "../components/PageLoader";

type Tab =
  | "overview"
  | "vacations"
  | "profile"
  | "availability"
  | "pricing"
  | "appointments"
  | "locum";

const AppointmentManager = lazy(
  () => import("../components/AppointmentManager"),
);

export default function DoctorDashboard({ isAdmin }: { isAdmin?: boolean }) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();

  useEffect(() => {
    if (isAdmin) {
      navigate("/admin", { replace: true });
    }
  }, [isAdmin, navigate]);
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState<Tab>(() => {
    const tabParam = searchParams.get("tab") as Tab;
    return tabParam &&
      [
        "overview",
        "appointments",
        "profile",
        "availability",
        "pricing",
        "vacations",
        "locum",
      ].includes(tabParam)
      ? tabParam
      : "overview";
  });
  const jumpToAppointmentId = searchParams.get("id");

  useEffect(() => {
    const tabParam = searchParams.get("tab") as Tab;
    if (
      tabParam &&
      tabParam !== activeTab &&
      [
        "overview",
        "appointments",
        "profile",
        "availability",
        "pricing",
        "vacations",
        "locum",
      ].includes(tabParam)
    ) {
      setActiveTab(tabParam);
    }
  }, [searchParams]);

  const handleTabChange = (tab: Tab) => {
    setActiveTab(tab);
    setSearchParams({ tab });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [activeTab]);
  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState("");
  const [doctorProfile, setDoctorProfile] = useState<any>(null);
  const [editData, setEditData] = useState<any>(null);
  const [newVacation, setNewVacation] = useState({
    startDate: "",
    endDate: "",
  });
  const [newAbsence, setNewAbsence] = useState({
    date: "",
    isFullDay: true,
    startTime: "",
    endTime: "",
    reason: "",
  });
  const [dashboardError, setDashboardError] = useState("");
  const [conflictCount, setConflictCount] = useState(0);
  const [conflictPeriod, setConflictPeriod] = useState<{ startDate: string; endDate: string } | null>(null);
  const [isCancellingConflicts, setIsCancellingConflicts] = useState(false);
  const [showPhoneVerify, setShowPhoneVerify] = useState(false);
  const [otp, setOtp] = useState("");
  const [verifyConfirmation, setVerifyConfirmation] =
    useState<ConfirmationResult | null>(null);
  const [verifyTimer, setVerifyTimer] = useState(0);
  const [isMockVerify, setIsMockVerify] = useState(false);
  const [phoneConfigError, setPhoneConfigError] = useState(false);
  const [phoneBillingError, setPhoneBillingError] = useState(false);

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

  const [verifyType, setVerifyType] = useState<"personal" | "clinic">("clinic");

  const startPhoneVerification = async (
    type: "personal" | "clinic" = "clinic",
  ) => {
    const phone =
      type === "clinic" ? editData.clinicPhone : editData.clinicPhone2;
    if (!phone) return;
    setVerifyType(type);
    setIsSaving(true);
    setDashboardError("");
    try {
      if (isMockVerify) {
        // Mock success
        await new Promise((resolve) => setTimeout(resolve, 800));
        setShowPhoneVerify(true);
        setVerifyTimer(60);
        setIsSaving(false);
        return;
      }

      if ((window as any).recaptchaVerifier) {
        try {
          (window as any).recaptchaVerifier.clear();
        } catch (e) {
          console.warn("Error clearing verifier:", e);
        }
        delete (window as any).recaptchaVerifier;
      }

      const container = document.getElementById("recaptcha-inline-container");
      if (!container) {
        throw new Error("Recaptcha container not found in DOM");
      }
      (window as any).recaptchaVerifier = new RecaptchaVerifier(
        auth,
        container,
        {
          size: "invisible",
        },
      );

      const verifier = (window as any).recaptchaVerifier;
      if (!verifier) {
        throw new Error("Recaptcha verifier could not be initialized");
      }
      const phoneNumber = normalizePhoneNumber(phone);
      const result = await signInWithPhoneNumber(auth, phoneNumber, verifier);
      setVerifyConfirmation(result);
      setShowPhoneVerify(true);
      setVerifyTimer(60);
    } catch (error: any) {
      console.error("SMS Start error:", error);
      const errStr = error.toString() || error.message || "";
      const errorCode =
        error.code ||
        (error.message?.includes("(")
          ? error.message.split("(")[1].split(")")[0]
          : "");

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
        setShowPhoneVerify(true);
        setVerifyTimer(60);
      } else {
        setDashboardError(error.message || t("something_went_wrong"));
      }
    } finally {
      setIsSaving(false);
    }
  };

  const confirmPhoneVerify = async () => {
    if ((!verifyConfirmation && !isMockVerify) || !otp) return;
    setIsSaving(true);
    try {
      if (isMockVerify) {
        if (otp !== "123456") {
          throw new Error(t("invalid_otp_error"));
        }
        // Artificial delay for realism
        await new Promise((resolve) => setTimeout(resolve, 1000));
      } else if (verifyConfirmation) {
        await verifyConfirmation.confirm(otp);
      }

      const docRef = doc(db, "doctors", auth.currentUser!.uid);
      await updateDoc(docRef, {
        isPhoneVerified: true,
        updatedAt: serverTimestamp(),
      });

      setEditData({ ...editData, isPhoneVerified: true });
      setDoctorProfile({ ...doctorProfile, isPhoneVerified: true });
      setShowPhoneVerify(false);
      setSuccessMsg(t("phone_verification_success"));
      setTimeout(() => setSuccessMsg(""), 5000);
    } catch (error: any) {
      console.error("SMS Confirm error:", error);
      setDashboardError(error.message || t("invalid_otp_error"));
    } finally {
      setIsSaving(false);
    }
  };

  useEffect(() => {
    let interval: any;
    if (verifyTimer > 0) {
      interval = setInterval(() => setVerifyTimer((prev) => prev - 1), 1000);
    }
    return () => clearInterval(interval);
  }, [verifyTimer]);

  const doctorUrl = auth.currentUser
    ? `${window.location.origin}/doctor/${auth.currentUser.uid}`
    : "";

  const handleImageUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    field: "image" | "locumImage",
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 1024 * 1024) {
      // 1MB limit for Base64 storage in Firestore
      setDashboardError(t("image_too_large_error"));
      return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      const base64 = reader.result as string;
      if (field === "image") {
        setEditData((prev: any) => ({ ...prev, image: base64 }));
      } else {
        setEditData((prev: any) => ({
          ...prev,
          replacementDoctor: {
            ...(prev.replacementDoctor || {}),
            image: base64,
          },
        }));
      }
      // Reset input value to allow selecting same file again
      e.target.value = "";
    };
    reader.readAsDataURL(file);
  };

  useEffect(() => {
    const fetchProfile = async () => {
      if (!auth.currentUser) return;
      try {
        const docRef = doc(db, "doctors", auth.currentUser.uid);
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
          const data = docSnap.data();

          // Auto-deactivation check for doctor
          const now = new Date();
          if (
            data.isActive &&
            data.expiryDate &&
            new Date(data.expiryDate) < now
          ) {
            await updateDoc(docRef, {
              isActive: false,
              deactivationDate: now.toISOString(),
              updatedAt: serverTimestamp(),
            });
            data.isActive = false;
            data.deactivationDate = now.toISOString();
          }

          // Ensure we have a structured workingHours object if it was a string or empty
          let structuredHours = data.workingHours;
          if (typeof data.workingHours === "string" || !data.workingHours) {
            structuredHours = {};
            DAYS_OF_WEEK.forEach((day) => {
              structuredHours[day.id] = "";
            });
          }
          const profileWithFixedHours = {
            id: docSnap.id,
            ...data,
            workingHours: structuredHours,
            restDays: Array.isArray(data.restDays) ? data.restDays : [],
            expertises: Array.isArray(data.expertises) ? data.expertises : [],
            additionalServices: Array.isArray(data.additionalServices)
              ? data.additionalServices
              : [],
            absences: Array.isArray(data.absences) ? data.absences : [],
            pastAbsences: Array.isArray(data.pastAbsences) ? data.pastAbsences : [],
          };
          setDoctorProfile(profileWithFixedHours);
          setEditData(JSON.parse(JSON.stringify(profileWithFixedHours)));
        }
      } catch (error: any) {
        try {
          handleFirestoreError(
            error,
            OperationType.GET,
            `doctors/${auth.currentUser?.uid}`,
          );
        } catch (e: any) {
          setDashboardError(e.message);
        }
        console.error("Fetch profile error:", error);
      } finally {
        setLoading(false);
      }
    };
    fetchProfile();
  }, []);

  const saveProfile = async (updates: any) => {
    if (!auth.currentUser) return;
    setIsSaving(true);
    try {
      // Create a sanitized update object with only allowed fields
      const {
        firstName,
        lastName,
        specialty,
        address,
        city,
        state,
        googleMapsUrl,
        clinicPhone,
        clinicPhone2,
        workingHours,
        restDays,
        vacations,
        pastVacations,
        absences,
        pastAbsences,
        qualifications,
        workingDays,
        expertises,
        yearsExperience,
        isEmergencyAvailable,
        consultationFee,
        additionalServices,
        latitude,
        longitude,
        appointmentsEnabled,
        dailyAppointmentLimit,
        replacementDoctor,
        pastReplacements,
        image,
      } = updates;

      const sanitizedUpdates = {
        firstName,
        lastName,
        specialty,
        address,
        city,
        state,
        googleMapsUrl,
        clinicPhone,
        clinicPhone2,
        workingHours,
        restDays,
        vacations,
        pastVacations,
        absences: absences || [],
        pastAbsences: pastAbsences || [],
        qualifications,
        workingDays,
        expertises,
        yearsExperience,
        isEmergencyAvailable,
        consultationFee,
        additionalServices,
        latitude,
        longitude,
        appointmentsEnabled,
        dailyAppointmentLimit,
        replacementDoctor,
        pastReplacements,
        image,
        updatedAt: serverTimestamp(),
      };

      // Remove undefined fields and handle empty replacementDoctor
      Object.keys(sanitizedUpdates).forEach((key) => {
        const val = (sanitizedUpdates as any)[key];
        if (val === undefined) {
          delete (sanitizedUpdates as any)[key];
        } else if (
          key === "replacementDoctor" &&
          val &&
          typeof val === "object"
        ) {
          // If the object has no name or startDate, consider it null
          if (!val.name && !val.startDate) {
            (sanitizedUpdates as any)[key] = null;
          }
        }
      });

      const docRef = doc(db, "doctors", auth.currentUser.uid);
      await updateDoc(docRef, sanitizedUpdates);
      setDoctorProfile({ ...doctorProfile, ...sanitizedUpdates });
      setSuccessMsg(t("profile_updated_success"));
      setTimeout(() => setSuccessMsg(""), 3000);
    } catch (error: any) {
      console.error("Save profile error:", error);
      try {
        handleFirestoreError(
          error,
          OperationType.UPDATE,
          `doctors/${auth.currentUser?.uid}`,
        );
      } catch (e: any) {
        setDashboardError(e.message);
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleGeneralSave = () => {
    // Validation for replacement doctor
    if (
      editData.replacementDoctor?.name ||
      editData.replacementDoctor?.startDate
    ) {
      if (
        !editData.replacementDoctor?.name ||
        !editData.replacementDoctor?.startDate
      ) {
        setDashboardError(t("complete_locum_info_error"));

        // Scroll to error or tab
        setActiveTab("locum");
        return;
      }
    }

    // Filter out empty expertises and services labels
    const cleanedExpertises = (editData.expertises || []).filter(
      (ex: string) => ex.trim() !== "",
    );
    const cleanedServices = (editData.additionalServices || []).filter(
      (s: any) => s.name.trim() !== "",
    );

    const finalData = {
      ...editData,
      expertises: cleanedExpertises,
      additionalServices: cleanedServices,
    };

    setDashboardError("");
    saveProfile(finalData);
  };

  const updateWorkingHours = (dayId: string, value: string) => {
    setEditData({
      ...editData,
      workingHours: {
        ...(editData.workingHours || {}),
        [dayId]: value,
      },
    });
  };

  const addVacation = async () => {
    if (!newVacation.startDate) return;

    setIsSaving(true);
    setDashboardError("");
    setConflictCount(0);

    try {
      // Check for active appointments during this period
      const q = query(
        collection(db, "appointments"),
        where("doctorId", "==", auth.currentUser?.uid),
        where("date", ">=", newVacation.startDate),
        ...(newVacation.endDate
          ? [where("date", "<=", newVacation.endDate)]
          : []),
      );

      const snapshot = await getDocs(q);
      const conflicts = snapshot.size;

      const currentVacations = editData.vacations || [];
      const updatedVacations = [...currentVacations, newVacation];

      setEditData({ ...editData, vacations: updatedVacations });
      setNewVacation({ startDate: "", endDate: "" });

      if (conflicts > 0) {
        setConflictCount(conflicts);
        setConflictPeriod({
          startDate: newVacation.startDate,
          endDate: newVacation.endDate || newVacation.startDate,
        });
        setDashboardError(
          t("appointments_conflict_warning", { count: conflicts }),
        );
      } else {
        setConflictCount(0);
        setConflictPeriod(null);
      }

      // Auto-save when adding vacation
      await saveProfile({ ...editData, vacations: updatedVacations });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, "vacations");
    } finally {
      setIsSaving(false);
    }
  };

  const removeVacation = async (index: number) => {
    try {
      const vacationToArchive = (editData.vacations || [])[index];
      const updatedVacations = (editData.vacations || []).filter(
        (_: any, i: number) => i !== index,
      );
      const history = editData.pastVacations || [];
      const updatedHistory = [vacationToArchive, ...history];

      const updatedData = {
        ...editData,
        vacations: updatedVacations,
        pastVacations: updatedHistory,
      };

      setEditData(updatedData);

      // Auto-save when removing vacation
      await saveProfile(updatedData);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, "vacations");
    }
  };

  const removePastVacation = async (index: number) => {
    try {
      const updatedHistory = (editData.pastVacations || []).filter(
        (_: any, i: number) => i !== index,
      );
      const updatedData = { ...editData, pastVacations: updatedHistory };

      setEditData(updatedData);

      // Auto-save when removing past vacation
      await saveProfile(updatedData);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, "pastVacations");
    }
  };

  const addAbsence = async () => {
    if (!newAbsence.date) return;

    setIsSaving(true);
    setDashboardError("");
    setConflictCount(0);

    try {
      // Check for active appointments during this date
      const q = query(
        collection(db, "appointments"),
        where("doctorId", "==", auth.currentUser?.uid),
        where("date", "==", newAbsence.date),
      );

      const snapshot = await getDocs(q);
      const conflicts = snapshot.size;

      const currentAbsences = editData.absences || [];
      const updatedAbsences = [...currentAbsences, newAbsence];

      const updatedData = { ...editData, absences: updatedAbsences };
      setEditData(updatedData);
      setNewAbsence({
        date: "",
        isFullDay: true,
        startTime: "",
        endTime: "",
        reason: "",
      });

      if (conflicts > 0) {
        setConflictCount(conflicts);
        setConflictPeriod({
          startDate: newAbsence.date,
          endDate: newAbsence.date,
        });
        setDashboardError(
          t("appointments_conflict_warning", { count: conflicts }),
        );
      } else {
        setConflictCount(0);
        setConflictPeriod(null);
      }

      // Auto-save when adding absence
      await saveProfile(updatedData);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, "absences");
    } finally {
      setIsSaving(false);
    }
  };

  const cancelConflictingAppointments = async () => {
    if (!conflictPeriod || !auth.currentUser?.uid) return;
    setIsCancellingConflicts(true);
    setDashboardError("");
    try {
      const q = query(
        collection(db, "appointments"),
        where("doctorId", "==", auth.currentUser.uid),
        where("date", ">=", conflictPeriod.startDate),
        where("date", "<=", conflictPeriod.endDate),
      );

      const snapshot = await getDocs(q);
      const batchPromises = snapshot.docs.map(async (appointmentDoc) => {
        await updateDoc(appointmentDoc.ref, {
          status: "cancelled",
          cancelReason: "doctor_absent",
          updatedAt: serverTimestamp(),
        });

        const appData = appointmentDoc.data();
        if (appData.patientId) {
          try {
            await addDoc(collection(db, "notifications"), {
              recipientId: appData.patientId,
              title: i18n.language === "ar" ? "إلغاء الموعد بسبب غياب الطبيب" : "Rendez-vous annulé",
              message: i18n.language === "ar" 
                ? `نعتذر منك، تم إلغاء موعدك المقرر بتاريخ ${formatDate(appData.date, "ar")} بسبب غياب طارئ للطبيب.`
                : `Nous nous excusons, votre rendez-vous du ${formatDate(appData.date, "fr")} est annulé en raison d'une absence du médecin.`,
              type: "appointment_cancelled",
              read: false,
              createdAt: serverTimestamp(),
            });
          } catch (e) {
            console.error("Failed to notify patient:", e);
          }
        }
      });

      await Promise.all(batchPromises);

      setConflictCount(0);
      setConflictPeriod(null);
      setDashboardError("");
      setSuccessMsg(t("all_conflict_appointments_cancelled"));
      setTimeout(() => setSuccessMsg(""), 5000);
    } catch (e) {
      console.error("Failed to cancel appointments:", e);
      setDashboardError(t("error_saving_changes"));
    } finally {
      setIsCancellingConflicts(false);
    }
  };

  const removeAbsence = async (index: number) => {
    try {
      const absenceToArchive = (editData.absences || [])[index];
      const updatedAbsences = (editData.absences || []).filter(
        (_: any, i: number) => i !== index,
      );
      const history = editData.pastAbsences || [];
      const updatedHistory = [absenceToArchive, ...history];

      const updatedData = {
        ...editData,
        absences: updatedAbsences,
        pastAbsences: updatedHistory,
      };

      setEditData(updatedData);

      // Auto-save when removing absence
      await saveProfile(updatedData);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, "absences");
    }
  };

  const removePastAbsence = async (index: number) => {
    try {
      const updatedHistory = (editData.pastAbsences || []).filter(
        (_: any, i: number) => i !== index,
      );
      const updatedData = { ...editData, pastAbsences: updatedHistory };

      setEditData(updatedData);

      // Auto-save when removing past absence
      await saveProfile(updatedData);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, "pastAbsences");
    }
  };

  const annulLocum = async () => {
    if (!editData.replacementDoctor) return;

    try {
      const currentLocum = editData.replacementDoctor;
      const history = editData.pastReplacements || [];

      let updatedData;
      // Only add to history if it has a name
      if (currentLocum.name) {
        updatedData = {
          ...editData,
          replacementDoctor: null,
          pastReplacements: [currentLocum, ...history],
        };
      } else {
        updatedData = { ...editData, replacementDoctor: null };
      }

      setEditData(updatedData);
      await saveProfile(updatedData);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, "replacementDoctor");
    }
  };

  const removePastLocum = async (index: number) => {
    try {
      const updated = (editData.pastReplacements || []).filter(
        (_: any, i: number) => i !== index,
      );
      const updatedData = { ...editData, pastReplacements: updated };
      setEditData(updatedData);
      await saveProfile(updatedData);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, "pastReplacements");
    }
  };

  const downloadQR = () => {
    const canvas = document.getElementById("doctor-qr") as HTMLCanvasElement;
    if (canvas) {
      const pngUrl = canvas
        .toDataURL("image/png")
        .replace("image/png", "image/octet-stream");
      let downloadLink = document.createElement("a");
      downloadLink.href = pngUrl;
      downloadLink.download = `QR_Code_${doctorProfile.firstName}_${doctorProfile.lastName}.png`;
      document.body.appendChild(downloadLink);
      downloadLink.click();
      document.body.removeChild(downloadLink);
    }
  };

  const printQR = () => {
    try {
      window.focus();
      setTimeout(() => {
        window.print();
      }, 100);
    } catch (error: any) {
      console.error("Print Error:", error);
      setDashboardError(error.message || String(error));
    }
  };

  const deleteAccount = async () => {
    if (!auth.currentUser) return;

    setIsSaving(true);
    try {
      const uid = auth.currentUser.uid;
      // 1. Delete doctor record from Firestore
      await deleteDoc(doc(db, "doctors", uid));

      // 2. Try to delete the Auth user
      try {
        await deleteUser(auth.currentUser);
      } catch (authErr: any) {
        console.warn(
          "Auth user deletion failed (likely needs recent login):",
          authErr,
        );
        await auth.signOut();
      }

      toast.success(t("doctor_deleted_success"));
      navigate("/");
    } catch (error: any) {
      console.error("Account deletion failed:", error);
      toast.error(t("something_went_wrong"));
      try {
        handleFirestoreError(
          error,
          OperationType.DELETE,
          `doctors/${auth.currentUser?.uid}`,
        );
      } catch (err) {
        // Original error logged by handleFirestoreError helper
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleVerifyEmail = async () => {
    if (!auth.currentUser) return;
    try {
      await sendEmailVerification(auth.currentUser);
      setSuccessMsg(t("verification_email_sent"));
      setTimeout(() => setSuccessMsg(""), 5000);
    } catch (error: any) {
      if (error.code === "auth/too-many-requests") {
        setDashboardError(t("too_many_requests_error"));
      } else {
        setDashboardError(error.message || String(error));
      }
    }
  };

  const refreshVerificationStatus = async () => {
    if (!auth.currentUser) return;
    try {
      await auth.currentUser.reload();
      // Forces a re-render
      setDoctorProfile((prev: any) => ({ ...prev }));
      if (auth.currentUser.emailVerified) {
        setSuccessMsg(t("email_verified_success"));
        setTimeout(() => setSuccessMsg(""), 5000);
      }
    } catch (error) {
      console.error("Error reloading user:", error);
    }
  };

  useEffect(() => {
    if (!auth.currentUser || auth.currentUser.emailVerified) return;

    const checkStatus = async () => {
      if (document.visibilityState === "visible") {
        await refreshVerificationStatus();
      }
    };

    const interval = setInterval(checkStatus, 5000);
    window.addEventListener("focus", checkStatus);

    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", checkStatus);
    };
  }, [auth.currentUser?.emailVerified, t]);

  if (isAdmin) {
    return <PageLoader fullScreen={true} />;
  }

  if (loading || (doctorProfile && !editData)) {
    return <PageLoader fullScreen={true} />;
  }

  // If loading is finished and no profile was found
  if (!doctorProfile) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 dark:bg-[#080E1B] transition-colors px-4 py-12">
        <AnimatePresence>
          {dashboardError && (
            <motion.div
              key="dashboard-error"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="max-w-md w-full mb-8 p-8 bg-rose-50 dark:bg-rose-900/10 border-2 border-rose-100 dark:border-rose-900/20 text-rose-700 dark:text-rose-300 rounded-[2.5rem] flex flex-col gap-6 shadow-2xl shadow-rose-500/10"
            >
              <div className="flex items-start gap-4">
                <AlertCircle
                  className="shrink-0 mt-1 text-rose-500"
                  size={28}
                />
                <div className="flex-1 space-y-2">
                  <p className="font-black uppercase text-[10px] tracking-widest text-rose-500">
                    {t("something_went_wrong")}
                  </p>
                  <div className="text-sm font-bold leading-relaxed break-words">
                    {(() => {
                      try {
                        const parsed = JSON.parse(dashboardError);
                        return (
                          <div className="space-y-4">
                            <p className="text-rose-600 dark:text-rose-400 text-lg">
                              {parsed.error}
                            </p>
                            <div className="text-[10px] bg-white/50 dark:bg-black/20 p-4 rounded-2xl font-mono overflow-auto max-h-40 border border-rose-100 dark:border-rose-900/20">
                              <pre>{JSON.stringify(parsed, null, 2)}</pre>
                            </div>
                          </div>
                        );
                      } catch {
                        return <p className="text-lg">{dashboardError}</p>;
                      }
                    })()}
                  </div>
                </div>
                <button
                  onClick={() => setDashboardError("")}
                  className="p-2 hover:bg-rose-100 dark:hover:bg-rose-900/40 rounded-xl transition-colors shrink-0"
                >
                  <Plus className="rotate-45" size={24} />
                </button>
              </div>
              <button
                onClick={() => window.location.reload()}
                className="w-full py-4 bg-rose-500 text-white rounded-2xl font-black shadow-lg shadow-rose-500/20 hover:scale-[1.02] active:scale-[0.98] transition-all"
              >
                {t("try_again")}
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {!dashboardError && (
          <div className="max-w-md w-full bg-white dark:bg-slate-900 rounded-[3rem] p-12 text-center shadow-xl border border-slate-100 dark:border-slate-800 transition-all">
            <div className="w-20 h-20 bg-amber-50 dark:bg-amber-900/20 rounded-3xl mx-auto mb-6 flex items-center justify-center text-amber-500 transition-colors">
              <AlertCircle size={40} />
            </div>
            <h2 className="text-2xl font-black text-slate-900 dark:text-white mb-4 transition-colors">
              {t("profile_not_found")}
            </h2>
            <p className="text-slate-500 dark:text-slate-400 font-bold mb-8 leading-relaxed transition-colors">
              {t("complete_registration_msg")}
            </p>

            <div className="space-y-4">
              <Link
                to="/register"
                className="block w-full py-5 bg-brand-primary text-white rounded-2xl font-black shadow-lg shadow-brand-primary/20 hover:scale-[1.02] active:scale-[0.98] transition-all"
              >
                {t("register_as_doctor")}
              </Link>

              {/* Technical Info Panel */}
              <div className="pt-8 border-t border-slate-50 dark:border-slate-800 mt-8">
                <details className="text-start group">
                  <summary className="text-[10px] font-black uppercase tracking-widest text-slate-400 cursor-pointer hover:text-brand-primary transition-colors flex items-center justify-between">
                    <span>{t("technical_details")}</span>
                    <ChevronRight
                      size={14}
                      className="group-open:rotate-90 transition-transform"
                    />
                  </summary>
                  <div className="mt-4 p-4 bg-slate-50 dark:bg-slate-800/50 rounded-2xl font-mono text-[9px] text-slate-400 break-all space-y-2">
                    <div>
                      <span className="font-bold text-slate-500 uppercase">
                        Email:{" "}
                      </span>
                      {auth.currentUser?.email}
                    </div>
                    <div>
                      <span className="font-bold text-slate-500 uppercase">
                        UID:{" "}
                      </span>
                      {auth.currentUser?.uid}
                    </div>
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(
                          auth.currentUser?.uid || "",
                        );
                        setSuccessMsg(t("uid_copied"));
                        setTimeout(() => setSuccessMsg(""), 3000);
                      }}
                      className="mt-2 text-brand-primary font-bold hover:underline"
                    >
                      {t("copy_uid")}
                    </button>
                  </div>
                </details>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  const menuItems = [
    { id: "overview" as Tab, label: t("overview"), icon: Activity },
    { id: "profile" as Tab, label: t("profile_settings"), icon: UserCircle },
    { id: "pricing" as Tab, label: t("pricing_title"), icon: DollarSign },
    { id: "availability" as Tab, label: t("work_schedule"), icon: Clock },
    { id: "appointments" as Tab, label: t("appointments"), icon: Calendar },
    { id: "locum" as Tab, label: t("locum_tab_label"), icon: UserPlus },
    { id: "vacations" as Tab, label: t("vacations_title"), icon: Calendar },
  ];

  // Final safety check for editData before rendering the main dashboard
  if (!editData) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#080E1B] transition-colors duration-300">
        <div className="relative w-20 h-20">
          <div className="absolute inset-0 border-4 border-brand-primary/20 rounded-full transition-colors"></div>
          <div className="absolute inset-0 border-4 border-brand-primary border-t-transparent rounded-full animate-spin transition-colors"></div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-slate-50/50 dark:bg-[#080E1B] min-h-screen transition-colors duration-300 print:bg-white print:min-h-0 print:h-auto">
      {/* Removed duplicate fixed success toast to fix double confirmation message issue */}

      {/* Print-only QR Section - Only active if overview tab is focused */}
      {activeTab === "overview" &&
        createPortal(
          <div className="hidden print:block print-only-section bg-white text-center">
            <div className="max-w-xl mx-auto border-[10px] border-brand-primary p-10 rounded-[4rem] bg-white space-y-8 shadow-none">
              <div className="space-y-4">
                <h1 className="text-5xl font-black text-slate-900 leading-tight">
                  {t("dr_prefix")} {doctorProfile.firstName}{" "}
                  {doctorProfile.lastName}
                </h1>
                <p className="text-2xl font-black text-brand-primary uppercase tracking-[0.1em]">
                  {doctorProfile.specialty}
                </p>
              </div>

              <div className="p-8 border-2 border-slate-100 rounded-[3rem] inline-block bg-white shadow-sm">
                <QRCodeSVG
                  value={doctorUrl}
                  size={380}
                  level="H"
                  includeMargin={false}
                />
              </div>

              <div className="pt-4">
                <h2 className="text-2xl font-black text-slate-800 leading-relaxed">
                  {t("scan_to_book_now")}
                </h2>
                <p className="text-slate-400 font-bold text-sm mt-2">
                  tabibi-algeria.com
                </p>
              </div>
            </div>
          </div>,
          document.body,
        )}

      <div className="max-w-7xl mx-auto px-4 py-12 main-dashboard-container">
        <div className="flex flex-col lg:flex-row gap-10">
          {/* Sidebar */}
          <aside className="w-full lg:w-72 shrink-0 print:hidden">
            <div className="bg-white dark:bg-slate-900 rounded-3xl lg:rounded-[2.5rem] p-4 lg:p-6 shadow-sm border border-slate-100 dark:border-slate-800 lg:sticky lg:top-28 transition-all duration-300">
              <div className="mb-6 lg:mb-10 text-center hidden lg:block">
                <div className="w-20 h-20 bg-slate-50 dark:bg-slate-800 rounded-3xl mx-auto mb-4 flex items-center justify-center text-brand-primary border border-slate-100 dark:border-slate-700 shadow-inner transition-colors overflow-hidden">
                  {doctorProfile.image ? (
                    <img
                      src={doctorProfile.image}
                      alt="Profile"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <UserCircle size={40} />
                  )}
                </div>
                <h3 className="font-black text-slate-900 dark:text-white text-lg transition-colors">
                  {t("dr_prefix")} {doctorProfile.firstName}
                </h3>
                <p
                  className={`text-xs font-bold text-brand-primary uppercase mt-1 ${i18n.language !== "ar" ? "tracking-widest" : ""}`}
                >
                  {doctorProfile.specialty}
                </p>
              </div>

              <nav className="flex lg:flex-col gap-2 overflow-x-auto lg:overflow-x-visible pb-4 lg:pb-2 -mx-4 px-6 lg:mx-0 lg:px-0 custom-scrollbar">
                {menuItems.map((item) => (
                  <button
                    key={`nav-${item.id}`}
                    onClick={() => handleTabChange(item.id)}
                    className={`flex items-center gap-4 px-6 py-4 rounded-xl lg:rounded-2xl font-black transition-all duration-300 whitespace-nowrap lg:w-full text-xs uppercase tracking-tight ${
                      activeTab === item.id
                        ? "bg-brand-primary text-white shadow-lg shadow-brand-primary/20 scale-105 lg:scale-100 z-10"
                        : "text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-brand-primary"
                    }`}
                  >
                    <item.icon size={20} className="shrink-0" />
                    <span>{item.label}</span>
                  </button>
                ))}
              </nav>

              <div className="mt-6 pt-6 border-t border-slate-50 dark:border-slate-800 transition-colors hidden lg:block">
                <Link
                  to="/"
                  className="flex items-center gap-4 px-6 py-4 rounded-2xl font-black text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-brand-primary transition-all text-xs uppercase tracking-tight mb-4"
                >
                  <Home size={20} className="shrink-0" />
                  <span>{t("back_to_home")}</span>
                </Link>
                <div
                  className={`p-4 rounded-2xl flex items-center gap-3 transition-colors ${doctorProfile.isActive ? "bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400" : "bg-amber-50 dark:bg-amber-900/20 text-amber-600 dark:text-amber-400"}`}
                >
                  <div
                    className={`w-2 h-2 rounded-full animate-pulse ${doctorProfile.isActive ? "bg-emerald-500" : "bg-amber-500"}`}
                  ></div>
                  <span
                    className={`text-xs font-black uppercase ${i18n.language !== "ar" ? "tracking-wider" : ""}`}
                  >
                    {doctorProfile.isActive
                      ? t("account_verified")
                      : t("pending_review")}
                  </span>
                </div>
              </div>
            </div>
          </aside>

          {/* Main Content */}
          <main className="flex-1 min-w-0">
            {/* Top Navigation Bar */}
            <div className="flex items-center justify-between mb-8 sticky top-0 lg:static bg-slate-50/80 dark:bg-[#080E1B]/80 lg:bg-transparent backdrop-blur-md lg:backdrop-blur-none z-40 py-4 lg:py-0 px-2 lg:px-0 rounded-2xl lg:rounded-none print:hidden">
              <div className="flex items-center gap-4 lg:hidden">
                <TabibiLogo size="sm" showText={false} />
                <h1 className="text-lg font-black text-slate-900 dark:text-white uppercase tracking-tight">
                  {t(activeTab)}
                </h1>
              </div>
              <div className="hidden lg:block">
                <h1 className="text-3xl font-black text-slate-900 dark:text-white uppercase tracking-tight transition-colors">
                  {t(activeTab)}
                </h1>
                <p className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest mt-1 transition-colors">
                  {t("dashboard_manage_msg")}
                </p>
              </div>

              <div className="flex items-center gap-4">
                <NotificationCenter />
              </div>
            </div>

            <AnimatePresence mode="wait">
              {!doctorProfile.isActive && (
                <motion.div
                  key="activation-notice"
                  initial={{ opacity: 0, y: -20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -20 }}
                  className="mb-8 p-8 bg-brand-primary/10 border-2 border-brand-primary/20 rounded-[3rem] relative overflow-hidden group shadow-sm print-hidden"
                >
                  <div className="absolute top-0 right-0 w-32 h-32 bg-brand-primary/5 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2" />
                  <div className="relative z-10">
                    <div className="flex items-center gap-4 mb-4">
                      <div className="w-12 h-12 bg-white dark:bg-slate-800 rounded-2xl flex items-center justify-center text-brand-primary shadow-sm transition-colors">
                        <ShieldCheck size={28} />
                      </div>
                      <h5 className="text-xl font-black text-slate-900 dark:text-white transition-colors">
                        {t("activation_needed_title")}
                      </h5>
                    </div>
                    <p className="text-slate-500 dark:text-slate-400 font-bold mb-6 max-w-2xl leading-relaxed transition-colors">
                      {t("activation_needed_msg")}
                    </p>
                    <Link
                      to="/activate"
                      className="inline-flex items-center gap-2 px-8 py-4 bg-brand-primary text-white rounded-2xl font-black shadow-lg shadow-brand-primary/20 hover:scale-[1.02] active:scale-[0.98] transition-all"
                    >
                      {t("pay_now_btn")}
                      <ChevronRight size={18} className="rtl:rotate-180" />
                    </Link>
                  </div>
                </motion.div>
              )}
              {successMsg && (
                <motion.div
                  key="success-banner"
                  initial={{ opacity: 0, y: -20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -20 }}
                  className="mb-6 p-4 bg-emerald-50 dark:bg-emerald-900/10 border border-emerald-100 dark:border-emerald-900/20 text-emerald-600 dark:text-emerald-400 rounded-2xl flex items-center gap-3 font-bold shadow-sm print-hidden"
                >
                  <CheckCircle size={20} />
                  {successMsg}
                </motion.div>
              )}

              <AnimatePresence>
                {false && (
                  <motion.div
                    key="phone-verify-overlay"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm"
                  >
                    <motion.div
                      initial={{ scale: 0.9, y: 20 }}
                      animate={{ scale: 1, y: 0 }}
                      className="bg-white dark:bg-slate-900 rounded-[2.5rem] p-10 max-w-md w-full shadow-2xl border border-slate-100 dark:border-slate-800 text-center"
                    >
                      <div className="w-16 h-16 bg-brand-primary/10 text-brand-primary rounded-2xl flex items-center justify-center mx-auto mb-6">
                        <Phone size={32} />
                      </div>
                      <h3 className="text-2xl font-black text-slate-900 dark:text-white mb-2">
                        {t("verify_otp")}
                      </h3>
                      <p className="text-sm font-bold text-slate-500 dark:text-slate-400 mb-8">
                        {t("otp_sent_msg")}
                      </p>

                      {/* Firebase Recaptcha Container */}
                      <div id="recaptcha-inline-container"></div>

                      {phoneConfigError && (
                        <div className="mb-6 p-5 bg-amber-50 dark:bg-amber-900/10 border-2 border-amber-100 dark:border-amber-900/20 rounded-2xl text-start space-y-3">
                          <div className="flex items-center gap-2 text-amber-800 dark:text-amber-400 font-extrabold text-sm">
                            <AlertTriangle size={18} className="shrink-0" />
                            <span>تلميح إعدادات Firebase (مطور التطبيق)</span>
                          </div>
                          <p className="text-xs text-amber-700/90 dark:text-amber-300/80 leading-relaxed font-bold">
                            لم يتم تفعيل موفر المصادقة بـ **رقم الهاتف (Phone)**
                            في مشروع Firebase الخاص بك، أو لم يتم إضافة رابط
                            الموقع إلى قائمة النطاقات المعتمدة (Authorized
                            Domains).
                          </p>
                          <p className="text-[11px] text-amber-600 dark:text-amber-400 font-medium font-sans">
                            لتشغيل الرسائل القصيرة SMS الحقيقية، تفضل بزيارة
                            الكونسول وقم بتفعيله:
                          </p>
                          <a
                            href={`https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/providers`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-2 px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-[10px] font-black uppercase transition-colors"
                          >
                            <span>فتح لوحة خيارات Firebase</span>
                            <ExternalLink size={12} />
                          </a>
                          <div className="pt-2 border-t border-amber-200/50 dark:border-amber-800/30">
                            <p className="text-[11px] font-black text-slate-700 dark:text-slate-300">
                              💡 تم تفعيل نظام التجربة والمحاكاة التلقائي برمز
                              افتراضي:{" "}
                              <span className="font-mono text-xs bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">
                                123456
                              </span>
                            </p>
                          </div>
                        </div>
                      )}

                      {phoneBillingError && (
                        <div className="mb-6 p-5 bg-amber-50 dark:bg-amber-900/10 border-2 border-amber-100 dark:border-amber-900/20 rounded-2xl text-start space-y-3">
                          <div className="flex items-center gap-2 text-amber-800 dark:text-amber-400 font-extrabold text-sm">
                            <AlertTriangle size={18} className="shrink-0" />
                            <span>
                              تنبيه خطة الدفع في Firebase (مطور التطبيق)
                            </span>
                          </div>
                          <p className="text-xs text-amber-700/90 dark:text-amber-300/80 leading-relaxed font-bold">
                            واجه نظام إرسال الرسائل خطأ عدم توفير الفوترة
                            **(auth/billing-not-enabled)**. تتطلب خدمة Firebase
                            تفعيل خطة **Blaze (Pay-as-you-go)** لإرسال رسائل SMS
                            نصية حقيقية.
                          </p>
                          <p className="text-[11px] text-amber-600 dark:text-amber-400 font-medium font-sans">
                            لتفعيل الفوترة وترقية مشروعك لتشغيل الرسائل
                            الحقيقية:
                          </p>
                          <a
                            href={`https://console.firebase.google.com/project/${firebaseConfig.projectId}/usage/details`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-2 px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-[10px] font-black uppercase transition-colors"
                          >
                            <span>فتح لوحة الفوترة والترقية في Firebase</span>
                            <ExternalLink size={12} />
                          </a>
                          <div className="pt-2 border-t border-amber-200/50 dark:border-amber-800/30">
                            <p className="text-[11px] font-black text-slate-700 dark:text-slate-300">
                              💡 تم تفعيل نظام التجربة والمحاكاة التلقائي برمز
                              افتراضي:{" "}
                              <span className="font-mono text-xs bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">
                                123456
                              </span>
                            </p>
                          </div>
                        </div>
                      )}

                      {isMockVerify &&
                        !phoneConfigError &&
                        !phoneBillingError && (
                          <div className="mb-6 p-4 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800/50 rounded-2xl text-center">
                            <p className="text-amber-700 dark:text-amber-400 text-xs font-black uppercase tracking-widest leading-relaxed mb-1">
                              {t("mock_mode_enabled")}
                            </p>
                            <p className="text-amber-600/80 dark:text-amber-500/60 text-[10px] font-bold leading-relaxed">
                              {t("mock_mode_desc")}
                            </p>
                          </div>
                        )}

                      {/* Quick Simulation Mode Toggle for Testing */}
                      <div className="mb-6 flex justify-center">
                        <button
                          type="button"
                          onClick={() => {
                            const newMode = !isMockVerify;
                            setIsMockVerify(newMode);
                            setDashboardError("");
                            if (newMode) setPhoneConfigError(false);
                          }}
                          className={`px-4 py-2 rounded-xl text-xs font-black transition-all border ${
                            isMockVerify
                              ? "bg-amber-500/10 border-amber-300 text-amber-700 dark:text-amber-400"
                              : "bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-400"
                          }`}
                        >
                          {isMockVerify
                            ? "⚙️ وضع المحاكاة نشط"
                            : "🧪 تفعيل وضع التجربة الافتراضي (123456)"}
                        </button>
                      </div>

                      <input
                        type="text"
                        maxLength={6}
                        value={otp}
                        onChange={(e) => setOtp(e.target.value)}
                        placeholder={t("otp_placeholder")}
                        className="w-full py-5 px-8 bg-slate-50 dark:bg-slate-800 border-2 border-transparent focus:border-brand-primary/20 rounded-[2rem] font-black text-3xl tracking-[0.5em] text-center dark:text-white outline-none transition-all mb-6"
                      />

                      <div className="grid grid-cols-2 gap-4 mb-6">
                        <button
                          type="button"
                          onClick={() => setShowPhoneVerify(false)}
                          className="py-4 bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 rounded-2xl font-black text-xs uppercase transition-all hover:bg-slate-200 dark:hover:bg-slate-700"
                        >
                          {t("cancel")}
                        </button>
                        <button
                          type="button"
                          onClick={confirmPhoneVerify}
                          disabled={isSaving || otp.length < 6}
                          className="py-4 bg-brand-primary text-white rounded-2xl font-black text-xs uppercase transition-all shadow-lg shadow-brand-primary/20 disabled:opacity-50"
                        >
                          {isSaving ? t("verifying") : t("confirm")}
                        </button>
                      </div>

                      <div className="flex flex-col items-center">
                        <button
                          type="button"
                          onClick={() => startPhoneVerification(verifyType)}
                          disabled={isSaving || verifyTimer > 0}
                          className="text-brand-primary text-[10px] font-black uppercase tracking-widest hover:underline disabled:text-slate-400 disabled:no-underline"
                        >
                          {verifyTimer > 0
                            ? `${t("resend_otp")} (${verifyTimer}s)`
                            : t("resend_otp")}
                        </button>
                      </div>
                    </motion.div>
                  </motion.div>
                )}
              </AnimatePresence>

              {auth.currentUser &&
                !auth.currentUser.emailVerified &&
                auth.currentUser.providerData[0]?.providerId === "password" && (
                  <motion.div
                    key="email-verify-banner"
                    initial={{ opacity: 0, y: -20 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -20 }}
                    className="mb-8 p-6 bg-rose-50 dark:bg-rose-900/20 border border-rose-100 dark:border-rose-800 rounded-3xl flex flex-col md:flex-row items-center justify-between gap-6 transition-all duration-300 print:hidden"
                  >
                    <div className="flex items-center gap-4 text-center md:text-start">
                      <div className="w-12 h-12 bg-rose-100 dark:bg-rose-900/40 rounded-2xl flex items-center justify-center text-rose-500 shrink-0">
                        <AlertTriangle size={24} />
                      </div>
                      <div>
                        <h4 className="font-black text-rose-900 dark:text-rose-100 uppercase text-[10px] tracking-widest mb-1 font-sans">
                          {t("action_required")}
                        </h4>
                        <p className="text-sm font-bold text-rose-600 dark:text-rose-400">
                          {t("please_verify_email_to_edit")}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-3 w-full md:w-auto">
                      <button
                        onClick={handleVerifyEmail}
                        className="px-8 py-3.5 bg-rose-500 text-white text-[10px] font-black uppercase tracking-widest rounded-2xl hover:bg-rose-600 shadow-lg shadow-rose-500/20 active:scale-95 transition-all"
                      >
                        {t("verify_now")}
                      </button>
                    </div>
                  </motion.div>
                )}

              {dashboardError && (
                <motion.div
                  key="dashboard-error-banner"
                  initial={{ opacity: 0, y: -20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -20 }}
                  className="mb-8 p-6 bg-rose-50 dark:bg-rose-900/10 border-2 border-rose-100 dark:border-rose-900/20 text-rose-700 dark:text-rose-300 rounded-[2rem] flex items-start gap-4 shadow-xl shadow-rose-500/5 print:hidden"
                >
                  <AlertCircle className="shrink-0 mt-1" size={24} />
                  <div className="flex-1 space-y-1">
                    <p className="font-black uppercase text-[10px] tracking-widest text-rose-500">
                      {t("something_went_wrong")}
                    </p>
                    <div className="text-sm font-bold leading-relaxed break-words">
                      {(() => {
                        try {
                          const parsed = JSON.parse(dashboardError);
                          return (
                            <div className="space-y-2 mt-2">
                              <p className="text-rose-600 dark:text-rose-400">
                                {parsed.error}
                              </p>
                              <div className="text-[10px] bg-white/50 dark:bg-black/20 p-3 rounded-xl font-mono overflow-auto">
                                <pre>{JSON.stringify(parsed, null, 2)}</pre>
                              </div>
                            </div>
                          );
                        } catch {
                          return dashboardError;
                        }
                      })()}
                    </div>
                  </div>
                  <button
                    onClick={() => setDashboardError("")}
                    className="p-2 hover:bg-rose-100 dark:hover:bg-rose-900/40 rounded-xl transition-colors shrink-0"
                  >
                    <Plus className="rotate-45" size={20} />
                  </button>
                </motion.div>
              )}

              <motion.div
                key={`content-${activeTab}`}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.2 }}
                className="bg-white dark:bg-slate-900 rounded-[3rem] p-8 md:p-12 shadow-sm border border-slate-100 dark:border-slate-800 min-h-[600px] transition-all duration-300 print:p-0 print:m-0 print:border-none print:shadow-none print:bg-transparent print:min-h-0"
              >
                {/* Header with Save Button for editing tabs */}
                {[
                  "profile",
                  "availability",
                  "pricing",
                  "vacations",
                  "locum",
                ].includes(activeTab) && (
                  <div className="flex items-center justify-between mb-10 pb-8 border-b border-slate-50 dark:border-slate-800 transition-colors print-hidden">
                    <div>
                      <h4 className="text-2xl font-black text-slate-900 dark:text-white transition-colors">
                        {activeTab === "profile" && t("general_information")}
                        {activeTab === "availability" && t("work_schedule")}
                        {activeTab === "pricing" && t("pricing_and_fees")}
                        {activeTab === "vacations" && t("vacations_and_leave")}
                        {activeTab === "locum" && t("locum_management_title")}
                      </h4>
                      <p
                        className={`text-slate-400 dark:text-slate-500 font-bold mt-1 uppercase text-xs ${i18n.language !== "ar" ? "tracking-widest" : ""}`}
                      >
                        {t("manage_your_data")}
                      </p>
                    </div>
                    <button
                      onClick={handleGeneralSave}
                      disabled={isSaving}
                      className="px-8 py-4 bg-brand-primary text-white rounded-[2rem] font-bold flex items-center justify-center gap-2 hover:scale-[1.02] active:scale-[0.98] transition-all disabled:opacity-50 shadow-lg shadow-brand-primary/20"
                    >
                      <Save size={20} />
                      {isSaving ? t("saving") : t("save_changes")}
                    </button>
                  </div>
                )}

                {/* OVERVIEW TAB */}
                {activeTab === "overview" && (
                  <div className="space-y-12 print:hidden">
                    <div
                      id="doctor-qr-section"
                      className="bg-white dark:bg-slate-800/50 rounded-[2.5rem] p-8 border border-slate-100 dark:border-slate-800 overflow-hidden relative group"
                    >
                      <div className="flex flex-col md:flex-row items-center gap-10 print:gap-4">
                        <div className="p-6 bg-white rounded-2xl shadow-xl shadow-brand-primary/5 border border-slate-50 shrink-0">
                          <QRCodeSVG
                            id="doctor-qr"
                            value={doctorUrl}
                            size={160}
                            level="H"
                            includeMargin={true}
                          />
                        </div>
                        <div className="flex-1 space-y-4 text-center md:text-start print:space-y-2">
                          <h3 className="text-2xl font-black text-slate-900 dark:text-white transition-colors print:text-black print:text-4xl">
                            {t("qr_code_profile")}
                          </h3>
                          <p className="text-slate-500 dark:text-slate-400 font-bold leading-relaxed max-w-sm transition-colors print:text-slate-700 print:text-xl">
                            {t("qr_desc_profile")}
                          </p>
                          <div className="flex flex-wrap items-center justify-center md:justify-start gap-4 pt-2 print-hidden">
                            <button
                              onClick={printQR}
                              className="flex items-center gap-2 px-6 py-3 bg-brand-primary text-white rounded-2xl font-black text-sm transition-all hover:scale-105 active:scale-95 shadow-lg shadow-brand-primary/20"
                            >
                              <Printer size={18} />
                              {t("print_qr")}
                            </button>
                            <button
                              onClick={() => {
                                const url = `${window.location.origin}/doctor/${auth.currentUser?.uid}`;
                                navigator.clipboard.writeText(url);
                                setSuccessMsg(t("link_copied_success"));
                                setTimeout(() => setSuccessMsg(""), 3000);
                              }}
                              className="flex items-center gap-2 px-6 py-3 bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-white rounded-2xl font-black text-sm transition-all hover:bg-slate-200 dark:hover:bg-slate-600"
                            >
                              <Share2 size={18} />
                              {t("share_qr")}
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 print:hidden">
                      <h4 className="text-2xl font-black text-slate-900 dark:text-white transition-colors">
                        {t("profile_performance")}
                      </h4>
                      <div
                        className={`text-xs font-black text-slate-400 uppercase ${i18n.language !== "ar" ? "tracking-widest" : ""}`}
                      >
                        {new Date().toLocaleDateString(
                          i18n.language === "ar" ? "ar-DZ" : "fr-FR",
                          { month: "long", year: "numeric" },
                        )}
                      </div>
                    </div>

                    {/* Activation & Expiry Dates */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 print:hidden">
                      <div className="p-8 bg-blue-50 dark:bg-blue-900/10 border border-blue-100 dark:border-blue-900/20 rounded-[2.5rem] flex items-center gap-6">
                        <div className="w-14 h-14 bg-white dark:bg-slate-800 rounded-2xl flex items-center justify-center text-blue-500 shadow-sm shrink-0">
                          <Calendar size={28} />
                        </div>
                        <div>
                          <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">
                            {t("activation_date")}
                          </p>
                          <p className="text-xl font-black text-slate-900 dark:text-white">
                            {doctorProfile.activationDate
                              ? formatDate(
                                  doctorProfile.activationDate,
                                  i18n.language,
                                )
                              : t("not_specified")}
                          </p>
                        </div>
                      </div>
                      <div className="p-8 bg-amber-50 dark:bg-amber-900/10 border border-amber-100 dark:border-amber-900/20 rounded-[2.5rem] flex items-center gap-6">
                        <div className="w-14 h-14 bg-white dark:bg-slate-800 rounded-2xl flex items-center justify-center text-amber-500 shadow-sm shrink-0">
                          <Clock size={28} />
                        </div>
                        <div>
                          <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">
                            {!doctorProfile.isActive &&
                            doctorProfile.deactivationDate
                              ? t("deactivation_date")
                              : t("expiry_date")}
                          </p>
                          <p className="text-xl font-black text-slate-900 dark:text-white">
                            {!doctorProfile.isActive &&
                            doctorProfile.deactivationDate
                              ? formatDate(
                                  doctorProfile.deactivationDate,
                                  i18n.language,
                                )
                              : doctorProfile.expiryDate
                                ? formatDate(
                                    doctorProfile.expiryDate,
                                    i18n.language,
                                  )
                                : t("not_specified")}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Active Locum Status Section */}
                    {doctorProfile.replacementDoctor && (
                      <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="p-8 bg-brand-primary border-2 border-brand-primary/20 rounded-[2.5rem] relative overflow-hidden text-white shadow-xl shadow-brand-primary/20 mb-8"
                      >
                        <div className="absolute top-0 right-0 w-32 h-32 bg-white/10 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2" />
                        <div className="flex flex-col md:flex-row items-center md:items-start gap-8 relative z-10">
                          <div className="w-20 h-20 bg-white/20 rounded-3xl flex items-center justify-center backdrop-blur-md shrink-0 border border-white/30 overflow-hidden shadow-2xl">
                            {doctorProfile.replacementDoctor.image ? (
                              <img
                                src={doctorProfile.replacementDoctor.image}
                                alt="Replacement"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <UserPlus size={32} className="text-white/60" />
                            )}
                          </div>
                          <div className="flex-1 text-center md:text-start">
                            <div className="flex items-center justify-center md:justify-start gap-3 mb-2">
                              <h4 className="text-xl font-black">
                                {t("locum_badge")}
                              </h4>
                              <span className="px-2 py-0.5 bg-white/20 rounded-lg text-[10px] font-black uppercase tracking-widest">
                                {t("active")}
                              </span>
                            </div>
                            <p className="text-white/90 font-bold mb-4 text-base leading-relaxed">
                              {t("locum_alert_body", {
                                name: doctorProfile.replacementDoctor.name,
                                start: formatDate(
                                  doctorProfile.replacementDoctor.startDate,
                                  i18n.language,
                                ),
                                endMsg: doctorProfile.replacementDoctor.endDate
                                  ? t("locum_until_specified", {
                                      date: formatDate(
                                        doctorProfile.replacementDoctor.endDate,
                                        i18n.language,
                                      ),
                                    })
                                  : t("locum_until_unknown"),
                              })}
                            </p>
                            <button
                              onClick={() => setActiveTab("locum")}
                              className="px-6 py-2 bg-white text-brand-primary rounded-xl font-black text-xs uppercase shadow-lg hover:bg-slate-50 transition-all active:scale-95"
                            >
                              {t("locum_management_title")}
                            </button>
                          </div>
                        </div>
                      </motion.div>
                    )}

                    {/* Expiry Notices */}
                    <div className="space-y-4 print:hidden">
                      {doctorProfile.expiryDate && (
                        <div className="space-y-4">
                          {new Date(doctorProfile.expiryDate) < new Date() ? (
                            <div className="p-6 bg-red-50 dark:bg-red-900/10 border border-red-100 dark:border-red-900/20 rounded-[2rem] flex items-center gap-4 text-red-600 dark:text-red-400 font-bold">
                              <AlertCircle size={24} className="shrink-0" />
                              <p>
                                {t("expired_msg", {
                                  date: formatDate(
                                    doctorProfile.expiryDate,
                                    i18n.language,
                                  ),
                                })}
                              </p>
                            </div>
                          ) : new Date(doctorProfile.expiryDate).getTime() -
                              new Date().getTime() <
                            7 * 24 * 60 * 60 * 1000 ? (
                            <div className="p-6 bg-red-50 dark:bg-red-900/10 border-2 border-red-200 dark:border-red-900/30 rounded-[2rem] flex items-center gap-4 text-red-600 dark:text-red-400 shadow-xl shadow-red-500/10">
                              <AlertCircle
                                size={24}
                                className="shrink-0 animate-bounce"
                              />
                              <div>
                                <p className="font-black text-lg">
                                  {t("account_expiring_soon")}
                                </p>
                                <p className="font-bold text-sm opacity-90">
                                  {t("account_expiry_auto_msg", {
                                    date: formatDate(
                                      doctorProfile.expiryDate,
                                      i18n.language,
                                    ),
                                  })}
                                </p>
                              </div>
                            </div>
                          ) : (
                            new Date(doctorProfile.expiryDate).getTime() -
                              new Date().getTime() <
                              30 * 24 * 60 * 60 * 1000 && (
                              <div className="p-6 bg-amber-50 dark:bg-amber-900/10 border border-amber-100 dark:border-amber-900/20 rounded-[2rem] flex items-center gap-4 text-amber-600 dark:text-amber-400">
                                <AlertCircle size={24} className="shrink-0" />
                                <p className="font-bold">
                                  {t("expiry_warning_msg", {
                                    date: formatDate(
                                      doctorProfile.expiryDate,
                                      i18n.language,
                                    ),
                                  })}
                                </p>
                              </div>
                            )
                          )}
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 print:hidden">
                      <div className="p-6 bg-slate-50 dark:bg-slate-800/50 rounded-3xl border border-slate-100 dark:border-slate-800 transition-all">
                        <div className="w-10 h-10 bg-blue-500/10 text-blue-500 rounded-xl flex items-center justify-center mb-4">
                          <Users size={20} />
                        </div>
                        <p className="text-[10px] font-black text-slate-400 uppercase mb-1">
                          {t("views_this_month")}
                        </p>
                        <p className="text-3xl font-black text-slate-800 dark:text-white">
                          {doctorProfile.profileViews || 0}
                        </p>
                      </div>
                      <div className="p-6 bg-slate-50 dark:bg-slate-800/50 rounded-3xl border border-slate-100 dark:border-slate-800 transition-all">
                        <div className="w-10 h-10 bg-emerald-500/10 text-emerald-500 rounded-xl flex items-center justify-center mb-4">
                          <PlusCircle size={20} />
                        </div>
                        <p className="text-[10px] font-black text-slate-400 uppercase mb-1">
                          {t("call_clicks")}
                        </p>
                        <p className="text-3xl font-black text-slate-800 dark:text-white">
                          {doctorProfile.callClicks || 0}
                        </p>
                      </div>
                      <div className="p-6 bg-slate-50 dark:bg-slate-800/50 rounded-3xl border border-slate-100 dark:border-slate-800 transition-all">
                        <div className="w-10 h-10 bg-brand-primary/10 text-brand-primary rounded-xl flex items-center justify-center mb-4">
                          <Map size={20} />
                        </div>
                        <p className="text-[10px] font-black text-slate-400 uppercase mb-1">
                          {t("map_clicks")}
                        </p>
                        <p className="text-3xl font-black text-slate-800 dark:text-white">
                          {doctorProfile.mapClicks || 0}
                        </p>
                      </div>
                      <div className="p-6 bg-slate-50 dark:bg-slate-800/50 rounded-3xl border border-slate-100 dark:border-slate-800 transition-all">
                        <div className="w-10 h-10 bg-purple-500/10 text-purple-500 rounded-xl flex items-center justify-center mb-4">
                          <ThumbsUp size={20} />
                        </div>
                        <p className="text-[10px] font-black text-slate-400 uppercase mb-1">
                          {t("recommendations")}
                        </p>
                        <p className="text-3xl font-black text-slate-800 dark:text-white">
                          {doctorProfile.recommendations || 0}
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {/* PROFILE TAB */}
                {activeTab === "profile" && (
                  <div className="space-y-12">
                    <div className="grid md:grid-cols-2 gap-10">
                      <div className="space-y-4">
                        <label
                          className={`text-xs font-black text-slate-500 dark:text-slate-400 uppercase ${i18n.language !== "ar" ? "tracking-widest" : ""} ml-1`}
                        >
                          {t("first_name")}
                        </label>
                        <div className="relative group">
                          <UserCircle
                            className="absolute left-6 top-1/2 -translate-y-1/2 text-slate-300 group-focus-within:text-brand-primary transition-colors"
                            size={20}
                          />
                          <input
                            className="w-full pl-16 pr-8 py-5 bg-slate-50 dark:bg-slate-800/50 border-2 border-transparent focus:border-brand-primary/20 rounded-[2rem] font-black dark:text-white outline-none transition-all"
                            value={editData.firstName}
                            onChange={(e) =>
                              setEditData({
                                ...editData,
                                firstName: e.target.value,
                              })
                            }
                            placeholder={t("first_name_placeholder")}
                          />
                        </div>
                      </div>
                      <div className="space-y-4">
                        <label
                          className={`text-xs font-black text-slate-500 dark:text-slate-400 uppercase ${i18n.language !== "ar" ? "tracking-widest" : ""} ml-1`}
                        >
                          {t("last_name")}
                        </label>
                        <div className="relative group">
                          <UserCircle
                            className="absolute left-6 top-1/2 -translate-y-1/2 text-slate-300 group-focus-within:text-brand-primary transition-colors"
                            size={20}
                          />
                          <input
                            className="w-full pl-16 pr-8 py-5 bg-slate-50 dark:bg-slate-800/50 border-2 border-transparent focus:border-brand-primary/20 rounded-[2rem] font-black dark:text-white outline-none transition-all"
                            value={editData.lastName}
                            onChange={(e) =>
                              setEditData({
                                ...editData,
                                lastName: e.target.value,
                              })
                            }
                            placeholder={t("last_name_placeholder")}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="space-y-4">
                      <label
                        className={`text-xs font-black text-slate-500 dark:text-slate-400 uppercase ${i18n.language !== "ar" ? "tracking-widest" : ""} ml-1`}
                      >
                        {t("doctor_profile_photo_label")}
                      </label>
                      <div className="flex flex-col sm:flex-row items-center gap-8 p-8 bg-slate-50 dark:bg-slate-800/50 rounded-[2rem] border-2 border-dashed border-slate-200 dark:border-slate-700">
                        <div className="w-24 h-24 bg-white dark:bg-slate-800 rounded-3xl flex items-center justify-center text-brand-primary shadow-sm overflow-hidden border border-slate-100 dark:border-slate-700 shrink-0 transition-colors">
                          {editData.image ? (
                            <img
                              src={editData.image}
                              alt="Profile"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <UserCircle size={48} />
                          )}
                        </div>
                        <div className="flex-1 space-y-4 text-center sm:text-start">
                          <p className="text-sm font-bold text-slate-500 dark:text-slate-400">
                            {t("upload_pro_photo_desc")}
                          </p>
                          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-4">
                            <label
                              htmlFor="profile-image-upload"
                              className="px-6 py-3 bg-brand-primary text-white rounded-xl font-black text-xs uppercase cursor-pointer hover:scale-105 active:scale-95 transition-all shadow-lg shadow-brand-primary/20"
                            >
                              {t("choose_photo")}
                            </label>
                            <input
                              id="profile-image-upload"
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => handleImageUpload(e, "image")}
                            />
                            {editData.image && (
                              <button
                                type="button"
                                onClick={() =>
                                  setEditData((prev: any) => ({
                                    ...prev,
                                    image: "",
                                  }))
                                }
                                className="px-6 py-3 bg-red-50 dark:bg-red-900/20 text-red-500 rounded-xl font-black text-xs uppercase hover:bg-red-100 transition-all"
                              >
                                {t("delete")}
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="grid md:grid-cols-2 gap-10">
                      <div className="space-y-4">
                        <label
                          className={`text-xs font-black text-slate-500 dark:text-slate-400 uppercase ${i18n.language !== "ar" ? "tracking-widest" : ""} ml-1`}
                        >
                          {t("clinic_phone")}
                          {false && (
                            <span className="ms-2 px-2 py-0.5 bg-emerald-500/10 text-emerald-500 rounded text-[9px] font-black uppercase tracking-widest leading-none">
                              {t("phone_verified")}
                            </span>
                          )}
                        </label>
                        <div className="relative group">
                          <Phone
                            className="absolute left-6 top-1/2 -translate-y-1/2 text-slate-300 group-focus-within:text-brand-primary transition-colors"
                            size={20}
                          />
                          <input
                            className={`w-full pl-16 pr-8 py-5 bg-slate-50 dark:bg-slate-800/50 border-2 border-transparent focus:border-brand-primary/20 rounded-[2rem] font-black dark:text-white outline-none transition-all ${editData.isPhoneVerified ? "opacity-70 cursor-not-allowed" : ""}`}
                            value={editData.clinicPhone || ""}
                            onChange={(e) =>
                              !editData.isPhoneVerified &&
                              setEditData({
                                ...editData,
                                clinicPhone: e.target.value,
                              })
                            }
                            placeholder={t("phone_placeholder")}
                            readOnly={editData.isPhoneVerified}
                          />
                          {!editData.isPhoneVerified &&
                            editData.clinicPhone && (
                              <button
                                type="button"
                                onClick={() => startPhoneVerification("clinic")}
                                className="absolute right-4 top-1/2 -translate-y-1/2 px-3 py-1 bg-brand-primary text-white rounded-lg text-[10px] font-black uppercase tracking-widest hover:scale-105 active:scale-95 transition-all shadow-lg shadow-brand-primary/20"
                              >
                                {t("verify_now")}
                              </button>
                            )}
                        </div>
                      </div>
                      <div className="space-y-4">
                        <label
                          className={`text-xs font-black text-slate-500 dark:text-slate-400 uppercase ${i18n.language !== "ar" ? "tracking-widest" : ""} ml-1`}
                        >
                          {t("clinic_phone_2")}
                        </label>
                        <div className="relative group">
                          <Phone
                            className="absolute left-6 top-1/2 -translate-y-1/2 text-slate-300 group-focus-within:text-brand-primary transition-colors"
                            size={20}
                          />
                          <input
                            className="w-full pl-16 pr-8 py-5 bg-slate-50 dark:bg-slate-800/50 border-2 border-transparent focus:border-brand-primary/20 rounded-[2rem] font-black dark:text-white outline-none transition-all"
                            value={editData.clinicPhone2 || ""}
                            onChange={(e) =>
                              setEditData({
                                ...editData,
                                clinicPhone2: e.target.value,
                              })
                            }
                            placeholder={t("phone_placeholder")}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="space-y-6 pt-6 border-t border-slate-100 dark:border-slate-800">
                      <div className="flex items-center justify-between">
                        <h5 className="font-black text-xl text-slate-900 dark:text-white transition-colors">
                          {t("qualifications")}
                        </h5>
                        <button
                          type="button"
                          onClick={() =>
                            setEditData({
                              ...editData,
                              qualifications: [
                                ...(editData.qualifications || []),
                                "",
                              ],
                            })
                          }
                          className="w-12 h-12 flex items-center justify-center bg-brand-primary text-white rounded-2xl hover:scale-110 active:scale-95 transition-all shadow-lg shadow-brand-primary/20"
                        >
                          <Plus size={24} />
                        </button>
                      </div>
                      <div className="grid gap-4">
                        {(editData.qualifications || []).map(
                          (q: string, i: number) => (
                            <div
                              key={`edit-qual-field-row-${i}`}
                              className="flex gap-4"
                            >
                              <div className="flex-1 relative group">
                                <Award
                                  className="absolute left-6 top-1/2 -translate-y-1/2 text-slate-300 group-focus-within:text-brand-primary transition-colors"
                                  size={20}
                                />
                                <input
                                  className="w-full pl-16 pr-8 py-5 bg-slate-50 dark:bg-slate-800/50 border-2 border-transparent focus:border-brand-primary/20 rounded-[2rem] font-bold dark:text-white outline-none transition-all"
                                  value={q}
                                  onChange={(e) => {
                                    const updated = [
                                      ...editData.qualifications,
                                    ];
                                    updated[i] = e.target.value;
                                    setEditData({
                                      ...editData,
                                      qualifications: updated,
                                    });
                                  }}
                                  placeholder={t("qualification_placeholder")}
                                />
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  const updated = [...editData.qualifications];
                                  updated.splice(i, 1);
                                  setEditData({
                                    ...editData,
                                    qualifications: updated,
                                  });
                                }}
                                className="w-16 h-16 flex items-center justify-center text-red-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/10 rounded-[2rem] transition-all"
                              >
                                <Trash2 size={24} />
                              </button>
                            </div>
                          ),
                        )}
                      </div>
                    </div>

                    <div className="space-y-6 pt-6 border-t border-slate-100 dark:border-slate-800">
                      <div className="flex items-center justify-between">
                        <h5 className="font-black text-xl text-slate-900 dark:text-white transition-colors">
                          {t("expertises")}
                        </h5>
                        <button
                          type="button"
                          onClick={() =>
                            setEditData({
                              ...editData,
                              expertises: [...(editData.expertises || []), ""],
                            })
                          }
                          className="w-12 h-12 flex items-center justify-center bg-brand-primary text-white rounded-2xl hover:scale-110 active:scale-95 transition-all shadow-lg shadow-brand-primary/20"
                        >
                          <Plus size={24} />
                        </button>
                      </div>
                      <div className="grid gap-4">
                        {(editData.expertises || []).map(
                          (ex: string, i: number) => (
                            <div
                              key={`edit-expertise-field-row-${i}`}
                              className="flex gap-4"
                            >
                              <div className="flex-1 relative group">
                                <Stethoscope
                                  className="absolute left-6 top-1/2 -translate-y-1/2 text-slate-300 group-focus-within:text-brand-primary transition-colors"
                                  size={20}
                                />
                                <input
                                  className="w-full pl-16 pr-8 py-5 bg-slate-50 dark:bg-slate-800/50 border-2 border-transparent focus:border-brand-primary/20 rounded-[2rem] font-bold dark:text-white outline-none transition-all"
                                  value={ex}
                                  onChange={(e) => {
                                    const updated = [...editData.expertises];
                                    updated[i] = e.target.value;
                                    setEditData({
                                      ...editData,
                                      expertises: updated,
                                    });
                                  }}
                                  placeholder={t("expertise_placeholder")}
                                />
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  const updated = [...editData.expertises];
                                  updated.splice(i, 1);
                                  setEditData({
                                    ...editData,
                                    expertises: updated,
                                  });
                                }}
                                className="w-16 h-16 flex items-center justify-center text-red-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/10 rounded-[2rem] transition-all"
                              >
                                <Trash2 size={24} />
                              </button>
                            </div>
                          ),
                        )}
                      </div>
                    </div>

                    <div className="grid md:grid-cols-3 gap-10">
                      <div className="space-y-4">
                        <label
                          className={`text-xs font-black text-slate-500 dark:text-slate-400 uppercase ${i18n.language !== "ar" ? "tracking-widest" : ""} ml-1`}
                        >
                          {t("specialty")}
                        </label>
                        <div className="relative group">
                          <Stethoscope
                            className="absolute left-6 top-1/2 -translate-y-1/2 text-slate-300 transition-colors"
                            size={20}
                          />
                          <input
                            className="w-full pl-16 pr-8 py-5 bg-slate-100 dark:bg-slate-800 border-2 border-transparent rounded-[2rem] font-black text-slate-500 outline-none transition-all cursor-not-allowed"
                            value={editData.specialty}
                            readOnly
                          />
                        </div>
                      </div>
                      <div className="space-y-4">
                        <label
                          className={`text-xs font-black text-slate-500 dark:text-slate-400 uppercase ${i18n.language !== "ar" ? "tracking-widest" : ""} ml-1`}
                        >
                          {t("state")}
                        </label>
                        <div className="relative group">
                          <MapPin
                            className="absolute left-6 top-1/2 -translate-y-1/2 text-slate-300 transition-colors"
                            size={20}
                          />
                          <input
                            className="w-full pl-16 pr-8 py-5 bg-slate-100 dark:bg-slate-800 border-2 border-transparent rounded-[2rem] font-black text-slate-500 outline-none transition-all cursor-not-allowed"
                            value={editData.state}
                            readOnly
                          />
                        </div>
                      </div>
                      <div className="space-y-4">
                        <label
                          className={`text-xs font-black text-slate-500 dark:text-slate-400 uppercase ${i18n.language !== "ar" ? "tracking-widest" : ""} ml-1`}
                        >
                          {t("city")}
                        </label>
                        <div className="relative group">
                          <MapPin
                            className="absolute left-6 top-1/2 -translate-y-1/2 text-slate-300 transition-colors"
                            size={20}
                          />
                          <input
                            className="w-full pl-16 pr-8 py-5 bg-slate-100 dark:bg-slate-800 border-2 border-transparent rounded-[2rem] font-black text-slate-500 outline-none transition-all cursor-not-allowed"
                            value={editData.city}
                            readOnly
                          />
                        </div>
                      </div>
                    </div>

                    <div className="space-y-4">
                      <label
                        className={`text-xs font-black text-slate-500 dark:text-slate-400 uppercase ${i18n.language !== "ar" ? "tracking-widest" : ""} ml-1`}
                      >
                        {t("clinic_address")}
                      </label>
                      <div className="relative group">
                        <MapPin
                          className="absolute left-6 top-1/2 -translate-y-1/2 text-slate-300 group-focus-within:text-brand-primary transition-colors"
                          size={20}
                        />
                        <input
                          className="w-full pl-16 pr-8 py-5 bg-slate-50 dark:bg-slate-800/50 border-2 border-transparent focus:border-brand-primary/20 rounded-[2rem] font-black dark:text-white outline-none transition-all"
                          value={editData.address || ""}
                          onChange={(e) =>
                            setEditData({
                              ...editData,
                              address: e.target.value,
                            })
                          }
                          placeholder={t("address_placeholder")}
                        />
                      </div>
                    </div>

                    <div className="grid md:grid-cols-2 gap-10">
                      <div className="space-y-4">
                        <label
                          className={`text-xs font-black text-slate-500 dark:text-slate-400 uppercase ${i18n.language !== "ar" ? "tracking-widest" : ""} ml-1`}
                        >
                          {t("years_experience")}
                        </label>
                        <div className="relative group">
                          <Award
                            className="absolute left-6 top-1/2 -translate-y-1/2 text-slate-300 group-focus-within:text-brand-primary transition-colors"
                            size={20}
                          />
                          <input
                            type="number"
                            className="w-full pl-16 pr-8 py-5 bg-slate-50 dark:bg-slate-800/50 border-2 border-transparent focus:border-brand-primary/20 rounded-[2rem] font-black dark:text-white outline-none transition-all"
                            value={editData.yearsExperience || ""}
                            onChange={(e) =>
                              setEditData({
                                ...editData,
                                yearsExperience: parseInt(e.target.value) || 0,
                              })
                            }
                          />
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-10">
                      <label className="flex items-center gap-4 cursor-pointer group">
                        <div className="relative w-8 h-8">
                          <input
                            type="checkbox"
                            className="peer sr-only"
                            checked={editData.isEmergencyAvailable || false}
                            onChange={(e) =>
                              setEditData({
                                ...editData,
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
                          <span className="font-bold text-slate-700 dark:text-slate-300 uppercase text-sm tracking-tight">
                            {t("emergency_status")}
                          </span>
                        </div>
                      </label>
                    </div>

                    <div className="space-y-4">
                      <label
                        className={`text-xs font-black text-slate-500 dark:text-slate-400 uppercase ${i18n.language !== "ar" ? "tracking-widest" : ""} ml-1`}
                      >
                        {t("google_maps_link")}
                      </label>
                      <div className="relative group">
                        <Map
                          className="absolute left-6 top-1/2 -translate-y-1/2 text-slate-300 group-focus-within:text-brand-primary transition-colors"
                          size={20}
                        />
                        <input
                          className="w-full pl-16 pr-8 py-5 bg-slate-50 dark:bg-slate-800/50 border-2 border-transparent focus:border-brand-primary/20 rounded-[2rem] font-black dark:text-white outline-none transition-all"
                          placeholder={t("google_maps_placeholder")}
                          value={editData.googleMapsUrl || ""}
                          onChange={(e) =>
                            setEditData({
                              ...editData,
                              googleMapsUrl: e.target.value,
                            })
                          }
                        />
                      </div>
                    </div>

                    <div className="bg-slate-50 dark:bg-slate-800/30 p-8 rounded-[2.5rem] border border-slate-100 dark:border-slate-800 transition-all">
                      <div className="flex items-center justify-between mb-6">
                        <label
                          className={`text-xs font-black text-slate-500 dark:text-slate-400 uppercase ${i18n.language !== "ar" ? "tracking-widest" : ""} ml-1`}
                        >
                          {t("geo_coords_label")}
                        </label>
                        <button
                          onClick={() => {
                            if (navigator.geolocation) {
                              toast
                                .promise(
                                  new Promise<any>((res, rej) =>
                                    navigator.geolocation.getCurrentPosition(
                                      res,
                                      rej,
                                      {
                                        enableHighAccuracy: false,
                                        timeout: 6000,
                                        maximumAge: 300000,
                                      },
                                    ),
                                  ),
                                  {
                                    loading:
                                      i18n.language === "ar"
                                        ? "جاري تحديد إحداثيات موقعك..."
                                        : "Détermination des coordonnées...",
                                    success:
                                      i18n.language === "ar"
                                        ? "تم الحصول على موقعك بنجاح"
                                        : "Position récupérée avec succès",
                                    error:
                                      i18n.language === "ar"
                                        ? "فشل الحصول على الإحداثيات"
                                        : "Échec de localisation",
                                  },
                                )
                                .then((pos) => {
                                  setEditData({
                                    ...editData,
                                    latitude: pos.coords.latitude,
                                    longitude: pos.coords.longitude,
                                  });
                                });
                            }
                          }}
                          className={`text-[10px] font-black text-brand-primary uppercase ${i18n.language !== "ar" ? "tracking-widest" : ""} hover:opacity-80 flex items-center gap-1`}
                        >
                          <MapPin size={14} />
                          {t("get_current_location")}
                        </button>
                      </div>
                      <div className="grid md:grid-cols-2 gap-6">
                        <div className="space-y-2">
                          <p className="text-[10px] font-bold text-slate-400 uppercase ml-4">
                            {t("latitude_label")}
                          </p>
                          <input
                            type="number"
                            step="any"
                            className="w-full px-8 py-4 bg-white dark:bg-slate-800/50 border-2 border-transparent focus:border-brand-primary/20 rounded-2xl font-black dark:text-white outline-none transition-all shadow-sm"
                            placeholder={t("lat_placeholder")}
                            value={editData.latitude || ""}
                            onChange={(e) =>
                              setEditData({
                                ...editData,
                                latitude: parseFloat(e.target.value) || null,
                              })
                            }
                          />
                        </div>
                        <div className="space-y-2">
                          <p className="text-[10px] font-bold text-slate-400 uppercase ml-4">
                            {t("longitude_label")}
                          </p>
                          <input
                            type="number"
                            step="any"
                            className="w-full px-8 py-4 bg-white dark:bg-slate-800/50 border-2 border-transparent focus:border-brand-primary/20 rounded-2xl font-black dark:text-white outline-none transition-all shadow-sm"
                            placeholder={t("lng_placeholder")}
                            value={editData.longitude || ""}
                            onChange={(e) =>
                              setEditData({
                                ...editData,
                                longitude: parseFloat(e.target.value) || null,
                              })
                            }
                          />
                        </div>
                      </div>
                      <p className="mt-4 text-[10px] text-slate-400 dark:text-slate-500 font-medium italic transition-colors">
                        {t("geo_desc")}
                      </p>
                    </div>

                    {/* DANGER ZONE */}
                    <div className="pt-10 border-t border-red-100 dark:border-red-900/20">
                      <div className="bg-red-50 dark:bg-red-900/10 p-8 sm:p-10 rounded-[3rem] border border-red-100 dark:border-red-900/20">
                        <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6 text-center sm:text-start">
                          <div className="w-16 h-16 bg-white dark:bg-slate-900 rounded-3xl flex items-center justify-center text-red-500 shadow-sm shrink-0 transition-colors">
                            <AlertTriangle size={32} />
                          </div>
                          <div className="flex-1">
                            <h5 className="font-black text-slate-900 dark:text-white transition-colors text-xl mb-2">
                              {t("danger_zone")}
                            </h5>
                            <p className="text-slate-500 dark:text-slate-400 font-bold mb-8 text-sm">
                              {t("confirm_delete_doctor")}
                            </p>
                            <button
                              onClick={deleteAccount}
                              disabled={loading || isSaving}
                              className="px-8 py-4 bg-red-500 text-white rounded-[1.5rem] font-black uppercase text-xs tracking-widest hover:scale-105 active:scale-95 transition-all shadow-xl shadow-red-500/20 flex items-center gap-2 mx-auto sm:mx-0"
                            >
                              <Trash2 size={16} />
                              {t("delete_doctor_account")}
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* PRICING TAB */}
                {activeTab === "pricing" && (
                  <div className="space-y-8 sm:space-y-12">
                    <div className="bg-emerald-50 dark:bg-emerald-900/10 p-6 sm:p-10 rounded-[2.5rem] sm:rounded-[3rem] border border-emerald-100 dark:border-emerald-900/20">
                      <div className="flex items-center gap-4 sm:gap-6 mb-8 sm:mb-10">
                        <div className="w-12 h-12 sm:w-16 sm:h-16 bg-white dark:bg-slate-800 rounded-2xl sm:rounded-3xl flex items-center justify-center text-emerald-500 shadow-sm shrink-0 transition-colors">
                          <DollarSign size={24} className="sm:w-8 sm:h-8" />
                        </div>
                        <div>
                          <h5 className="font-black text-xl sm:text-2xl text-slate-900 dark:text-white transition-colors">
                            {t("consultation_fee")}
                          </h5>
                          <p
                            className={`text-slate-400 dark:text-slate-500 font-bold uppercase text-[10px] sm:text-xs ${i18n.language !== "ar" ? "tracking-widest" : ""} mt-1`}
                          >
                            {t("set_your_standard_fee")}
                          </p>
                        </div>
                      </div>

                      <div className="relative group max-w-sm">
                        <DollarSign
                          className={`absolute ${i18n.language === "ar" ? "right-6 sm:right-8" : "left-6 sm:left-8"} top-1/2 -translate-y-1/2 text-emerald-500/50 group-focus-within:text-emerald-500 transition-colors w-5 h-5 sm:w-6 sm:h-6`}
                        />
                        <input
                          type="number"
                          className={`w-full ${i18n.language === "ar" ? "pl-24 sm:pl-32 pr-16 sm:pr-20" : "pl-16 sm:pl-20 pr-24 sm:pr-32"} py-6 sm:py-8 bg-white dark:bg-slate-800 border-2 border-transparent focus:border-emerald-500/20 rounded-[2rem] sm:rounded-[2.5rem] font-black text-2xl sm:text-3xl dark:text-white outline-none transition-all shadow-sm`}
                          value={editData.consultationFee || ""}
                          onChange={(e) =>
                            setEditData({
                              ...editData,
                              consultationFee: e.target.value,
                            })
                          }
                        />
                        <span
                          className={`absolute ${i18n.language === "ar" ? "left-6 sm:left-8" : "right-6 sm:right-8"} top-1/2 -translate-y-1/2 font-black text-emerald-500/50 text-base sm:text-xl uppercase ${i18n.language !== "ar" ? "tracking-widest" : ""}`}
                        >
                          {t("dzd")}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-6">
                      <div className="flex items-center justify-between px-2">
                        <h5 className="font-black text-lg sm:text-xl text-slate-900 dark:text-white transition-colors">
                          {t("additional_services")}
                        </h5>
                        <button
                          onClick={() =>
                            setEditData({
                              ...editData,
                              additionalServices: [
                                ...(editData.additionalServices || []),
                                { name: "", price: "" },
                              ],
                            })
                          }
                          className="w-10 h-10 sm:w-12 sm:h-12 flex items-center justify-center bg-brand-primary text-white rounded-xl sm:rounded-2xl hover:scale-110 active:scale-95 transition-all shadow-lg shadow-brand-primary/20"
                        >
                          <Plus size={20} className="sm:w-6 sm:h-6" />
                        </button>
                      </div>

                      <div className="grid gap-4 sm:gap-6">
                        {(editData.additionalServices || []).map(
                          (service: any, index: number) => (
                            <motion.div
                              initial={{ opacity: 0, x: -20 }}
                              animate={{ opacity: 1, x: 0 }}
                              key={`edit-additionalservice-${index}`}
                              className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center bg-slate-50/50 dark:bg-slate-800/30 p-4 rounded-[1.5rem] sm:rounded-[2rem] border border-slate-100 dark:border-slate-800 transition-colors"
                            >
                              <div className="md:col-span-7">
                                <input
                                  className="w-full px-6 sm:px-8 py-3 sm:py-4 bg-white dark:bg-slate-800/50 border-2 border-transparent focus:border-brand-primary/20 rounded-xl sm:rounded-2xl font-bold dark:text-white outline-none transition-all"
                                  placeholder={t("service_label")}
                                  value={service.name}
                                  onChange={(e) => {
                                    const newServices = [
                                      ...editData.additionalServices,
                                    ];
                                    newServices[index].name = e.target.value;
                                    setEditData({
                                      ...editData,
                                      additionalServices: newServices,
                                    });
                                  }}
                                />
                              </div>
                              <div className="md:col-span-4 relative group">
                                <input
                                  type="number"
                                  className={`w-full ${i18n.language === "ar" ? "pl-16 pr-6" : "pl-6 pr-16"} sm:px-8 py-3 sm:py-4 bg-white dark:bg-slate-800/50 border-2 border-transparent focus:border-brand-primary/20 rounded-xl sm:rounded-2xl font-bold dark:text-white outline-none transition-all`}
                                  placeholder={t("price")}
                                  value={service.price}
                                  onChange={(e) => {
                                    const newServices = [
                                      ...editData.additionalServices,
                                    ];
                                    newServices[index].price = e.target.value;
                                    setEditData({
                                      ...editData,
                                      additionalServices: newServices,
                                    });
                                  }}
                                />
                                <span
                                  className={`absolute ${i18n.language === "ar" ? "left-4 sm:left-6" : "right-4 sm:right-6"} top-1/2 -translate-y-1/2 font-black text-slate-300 dark:text-slate-600 text-[10px] sm:text-xs uppercase ${i18n.language !== "ar" ? "tracking-widest" : ""}`}
                                >
                                  {t("dzd")}
                                </span>
                              </div>
                              <div className="md:col-span-1 flex justify-center">
                                <button
                                  onClick={() => {
                                    const newServices = (
                                      editData.additionalServices || []
                                    ).filter(
                                      (_: any, i: number) => i !== index,
                                    );
                                    setEditData({
                                      ...editData,
                                      additionalServices: newServices,
                                    });
                                  }}
                                  className="w-10 h-10 sm:w-12 sm:h-12 flex items-center justify-center text-red-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/10 rounded-xl sm:rounded-2xl transition-all"
                                >
                                  <Trash2
                                    size={18}
                                    className="sm:w-[22px] sm:h-[22px]"
                                  />
                                </button>
                              </div>
                            </motion.div>
                          ),
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* AVAILABILITY TAB - DAY BY DAY */}
                {activeTab === "availability" && (
                  <div className="space-y-10">
                    <div className="bg-blue-50 dark:bg-blue-900/10 p-8 rounded-[2.5rem] border border-blue-100 dark:border-blue-900/20 flex flex-col md:flex-row gap-6 items-center transition-colors">
                      <div className="w-16 h-16 bg-white dark:bg-slate-800 rounded-2xl flex items-center justify-center text-blue-500 shadow-sm shrink-0 transition-colors">
                        <Clock size={32} />
                      </div>
                      <div>
                        <h5 className="font-black text-xl text-slate-900 dark:text-white transition-colors">
                          {t("hours_per_day")}
                        </h5>
                        <p className="text-slate-400 dark:text-slate-500 font-bold text-sm mt-1">
                          {t("hours_per_day_hint")}
                        </p>
                      </div>
                    </div>

                    <div className="grid gap-6">
                      {DAYS_OF_WEEK.map((day) => {
                        const isRestDay = (editData.restDays || []).includes(
                          day.id,
                        );

                        // Parse current working hours if it's structured
                        let sessions: {
                          slots: { from: string; to: string; type?: string }[];
                          isContinuous: boolean;
                        } = {
                          slots: [{ from: "", to: "", type: "morning" }],
                          isContinuous: false,
                        };

                        try {
                          const saved = editData.workingHours[day.id];
                          if (saved && typeof saved === "object") {
                            if (Array.isArray(saved.slots)) {
                              sessions = {
                                slots: saved.slots.map((s: any) => ({
                                  from: s.from || "",
                                  to: s.to || "",
                                  type:
                                    s.type ||
                                    (saved.isContinuous
                                      ? "continuous"
                                      : "morning"),
                                })),
                                isContinuous: saved.isContinuous || false,
                              };
                            } else if (!Array.isArray(saved)) {
                              // Legacy structured migration
                              const legacySlots = [];
                              if (
                                saved.isContinuous ||
                                saved.continuous?.from
                              ) {
                                legacySlots.push({
                                  from:
                                    saved.continuous?.from ||
                                    saved.morning?.from ||
                                    "",
                                  to:
                                    saved.continuous?.to ||
                                    saved.morning?.to ||
                                    "",
                                  type: "continuous",
                                });
                              } else {
                                if (saved.morning?.from)
                                  legacySlots.push({
                                    from: saved.morning.from,
                                    to: saved.morning.to,
                                    type: "morning",
                                  });
                                if (saved.afternoon?.from)
                                  legacySlots.push({
                                    from: saved.afternoon.from,
                                    to: saved.afternoon.to,
                                    type: "afternoon",
                                  });
                              }
                              if (legacySlots.length === 0)
                                legacySlots.push({
                                  from: "",
                                  to: "",
                                  type: "morning",
                                });

                              sessions = {
                                slots: legacySlots,
                                isContinuous: saved.isContinuous || false,
                              };
                            }
                          }
                        } catch (e) {}

                        const updateSlot = (
                          index: number,
                          field: "from" | "to" | "type",
                          val: string,
                        ) => {
                          const newHours = { ...editData.workingHours };
                          const newSlots = [...sessions.slots];
                          newSlots[index] = {
                            ...newSlots[index],
                            [field]: val,
                          };

                          const updatedDayHours = {
                            ...sessions,
                            isContinuous: newSlots.some(
                              (s) => s.type === "continuous",
                            ),
                            slots: newSlots,
                          };

                          // Auto-fill other days if we are updating the first day
                          if (day.id === DAYS_OF_WEEK[0].id) {
                            const previousDayHoursStr =
                              JSON.stringify(sessions);
                            DAYS_OF_WEEK.slice(1).forEach((otherDay) => {
                              const otherDayHours = newHours[otherDay.id];
                              // Auto-fill if empty string, null, or identical to previous Monday state
                              if (
                                !otherDayHours ||
                                otherDayHours === "" ||
                                JSON.stringify(otherDayHours) ===
                                  previousDayHoursStr
                              ) {
                                newHours[otherDay.id] = JSON.parse(
                                  JSON.stringify(updatedDayHours),
                                );
                              }
                            });
                          }

                          newHours[day.id] = updatedDayHours;
                          setEditData({ ...editData, workingHours: newHours });
                        };

                        const addSlot = () => {
                          const newHours = { ...editData.workingHours };
                          const lastSlotType =
                            sessions.slots[sessions.slots.length - 1]?.type;
                          const nextType =
                            lastSlotType === "morning"
                              ? "afternoon"
                              : "evening";

                          const newSlots = [
                            ...sessions.slots,
                            { from: "", to: "", type: nextType },
                          ];
                          const updatedDayHours = {
                            ...sessions,
                            isContinuous: newSlots.some(
                              (s) => s.type === "continuous",
                            ),
                            slots: newSlots,
                          };
                          newHours[day.id] = updatedDayHours;
                          setEditData({ ...editData, workingHours: newHours });
                        };

                        const removeSlot = (index: number) => {
                          if (sessions.slots.length <= 1) {
                            updateSlot(0, "from", "");
                            updateSlot(0, "to", "");
                            return;
                          }
                          const newHours = { ...editData.workingHours };
                          const newSlots = sessions.slots.filter(
                            (_, i) => i !== index,
                          );
                          newHours[day.id] = {
                            ...sessions,
                            isContinuous: newSlots.some(
                              (s) => s.type === "continuous",
                            ),
                            slots: newSlots,
                          };
                          setEditData({ ...editData, workingHours: newHours });
                        };

                        const fullDayHours = [
                          "06:30",
                          "07:00",
                          "07:30",
                          "08:00",
                          "08:30",
                          "09:00",
                          "09:30",
                          "10:00",
                          "10:30",
                          "11:00",
                          "11:30",
                          "12:00",
                          "12:30",
                          "13:00",
                          "13:30",
                          "14:00",
                          "14:30",
                          "15:00",
                          "15:30",
                          "16:00",
                          "16:30",
                          "17:00",
                          "17:30",
                          "18:00",
                          "18:30",
                          "19:00",
                          "19:30",
                          "20:00",
                          "20:30",
                          "21:00",
                          "21:30",
                          "22:00",
                          "22:30",
                          "23:00",
                          "23:30",
                          "00:00",
                        ];

                        return (
                          <div
                            key={`hours-${day.id}`}
                            className={`bg-white dark:bg-slate-800/30 p-8 rounded-[2.5rem] border transition-all ${isRestDay ? "border-amber-100 dark:border-amber-900/20 opacity-80" : "border-slate-100 dark:border-slate-800 hover:border-brand-primary/20"}`}
                          >
                            <div className="flex flex-col xl:flex-row xl:items-start justify-between gap-8">
                              <div className="flex flex-col gap-3 shrink-0">
                                <span className="font-black text-slate-900 dark:text-white text-xl transition-colors">
                                  {i18n.language === "ar" ? day.ar : day.fr}
                                </span>
                                <div className="flex gap-2">
                                  <label
                                    className={`flex items-center gap-3 cursor-pointer p-2.5 px-4 rounded-2xl border transition-all w-fit ${isRestDay ? "bg-amber-500 text-white border-amber-600 shadow-lg shadow-amber-500/20" : "bg-slate-50 dark:bg-slate-900 border-transparent hover:border-slate-100 text-slate-500"}`}
                                  >
                                    <input
                                      type="checkbox"
                                      className="w-5 h-5 rounded-lg border-slate-300 dark:border-slate-600 text-brand-primary focus:ring-0"
                                      checked={isRestDay}
                                      onChange={(e) => {
                                        let newRestDays = [
                                          ...(editData.restDays || []),
                                        ];
                                        if (e.target.checked) {
                                          newRestDays.push(day.id);
                                          setEditData({
                                            ...editData,
                                            restDays: newRestDays,
                                            workingHours: {
                                              ...editData.workingHours,
                                              [day.id]: {
                                                slots: [{ from: "", to: "" }],
                                                isContinuous: false,
                                              },
                                            },
                                          });
                                        } else {
                                          newRestDays = newRestDays.filter(
                                            (id) => id !== day.id,
                                          );
                                          setEditData({
                                            ...editData,
                                            restDays: newRestDays,
                                          });
                                        }
                                      }}
                                    />
                                    <span className="text-xs font-black uppercase tracking-wider">
                                      {t("is_rest_day")}
                                    </span>
                                  </label>
                                </div>
                              </div>

                              <div
                                className={`flex-1 space-y-6 transition-all ${isRestDay ? "pointer-events-none opacity-20 grayscale" : ""}`}
                              >
                                {sessions.slots.map((slot, index) => {
                                  const timeToMinutes = (time: string) => {
                                    if (!time) return 0;
                                    const [h, m] = time.split(":").map(Number);
                                    return h * 60 + m;
                                  };

                                  const fromMin = timeToMinutes(slot.from);
                                  const toMin = timeToMinutes(slot.to);
                                  const isInvalid =
                                    slot.from && slot.to && fromMin >= toMin;

                                  const isOverlapping = sessions.slots.some(
                                    (other, idx) => {
                                      if (idx === index) return false;
                                      if (
                                        !slot.from ||
                                        !slot.to ||
                                        !other.from ||
                                        !other.to
                                      )
                                        return false;
                                      const oFrom = timeToMinutes(other.from);
                                      const oTo = timeToMinutes(other.to);
                                      return fromMin < oTo && toMin > oFrom;
                                    },
                                  );

                                  return (
                                    <div
                                      key={`work-slot-${day.id}-${index}`}
                                      className="space-y-3 p-6 bg-slate-50/50 dark:bg-slate-900/50 rounded-3xl border border-slate-100 dark:border-slate-800 transition-all"
                                    >
                                      <div className="flex items-center justify-between gap-2 mb-2">
                                        <div className="flex items-center gap-2">
                                          <div
                                            className={`w-2 h-2 rounded-full ${slot.type === "continuous" ? "bg-blue-500" : slot.type === "afternoon" ? "bg-brand-secondary" : slot.type === "evening" ? "bg-indigo-500" : "bg-brand-primary"}`}
                                          />
                                          <select
                                            className="bg-transparent text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest outline-none cursor-pointer hover:text-brand-primary transition-colors"
                                            value={slot.type || "morning"}
                                            onChange={(e) =>
                                              updateSlot(
                                                index,
                                                "type",
                                                e.target.value,
                                              )
                                            }
                                          >
                                            <option value="morning">
                                              {t("morning_session")}
                                            </option>
                                            <option value="afternoon">
                                              {t("afternoon_session")}
                                            </option>
                                            <option value="evening">
                                              {t("evening_session")}
                                            </option>
                                            <option value="continuous">
                                              {t("continuous_session")}
                                            </option>
                                          </select>
                                          {sessions.slots.length > 1 && (
                                            <span className="text-[10px] font-black text-slate-300">
                                              #{index + 1}
                                            </span>
                                          )}
                                        </div>
                                        {sessions.slots.length > 1 && (
                                          <button
                                            onClick={() => removeSlot(index)}
                                            className="text-[10px] font-black text-rose-500 uppercase tracking-widest hover:underline"
                                          >
                                            {t("remove_slot")}
                                          </button>
                                        )}
                                      </div>

                                      <div className="flex flex-col sm:flex-row items-center gap-3">
                                        <div className="flex-1 w-full group">
                                          <div
                                            className={`flex items-center gap-2 px-5 py-3.5 bg-white dark:bg-slate-800 rounded-2xl border-2 transition-all ${isInvalid ? "border-rose-200" : "border-slate-100 dark:border-slate-800 focus-within:border-brand-primary/30"}`}
                                          >
                                            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest min-w-[30px]">
                                              {t("slot_from")}
                                            </span>
                                            <select
                                              className="flex-1 bg-transparent font-black text-slate-900 dark:text-white outline-none cursor-pointer text-sm appearance-none"
                                              value={slot.from}
                                              onChange={(e) =>
                                                updateSlot(
                                                  index,
                                                  "from",
                                                  e.target.value,
                                                )
                                              }
                                            >
                                              <option value="">--:--</option>
                                              {fullDayHours.map((h, hIdx) => (
                                                <option
                                                  key={`${day.id}-from-${index}-${hIdx}`}
                                                  value={h}
                                                  className="dark:bg-slate-900"
                                                >
                                                  {h}
                                                </option>
                                              ))}
                                            </select>
                                            <Clock
                                              size={14}
                                              className="text-slate-300"
                                            />
                                          </div>
                                        </div>
                                        <div className="flex-1 w-full group">
                                          <div
                                            className={`flex items-center gap-2 px-5 py-3.5 bg-white dark:bg-slate-800 rounded-2xl border-2 transition-all ${isInvalid ? "border-rose-200" : "border-slate-100 dark:border-slate-800 focus-within:border-brand-primary/30"}`}
                                          >
                                            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest min-w-[30px]">
                                              {t("slot_to")}
                                            </span>
                                            <select
                                              className="flex-1 bg-transparent font-black text-slate-900 dark:text-white outline-none cursor-pointer text-sm appearance-none"
                                              value={slot.to}
                                              onChange={(e) =>
                                                updateSlot(
                                                  index,
                                                  "to",
                                                  e.target.value,
                                                )
                                              }
                                            >
                                              <option value="">--:--</option>
                                              {fullDayHours.map((h, hIdx) => (
                                                <option
                                                  key={`${day.id}-to-${index}-${hIdx}`}
                                                  value={h}
                                                  className="dark:bg-slate-900"
                                                >
                                                  {h}
                                                </option>
                                              ))}
                                            </select>
                                            <Clock
                                              size={14}
                                              className="text-slate-300"
                                            />
                                          </div>
                                        </div>
                                      </div>

                                      {(isInvalid || isOverlapping) && (
                                        <p className="text-[10px] font-black text-rose-500 uppercase tracking-tight mt-2 flex items-center gap-1">
                                          <AlertCircle size={12} />
                                          {isInvalid
                                            ? t("invalid_time_range")
                                            : t("overlapping_slots")}
                                        </p>
                                      )}
                                    </div>
                                  );
                                })}

                                <button
                                  onClick={addSlot}
                                  className="w-full py-4 border-2 border-dashed border-slate-200 dark:border-slate-700 rounded-[1.5rem] text-slate-400 hover:text-brand-primary hover:border-brand-primary/30 transition-all flex items-center justify-center gap-2 text-xs font-black uppercase tracking-widest"
                                >
                                  <Plus size={16} />
                                  {t("add_slot")}
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* APPOINTMENTS TAB */}
                {activeTab === "appointments" && (
                  <motion.div
                    key="tab-appointments"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="space-y-8"
                  >
                    <Suspense
                      fallback={
                        <div className="flex items-center justify-center py-20">
                          <div className="w-10 h-10 border-4 border-brand-primary border-t-transparent rounded-full animate-spin"></div>
                        </div>
                      }
                    >
                      <AppointmentManager
                        doctor={doctorProfile}
                        onUpdate={(data) => saveProfile(data)}
                        onShowSuccess={(msg) => {
                          setSuccessMsg(msg);
                          setTimeout(() => setSuccessMsg(""), 3000);
                        }}
                        highlightAppointmentId={
                          jumpToAppointmentId || undefined
                        }
                      />
                    </Suspense>
                  </motion.div>
                )}

                {activeTab === "vacations" && (
                  <div className="space-y-12">
                    <div className="bg-amber-50 dark:bg-amber-900/10 p-8 rounded-[2.5rem] border border-amber-100 dark:border-amber-900/20">
                      <h5 className="font-black text-xl text-amber-700 dark:text-amber-400 mb-6 flex items-center gap-3">
                        <PlusCircle size={24} />
                        {t("add_new_vacation")}
                      </h5>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-end">
                        <div className="space-y-4">
                          <label
                            className={`text-xs font-black text-amber-600/60 uppercase ${i18n.language !== "ar" ? "tracking-widest" : ""}`}
                          >
                            {t("start_date")} ({t("date_format_hint")})
                          </label>
                          <input
                            type="date"
                            min={new Date().toISOString().split("T")[0]}
                            className="w-full px-6 py-4 bg-white dark:bg-slate-800 border-2 border-transparent focus:border-amber-500/20 rounded-2xl font-bold dark:text-white outline-none transition-all shadow-sm"
                            value={newVacation.startDate}
                            onChange={(e) =>
                              setNewVacation({
                                ...newVacation,
                                startDate: e.target.value,
                              })
                            }
                          />
                        </div>
                        <div className="space-y-4">
                          <label
                            className={`text-xs font-black text-amber-600/60 uppercase ${i18n.language !== "ar" ? "tracking-widest" : ""}`}
                          >
                            {t("end_date")} ({t("date_format_hint")})
                          </label>
                          <input
                            type="date"
                            min={
                              newVacation.startDate ||
                              new Date().toISOString().split("T")[0]
                            }
                            className="w-full px-6 py-4 bg-white dark:bg-slate-800 border-2 border-transparent focus:border-amber-500/20 rounded-2xl font-bold dark:text-white outline-none transition-all shadow-sm"
                            value={newVacation.endDate}
                            onChange={(e) =>
                              setNewVacation({
                                ...newVacation,
                                endDate: e.target.value,
                              })
                            }
                          />
                          <p className="text-[10px] font-bold text-amber-600/60 transition-colors">
                            {t("locum_undefined_end_date")}
                          </p>
                        </div>
                        <button
                          onClick={addVacation}
                          className="bg-amber-500 text-white font-black py-4 rounded-2xl hover:bg-amber-600 active:scale-95 transition-all shadow-lg shadow-amber-500/20"
                        >
                          {t("add_vacation")}
                        </button>
                      </div>

                      {conflictCount > 0 && conflictPeriod && (
                        <motion.div
                          initial={{ opacity: 0, scale: 0.95 }}
                          animate={{ opacity: 1, scale: 1 }}
                          className="p-6 mt-6 bg-rose-50 dark:bg-rose-950/10 border border-rose-100 dark:border-rose-900/20 rounded-3xl flex flex-col md:flex-row items-center justify-between gap-4 transition-all"
                        >
                          <div className="flex items-center gap-3">
                            <AlertCircle className="text-rose-500 shrink-0" size={24} />
                            <div className="text-start justify-start">
                              <p className="font-black text-rose-800 dark:text-rose-400 text-sm">
                                {t("appointments_conflict_warning", { count: conflictCount })}
                              </p>
                              <p className="text-xs text-rose-600 dark:text-rose-400/80 font-bold mt-1">
                                {t("appointments_conflict_desc")}
                              </p>
                            </div>
                          </div>
                          <button
                            onClick={cancelConflictingAppointments}
                            disabled={isCancellingConflicts}
                            className="px-6 py-3.5 bg-rose-500 hover:bg-rose-600 text-white font-black rounded-2xl text-xs uppercase cursor-pointer whitespace-nowrap active:scale-95 transition-all disabled:opacity-50"
                          >
                            {isCancellingConflicts ? t("loading") : t("cancel_and_notify_button")}
                          </button>
                        </motion.div>
                      )}
                    </div>

                    <div className="space-y-6">
                      <h5 className="font-black text-xl text-slate-900 dark:text-white transition-colors">
                        {t("registered_vacations")}
                      </h5>
                      <div className="grid gap-4">
                        {!editData.vacations ||
                        editData.vacations.length === 0 ? (
                          <div className="bg-slate-50 dark:bg-slate-800/30 p-10 rounded-[2.5rem] border border-dashed border-slate-200 dark:border-slate-700 text-center transition-colors">
                            <p className="text-slate-400 dark:text-slate-500 font-bold">
                              {t("no_vacations_registered")}
                            </p>
                          </div>
                        ) : (
                          editData.vacations.map((v: any, i: number) => (
                            <motion.div
                              initial={{ opacity: 0, scale: 0.95 }}
                              animate={{ opacity: 1, scale: 1 }}
                              key={`active-vacation-row-${v.startDate}-${i}`}
                              className="flex items-center justify-between p-6 bg-white dark:bg-slate-800/50 rounded-2xl border border-slate-100 dark:border-slate-800 transition-colors"
                            >
                              <div className="flex items-center gap-6">
                                <div className="w-12 h-12 bg-amber-50 dark:bg-amber-900/20 rounded-xl flex items-center justify-center text-amber-500 transition-colors">
                                  <Calendar size={22} />
                                </div>
                                <div className="flex flex-col md:flex-row md:items-center gap-2 md:gap-8">
                                  <div>
                                    <p
                                      className={`text-[10px] font-black text-slate-400 uppercase ${i18n.language !== "ar" ? "tracking-widest" : ""}`}
                                    >
                                      {t("from")}
                                    </p>
                                    <p className="font-black text-slate-700 dark:text-slate-300 transition-colors">
                                      {formatDate(v.startDate, i18n.language)}
                                    </p>
                                  </div>
                                  <ChevronRight
                                    className="hidden md:block text-slate-200"
                                    size={20}
                                  />
                                  <div>
                                    <p
                                      className={`text-[10px] font-black text-slate-400 uppercase ${i18n.language !== "ar" ? "tracking-widest" : ""}`}
                                    >
                                      {t("to")}
                                    </p>
                                    <p className="font-black text-slate-700 dark:text-slate-300 transition-colors">
                                      {v.endDate
                                        ? formatDate(v.endDate, i18n.language)
                                        : t("locum_until_unknown")}
                                    </p>
                                  </div>
                                </div>
                              </div>
                              <button
                                onClick={() => removeVacation(i)}
                                className="w-12 h-12 flex items-center justify-center text-red-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/10 rounded-2xl transition-all"
                              >
                                <Trash2 size={22} />
                              </button>
                            </motion.div>
                          ))
                        )}
                      </div>
                    </div>

                    {/* PAST VACATIONS HISTORY */}
                    <div className="space-y-6">
                      <h5 className="font-black text-xl text-slate-900 dark:text-white transition-colors">
                        {t("past_vacations_title")}
                      </h5>
                      <div className="grid gap-4">
                        {!editData.pastVacations ||
                        editData.pastVacations.length === 0 ? (
                          <div className="bg-slate-50 dark:bg-slate-800/30 p-10 rounded-[2.5rem] border border-dashed border-slate-200 dark:border-slate-700 text-center transition-colors">
                            <p className="text-slate-400 dark:text-slate-500 font-bold">
                              {t("no_past_vacations")}
                            </p>
                          </div>
                        ) : (
                          editData.pastVacations.map(
                            (vacation: any, i: number) => (
                              <motion.div
                                initial={{ opacity: 0, scale: 0.95 }}
                                animate={{ opacity: 1, scale: 1 }}
                                key={`past-vacation-${vacation.startDate}-${i}`}
                                className="flex items-center justify-between p-6 bg-white dark:bg-slate-800/50 rounded-2xl border border-slate-100 dark:border-slate-800 transition-colors shadow-sm"
                              >
                                <div className="flex items-center gap-6">
                                  <div className="w-12 h-12 bg-slate-50 dark:bg-slate-800 rounded-xl flex items-center justify-center text-slate-400 transition-colors">
                                    <Calendar size={22} />
                                  </div>
                                  <div>
                                    <p className="font-black text-slate-700 dark:text-slate-300 transition-colors">
                                      {formatDate(
                                        vacation.startDate,
                                        i18n.language,
                                      )}{" "}
                                      -{" "}
                                      {formatDate(
                                        vacation.endDate,
                                        i18n.language,
                                      )}
                                    </p>
                                  </div>
                                </div>
                                <button
                                  onClick={() => removePastVacation(i)}
                                  className="w-12 h-12 flex items-center justify-center text-red-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/10 rounded-2xl transition-all"
                                >
                                  <Trash2 size={20} />
                                </button>
                              </motion.div>
                            ),
                          )
                        )}
                      </div>
                    </div>

                    {/* DIVIDER */}
                    <hr className="border-slate-100 dark:border-slate-800 my-12" />

                    {/* ABSENCES SECTION */}
                    <div className="bg-rose-50/50 dark:bg-rose-950/10 p-8 rounded-[2.5rem] border border-rose-100 dark:border-rose-900/20">
                      <h5 className="font-black text-xl text-rose-700 dark:text-rose-400 mb-6 flex items-center gap-3">
                        <PlusCircle size={24} />
                        {t("add_new_absence")}
                      </h5>
                      <div className="grid grid-cols-1 md:grid-cols-4 gap-6 items-end">
                        {/* Date selection */}
                        <div className="space-y-4">
                          <label
                            className={`text-xs font-black text-rose-600/70 uppercase ${i18n.language !== "ar" ? "tracking-widest" : ""}`}
                          >
                            {t("absence_date")} ({t("date_format_hint")})
                          </label>
                          <input
                            type="date"
                            min={new Date().toISOString().split("T")[0]}
                            className="w-full px-6 py-4 bg-white dark:bg-slate-800 border-2 border-transparent focus:border-rose-500/20 rounded-2xl font-bold dark:text-white outline-none transition-all shadow-sm text-sm"
                            value={newAbsence.date}
                            onChange={(e) =>
                              setNewAbsence({
                                ...newAbsence,
                                date: e.target.value,
                              })
                            }
                          />
                        </div>

                        {/* Absence type (Full day / specific hours) */}
                        <div className="space-y-4">
                          <label
                            className={`text-xs font-black text-rose-600/70 uppercase ${i18n.language !== "ar" ? "tracking-widest" : ""}`}
                          >
                            {t("absence_time")}
                          </label>
                          <div className="grid grid-cols-2 bg-slate-100 dark:bg-slate-900 p-1 rounded-2xl">
                            <button
                              type="button"
                              onClick={() => setNewAbsence({ ...newAbsence, isFullDay: true })}
                              className={`py-3 px-2 rounded-xl text-xs font-black transition-all ${newAbsence.isFullDay ? "bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-sm" : "text-slate-400 hover:text-slate-600"}`}
                            >
                              {t("all_day")}
                            </button>
                            <button
                              type="button"
                              onClick={() => setNewAbsence({ ...newAbsence, isFullDay: false })}
                              className={`py-3 px-2 rounded-xl text-xs font-black transition-all ${!newAbsence.isFullDay ? "bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-sm" : "text-slate-400 hover:text-slate-600"}`}
                            >
                              {t("specific_hours")}
                            </button>
                          </div>
                        </div>

                        {/* Hours selection (only visible if not full day) */}
                        <div className="md:col-span-1 grid grid-cols-2 gap-3">
                          <div className="space-y-4">
                            <label
                              className={`text-[10px] font-black uppercase text-slate-400 ${i18n.language !== "ar" ? "tracking-widest" : ""}`}
                            >
                              {t("from_hour")}
                            </label>
                            <input
                              type="time"
                              disabled={newAbsence.isFullDay}
                              className="w-full px-4 py-4 bg-white dark:bg-slate-800 border-2 border-transparent focus:border-rose-500/20 rounded-2xl font-bold dark:text-white outline-none transition-all shadow-sm text-sm disabled:opacity-40"
                              value={newAbsence.startTime}
                              onChange={(e) =>
                                setNewAbsence({
                                  ...newAbsence,
                                  startTime: e.target.value,
                                })
                              }
                            />
                          </div>
                          <div className="space-y-4">
                            <label
                              className={`text-[10px] font-black uppercase text-slate-400 ${i18n.language !== "ar" ? "tracking-widest" : ""}`}
                            >
                              {t("to_hour")}
                            </label>
                            <input
                              type="time"
                              disabled={newAbsence.isFullDay}
                              className="w-full px-4 py-4 bg-white dark:bg-slate-800 border-2 border-transparent focus:border-rose-500/20 rounded-2xl font-bold dark:text-white outline-none transition-all shadow-sm text-sm disabled:opacity-40"
                              value={newAbsence.endTime}
                              onChange={(e) =>
                                setNewAbsence({
                                  ...newAbsence,
                                  endTime: e.target.value,
                                })
                              }
                            />
                          </div>
                        </div>

                        {/* Reason / Note input */}
                        <div className="space-y-4">
                          <label
                            className={`text-xs font-black text-rose-600/70 uppercase ${i18n.language !== "ar" ? "tracking-widest" : ""}`}
                          >
                            {t("absence_reason")}
                          </label>
                          <input
                            type="text"
                            placeholder={t("absence_details_hint")}
                            className="w-full px-6 py-4 bg-white dark:bg-slate-800 border-2 border-transparent focus:border-rose-500/20 rounded-2xl font-bold dark:text-white outline-none transition-all shadow-sm text-sm"
                            value={newAbsence.reason || ""}
                            onChange={(e) =>
                              setNewAbsence({
                                ...newAbsence,
                                reason: e.target.value,
                              })
                            }
                          />
                        </div>
                      </div>

                      {/* Add button */}
                      <button
                        onClick={addAbsence}
                        disabled={!newAbsence.date || (!newAbsence.isFullDay && (!newAbsence.startTime || !newAbsence.endTime))}
                        className="w-full mt-6 bg-rose-500 text-white font-black py-4 rounded-xl hover:bg-rose-600 active:scale-95 transition-all shadow-lg shadow-rose-500/20 disabled:opacity-50 disabled:scale-100 text-sm"
                      >
                        {t("add_absence")}
                      </button>

                      {conflictCount > 0 && conflictPeriod && (
                        <motion.div
                          initial={{ opacity: 0, scale: 0.95 }}
                          animate={{ opacity: 1, scale: 1 }}
                          className="p-6 mt-6 bg-rose-50 dark:bg-rose-950/10 border border-rose-100 dark:border-rose-900/20 rounded-3xl flex flex-col md:flex-row items-center justify-between gap-4 transition-all"
                        >
                          <div className="flex items-center gap-3">
                            <AlertCircle className="text-rose-500 shrink-0" size={24} />
                            <div className="text-start justify-start">
                              <p className="font-black text-rose-800 dark:text-rose-400 text-sm">
                                {t("appointments_conflict_warning", { count: conflictCount })}
                              </p>
                              <p className="text-xs text-rose-600 dark:text-rose-400/80 font-bold mt-1">
                                {t("appointments_conflict_desc")}
                              </p>
                            </div>
                          </div>
                          <button
                            onClick={cancelConflictingAppointments}
                            disabled={isCancellingConflicts}
                            className="px-6 py-3.5 bg-rose-500 hover:bg-rose-600 text-white font-black rounded-2xl text-xs uppercase cursor-pointer whitespace-nowrap active:scale-95 transition-all disabled:opacity-50"
                          >
                            {isCancellingConflicts ? t("loading") : t("cancel_and_notify_button")}
                          </button>
                        </motion.div>
                      )}
                    </div>

                    {/* REGISTERED ABSENCES */}
                    <div className="space-y-6">
                      <h5 className="font-black text-xl text-slate-900 dark:text-white transition-colors">
                        {t("registered_absences")}
                      </h5>
                      <div className="grid gap-4">
                        {!editData.absences ||
                        editData.absences.length === 0 ? (
                          <div className="bg-slate-50 dark:bg-slate-800/30 p-10 rounded-[2.5rem] border border-dashed border-slate-200 dark:border-slate-700 text-center transition-colors">
                            <p className="text-slate-400 dark:text-slate-500 font-bold">
                              {t("no_absences_registered")}
                            </p>
                          </div>
                        ) : (
                          editData.absences.map((v: any, i: number) => (
                            <motion.div
                              initial={{ opacity: 0, scale: 0.95 }}
                              animate={{ opacity: 1, scale: 1 }}
                              key={`active-absence-row-${v.date}-${i}`}
                              className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 sm:p-6 bg-white dark:bg-slate-800/50 rounded-3xl border border-slate-100 dark:border-slate-800 hover:border-rose-500/15 transition-all duration-300 shadow-sm hover:shadow-[0_8px_30px_rgb(0,0,0,0.02)]"
                            >
                              <div className="flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-6 flex-1">
                                <div className="w-12 h-12 bg-rose-50 dark:bg-rose-950/20 rounded-2xl flex items-center justify-center text-rose-500 transition-colors shrink-0">
                                  <Calendar size={22} />
                                </div>
                                <div className="flex flex-wrap items-stretch gap-y-3 gap-x-6 sm:gap-8 flex-1">
                                  <div>
                                    <p
                                      className={`text-[10px] font-black text-rose-500/70 uppercase ${i18n.language !== "ar" ? "tracking-widest" : ""}`}
                                    >
                                      {t("absence_date")}
                                    </p>
                                    <p className="font-extrabold text-sm sm:text-base text-slate-800 dark:text-slate-200 transition-colors">
                                      {formatDate(v.date, i18n.language)}
                                    </p>
                                  </div>

                                  <div className="border-l sm:block hidden border-slate-100 dark:border-slate-800 self-stretch my-1" />

                                  <div>
                                    <p
                                      className={`text-[10px] font-black text-slate-400 uppercase ${i18n.language !== "ar" ? "tracking-widest" : ""}`}
                                    >
                                      {t("absence_time")}
                                    </p>
                                    <p className="font-bold text-sm sm:text-base text-slate-700 dark:text-slate-300 transition-colors">
                                      {v.isFullDay
                                        ? t("all_day")
                                        : `${v.startTime} - ${v.endTime}`}
                                    </p>
                                  </div>

                                  {v.reason && (
                                    <>
                                      <div className="border-l sm:block hidden border-slate-100 dark:border-slate-800 self-stretch my-1" />
                                      <div className="flex-1 min-w-[120px]">
                                        <p
                                          className={`text-[10px] font-black text-slate-400 uppercase ${i18n.language !== "ar" ? "tracking-widest" : ""}`}
                                        >
                                          {t("absence_reason")}
                                        </p>
                                        <p className="font-medium text-rose-600 dark:text-rose-400/80 text-xs sm:text-sm bg-rose-50/50 dark:bg-rose-950/10 px-2.5 py-1 rounded-xl w-fit">
                                          {v.reason}
                                        </p>
                                      </div>
                                    </>
                                  )}
                                </div>
                              </div>
                              <button
                                onClick={() => removeAbsence(i)}
                                className="w-12 h-12 flex items-center justify-center text-red-500 hover:text-red-600 hover:bg-rose-50/50 dark:hover:bg-rose-950/20 rounded-2xl transition-all self-end sm:self-center shrink-0 border border-transparent hover:border-rose-100 dark:hover:border-rose-900/10"
                              >
                                <Trash2 size={20} />
                              </button>
                            </motion.div>
                          ))
                        )}
                      </div>
                    </div>

                    {/* PAST ABSENCES HISTORY */}
                    <div className="space-y-6">
                      <h5 className="font-black text-xl text-slate-900 dark:text-white transition-colors">
                        {t("past_absences_title")}
                      </h5>
                      <div className="grid gap-4">
                        {!editData.pastAbsences ||
                        editData.pastAbsences.length === 0 ? (
                          <div className="bg-slate-50 dark:bg-slate-800/30 p-10 rounded-[2.5rem] border border-dashed border-slate-200 dark:border-slate-700 text-center transition-colors">
                            <p className="text-slate-400 dark:text-slate-500 font-bold">
                              {t("no_past_absences")}
                            </p>
                          </div>
                        ) : (
                          editData.pastAbsences.map(
                            (absence: any, i: number) => (
                              <motion.div
                                initial={{ opacity: 0, scale: 0.95 }}
                                animate={{ opacity: 1, scale: 1 }}
                                key={`past-absence-${absence.date}-${i}`}
                                className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 bg-white dark:bg-slate-800/30 rounded-3xl border border-slate-100 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 transition-all duration-300 shadow-sm"
                              >
                                <div className="flex items-center gap-4 flex-1">
                                  <div className="w-10 h-10 bg-slate-50 dark:bg-slate-800 rounded-xl flex items-center justify-center text-slate-400 transition-colors shrink-0">
                                    <Calendar size={18} />
                                  </div>
                                  <div className="flex flex-col gap-1 flex-1">
                                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                      <span className="font-extrabold text-sm text-slate-700 dark:text-slate-300">
                                        {formatDate(absence.date, i18n.language)}
                                      </span>
                                      <span className="text-[10px] text-slate-400 dark:text-slate-500 px-2.5 py-0.5 bg-slate-100 dark:bg-slate-800/65 rounded-lg whitespace-nowrap">
                                        {absence.isFullDay
                                          ? t("all_day")
                                          : `${absence.startTime} - ${absence.endTime}`}
                                      </span>
                                    </div>
                                    {absence.reason && (
                                      <p className="text-xs text-slate-500 dark:text-slate-400">
                                        <span className="font-bold text-[10px] text-slate-400 inline-block me-1">{t("absence_reason")}:</span>
                                        {absence.reason}
                                      </p>
                                    )}
                                  </div>
                                </div>
                                <button
                                  onClick={() => removePastAbsence(i)}
                                  className="w-10 h-10 flex items-center justify-center text-red-500 hover:text-red-600 hover:bg-rose-50/50 dark:hover:bg-rose-950/20 rounded-xl transition-all self-end sm:self-center shrink-0 border border-transparent hover:border-rose-100/50 dark:hover:border-rose-900/10"
                                >
                                  <Trash2 size={18} />
                                </button>
                              </motion.div>
                            ),
                          )
                        )}
                      </div>
                    </div>
                  </div>
                )}
                {/* LOCUM TAB */}
                {activeTab === "locum" && (
                  <div className="space-y-12">
                    <div className="bg-brand-primary/5 dark:bg-brand-primary/10 p-10 rounded-[3rem] border border-brand-primary/20">
                      <div className="flex items-center gap-6 mb-8">
                        <div className="w-16 h-16 bg-white dark:bg-slate-800 rounded-3xl flex items-center justify-center text-brand-primary shadow-sm shrink-0 transition-colors">
                          <UserPlus size={32} />
                        </div>
                        <div>
                          <h5 className="font-black text-2xl text-slate-900 dark:text-white transition-colors">
                            {t("locum_title")}
                          </h5>
                          <p
                            className={`text-slate-400 dark:text-slate-500 font-bold uppercase text-xs ${i18n.language !== "ar" ? "tracking-widest" : ""} mt-1`}
                          >
                            {t("locum_subtitle")}
                          </p>
                        </div>
                      </div>

                      <div className="grid md:grid-cols-2 gap-8">
                        <div className="space-y-6">
                          <div className="space-y-4">
                            <label className="text-xs font-black text-slate-500 uppercase tracking-widest ml-1">
                              {t("locum_name_label")}{" "}
                              <span className="text-red-500">*</span>
                            </label>
                            <input
                              className="w-full px-8 py-5 bg-white dark:bg-slate-800 border-2 border-transparent focus:border-brand-primary/20 rounded-[2rem] font-black dark:text-white outline-none transition-all shadow-sm"
                              placeholder={t("locum_name_placeholder")}
                              value={editData.replacementDoctor?.name || ""}
                              onChange={(e) =>
                                setEditData({
                                  ...editData,
                                  replacementDoctor: {
                                    ...(editData.replacementDoctor || {}),
                                    name: e.target.value,
                                  },
                                })
                              }
                            />
                          </div>

                          <div className="space-y-4">
                            <label className="text-xs font-black text-slate-500 uppercase tracking-widest ml-1">
                              {t("locum_photo_label")}
                            </label>
                            <div className="flex items-center gap-6 p-6 bg-white dark:bg-slate-800 rounded-[2rem] border border-slate-100 dark:border-slate-700 shadow-sm transition-colors">
                              <div className="w-16 h-16 bg-slate-50 dark:bg-slate-900 rounded-2xl flex items-center justify-center text-brand-primary overflow-hidden shrink-0 border border-slate-100 dark:border-slate-800 transition-colors">
                                {editData.replacementDoctor?.image ? (
                                  <img
                                    src={editData.replacementDoctor.image}
                                    alt="Replacement"
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <UserPlus size={24} />
                                )}
                              </div>
                              <label
                                htmlFor="locum-image-upload"
                                className="px-5 py-2.5 bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl font-black text-[10px] uppercase cursor-pointer hover:bg-slate-200 dark:hover:bg-slate-600 transition-all"
                              >
                                {t("upload_photo")}
                              </label>
                              <input
                                id="locum-image-upload"
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) =>
                                  handleImageUpload(e, "locumImage")
                                }
                              />
                              {editData.replacementDoctor?.image && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setEditData((prev: any) => ({
                                      ...prev,
                                      replacementDoctor: {
                                        ...prev.replacementDoctor,
                                        image: "",
                                      },
                                    }))
                                  }
                                  className="text-red-500 font-bold text-[10px] uppercase"
                                >
                                  {t("delete")}
                                </button>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                          <div className="space-y-4">
                            <label className="text-xs font-black text-slate-500 uppercase tracking-widest ml-1">
                              {t("start_date")}{" "}
                              <span className="text-red-500">*</span>
                            </label>
                            <input
                              type="date"
                              className="w-full px-6 py-5 bg-white dark:bg-slate-800 border-2 border-transparent focus:border-brand-primary/20 rounded-[2rem] font-black dark:text-white outline-none transition-all shadow-sm"
                              value={
                                editData.replacementDoctor?.startDate || ""
                              }
                              onChange={(e) =>
                                setEditData({
                                  ...editData,
                                  replacementDoctor: {
                                    ...(editData.replacementDoctor || {}),
                                    startDate: e.target.value,
                                  },
                                })
                              }
                            />
                          </div>
                          <div className="space-y-4">
                            <label className="text-xs font-black text-slate-500 uppercase tracking-widest ml-1">
                              {t("end_date")}
                            </label>
                            <input
                              type="date"
                              className="w-full px-6 py-5 bg-white dark:bg-slate-800 border-2 border-transparent focus:border-brand-primary/20 rounded-[2rem] font-black dark:text-white outline-none transition-all shadow-sm"
                              value={editData.replacementDoctor?.endDate || ""}
                              onChange={(e) =>
                                setEditData({
                                  ...editData,
                                  replacementDoctor: {
                                    ...(editData.replacementDoctor || {}),
                                    endDate: e.target.value,
                                  },
                                })
                              }
                            />
                            <p className="text-[10px] text-slate-400 font-bold ml-4 uppercase">
                              {t("locum_undefined_end_date")}
                            </p>
                          </div>
                        </div>
                      </div>

                      {editData.replacementDoctor?.name && (
                        <div className="mt-10 pt-8 border-t border-brand-primary/10 flex justify-end">
                          <button
                            onClick={annulLocum}
                            className="flex items-center gap-2 text-red-500 font-bold hover:bg-red-50 dark:hover:bg-red-900/10 px-6 py-3 rounded-2xl transition-all"
                          >
                            <Trash2 size={18} />
                            {t("annul_locum")}
                          </button>
                        </div>
                      )}
                    </div>

                    {/* PAST LOCUMS HISTORY */}
                    <div className="space-y-6">
                      <h5 className="font-black text-xl text-slate-900 dark:text-white transition-colors">
                        {t("past_locums_title")}
                      </h5>
                      <div className="grid gap-4">
                        {!editData.pastReplacements ||
                        editData.pastReplacements.length === 0 ? (
                          <div className="bg-slate-50 dark:bg-slate-800/30 p-10 rounded-[2.5rem] border border-dashed border-slate-200 dark:border-slate-700 text-center transition-colors">
                            <p className="text-slate-400 dark:text-slate-500 font-bold">
                              {t("no_past_locums")}
                            </p>
                          </div>
                        ) : (
                          editData.pastReplacements.map(
                            (locum: any, i: number) => (
                              <motion.div
                                initial={{ opacity: 0, scale: 0.95 }}
                                animate={{ opacity: 1, scale: 1 }}
                                key={`past-locum-${locum.startDate}-${i}`}
                                className="flex items-center justify-between p-6 bg-white dark:bg-slate-800/50 rounded-2xl border border-slate-100 dark:border-slate-800 transition-colors shadow-sm"
                              >
                                <div className="flex items-center gap-6">
                                  <div className="w-12 h-12 bg-blue-50 dark:bg-blue-900/20 rounded-xl flex items-center justify-center text-blue-500 overflow-hidden shrink-0 transition-colors">
                                    {locum.image ? (
                                      <img
                                        src={locum.image}
                                        alt="Locum"
                                        className="w-full h-full object-cover"
                                      />
                                    ) : (
                                      <UserPlus size={22} />
                                    )}
                                  </div>
                                  <div className="flex flex-col md:flex-row md:items-center gap-2 md:gap-8">
                                    <div>
                                      <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest leading-none mb-1">
                                        {t("locum_name_label")}
                                      </p>
                                      <p className="font-black text-slate-700 dark:text-slate-300 transition-colors">
                                        {locum.name}
                                      </p>
                                    </div>
                                    <div>
                                      <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest leading-none mb-1">
                                        {t("period_label")}
                                      </p>
                                      <p className="font-bold text-sm text-slate-500 dark:text-slate-400 transition-colors">
                                        {formatDate(
                                          locum.startDate,
                                          i18n.language,
                                        )}{" "}
                                        -{" "}
                                        {locum.endDate
                                          ? formatDate(
                                              locum.endDate,
                                              i18n.language,
                                            )
                                          : t("locum_until_unknown")}
                                      </p>
                                    </div>
                                  </div>
                                </div>
                                <button
                                  onClick={() => removePastLocum(i)}
                                  className="w-12 h-12 flex items-center justify-center text-red-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/10 rounded-2xl transition-all"
                                  title={t("delete")}
                                >
                                  <Trash2 size={20} />
                                </button>
                              </motion.div>
                            ),
                          )
                        )}
                      </div>
                    </div>

                    <div className="p-10 bg-blue-50 dark:bg-blue-900/10 rounded-[3rem] border border-blue-100 dark:border-blue-900/20">
                      <div className="flex items-start gap-6">
                        <div className="w-12 h-12 bg-white dark:bg-slate-800 rounded-2xl flex items-center justify-center text-blue-500 shadow-sm shrink-0">
                          <AlertCircle size={24} />
                        </div>
                        <div>
                          <h6 className="font-black text-slate-900 dark:text-white mb-2">
                            {t("locum_note_title")}
                          </h6>
                          <p className="text-slate-500 dark:text-slate-400 font-bold text-sm leading-relaxed">
                            {t("locum_note_desc")}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          </main>
        </div>
      </div>

      <AnimatePresence></AnimatePresence>
    </div>
  );
}
