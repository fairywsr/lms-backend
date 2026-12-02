import { Router } from "express";
import {
  allAdmissions,
  applicationStatus,
  newAdmission,
} from "./admissionController.js";

const admissionRouter = Router();
admissionRouter.post("/admission-apply", newAdmission);
admissionRouter.get("/my-application/:id", applicationStatus);
admissionRouter.get("/all-applications", allAdmissions);
export default admissionRouter;
