import { Router } from "express";
import {
  admissionDetails,
  allAdmissions,
  applicationStatus,
  newAdmission,
  updateApplication,
} from "./admissionController.js";

const admissionRouter = Router();
admissionRouter.post("/admission-apply", newAdmission);
admissionRouter.get("/my-application/:id", applicationStatus);
admissionRouter.get("/all-applications", allAdmissions);
admissionRouter.get("/application-detail/:id", admissionDetails);
admissionRouter.patch("/update-application/:id", updateApplication);
export default admissionRouter;
