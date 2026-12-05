import { Router } from "express";
import {
  createFaculty,
  deleteFaculty,
  getAllFaculties,
  getSingleFaculty,
  toggleFacultyStatus,
  updateFaculty,
} from "./facultyController.js";
import { authoriseRoles, isAuthenticatedUser } from "../../utils/auth.js";

const facultyRouter = Router();

facultyRouter.post(
  "/create",
  isAuthenticatedUser,
  authoriseRoles("admin"),
  createFaculty,
);
facultyRouter.get("/all", isAuthenticatedUser, getAllFaculties);
facultyRouter.get("/:id", isAuthenticatedUser, getSingleFaculty);
facultyRouter.patch(
  "/:id",
  isAuthenticatedUser,
  authoriseRoles("admin"),
  updateFaculty,
);
facultyRouter.delete(
  "/:id",
  isAuthenticatedUser,
  authoriseRoles("admin"),
  deleteFaculty,
);
facultyRouter.patch(
  "/:id/status",
  isAuthenticatedUser,
  authoriseRoles("admin"),
  toggleFacultyStatus,
);

export default facultyRouter;
