const mongoose = require("mongoose");
const env = require("./env");

const connectDB = async () => {
  try {
    const conn = await mongoose.connect(env.mongoUri);
    const host = conn.connection.host;
    const port = conn.connection.port;
    const dbName = conn.connection.name;

    console.log(`[MongoDB] Connected: ${host}:${port} | Database: ${dbName}`);

    if (!dbName || dbName !== "medassist") {
      console.warn(
        `[MongoDB] Warning: Connected database is '${dbName}', expected 'medassist'. Check MONGO_URI in .env.`
      );
    }
  } catch (error) {
    console.error(`[MongoDB] Connection error: ${error.message}`);
    process.exit(1);
  }
};

module.exports = connectDB;
