import { CITIES_BY_WILAYA } from './cities';

export interface Vacation {
  startDate: string;
  endDate: string;
  reason?: string;
}

export interface Absence {
  date: string;
  isFullDay: boolean;
  startTime?: string;
  endTime?: string;
  reason?: string;
}

export interface Service {
  name: string;
  nameAr?: string;
  nameFr?: string;
  price: string;
}

export interface Doctor {
  id: string;
  firstName: string;
  lastName: string;
  specialty: string;
  address: string;
  city: string;
  state: string;
  googleMapsUrl?: string;
  clinicPhone: string;
  clinicPhone2?: string;
  workingHours: Record<string, any>;
  workingDays: string[];
  restDays: string[];
  isActive: boolean;
  ownerId: string;
  isPhoneVerified: boolean;
  isVerified?: boolean;
  profileViews?: number;
  callClicks?: number;
  mapClicks?: number;
  whatsappClicks?: number;
  recommendations?: number;
  latitude?: number;
  longitude?: number;
  vacations: Vacation[];
  absences?: Absence[];
  pastAbsences?: Absence[];
  activationDate?: string;
  expiryDate?: string;
  deactivationDate?: string;
  consultationFee?: string;
  additionalServices?: Service[];
  yearsExperience?: number;
  isEmergencyAvailable?: boolean;
  appointmentsEnabled?: boolean;
  dailyAppointmentLimit?: number;
  qualifications?: string[];
  expertises?: string[];
  email?: string;
  image?: string;
  replacementDoctor?: {
    name: string;
    startDate: string;
    endDate: string;
    image?: string;
  };
  createdAt: string;
  updatedAt: string;
}

export interface Appointment {
  id: string;
  doctorId: string;
  patientName: string;
  patientPhone: string;
  patientDob?: string;
  date: string;
  originalDate?: string;
  time: string;
  status: 'pending' | 'confirmed' | 'cancelled' | 'postponed';
  isExamined?: boolean;
  createdAt: any;
}


export const DAYS_OF_WEEK = [
  { id: 'MONDAY', ar: 'الإثنين', fr: 'Lundi' },
  { id: 'TUESDAY', ar: 'الثلاثاء', fr: 'Mardi' },
  { id: 'WEDNESDAY', ar: 'الأربعاء', fr: 'Mercredi' },
  { id: 'THURSDAY', ar: 'الخميس', fr: 'Jeudi' },
  { id: 'FRIDAY', ar: 'الجمعة', fr: 'Vendredi' },
  { id: 'SATURDAY', ar: 'السبت', fr: 'Samedi' },
  { id: 'SUNDAY', ar: 'الأحد', fr: 'Dimanche' },
];

