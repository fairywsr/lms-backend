import express from "express";
import { config } from "dotenv";
import { dbConnection } from "./src/database/db_connect.js";
config(".env");
const app = express();
const port = process.env.PORT || 3000;
console.log(process.env.PORT);
dbConnection();
app.listen(port, () => {
  console.log(`server is running on ${port}`);
});
