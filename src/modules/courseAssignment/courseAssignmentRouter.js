import { Router } from "express";
import {
  createCourseAssignment,
  deleteCourseAssignment,
  getAllCourseAssignments,
  getCourseAssignments,
  getSemesterAssignments,
  getSingleCourseAssignment,
  getTeacherAssignments,
  updateCourseAssignment,
  updateCourseAssignmentStatus,
} from "./courseAssignmentController.js";
import { authoriseRoles, isAuthenticatedUser } from "../../utils/auth.js";

const courseAssignmentRouter = Router();

courseAssignmentRouter.post(
  "/",
  isAuthenticatedUser,
  authoriseRoles("admin", "faculty"),
  createCourseAssignment,
);

courseAssignmentRouter.get(
  "/",
  isAuthenticatedUser,
  authoriseRoles("admin", "faculty"),
  getAllCourseAssignments,
);

courseAssignmentRouter.get(
  "/teacher/:teacherId",
  isAuthenticatedUser,
  getTeacherAssignments,
);

courseAssignmentRouter.get(
  "/course/:courseId",
  isAuthenticatedUser,
  getCourseAssignments,
);

courseAssignmentRouter.get(
  "/semester/:semesterId",
  isAuthenticatedUser,
  getSemesterAssignments,
);

courseAssignmentRouter.get(
  "/:id",
  isAuthenticatedUser,
  getSingleCourseAssignment,
);

courseAssignmentRouter.patch(
  "/:id",
  isAuthenticatedUser,
  authoriseRoles("admin", "faculty"),
  updateCourseAssignment,
);

courseAssignmentRouter.patch(
  "/:id/status",
  isAuthenticatedUser,
  authoriseRoles("admin", "faculty"),
  updateCourseAssignmentStatus,
);

courseAssignmentRouter.delete(
  "/:id",
  isAuthenticatedUser,
  authoriseRoles("admin"),
  deleteCourseAssignment,
);

export default courseAssignmentRouter;
