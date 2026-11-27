import express from "express";
import { config } from "dotenv";
config(".env");
const app = express();
const port = process.env.PORT || 3000;
console.log(process.env.PORT);
app.listen(port, () => {
  console.log(`server is running on ${port}`);
});
