import { Router } from "express";
import {
  assignHod,
  createDepartment,
  getAllDepartments,
  getSingleDepartment,
  toggleDepartmentStatus,
  updateDepartment,
} from "./departmentController.js";
import { authoriseRoles, isAuthenticatedUser } from "../../utils/auth.js";

const departmentRouter = Router();

departmentRouter.post(
  "/create",
  isAuthenticatedUser,
  authoriseRoles("admin", "faculty"),
  createDepartment,
);
departmentRouter.get(
  "/",
  isAuthenticatedUser,
  authoriseRoles("admin", "faculty"),
  getAllDepartments,
);
departmentRouter.get("/:id", isAuthenticatedUser, getSingleDepartment);
departmentRouter.patch(
  "/:id",
  isAuthenticatedUser,
  authoriseRoles("admin"),
  updateDepartment,
);
departmentRouter.patch(
  "/:id/status",
  isAuthenticatedUser,
  authoriseRoles("admin"),
  toggleDepartmentStatus,
);
departmentRouter.patch(
  "/:id/assign-hod",
  isAuthenticatedUser,
  authoriseRoles("admin"),
  assignHod,
);

export default departmentRouter;
