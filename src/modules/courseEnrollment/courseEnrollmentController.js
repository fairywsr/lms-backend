import mongoose from "mongoose";
import CourseEnrollment from "./courseEnrollmentModel.js";
import CourseAssignment from "../courseAssignment/courseAssignmentModel.js";
import Student from "../student/studentModel.js";
import Teacher from "../teachers/teacherModule.js";
import { AsyncHandler } from "../../utils/asyncHandler.js";
import ApiResponse from "../../utils/apiResponse.js";
import ErrorHandler from "../../utils/apiError.js";

const VALID_STATUSES = [
  "Pending",
  "Enrolled",
  "Rejected",
  "Dropped",
  "Completed",
];

const ENROLLMENT_POPULATE = [
  {
    path: "student",
    select: "studentId department program currentSemester status user",
    populate: [
      { path: "user", select: "userId email role" },
      { path: "program", select: "programName programCode degreeLevel" },
      { path: "currentSemester", select: "semesterName semesterNumber status" },
    ],
  },
  {
    path: "courseAssignment",
    select: "teacher course program semester academicYear section status",
    populate: [
      { path: "teacher", select: "teacherId name email designation status" },
      {
        path: "course",
        select: "courseName courseCode creditHours courseType program status",
      },
      { path: "program", select: "programName programCode degreeLevel status" },
      { path: "semester", select: "semesterName semesterNumber status" },
    ],
  },
  { path: "approvedBy", select: "userId email role" },
];

const validateObjectId = (id, label) => {
  if (!mongoose.isValidObjectId(id)) {
    throw new ErrorHandler(`Invalid ${label} ID`, 400);
  }
};

const getPositiveLimit = (...candidates) => {
  for (const value of candidates) {
    if (value !== undefined && value !== null && value !== "") {
      const parsed = Number(value);
      if (Number.isFinite(parsed) && parsed > 0) {
        return parsed;
      }
    }
  }
  return null;
};

const getPopulatedEnrollment = (id) =>
  CourseEnrollment.findById(id).populate(ENROLLMENT_POPULATE);

const resolveStudentForEnrollment = async (req) => {
  if (req.user.role === "student") {
    const student = await Student.findOne({ user: req.user._id });
    if (!student) {
      throw new ErrorHandler("Student profile not found", 404);
    }
    if (
      req.body?.student &&
      String(req.body.student) !== String(student._id)
    ) {
      throw new ErrorHandler(
        "You are not authorised to enroll another student",
        403,
      );
    }
    return student;
  }

  const studentId = req.body?.student;
  if (!studentId) {
    throw new ErrorHandler("student and courseAssignment are required", 400);
  }
  validateObjectId(studentId, "student");

  const student = await Student.findById(studentId);
  if (!student) {
    throw new ErrorHandler("Student not found", 404);
  }
  return student;
};

