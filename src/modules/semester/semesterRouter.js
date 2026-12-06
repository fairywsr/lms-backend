import { Router } from "express";
import {
  createSemester,
  getAllSemesters,
  getProgramSemesters,
  getSingleSemester,
  toggleSemesterStatus,
  updateSemester,
} from "./semesterController.js";
import { authoriseRoles, isAuthenticatedUser } from "../../utils/auth.js";

const semesterRouter = Router();

semesterRouter.post(
  "/",
  isAuthenticatedUser,
  authoriseRoles("admin", "faculty"),
  createSemester,
);
semesterRouter.get(
  "/",
  isAuthenticatedUser,
  authoriseRoles("admin", "faculty"),
  getAllSemesters,
);
semesterRouter.get(
  "/program/:programId",
  isAuthenticatedUser,
  getProgramSemesters,
);
semesterRouter.get("/:id", isAuthenticatedUser, getSingleSemester);
semesterRouter.patch(
  "/:id",
  isAuthenticatedUser,
  authoriseRoles("admin"),
  updateSemester,
);
semesterRouter.patch(
  "/:id/status",
  isAuthenticatedUser,
  authoriseRoles("admin"),
  toggleSemesterStatus,
);

export default semesterRouter;
