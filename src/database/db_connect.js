import mongoose from "mongoose";
import dns from "node:dns";

dns.setServers(["8.8.8.8"]);
export const dbConnection = async () => {
  try {
    await mongoose.connect(process.env.DATABASE_URL);
    console.log("Database Connected successfully ✅");
  } catch (error) {
    console.log("error to connect with db ❌", error.message);
  }
};
