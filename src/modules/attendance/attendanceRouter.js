import { Router } from "express";
import {
  cancelAttendanceSession,
  createAttendanceSession,
  getAllAttendanceSessions,
  getCourseAttendanceRecords,
  getCourseAttendanceSessions,
  getCourseAttendanceSummary,
  getMyAttendance,
  getSessionAttendance,
  getSingleAttendanceSession,
  getStudentAttendance,
  getStudentAttendanceSummary,
  markSessionAttendance,
  updateAttendanceRecord,
  updateAttendanceSession,
} from "./attendanceController.js";
import { authoriseRoles, isAuthenticatedUser } from "../../utils/auth.js";

const attendanceRouter = Router();

// A. Attendance Session APIs
attendanceRouter.post(
  "/sessions",
  isAuthenticatedUser,
  authoriseRoles("admin", "faculty", "teacher"),
  createAttendanceSession,
);

attendanceRouter.get(
  "/sessions",
  isAuthenticatedUser,
  authoriseRoles("admin", "faculty", "teacher"),
  getAllAttendanceSessions,
);

attendanceRouter.get(
  "/sessions/course/:assignmentId",
  isAuthenticatedUser,
  authoriseRoles("admin", "faculty", "teacher", "student"),
  getCourseAttendanceSessions,
);

attendanceRouter.get(
  "/sessions/:id",
  isAuthenticatedUser,
  authoriseRoles("admin", "faculty", "teacher"),
  getSingleAttendanceSession,
);

attendanceRouter.patch(
  "/sessions/:id",
  isAuthenticatedUser,
  authoriseRoles("admin", "faculty", "teacher"),
  updateAttendanceSession,
);

attendanceRouter.patch(
  "/sessions/:id/cancel",
  isAuthenticatedUser,
  authoriseRoles("admin", "faculty", "teacher"),
  cancelAttendanceSession,
);

// B. Attendance Record APIs
attendanceRouter.post(
  "/sessions/:sessionId/records",
  isAuthenticatedUser,
  authoriseRoles("admin", "faculty", "teacher"),
  markSessionAttendance,
);

attendanceRouter.get(
  "/sessions/:sessionId/records",
  isAuthenticatedUser,
  authoriseRoles("admin", "faculty", "teacher"),
  getSessionAttendance,
);

attendanceRouter.get(
  "/my-attendance",
  isAuthenticatedUser,
  authoriseRoles("student"),
  getMyAttendance,
);

attendanceRouter.get(
  "/student/:studentId/summary",
  isAuthenticatedUser,
  authoriseRoles("admin", "faculty", "teacher", "student"),
  getStudentAttendanceSummary,
);

attendanceRouter.get(
  "/student/:studentId",
  isAuthenticatedUser,
  authoriseRoles("admin", "faculty", "teacher", "student"),
  getStudentAttendance,
);

attendanceRouter.get(
  "/course/:assignmentId/summary",
  isAuthenticatedUser,
  authoriseRoles("admin", "faculty", "teacher"),
  getCourseAttendanceSummary,
);

attendanceRouter.get(
  "/course/:assignmentId",
  isAuthenticatedUser,
  authoriseRoles("admin", "faculty", "teacher"),
  getCourseAttendanceRecords,
);

attendanceRouter.patch(
  "/:id",
  isAuthenticatedUser,
  authoriseRoles("admin", "faculty", "teacher"),
  updateAttendanceRecord,
);

export default attendanceRouter;
