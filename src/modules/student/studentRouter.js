import { Router } from "express";
import {
  allStudents,
  deleteStudentRecord,
  studentDetail,
  studentProfile,
  updateProfile,
  updateStudentDepartment,
  updateStudentProgram,
  updateStudentStatus,
} from "./studentController.js";
import { authoriseRoles, isAuthenticatedUser } from "../../utils/auth.js";

const studentRouter = Router();
studentRouter.get("/student-profile/:id", isAuthenticatedUser, studentProfile);
studentRouter.get(
  "/all-students",
  isAuthenticatedUser,
  authoriseRoles("admin"),
  allStudents,
);
studentRouter.get("/student/:id", isAuthenticatedUser, studentDetail);
studentRouter.put("/update-profile/:id", isAuthenticatedUser, updateProfile);
studentRouter.patch(
  "/update-status/:id",
  isAuthenticatedUser,
  authoriseRoles("admin"),
  updateStudentStatus,
);
studentRouter.patch(
  "/update-department/:id",
  isAuthenticatedUser,
  authoriseRoles("admin"),
  updateStudentDepartment,
);
studentRouter.patch(
  "/update-program/:id",
  isAuthenticatedUser,
  authoriseRoles("admin"),
  updateStudentProgram,
);
studentRouter.delete(
  "/delete/:id",
  isAuthenticatedUser,
  authoriseRoles("admin"),
  deleteStudentRecord,
);

export default studentRouter;