const validateEnrollmentEligibility = async (student, assignment) => {
  // 1. Student must be Active
  if (student.status !== "Active") {
    throw new ErrorHandler("Only active students can enroll in courses", 400);
  }

  // 2. Course Assignment must be Active
  if (assignment.status !== "Active") {
    throw new ErrorHandler("Course assignment is not active", 400);
  }

  // 3. Course must exist and be Active
  if (!assignment.course) {
    throw new ErrorHandler("Assigned course not found", 404);
  }
  if (assignment.course.status !== "Active") {
    throw new ErrorHandler("Course is not active", 400);
  }

  // 4. Assigned teacher must exist and be Active
  if (!assignment.teacher) {
    throw new ErrorHandler("Assigned teacher not found", 404);
  }
  if (assignment.teacher.status !== "Active") {
    throw new ErrorHandler("Assigned teacher is not active", 400);
  }

  // 5. Student's program must match the program associated with the assigned course
  const courseProgramId =
    assignment.course.program?._id || assignment.course.program;
  const assignmentProgramId = assignment.program?._id || assignment.program;
  if (
    String(student.program) !== String(courseProgramId) ||
    (assignmentProgramId &&
      String(student.program) !== String(assignmentProgramId))
  ) {
    throw new ErrorHandler(
      "Student's program does not match the course program",
      400,
    );
  }

  // 6. Student's current semester must match the semester associated with the Course Assignment
  if (!student.currentSemester) {
    throw new ErrorHandler(
      "Student does not have a current semester assigned",
      400,
    );
  }
  const assignmentSemesterId = assignment.semester?._id || assignment.semester;
  if (String(student.currentSemester) !== String(assignmentSemesterId)) {
    throw new ErrorHandler(
      "Student's current semester does not match the course assignment semester",
      400,
    );
  }

  // 7. Student must not be enrolled in the same Course Assignment more than once
  const existingEnrollment = await CourseEnrollment.findOne({
    student: student._id,
    courseAssignment: assignment._id,
  });
  if (existingEnrollment) {
    throw new ErrorHandler(
      "Student is already enrolled or has an existing enrollment for this course assignment",
      400,
    );
  }

  // 8. Course enrollment capacity must not be exceeded, if configured
  const capacityLimit = getPositiveLimit(
    assignment.capacity,
    assignment.maxCapacity,
    assignment.maxStudents,
    process.env.COURSE_ENROLLMENT_CAPACITY,
  );
  if (capacityLimit !== null) {
    const occupiedSeats = await CourseEnrollment.countDocuments({
      courseAssignment: assignment._id,
      status: { $in: ["Pending", "Enrolled"] },
    });
    if (occupiedSeats >= capacityLimit) {
      throw new ErrorHandler(
        "Course enrollment capacity has been reached",
        400,
      );
    }
  }

  // 9. Student's total enrolled credit hours must not exceed university limit, if defined
  const maxCreditHours = getPositiveLimit(
    assignment.program?.maxCreditHours,
    assignment.semester?.maxCreditHours,
    process.env.MAX_CREDIT_HOURS,
    process.env.MAX_SEMESTER_CREDIT_HOURS,
  );
  if (maxCreditHours !== null) {
    const currentEnrollments = await CourseEnrollment.find({
      student: student._id,
      status: { $in: ["Pending", "Enrolled"] },
    }).populate({
      path: "courseAssignment",
      select: "semester course",
      populate: { path: "course", select: "creditHours" },
    });

    const currentCredits = currentEnrollments.reduce((sum, item) => {
      const itemSemesterId = item.courseAssignment?.semester;
      if (String(itemSemesterId) !== String(assignmentSemesterId)) {
        return sum;
      }
      return sum + (item.courseAssignment?.course?.creditHours || 0);
    }, 0);

    const newCourseCredits = assignment.course.creditHours || 0;
    if (currentCredits + newCourseCredits > maxCreditHours) {
      throw new ErrorHandler(
        `Maximum allowed credit-hour limit (${maxCreditHours}) exceeded`,
        400,
      );
    }
  }
};

export const createCourseEnrollment = AsyncHandler(async (req, res, next) => {
  const { courseAssignment: courseAssignmentId } = req.body || {};

  if (!courseAssignmentId) {
    return next(new ErrorHandler("courseAssignment is required", 400));
  }
  validateObjectId(courseAssignmentId, "courseAssignment");

  const student = await resolveStudentForEnrollment(req);

  const assignment = await CourseAssignment.findById(
    courseAssignmentId,
  ).populate("course teacher program semester");
  if (!assignment) {
    return next(new ErrorHandler("Course assignment not found", 404));
  }

  await validateEnrollmentEligibility(student, assignment);

  const enrollment = await CourseEnrollment.create({
    student: student._id,
    courseAssignment: assignment._id,
  });

  const populatedEnrollment = await getPopulatedEnrollment(enrollment._id);

  return res
    .status(201)
    .json(
      new ApiResponse(
        201,
        { enrollment: populatedEnrollment },
        "Course enrollment request submitted successfully",
      ),
    );
});

