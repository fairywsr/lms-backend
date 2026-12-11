import { Router } from "express";
import {
  assignRoomToClass,
  assignStudentsToClass,
  createClass,
  createClassroom,
  deleteClassroom,
  getAllClasses,
  getAllClassrooms,
  getClassesByProgram,
  getClassesBySemester,
  getClassStudents,
  getSingleClass,
  getSingleClassroom,
  updateClass,
  updateClassroom,
  updateClassroomStatus,
  updateClassStatus,
} from "./classManagementController.js";
import { authoriseRoles, isAuthenticatedUser } from "../../utils/auth.js";

const classManagementRouter = Router();

classManagementRouter.post(
  "/",
  isAuthenticatedUser,
  authoriseRoles("admin", "faculty"),
  createClass,
);

classManagementRouter.get("/", isAuthenticatedUser, getAllClasses);

classManagementRouter.get(
  "/program/:programId",
  isAuthenticatedUser,
  getClassesByProgram,
);

classManagementRouter.get(
  "/semester/:semesterId",
  isAuthenticatedUser,
  getClassesBySemester,
);

classManagementRouter.get("/:id", isAuthenticatedUser, getSingleClass);

classManagementRouter.get(
  "/:id/students",
  isAuthenticatedUser,
  getClassStudents,
);

classManagementRouter.post(
  "/:id/students",
  isAuthenticatedUser,
  authoriseRoles("admin", "faculty"),
  assignStudentsToClass,
);

classManagementRouter.patch(
  "/:id",
  isAuthenticatedUser,
  authoriseRoles("admin", "faculty"),
  updateClass,
);

classManagementRouter.patch(
  "/:id/status",
  isAuthenticatedUser,
  authoriseRoles("admin", "faculty"),
  updateClassStatus,
);

classManagementRouter.patch(
  "/:id/assign-room",
  isAuthenticatedUser,
  authoriseRoles("admin", "faculty"),
  assignRoomToClass,
);

export const classroomRouter = Router();

classroomRouter.post(
  "/",
  isAuthenticatedUser,
  authoriseRoles("admin", "faculty"),
  createClassroom,
);

classroomRouter.get("/", isAuthenticatedUser, getAllClassrooms);

classroomRouter.get("/:id", isAuthenticatedUser, getSingleClassroom);

classroomRouter.patch(
  "/:id",
  isAuthenticatedUser,
  authoriseRoles("admin", "faculty"),
  updateClassroom,
);

classroomRouter.patch(
  "/:id/status",
  isAuthenticatedUser,
  authoriseRoles("admin", "faculty"),
  updateClassroomStatus,
);

classroomRouter.delete(
  "/:id",
  isAuthenticatedUser,
  authoriseRoles("admin", "faculty"),
  deleteClassroom,
);

export default classManagementRouter;
