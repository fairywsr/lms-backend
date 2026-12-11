import { Router } from "express";
import {
  createAssignment,
  createSubmission,
  deleteAssignment,
  getAllAssignments,
  getAssignmentById,
  getAssignmentsByCourse,
  getAssignmentSubmissions,
  getMyAssignments,
  getMySubmissionForAssignment,
  getMySubmissions,
  getSubmissionById,
  gradeSubmission,
  updateAssignment,
  updateAssignmentStatus,
  updateSubmission,
} from "./assignmentController.js";
import { authoriseRoles, isAuthenticatedUser } from "../../utils/auth.js";

const assignmentRouter = Router();

// Assignment APIs
assignmentRouter.post(
  "/",
  isAuthenticatedUser,
  authoriseRoles("teacher"),
  createAssignment,
);

assignmentRouter.get(
  "/",
  isAuthenticatedUser,
  authoriseRoles("admin", "faculty", "teacher"),
  getAllAssignments,
);

assignmentRouter.get(
  "/my-assignments",
  isAuthenticatedUser,
  authoriseRoles("teacher"),
  getMyAssignments,
);

assignmentRouter.get(
  "/course/:courseAssignmentId",
  isAuthenticatedUser,
  authoriseRoles("admin", "faculty", "teacher", "student"),
  getAssignmentsByCourse,
);

assignmentRouter.get(
  "/:id",
  isAuthenticatedUser,
  authoriseRoles("admin", "faculty", "teacher", "student"),
  getAssignmentById,
);

assignmentRouter.patch(
  "/:id",
  isAuthenticatedUser,
  authoriseRoles("teacher"),
  updateAssignment,
);

assignmentRouter.patch(
  "/:id/status",
  isAuthenticatedUser,
  authoriseRoles("teacher"),
  updateAssignmentStatus,
);

assignmentRouter.delete(
  "/:id",
  isAuthenticatedUser,
  authoriseRoles("teacher"),
  deleteAssignment,
);

// Assignment Submission APIs nested under /assignments/:assignmentId
assignmentRouter.post(
  "/:assignmentId/submissions",
  isAuthenticatedUser,
  authoriseRoles("student"),
  createSubmission,
);

assignmentRouter.get(
  "/:assignmentId/submissions",
  isAuthenticatedUser,
  authoriseRoles("teacher"),
  getAssignmentSubmissions,
);

assignmentRouter.get(
  "/:assignmentId/my-submission",
  isAuthenticatedUser,
  authoriseRoles("student"),
  getMySubmissionForAssignment,
);

// Standalone Assignment Submission APIs (/api/v1/assignment-submissions)
export const assignmentSubmissionRouter = Router();

assignmentSubmissionRouter.get(
  "/my-submissions",
  isAuthenticatedUser,
  authoriseRoles("student"),
  getMySubmissions,
);

assignmentSubmissionRouter.get(
  "/:id",
  isAuthenticatedUser,
  authoriseRoles("admin", "faculty", "teacher", "student"),
  getSubmissionById,
);

assignmentSubmissionRouter.patch(
  "/:id",
  isAuthenticatedUser,
  authoriseRoles("student"),
  updateSubmission,
);

assignmentSubmissionRouter.patch(
  "/:id/grade",
  isAuthenticatedUser,
  authoriseRoles("teacher"),
  gradeSubmission,
);

export default assignmentRouter;
