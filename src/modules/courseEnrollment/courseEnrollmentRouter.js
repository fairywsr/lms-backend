import { Router } from "express";
import {
  approveCourseEnrollment,
  completeCourseEnrollment,
  createCourseEnrollment,
  dropCourseEnrollment,
  getAllCourseEnrollments,
  getAssignmentEnrollments,
  getMyCourses,
  getSingleCourseEnrollment,
  getStudentEnrollments,
  rejectCourseEnrollment,
} from "./courseEnrollmentController.js";
import { authoriseRoles, isAuthenticatedUser } from "../../utils/auth.js";

const courseEnrollmentRouter = Router();

courseEnrollmentRouter.post(
  "/",
  isAuthenticatedUser,
  authoriseRoles("student", "admin", "faculty"),
  createCourseEnrollment,
);

courseEnrollmentRouter.get(
  "/",
  isAuthenticatedUser,
  authoriseRoles("admin", "faculty"),
  getAllCourseEnrollments,
);

courseEnrollmentRouter.get(
  "/my-courses",
  isAuthenticatedUser,
  authoriseRoles("student"),
  getMyCourses,
);

courseEnrollmentRouter.get(
  "/student/:studentId",
  isAuthenticatedUser,
  authoriseRoles("admin", "faculty", "teacher", "student"),
  getStudentEnrollments,
);

courseEnrollmentRouter.get(
  "/assignment/:assignmentId",
  isAuthenticatedUser,
  authoriseRoles("admin", "faculty", "teacher"),
  getAssignmentEnrollments,
);

courseEnrollmentRouter.get(
  "/:id",
  isAuthenticatedUser,
  getSingleCourseEnrollment,
);

courseEnrollmentRouter.patch(
  "/:id/approve",
  isAuthenticatedUser,
  authoriseRoles("admin", "faculty"),
  approveCourseEnrollment,
);

courseEnrollmentRouter.patch(
  "/:id/reject",
  isAuthenticatedUser,
  authoriseRoles("admin", "faculty"),
  rejectCourseEnrollment,
);

courseEnrollmentRouter.patch(
  "/:id/drop",
  isAuthenticatedUser,
  authoriseRoles("student", "admin", "faculty"),
  dropCourseEnrollment,
);

courseEnrollmentRouter.patch(
  "/:id/complete",
  isAuthenticatedUser,
  authoriseRoles("admin", "faculty", "teacher"),
  completeCourseEnrollment,
);

export default courseEnrollmentRouter;
