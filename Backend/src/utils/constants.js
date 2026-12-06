// Shared MedAssist clinic domain constants aligned with Mongoose schemas

const ROLES = {
  ADMIN: "ADMIN",
  DOCTOR: "DOCTOR",
  RECEPTIONIST: "RECEPTIONIST",
  LAB_TECHNICIAN: "LAB_TECHNICIAN",
  PATIENT: "PATIENT"
};

const STAFF_ROLES = [
  ROLES.ADMIN,
  ROLES.DOCTOR,
  ROLES.RECEPTIONIST,
  ROLES.LAB_TECHNICIAN
];

const ALL_ROLES = [
  ROLES.ADMIN,
  ROLES.DOCTOR,
  ROLES.RECEPTIONIST,
  ROLES.LAB_TECHNICIAN,
  ROLES.PATIENT
];

const ACCOUNT_STATUSES = ["ACTIVE", "PENDING_ACTIVATION", "INACTIVE"];

const GENDER_OPTIONS = ["MALE", "FEMALE", "OTHER", "PREFER_NOT_TO_SAY"];

const DAYS_OF_WEEK = [
  "MONDAY",
  "TUESDAY",
  "WEDNESDAY",
  "THURSDAY",
  "FRIDAY",
  "SATURDAY",
  "SUNDAY"
];

const APPOINTMENT_STATUSES = [
  "BOOKED",
  "CONFIRMED",
  "CHECKED_IN",
  "IN_QUEUE",
  "IN_PROGRESS",
  "COMPLETED",
  "CANCELLED",
  "NO_SHOW",
  "RESCHEDULED"
];

const LAB_ORDER_STATUSES = [
  "ORDERED",
  "SAMPLE_COLLECTED",
  "PROCESSING",
  "RESULT_ENTERED",
  "VERIFIED",
  "RELEASED",
  "CANCELLED"
];

const LAB_RESULT_STATUSES = ["DRAFT", "ENTERED", "VERIFIED", "RELEASED"];

const INVOICE_PAYMENT_STATUSES = ["PENDING", "PARTIAL", "PAID", "CANCELLED"];

const PAYMENT_METHODS = ["CASH", "CARD", "UPI", "ONLINE", "OTHER"];

const NOTIFICATION_TYPES = [
  "APPOINTMENT",
  "LAB_RESULT",
  "PRESCRIPTION",
  "BILLING",
  "FOLLOW_UP",
  "SYSTEM"
];

const AUDIT_ACTIONS = [
  "CREATE",
  "READ",
  "UPDATE",
  "DELETE",
  "LOGIN",
  "LOGOUT",
  "APPROVE",
  "REJECT",
  "VERIFY",
  "RELEASE"
];

const RECRUITMENT_EXPERIENCE_OPTIONS = [
  "Fresher",
  "Less than 1 year",
  "1–2 years",
  "3–5 years",
  "6–10 years",
  "More than 10 years"
];

const DOCTOR_QUALIFICATIONS = ["MBBS", "MD", "MS", "DNB", "DM", "MCh", "Other"];
const DOCTOR_SPECIALIZATIONS = [
  "General Physician",
  "Cardiologist",
  "Pediatrician",
  "Orthopedic Specialist",
  "Gynecologist",
  "Dermatologist",
  "Neurologist",
  "ENT Specialist",
  "Ophthalmologist",
  "Dentist",
  "Other"
];

const RECEPTIONIST_QUALIFICATIONS = [
  "10th Pass",
  "12th Pass",
  "Diploma",
  "Graduate",
  "Postgraduate",
  "Healthcare Administration Certificate",
  "Other"
];
const RECEPTIONIST_SKILLS = [
  "Patient Registration",
  "Appointment Scheduling",
  "Medical Record Management",
  "Billing and Payments",
  "Communication",
  "Computer Operations",
  "Insurance Coordination"
];

const LAB_TECH_QUALIFICATIONS = [
  "DMLT",
  "BSc Medical Laboratory Technology",
  "BSc MLT",
  "MSc MLT",
  "Diploma in Laboratory Technology",
  "Other"
];
const LAB_TECH_SPECIALIZATIONS = [
  "Hematology",
  "Biochemistry",
  "Microbiology",
  "Clinical Pathology",
  "Histopathology",
  "Immunology",
  "Blood Banking"
];
const LAB_TECH_SKILLS = [
  "Phlebotomy & Sample Collection",
  "Hematology Analyzers",
  "Biochemistry Assays",
  "Microbiology Culture",
  "Histopathology Processing",
  "Quality Control & Calibration",
  "Report Documentation"
];

const INITIAL_DEPARTMENTS = [
  { name: "General Medicine", description: "Primary adult healthcare, chronic disease management, and preventive evaluations.", specializations: ["General Physician"] },
  { name: "Cardiology", description: "Cardiovascular evaluations, ECG diagnostics, and heart health management.", specializations: ["Cardiologist"] },
  { name: "Pediatrics", description: "Infant, child, and adolescent wellness checks and acute pediatric care.", specializations: ["Pediatrician"] },
  { name: "Orthopedics", description: "Musculoskeletal care, fracture management, joint evaluation, and sports medicine.", specializations: ["Orthopedic Specialist"] },
  { name: "Gynecology & Obstetrics", description: "Women's reproductive health, prenatal consultations, and obstetric care.", specializations: ["Gynecologist"] },
  { name: "Dermatology", description: "Clinical skin, hair, and nail diagnostics and chronic dermatological treatments.", specializations: ["Dermatologist"] },
  { name: "ENT", description: "Ear, nose, throat, sinus, and hearing diagnostic evaluations.", specializations: ["ENT Specialist"] },
  { name: "Neurology", description: "Brain, spine, and peripheral nervous system clinical diagnostics.", specializations: ["Neurologist"] },
  { name: "Ophthalmology", description: "Comprehensive eye exams, vision diagnostics, and ocular disease care.", specializations: ["Ophthalmologist"] },
  { name: "Dentistry", description: "Preventive dental care, restorative procedures, and oral health consultations.", specializations: ["Dentist"] }
];

const SPECIALIZATION_TO_DEPARTMENT = {
  "General Physician": "General Medicine",
  Cardiologist: "Cardiology",
  Pediatrician: "Pediatrics",
  "Orthopedic Specialist": "Orthopedics",
  Gynecologist: "Gynecology & Obstetrics",
  Dermatologist: "Dermatology",
  Neurologist: "Neurology",
  "ENT Specialist": "ENT",
  Ophthalmologist: "Ophthalmology",
  Dentist: "Dentistry"
};

module.exports = {
  ROLES,
  STAFF_ROLES,
  ALL_ROLES,
  ACCOUNT_STATUSES,
  GENDER_OPTIONS,
  DAYS_OF_WEEK,
  APPOINTMENT_STATUSES,
  LAB_ORDER_STATUSES,
  LAB_RESULT_STATUSES,
  INVOICE_PAYMENT_STATUSES,
  PAYMENT_METHODS,
  NOTIFICATION_TYPES,
  AUDIT_ACTIONS,
  RECRUITMENT_EXPERIENCE_OPTIONS,
  DOCTOR_QUALIFICATIONS,
  DOCTOR_SPECIALIZATIONS,
  RECEPTIONIST_QUALIFICATIONS,
  RECEPTIONIST_SKILLS,
  LAB_TECH_QUALIFICATIONS,
  LAB_TECH_SPECIALIZATIONS,
  LAB_TECH_SKILLS,
  INITIAL_DEPARTMENTS,
  SPECIALIZATION_TO_DEPARTMENT
};
