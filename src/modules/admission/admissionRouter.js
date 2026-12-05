import { Router } from "express";
import {
  admissionDetails,
  admissionStatus,
  allAdmissions,
  approveAdmission,
  newAdmission,
  rejectAdmission,
  updateApplication,
} from "./admissionController.js";
import { authoriseRoles, isAuthenticatedUser } from "../../utils/auth.js";

const admissionRouter = Router();
admissionRouter.post("/admission-apply", newAdmission);
admissionRouter.get("/my-application/:id", admissionStatus);
admissionRouter.get("/all-applications", allAdmissions);
admissionRouter.get("/application-detail/:id", admissionDetails);
admissionRouter.patch("/update-application/:id", updateApplication);
admissionRouter.put(
  "/approve-status/:id",
  isAuthenticatedUser,
  authoriseRoles("admin"),
  approveAdmission,
);
admissionRouter.put("/reject-status/:id", rejectAdmission);
export default admissionRouter;
