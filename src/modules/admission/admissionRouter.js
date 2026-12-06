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
import { uploadImage } from "../../middlewares/upload.js";

const admissionRouter = Router();
admissionRouter.post(
  "/admission-apply",
  uploadImage("profilePicture", { folder: "lms/admissions", required: true }),
  newAdmission,
);
admissionRouter.get("/my-application/:id", admissionStatus);
admissionRouter.get(
  "/all-applications",
  isAuthenticatedUser,
  authoriseRoles("admin"),
  allAdmissions,
);
admissionRouter.get(
  "/application-detail/:id",
  isAuthenticatedUser,
  authoriseRoles("admin"),
  admissionDetails,
);
admissionRouter.patch(
  "/update-application/:id",
  isAuthenticatedUser,
  authoriseRoles("admin"),
  updateApplication,
);
admissionRouter.put(
  "/approve-status/:id",
  isAuthenticatedUser,
  authoriseRoles("admin"),
  approveAdmission,
);
admissionRouter.put(
  "/reject-status/:id",
  isAuthenticatedUser,
  authoriseRoles("admin"),
  rejectAdmission,
);
export default admissionRouter;
