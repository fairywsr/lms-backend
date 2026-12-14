import express from "express";
import cors from "cors";
import { config } from "dotenv";
import { dbConnection } from "./src/database/db_connect.js";
import admissionRouter from "./src/modules/admission/admissionRouter.js";
import authRouter from "./src/modules/auth/authRouter.js";
import { errorMiddleware } from "./src/utils/apiError.js";
import studentRouter from "./src/modules/student/studentRouter.js";
import facultyRouter from "./src/modules/faculty/facultyRouter.js";
import departmentRouter from "./src/modules/department/departmentRouter.js";
import programRouter from "./src/modules/program/programRouter.js";
import semesterRouter from "./src/modules/semester/semesterRouter.js";
import courseRouter from "./src/modules/course/courseRouter.js";
import teacherRouter from "./src/modules/teachers/teacherRouter.js";
import courseAssignmentRouter from "./src/modules/courseAssignment/courseAssignmentRouter.js";
import courseEnrollmentRouter from "./src/modules/courseEnrollment/courseEnrollmentRouter.js";
import attendanceRouter from "./src/modules/attendance/attendanceRouter.js";
import classManagementRouter, {
  classroomRouter,
} from "./src/modules/classManagement/classManagementRouter.js";
import assignmentRouter, {
  assignmentSubmissionRouter,
} from "./src/modules/assignments/assignmentRouter.js";
config(".env");

const app = express();
const port = process.env.PORT || 3000;
app.use(express.json());
dbConnection();

app.use(
  cors({
    origin: "https://your-frontend.com",
    methods: ["GET", "POST", "PUT", "DELETE"],
    allowedHeaders: ["Content-Type", "Authorization"],
    credentials: true,
  }),
);

// all Apis

app.use("/api/v1/admission", admissionRouter);
app.use("/api/v1/auth", authRouter);
app.use("/api/v1/student", studentRouter);
app.use("/api/v1/faculties", facultyRouter);
app.use("/api/v1/departments", departmentRouter);
app.use("/api/v1/programs", programRouter);
app.use("/api/v1/semesters", semesterRouter);
app.use("/api/v1/courses", courseRouter);
app.use("/api/v1/teachers", teacherRouter);
app.use("/api/v1/course-assignments", courseAssignmentRouter);
app.use("/api/v1/course-enrollments", courseEnrollmentRouter);
app.use("/api/v1/attendance", attendanceRouter);
app.use("/api/v1/classes", classManagementRouter);
app.use("/api/v1/classrooms", classroomRouter);
app.use("/api/v1/assignments", assignmentRouter);
app.use("/api/v1/assignment-submissions", assignmentSubmissionRouter);

app.use(errorMiddleware);
app.listen(port, () => {
  console.log(`server is running on ${port}`);
});