export const ALGERIA_STATES = [
  {"id": 1, "nameAr": "أدرار", "nameFr": "Adrar"},
  {"id": 2, "nameAr": "الشلف", "nameFr": "Chlef"},
  {"id": 3, "nameAr": "الأغواط", "nameFr": "Laghouat"},
  {"id": 4, "nameAr": "أم البواقي", "nameFr": "Oum El Bouaghi"},
  {"id": 5, "nameAr": "باتنة", "nameFr": "Batna"},
  {"id": 6, "nameAr": "بجاية", "nameFr": "Béjaïa"},
  {"id": 7, "nameAr": "بسكرة", "nameFr": "Biskra"},
  {"id": 8, "nameAr": "بشار", "nameFr": "Béchar"},
  {"id": 9, "nameAr": "البليدة", "nameFr": "Blida"},
  {"id": 10, "nameAr": "البويرة", "nameFr": "Bouira"},
  {"id": 11, "nameAr": "تمنراست", "nameFr": "Tamanrasset"},
  {"id": 12, "nameAr": "تبسة", "nameFr": "Tébessa"},
  {"id": 13, "nameAr": "تلمسان", "nameFr": "Tlemcen"},
  {"id": 14, "nameAr": "تيارت", "nameFr": "Tiaret"},
  {"id": 15, "nameAr": "تيزي وزو", "nameFr": "Tizi Ouzou"},
  {"id": 16, "nameAr": "الجزائر", "nameFr": "Alger"},
  {"id": 17, "nameAr": "الجلفة", "nameFr": "Djelfa"},
  {"id": 18, "nameAr": "جيجل", "nameFr": "Jijel"},
  {"id": 19, "nameAr": "سطيف", "nameFr": "Sétif"},
  {"id": 20, "nameAr": "سعيدة", "nameFr": "Saïda"},
  {"id": 21, "nameAr": "سكيكدة", "nameFr": "Skikda"},
  {"id": 22, "nameAr": "سيدي بلعباس", "nameFr": "Sidi Bel Abbès"},
  {"id": 23, "nameAr": "عنابة", "nameFr": "Annaba"},
  {"id": 24, "nameAr": "قالمة", "nameFr": "Guelma"},
  {"id": 25, "nameAr": "قسنطينة", "nameFr": "Constantine"},
  {"id": 26, "nameAr": "المدية", "nameFr": "Médéa"},
  {"id": 27, "nameAr": "مستغانم", "nameFr": "Mostaganem"},
  {"id": 28, "nameAr": "المسيلة", "nameFr": "M'Sila"},
  {"id": 29, "nameAr": "معسكر", "nameFr": "Mascara"},
  {"id": 30, "nameAr": "ورقلة", "nameFr": "Ouargla"},
  {"id": 31, "nameAr": "وهران", "nameFr": "Oran"},
  {"id": 32, "nameAr": "البيض", "nameFr": "El Bayadh"},
  {"id": 33, "nameAr": "إيليزي", "nameFr": "Illizi"},
  {"id": 34, "nameAr": "برج بوعريريج", "nameFr": "Bordj Bou Arréridj"},
  {"id": 35, "nameAr": "بومرداس", "nameFr": "Boumerdès"},
  {"id": 36, "nameAr": "الطارف", "nameFr": "El Tarf"},
  {"id": 37, "nameAr": "تندوف", "nameFr": "Tindouf"},
  {"id": 38, "nameAr": "تيسمسيلت", "nameFr": "Tissemsilt"},
  {"id": 39, "nameAr": "الوادي", "nameFr": "El Oued"},
  {"id": 40, "nameAr": "خنشلة", "nameFr": "Khenchela"},
  {"id": 41, "nameAr": "سوق أهراس", "nameFr": "Souk Ahras"},
  {"id": 42, "nameAr": "تيبازة", "nameFr": "Tipaza"},
  {"id": 43, "nameAr": "ميلة", "nameFr": "Mila"},
  {"id": 44, "nameAr": "عين الدفلى", "nameFr": "Aïn Defla"},
  {"id": 45, "nameAr": "النعامة", "nameFr": "Naâma"},
  {"id": 46, "nameAr": "عين تموشنت", "nameFr": "Aïn Témouchent"},
  {"id": 47, "nameAr": "غرداية", "nameFr": "Ghardaïa"},
  {"id": 48, "nameAr": "غليزان", "nameFr": "Relizane"},
  {"id": 49, "nameAr": "تيميمون", "nameFr": "Timimoun"},
  {"id": 50, "nameAr": "برج باجي مختار", "nameFr": "Bordj Badji Mokhtar"},
  {"id": 51, "nameAr": "أولاد جلال", "nameFr": "Ouled Djellal"},
  {"id": 52, "nameAr": "بني عباس", "nameFr": "Béni Abbès"},
  {"id": 53, "nameAr": "عين صالح", "nameFr": "In Salah"},
  {"id": 54, "nameAr": "عين قزام", "nameFr": "In Guezzam"},
  {"id": 55, "nameAr": "تقرت", "nameFr": "Touggourt"},
  {"id": 56, "nameAr": "جانت", "nameFr": "Djanet"},
  {"id": 57, "nameAr": "المغير", "nameFr": "El M'Ghair"},
  {"id": 58, "nameAr": "المنيعة", "nameFr": "El Menia"}
];

