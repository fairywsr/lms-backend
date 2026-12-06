import { Router } from "express";
import {
  createProgram,
  getAllPrograms,
  getDepartmentPrograms,
  getSingleProgram,
  toggleProgramStatus,
  updateProgram,
} from "./programController.js";
import { authoriseRoles, isAuthenticatedUser } from "../../utils/auth.js";

const programRouter = Router();

programRouter.post(
  "/",
  isAuthenticatedUser,
  authoriseRoles("admin", "faculty"),
  createProgram,
);
programRouter.get(
  "/",
  isAuthenticatedUser,
  authoriseRoles("admin", "faculty"),
  getAllPrograms,
);
programRouter.get(
  "/department/:departmentId",
  isAuthenticatedUser,
  getDepartmentPrograms,
);
programRouter.get("/:id", isAuthenticatedUser, getSingleProgram);
programRouter.patch(
  "/update/:id",
  isAuthenticatedUser,
  authoriseRoles("admin"),
  updateProgram,
);
programRouter.patch(
  "/:id/status",
  isAuthenticatedUser,
  authoriseRoles("admin"),
  toggleProgramStatus,
);

export default programRouter;
