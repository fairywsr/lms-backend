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

const studentRouter = Router();
studentRouter.get("/student-profile/:id", studentProfile);
studentRouter.get("/all-students", allStudents);
studentRouter.get("/student/:id", studentDetail);
studentRouter.put("/update-profile/:id", updateProfile);
studentRouter.patch("/update-status/:id", updateStudentStatus);
studentRouter.patch("/update-department/:id", updateStudentDepartment);
studentRouter.patch("/update-program/:id", updateStudentProgram);
studentRouter.delete("/delete/:id", deleteStudentRecord);

export default studentRouter;
