import { Router } from "express";
import {
  createTeacher,
  getAllTeachers,
  getMyTeacherProfile,
  getSingleTeacher,
  getTeachersByDepartment,
  getTeachersByFaculty,
  updateTeacher,
  updateTeacherStatus,
} from "./teacherController.js";
import { authoriseRoles, isAuthenticatedUser } from "../../utils/auth.js";
import { uploadImage } from "../../middlewares/upload.js";

const teacherRouter = Router();

teacherRouter.post(
  "/",
  isAuthenticatedUser,
  authoriseRoles("admin", "faculty"),
  uploadImage("profilePicture", { folder: "lms/teachers", required: false }),
  createTeacher,
);

teacherRouter.get(
  "/",
  isAuthenticatedUser,
  authoriseRoles("admin", "faculty"),
  getAllTeachers,
);

teacherRouter.get(
  "/me",
  isAuthenticatedUser,
  authoriseRoles("teacher"),
  getMyTeacherProfile,
);

teacherRouter.get(
  "/department/:departmentId",
  isAuthenticatedUser,
  authoriseRoles("admin"),
  getTeachersByDepartment,
);

teacherRouter.get(
  "/faculty/:facultyId",
  isAuthenticatedUser,
  authoriseRoles("admin"),
  getTeachersByFaculty,
);

teacherRouter.get("/:id", isAuthenticatedUser, getSingleTeacher);

teacherRouter.patch(
  "/:id",
  isAuthenticatedUser,
  authoriseRoles("admin", "faculty", "teacher"),
  uploadImage("profilePicture", { folder: "lms/teachers", required: false }),
  updateTeacher,
);

teacherRouter.patch(
  "/:id/status",
  isAuthenticatedUser,
  authoriseRoles("admin"),
  updateTeacherStatus,
);

export default teacherRouter;
