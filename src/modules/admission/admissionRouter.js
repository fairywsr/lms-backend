import { Router } from "express";
import { newAdmission } from "./admissionController.js";

const admissionRouter = Router();
admissionRouter.post("/new-admission", newAdmission);
export default admissionRouter;
