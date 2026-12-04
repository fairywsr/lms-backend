import { Router } from "express";
import { studentProfile } from "./studentController.js";

const studentRouter = Router();
studentRouter.get("/student-profile/:id", studentProfile);

export default studentRouter;
