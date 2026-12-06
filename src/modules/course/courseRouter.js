import { Router } from "express";
import {
  createCourse,
  deleteCourse,
  getAllCourses,
  getProgramCourses,
  getSemesterCourses,
  getSingleCourse,
  toggleCourseStatus,
  updateCourse,
} from "./courseController.js";
import { authoriseRoles, isAuthenticatedUser } from "../../utils/auth.js";

const courseRouter = Router();

courseRouter.post(
  "/",
  isAuthenticatedUser,
  authoriseRoles("admin", "faculty"),
  createCourse,
);
courseRouter.get(
  "/",
  isAuthenticatedUser,
  authoriseRoles("admin", "faculty"),
  getAllCourses,
);
courseRouter.get("/program/:programId", isAuthenticatedUser, getProgramCourses);
courseRouter.get(
  "/semester/:semesterId",
  isAuthenticatedUser,
  getSemesterCourses,
);
courseRouter.get("/:id", isAuthenticatedUser, getSingleCourse);
courseRouter.patch(
  "/:id",
  isAuthenticatedUser,
  authoriseRoles("admin"),
  updateCourse,
);
courseRouter.patch(
  "/:id/status",
  isAuthenticatedUser,
  authoriseRoles("admin"),
  toggleCourseStatus,
);
courseRouter.delete(
  "/:id",
  isAuthenticatedUser,
  authoriseRoles("admin"),
  deleteCourse,
);

export default courseRouter;