// CITIES_BY_WILAYA is imported at the top from './cities'

export const getCitiesForWilaya = (wilayaName: string) => {
  const wilaya = ALGERIA_STATES.find(s => s.nameAr === wilayaName || s.nameFr === wilayaName);
  if (!wilaya) return [];
  return CITIES_BY_WILAYA[wilaya.nameFr] || [];
};

export const getLocalDateString = () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const isClinicOpen = (doctor: Doctor): boolean => {
  const now = new Date();
  const dayIds = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
  const todayId = dayIds[now.getDay()];
  
  // Check rest days
  if (doctor.restDays && Array.isArray(doctor.restDays) && doctor.restDays.includes(todayId)) {
    return false;
  }
  
  // Check vacations
  if (doctor.vacations && Array.isArray(doctor.vacations)) {
    const todayStr = getLocalDateString();
    const isOnVacation = doctor.vacations.some(v => {
      if (v.endDate) {
        return todayStr >= v.startDate && todayStr <= v.endDate;
      }
      return todayStr >= v.startDate;
    });
    if (isOnVacation) return false;
  }

  if (!doctor.workingHours) return false;
  const hours = doctor.workingHours[todayId];
  if (!hours || typeof hours !== 'object') return false;

  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  
  const getMinutes = (timeStr: string | undefined) => {
    if (!timeStr) return -1;
    const [h, m] = timeStr.split(':').map(Number);
    return h * 60 + m;
  };

  // Support for new slots array structure
  if (Array.isArray(hours.slots)) {
    return hours.slots.some((slot: any) => {
      const from = getMinutes(slot.from);
      const to = getMinutes(slot.to);
      return from !== -1 && to !== -1 && currentMinutes >= from && currentMinutes < to;
    });
  }

  // Support for legacy continuous format
  if (hours.isContinuous) {
    const from = getMinutes(hours.continuous?.from);
    const to = getMinutes(hours.continuous?.to);
    if (from !== -1 && to !== -1) {
      return currentMinutes >= from && currentMinutes <= to;
    }
  }

  // Support for legacy morning/afternoon format
  const mFrom = getMinutes(hours.morning?.from);
  const mTo = getMinutes(hours.morning?.to);
  const aFrom = getMinutes(hours.afternoon?.from);
  const aTo = getMinutes(hours.afternoon?.to);
  
  const isMorning = mFrom !== -1 && mTo !== -1 && currentMinutes >= mFrom && currentMinutes <= mTo;
  const isAfternoon = aFrom !== -1 && aTo !== -1 && currentMinutes >= aFrom && currentMinutes <= aTo;
  
  return isMorning || isAfternoon;
};

export const isDoctorOnVacation = (doctor: Doctor) => {
  if (!doctor.vacations || !Array.isArray(doctor.vacations)) return false;
  const todayStr = getLocalDateString();

  return doctor.vacations.some(v => {
    if (v.endDate) {
      return todayStr >= v.startDate && todayStr <= v.endDate;
    }
    return todayStr >= v.startDate;
  });
};

export const isDoctorAbsentToday = (doctor: Doctor) => {
  if (!doctor.absences || !Array.isArray(doctor.absences)) return false;
  const todayStr = getLocalDateString();
  return doctor.absences.some(a => a.date === todayStr);
};

export const getDoctorAbsenceToday = (doctor: Doctor) => {
  if (!doctor.absences || !Array.isArray(doctor.absences)) return null;
  const todayStr = getLocalDateString();
  return doctor.absences.find(a => a.date === todayStr) || null;
};

