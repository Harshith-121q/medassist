const express = require("express");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const helmet = require("helmet");
const authRoutes = require("./routes/auth.routes");
const dashboardRoutes = require("./routes/dashboard.routes");
const patientRoutes = require("./routes/patient.routes");
const userRoutes = require("./routes/user.routes");
const staffApplicationRoutes = require("./routes/staffApplication.routes");
const auditRoutes = require("./routes/audit.routes");
const notificationRoutes = require("./routes/notification.routes");
const departmentRoutes = require("./routes/department.routes");
const doctorRoutes = require("./routes/doctor.routes");
const serviceRoutes = require("./routes/service.routes");
const scheduleRoutes = require("./routes/schedule.routes");
const appointmentRoutes = require("./routes/appointment.routes");
const reportsRoutes = require("./routes/reports.routes");
const settingsRoutes = require("./routes/settings.routes");
const medicalNoteRoutes = require("./routes/medicalNote.routes");
const prescriptionRoutes = require("./routes/prescription.routes");
const labRoutes = require("./routes/lab.routes");
const invoiceRoutes = require("./routes/invoice.routes");
const documentRoutes = require("./routes/document.routes");
const aiRoutes = require("./routes/ai.routes");
const { notFoundHandler, errorHandler } = require("./middleware/error.middleware");

const app = express();

// Security HTTP headers
app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: false
  })
);

// Trust reverse proxy (Render, Heroku, etc.)
app.set("trust proxy", 1);

if (process.env.NODE_ENV !== "production") {
  app.set("etag", false);
  app.use((req, res, next) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");
    next();
  });
}

// Allowed origins for CORS
const allowedOrigins = [
  "http://localhost:5173",
  "http://localhost:3000",
  "http://127.0.0.1:5173",
  "https://medassist-r44itnetv-harshithkumarlingampally35-1947s-projects.vercel.app"
];

[process.env.CLIENT_URL, process.env.FRONTEND_URL].filter(Boolean).forEach((list) => {
  list.split(",").forEach((url) => {
    const trimmed = url.trim().replace(/\/+$/, "");
    if (trimmed && !allowedOrigins.includes(trimmed)) {
      allowedOrigins.push(trimmed);
    }
  });
});

// Middlewares
app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (like mobile apps, curl, or server-to-server)
      if (!origin) return callback(null, true);
      try {
        const parsed = new URL(origin);
        // Allow listed origins or any Vercel deployment preview domain
        if (
          allowedOrigins.includes(origin) ||
          parsed.hostname.endsWith(".vercel.app")
        ) {
          return callback(null, true);
        }
      } catch (err) {
        // invalid URL
      }
      return callback(null, false);
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"]
  })
);
app.use(express.json());
app.use(cookieParser());

// Root ping
app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "MedAssist backend is active and operational",
    healthCheck: "/api/health"
  });
});

// Routes
app.use("/api/auth", authRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/patients", patientRoutes);
app.use("/api/users", userRoutes);
app.use("/api/staff-applications", staffApplicationRoutes);
app.use("/api/audit-logs", auditRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/departments", departmentRoutes);
app.use("/api/doctors", doctorRoutes);
app.use("/api/services", serviceRoutes);
app.use("/api/schedules", scheduleRoutes);
app.use("/api/appointments", appointmentRoutes);
app.use("/api/reports", reportsRoutes);
app.use("/api/settings", settingsRoutes);
app.use("/api/medical-notes", medicalNoteRoutes);
app.use("/api/prescriptions", prescriptionRoutes);
app.use("/api/lab", labRoutes);
app.use("/api/invoices", invoiceRoutes);
app.use("/api/documents", documentRoutes);
app.use("/api/ai", aiRoutes);

// Health check route
app.get("/api/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "MedAssist backend is running"
  });
});

// Unknown route & centralized error handlers
app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;