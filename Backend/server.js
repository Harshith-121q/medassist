const app = require("./src/app");
const connectDB = require("./src/config/db");
const env = require("./src/config/env");
const { ensureInitialDepartments } = require("./src/controllers/department.controller");

const PORT = env.port || 5000;

const startServer = async () => {
  // Connect to Database
  await connectDB();

  // Ensure initial clinical departments & specialization mappings exist
  try {
    await ensureInitialDepartments();
  } catch (err) {
    console.warn("[Startup] Initial department seed skipped:", err.message);
  }

  app.listen(PORT, () => {
    console.log(`MedAssist server running on port ${PORT} [${env.nodeEnv}]`);
  });
};

startServer();