export const getAllCourseEnrollments = AsyncHandler(async (req, res, next) => {
  const { status, student, courseAssignment } = req.query;
  const filter = {};

  if (status) {
    if (!VALID_STATUSES.includes(status)) {
      return next(new ErrorHandler("Invalid enrollment status", 400));
    }
    filter.status = status;
  }
  if (student) {
    validateObjectId(student, "student");
    filter.student = student;
  }
  if (courseAssignment) {
    validateObjectId(courseAssignment, "courseAssignment");
    filter.courseAssignment = courseAssignment;
  }

  const enrollments = await CourseEnrollment.find(filter)
    .populate(ENROLLMENT_POPULATE)
    .sort({ createdAt: -1 });

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { enrollments },
        "All course enrollments fetched successfully",
      ),
    );
});

export const getSingleCourseEnrollment = AsyncHandler(
  async (req, res, next) => {
    const { id } = req.params;
    validateObjectId(id, "enrollment");

    const enrollment = await getPopulatedEnrollment(id);
    if (!enrollment) {
      return next(new ErrorHandler("Course enrollment not found", 404));
    }

    if (req.user.role === "student") {
      const student = await Student.findOne({ user: req.user._id });
      if (!student || String(enrollment.student?._id) !== String(student._id)) {
        return next(
          new ErrorHandler(
            "You are not authorised to view this enrollment",
            403,
          ),
        );
      }
    }

    return res
      .status(200)
      .json(
        new ApiResponse(
          200,
          { enrollment },
          "Course enrollment fetched successfully",
        ),
      );
  },
);

export const getMyCourses = AsyncHandler(async (req, res, next) => {
  const student = await Student.findOne({ user: req.user._id });
  if (!student) {
    return next(new ErrorHandler("Student profile not found", 404));
  }

  const { status } = req.query;
  const filter = { student: student._id };
  if (status) {
    if (!VALID_STATUSES.includes(status)) {
      return next(new ErrorHandler("Invalid enrollment status", 400));
    }
    filter.status = status;
  }

  const enrollments = await CourseEnrollment.find(filter)
    .populate(ENROLLMENT_POPULATE)
    .sort({ createdAt: -1 });

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { enrollments },
        "My enrolled courses fetched successfully",
      ),
    );
});

export const getStudentEnrollments = AsyncHandler(async (req, res, next) => {
  const { studentId } = req.params;
  validateObjectId(studentId, "student");

  const student = await Student.findById(studentId);
  if (!student) {
    return next(new ErrorHandler("Student not found", 404));
  }

  if (
    req.user.role === "student" &&
    String(student.user) !== String(req.user._id)
  ) {
    return next(
      new ErrorHandler(
        "You are not authorised to view another student's courses",
        403,
      ),
    );
  }

  const { status } = req.query;
  const filter = { student: studentId };
  if (status) {
    if (!VALID_STATUSES.includes(status)) {
      return next(new ErrorHandler("Invalid enrollment status", 400));
    }
    filter.status = status;
  }

  const enrollments = await CourseEnrollment.find(filter)
    .populate(ENROLLMENT_POPULATE)
    .sort({ createdAt: -1 });

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { enrollments },
        "Student enrollments fetched successfully",
      ),
    );
});

export const getAssignmentEnrollments = AsyncHandler(async (req, res, next) => {
  const { assignmentId } = req.params;
  validateObjectId(assignmentId, "course assignment");

  const assignment = await CourseAssignment.findById(assignmentId);
  if (!assignment) {
    return next(new ErrorHandler("Course assignment not found", 404));
  }

  const { status } = req.query;
  const filter = { courseAssignment: assignmentId };
  if (status) {
    if (!VALID_STATUSES.includes(status)) {
      return next(new ErrorHandler("Invalid enrollment status", 400));
    }
    filter.status = status;
  }

  const enrollments = await CourseEnrollment.find(filter)
    .populate(ENROLLMENT_POPULATE)
    .sort({ createdAt: -1 });

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { enrollments },
        "Course assignment enrollments fetched successfully",
      ),
    );
});

