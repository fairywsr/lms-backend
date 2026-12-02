import { Router } from "express";
import { applicationStatus, newAdmission } from "./admissionController.js";

const admissionRouter = Router();
admissionRouter.post("/admission-apply", newAdmission);
admissionRouter.get("/my-application/:id", applicationStatus);
export default admissionRouter;
