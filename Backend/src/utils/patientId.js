const crypto = require("crypto");
const Patient = require("../models/Patient");

/**
 * Generate a collision-free unique clinic Patient ID (PAT-YYYYMMDD-XXXXXX).
 */
async function generateUniquePatientId() {
  const now = new Date();
  const datePart = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(
    now.getDate()
  ).padStart(2, "0")}`;

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const suffix = crypto.randomBytes(3).toString("hex").toUpperCase();
    const candidate = `PAT-${datePart}-${suffix}`;
    const existing = await Patient.exists({ patientId: candidate });
    if (!existing) {
      return candidate;
    }
  }

  return `PAT-${datePart}-${Date.now().toString(36).toUpperCase()}`;
}

/**
 * Ensure an existing Patient document has a persisted unique patientId.
 */
async function ensurePatientId(patient) {
  if (!patient) return null;
  if (!patient.patientId) {
    patient.patientId = await generateUniquePatientId();
    await patient.save();
  }
  return patient.patientId;
}

module.exports = {
  generateUniquePatientId,
  ensurePatientId
};