export const getVacationStatus = (doctor: Doctor) => {
  if (!doctor.vacations || !Array.isArray(doctor.vacations)) return null;
  const todayStr = getLocalDateString();

  return doctor.vacations.find(v => {
    if (v.endDate) {
      return todayStr >= v.startDate && todayStr <= v.endDate;
    }
    return todayStr >= v.startDate;
  });
};

export const formatDate = (dateInput: string | Date | undefined, lang: string = 'ar') => {
  if (!dateInput) return '';
  const date = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  if (isNaN(date.getTime())) return '';
  
  try {
    return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-DZ' : 'fr-FR', {
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    }).format(date);
  } catch (e) {
    // Fallback if Intl fails
    const day = date.getDate().toString().padStart(2, '0');
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    const year = date.getFullYear();
    return `${day}/${month}/${year}`;
  }
};

export const SPECIALTIES = [
  {"id": 1, "nameAr": "الطب العام", "nameFr": "Médecine générale"},
  {"id": 2, "nameAr": "طب الأسرة", "nameFr": "Médecine de famille"},
  {"id": 3, "nameAr": "الطب الداخلي", "nameFr": "Médecine interne"},
  {"id": 4, "nameAr": "أمراض القلب والشرايين", "nameFr": "Cardiologie"},
  {"id": 5, "nameAr": "أمراض الصدر والجهاز التنفسي", "nameFr": "Pneumologie"},
  {"id": 6, "nameAr": "أمراض الجهاز الهضمي", "nameFr": "Gastro-entérologie"},
  {"id": 7, "nameAr": "أمراض الكلى", "nameFr": "Néphrologie"},
  {"id": 8, "nameAr": "أمراض الغدد الصماء والسكري", "nameFr": "Endocrinologie et diabétologie"},
  {"id": 9, "nameAr": "أمراض الدم", "nameFr": "Hématologie"},
  {"id": 10, "nameAr": "الأمراض المعدية", "nameFr": "Maladies infectieuses"},
  {"id": 11, "nameAr": "أمراض الروماتيزم والمفاصل", "nameFr": "Rhumatologie"},
  {"id": 12, "nameAr": "طب الأورام", "nameFr": "Oncologie"},
  {"id": 13, "nameAr": "الطب النفسي", "nameFr": "Psychiatrie"},
  {"id": 14, "nameAr": "الأمراض العصبية", "nameFr": "Neurologie"},
  {"id": 15, "nameAr": "الأمراض الجلدية", "nameFr": "Dermatologie"},
  {"id": 16, "nameAr": "طب الأطفال", "nameFr": "Pédiatrie"},
  {"id": 17, "nameAr": "جراحة الأطفال", "nameFr": "Chirurgie pédiatrique"},
  {"id": 18, "nameAr": "أمراض النساء والتوليد", "nameFr": "Gynécologie-obstétrique"},
  {"id": 19, "nameAr": "طب العيون", "nameFr": "Ophtalmologie"},
  {"id": 20, "nameAr": "أمراض الأنف والأذن والحنجرة", "nameFr": "ORL (Oto-rhino-laryngologie)"},
  {"id": 21, "nameAr": "جراحة العظام والمفاصل", "nameFr": "Chirurgie orthopédique et traumatologique"},
  {"id": 22, "nameAr": "الجراحة العامة", "nameFr": "Chirurgie générale"},
  {"id": 23, "nameAr": "جراحة القلب", "nameFr": "Chirurgie cardiaque"},
  {"id": 24, "nameAr": "جراحة الأعصاب", "nameFr": "Neurochirurgie"},
  {"id": 25, "nameAr": "جراحة المسالك البولية", "nameFr": "Urologie"},
  {"id": 26, "nameAr": "جراحة التجميل والترميم", "nameFr": "Chirurgie plastique et reconstructrice"},
  {"id": 27, "nameAr": "جراحة الصدر", "nameFr": "Chirurgie thoracique"},
  {"id": 28, "nameAr": "جراحة الأوعية الدموية", "nameFr": "Chirurgie vasculaire"},
  {"id": 29, "nameAr": "طب الأسنان", "nameFr": "Chirurgie dentaire"},
  {"id": 30, "nameAr": "تقويم الأسنان", "nameFr": "Orthodontie"},
  {"id": 31, "nameAr": "طب الفم والأسنان", "nameFr": "Médecine bucco-dentaire"},
  {"id": 32, "nameAr": "التخدير والإنعاش", "nameFr": "Anesthésie-réanimation"},
  {"id": 33, "nameAr": "الطب الاستعجالي", "nameFr": "Médecine d’urgence"},
  {"id": 34, "nameAr": "الأشعة والتصوير الطبي", "nameFr": "Radiologie et imagerie médicale"},
  {"id": 35, "nameAr": "الطب النووي", "nameFr": "Médecine nucléaire"},
  {"id": 36, "nameAr": "التشريح المرضي", "nameFr": "Anatomie pathologique"},
  {"id": 37, "nameAr": "البيولوجيا الطبية", "nameFr": "Biologie médicale"},
  {"id": 38, "nameAr": "الطب الشرعي", "nameFr": "Médecine légale"},
  {"id": 39, "nameAr": "الطب المهني", "nameFr": "Médecine du travail"},
  {"id": 40, "nameAr": "الطب الرياضي", "nameFr": "Médecine du sport"},
  {"id": 41, "nameAr": "طب الشيخوخة", "nameFr": "Gériatrie"},
  {"id": 42, "nameAr": "طب التأهيل وإعادة التأهيل", "nameFr": "Médecine physique et réadaptation"},
  {"id": 43, "nameAr": "العلاج الفيزيائي", "nameFr": "Kinésithérapie"},
  {"id": 44, "nameAr": "التغذية العلاجية", "nameFr": "Nutrition clinique"},
  {"id": 45, "nameAr": "الصحة العمومية", "nameFr": "Santé publique"},
  {"id": 46, "nameAr": "علم الحساسية والمناعة", "nameFr": "Allergologie et immunologie"},
  {"id": 47, "nameAr": "طب الإدمان", "nameFr": "Addictologie"},
  {"id": 48, "nameAr": "طب الألم", "nameFr": "Médecine de la douleur"},
  {"id": 49, "nameAr": "العناية المركزة", "nameFr": "Réanimation médicale"},
  {"id": 50, "nameAr": "جراحة الوجه والفكين", "nameFr": "Chirurgie maxillo-faciale"},
  {"id": 51, "nameAr": "طب الخصوبة والعقم", "nameFr": "Médecine de la reproduction"},
  {"id": 52, "nameAr": "طب النوم", "nameFr": "Médecine du sommeil"},
  {"id": 53, "nameAr": "طب الأجنة والتصوير الجنيني", "nameFr": "Médecine fœtale"},
  {"id": 54, "nameAr": "الأمراض الوراثية", "nameFr": "Génétique médicale"},
  {"id": 55, "nameAr": "أمراض الحساسية", "nameFr": "Allergologie"},
  {"id": 56, "nameAr": "طب الحروق", "nameFr": "Médecine des brûlés"},
  {"id": 57, "nameAr": "جراحة المناظير", "nameFr": "Chirurgie laparoscopique"},
  {"id": 58, "nameAr": "طب المجتمع", "nameFr": "Médecine communautaire"},
  {"id": 59, "nameAr": "الطب الوقائي", "nameFr": "Médecine préventive"},
  {"id": 60, "nameAr": "طب المناطق الحارة", "nameFr": "Médecine tropicale"},
  {"id": 61, "nameAr": "طب الطيران", "nameFr": "Médecine aéronautique"},
  {"id": 62, "nameAr": "طب البحار", "nameFr": "Médecine maritime"}
];