export const approveCourseEnrollment = AsyncHandler(async (req, res, next) => {
  const { id } = req.params;
  validateObjectId(id, "enrollment");

  const enrollment = await CourseEnrollment.findById(id).populate(
    "courseAssignment",
  );
  if (!enrollment) {
    return next(new ErrorHandler("Course enrollment not found", 404));
  }

  if (enrollment.status !== "Pending") {
    return next(
      new ErrorHandler(
        `Cannot approve enrollment with status '${enrollment.status}'`,
        400,
      ),
    );
  }

  const assignment = enrollment.courseAssignment;
  const capacityLimit = getPositiveLimit(
    assignment?.capacity,
    assignment?.maxCapacity,
    assignment?.maxStudents,
    process.env.COURSE_ENROLLMENT_CAPACITY,
  );
  if (capacityLimit !== null) {
    const enrolledCount = await CourseEnrollment.countDocuments({
      courseAssignment: assignment._id,
      status: "Enrolled",
    });
    if (enrolledCount >= capacityLimit) {
      return next(
        new ErrorHandler("Course enrollment capacity has been reached", 400),
      );
    }
  }

  enrollment.status = "Enrolled";
  enrollment.approvedBy = req.user._id;
  enrollment.approvedAt = new Date();
  await enrollment.save();

  const populatedEnrollment = await getPopulatedEnrollment(enrollment._id);

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { enrollment: populatedEnrollment },
        "Course enrollment approved successfully",
      ),
    );
});

export const rejectCourseEnrollment = AsyncHandler(async (req, res, next) => {
  const { id } = req.params;
  validateObjectId(id, "enrollment");

  const enrollment = await CourseEnrollment.findById(id);
  if (!enrollment) {
    return next(new ErrorHandler("Course enrollment not found", 404));
  }

  if (enrollment.status !== "Pending") {
    return next(
      new ErrorHandler(
        `Cannot reject enrollment with status '${enrollment.status}'`,
        400,
      ),
    );
  }

  enrollment.status = "Rejected";
  enrollment.approvedBy = req.user._id;
  await enrollment.save();

  const populatedEnrollment = await getPopulatedEnrollment(enrollment._id);

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { enrollment: populatedEnrollment },
        "Course enrollment rejected successfully",
      ),
    );
});

export const dropCourseEnrollment = AsyncHandler(async (req, res, next) => {
  const { id } = req.params;
  validateObjectId(id, "enrollment");

  const enrollment = await CourseEnrollment.findById(id);
  if (!enrollment) {
    return next(new ErrorHandler("Course enrollment not found", 404));
  }

  if (req.user.role === "student") {
    const student = await Student.findOne({ user: req.user._id });
    if (!student || String(enrollment.student) !== String(student._id)) {
      return next(
        new ErrorHandler("You are not authorised to drop this enrollment", 403),
      );
    }
  }

  if (!["Pending", "Enrolled"].includes(enrollment.status)) {
    return next(
      new ErrorHandler(
        `Cannot drop enrollment with status '${enrollment.status}'`,
        400,
      ),
    );
  }

  enrollment.status = "Dropped";
  await enrollment.save();

  const populatedEnrollment = await getPopulatedEnrollment(enrollment._id);

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { enrollment: populatedEnrollment },
        "Course dropped successfully",
      ),
    );
});

export const completeCourseEnrollment = AsyncHandler(async (req, res, next) => {
  const { id } = req.params;
  validateObjectId(id, "enrollment");

  const enrollment = await CourseEnrollment.findById(id).populate(
    "courseAssignment",
  );
  if (!enrollment) {
    return next(new ErrorHandler("Course enrollment not found", 404));
  }

  if (req.user.role === "teacher") {
    const teacher = await Teacher.findOne({ user: req.user._id });
    if (
      !teacher ||
      String(enrollment.courseAssignment?.teacher) !== String(teacher._id)
    ) {
      return next(
        new ErrorHandler(
          "You are not authorised to mark completion for this enrollment",
          403,
        ),
      );
    }
  }

  if (enrollment.status !== "Enrolled") {
    return next(
      new ErrorHandler(
        `Cannot complete enrollment with status '${enrollment.status}'`,
        400,
      ),
    );
  }

  enrollment.status = "Completed";
  await enrollment.save();

  const populatedEnrollment = await getPopulatedEnrollment(enrollment._id);

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { enrollment: populatedEnrollment },
        "Course enrollment marked as completed successfully",
      ),
    );
});
