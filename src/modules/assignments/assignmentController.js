import mongoose from "mongoose";
import Assignment from "./assignmentModel.js";
import AssignmentSolution from "./assignmentSolutionModel.js";
import CourseAssignment from "../courseAssignment/courseAssignmentModel.js";
import CourseEnrollment from "../courseEnrollment/courseEnrollmentModel.js";
import Department from "../department/departmentModel.js";
import Student from "../student/studentModel.js";
import Teacher from "../teachers/teacherModule.js";
import { AsyncHandler } from "../../utils/asyncHandler.js";
import ApiResponse from "../../utils/apiResponse.js";
import ErrorHandler from "../../utils/apiError.js";

const VALID_ASSIGNMENT_STATUSES = ["Draft", "Published", "Closed"];
const VALID_SUBMISSION_STATUSES = ["Submitted", "Late", "Graded"];

const ASSIGNMENT_POPULATE = [
  {
    path: "courseAssignment",
    select: "teacher course program semester academicYear section status",
    populate: [
      { path: "teacher", select: "teacherId name email designation status" },
      { path: "course", select: "courseName courseCode creditHours status" },
      { path: "program", select: "programName programCode degreeLevel" },
      { path: "semester", select: "semesterName semesterNumber status" },
    ],
  },
  { path: "teacher", select: "teacherId name email designation status" },
  { path: "createdBy", select: "userId email role" },
];

const SUBMISSION_POPULATE = [
  {
    path: "assignment",
    select: "title totalMarks dueDate status courseAssignment teacher",
    populate: [
      {
        path: "courseAssignment",
        select: "course program semester academicYear section status",
        populate: [
          { path: "course", select: "courseName courseCode creditHours" },
          { path: "semester", select: "semesterName semesterNumber" },
        ],
      },
      { path: "teacher", select: "teacherId name email" },
    ],
  },
  {
    path: "student",
    select: "studentId department program currentSemester status user",
    populate: [{ path: "user", select: "userId email role" }],
  },
  { path: "gradedBy", select: "userId email role" },
];

// --- Helpers ---

const validateObjectId = (id, label) => {
  if (!mongoose.isValidObjectId(id)) {
    throw new ErrorHandler(`Invalid ${label} ID`, 400);
  }
};

const parseFutureDate = (value, label = "dueDate") => {
  const date = new Date(value);
  if (!value || Number.isNaN(date.getTime())) {
    throw new ErrorHandler(`Valid ${label} is required`, 400);
  }
  if (date <= new Date()) {
    throw new ErrorHandler(`${label} must be a future date`, 400);
  }
  return date;
};

const parsePositiveNumber = (value, label = "totalMarks") => {
  const parsed = Number(value);
  if (
    value === undefined ||
    value === null ||
    value === "" ||
    !Number.isFinite(parsed) ||
    parsed <= 0
  ) {
    throw new ErrorHandler(`${label} must be a positive number`, 400);
  }
  return parsed;
};

const normalizeAttachments = (attachments, fileUrl) => {
  if (Array.isArray(attachments)) {
    return attachments
      .filter((item) => item && (item.url || item.fileName))
      .map((item) => ({
        public_id: item.public_id || undefined,
        url: item.url ? String(item.url).trim() : "",
        fileName: item.fileName ? String(item.fileName).trim() : undefined,
      }));
  }
  if (fileUrl && String(fileUrl).trim()) {
    return [{ url: String(fileUrl).trim() }];
  }
  return [];
};

const getActiveTeacherProfile = async (userId) => {
  const teacher = await Teacher.findOne({ user: userId });
  if (!teacher) {
    throw new ErrorHandler("Teacher profile not found", 404);
  }
  if (teacher.status !== "Active") {
    throw new ErrorHandler("Teacher account is not active", 403);
  }
  return teacher;
};

const getActiveStudentProfile = async (userId) => {
  const student = await Student.findOne({ user: userId });
  if (!student) {
    throw new ErrorHandler("Student profile not found", 404);
  }
  if (student.status !== "Active") {
    throw new ErrorHandler("Student account is not active", 403);
  }
  return student;
};

const isHodUser = async (userId) => {
  const hodDepartment = await Department.exists({
    hod: userId,
    status: "Active",
  });
  return Boolean(hodDepartment);
};

const ensureAdminOrHod = async (user) => {
  if (user.role === "admin" || user.role === "faculty") {
    return true;
  }
  if (user.role === "teacher" && (await isHodUser(user._id))) {
    return true;
  }
  throw new ErrorHandler("You are not authorised to access this resource", 403);
};

const ensureStudentEnrolled = async (studentId, courseAssignmentId) => {
  const enrollment = await CourseEnrollment.findOne({
    student: studentId,
    courseAssignment: courseAssignmentId,
    status: "Enrolled",
  });
  if (!enrollment) {
    throw new ErrorHandler("You are not enrolled in this course", 403);
  }
  return enrollment;
};

const ensureAssignedTeacherForCourse = async (userId, courseAssignmentDoc) => {
  const teacher = await getActiveTeacherProfile(userId);
  if (String(courseAssignmentDoc.teacher) !== String(teacher._id)) {
    throw new ErrorHandler(
      "You are not assigned to this course assignment",
      403,
    );
  }
  return teacher;
};

const getPopulatedAssignment = (id) =>
  Assignment.findById(id).populate(ASSIGNMENT_POPULATE);

const getPopulatedSubmission = (id) =>
  AssignmentSolution.findById(id).populate(SUBMISSION_POPULATE);

// --- Assignment Controllers ---

export const createAssignment = AsyncHandler(async (req, res, next) => {
  const {
    title,
    description,
    instructions,
    courseAssignment,
    dueDate,
    totalMarks,
    attachments,
    fileUrl,
    status,
  } = req.body;

  if (!title || !String(title).trim()) {
    return next(new ErrorHandler("Assignment title is required", 400));
  }
  if (!courseAssignment) {
    return next(new ErrorHandler("courseAssignment is required", 400));
  }
  validateObjectId(courseAssignment, "courseAssignment");

  const courseAssignmentDoc = await CourseAssignment.findById(courseAssignment);
  if (!courseAssignmentDoc) {
    return next(new ErrorHandler("Course assignment not found", 404));
  }
  if (courseAssignmentDoc.status !== "Active") {
    return next(
      new ErrorHandler(
        "Assignments can only be created for Active course assignments",
        400,
      ),
    );
  }

  const teacher = await ensureAssignedTeacherForCourse(
    req.user._id,
    courseAssignmentDoc,
  );

  const parsedDueDate = parseFutureDate(dueDate, "dueDate");
  const parsedTotalMarks = parsePositiveNumber(totalMarks, "totalMarks");

  const assignmentStatus = status || "Draft";
  if (!VALID_ASSIGNMENT_STATUSES.includes(assignmentStatus)) {
    return next(
      new ErrorHandler(
        `Status must be one of: ${VALID_ASSIGNMENT_STATUSES.join(", ")}`,
        400,
      ),
    );
  }

  const created = await Assignment.create({
    title: String(title).trim(),
    description: description ? String(description).trim() : "",
    instructions: instructions ? String(instructions).trim() : "",
    courseAssignment: courseAssignmentDoc._id,
    teacher: teacher._id,
    createdBy: req.user._id,
    dueDate: parsedDueDate,
    totalMarks: parsedTotalMarks,
    attachments: normalizeAttachments(attachments, fileUrl),
    status: assignmentStatus,
  });

  const assignment = await getPopulatedAssignment(created._id);
  return res
    .status(201)
    .json(
      new ApiResponse(201, { assignment }, "Assignment created successfully"),
    );
});

export const getAllAssignments = AsyncHandler(async (req, res, next) => {
  await ensureAdminOrHod(req.user);

  const { courseAssignment, teacher, status, search } = req.query;
  const filter = {};

  if (courseAssignment) {
    validateObjectId(courseAssignment, "courseAssignment");
    filter.courseAssignment = courseAssignment;
  }
  if (teacher) {
    validateObjectId(teacher, "teacher");
    filter.teacher = teacher;
  }
  if (status) {
    if (!VALID_ASSIGNMENT_STATUSES.includes(status)) {
      return next(
        new ErrorHandler(
          `Status must be one of: ${VALID_ASSIGNMENT_STATUSES.join(", ")}`,
          400,
        ),
      );
    }
    filter.status = status;
  }
  if (search && String(search).trim()) {
    filter.title = { $regex: String(search).trim(), $options: "i" };
  }

  const assignments = await Assignment.find(filter)
    .populate(ASSIGNMENT_POPULATE)
    .sort({ createdAt: -1 });

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { count: assignments.length, assignments },
        "Assignments retrieved successfully",
      ),
    );
});

export const getMyAssignments = AsyncHandler(async (req, res, next) => {
  const teacher = await getActiveTeacherProfile(req.user._id);
  const { courseAssignment, status } = req.query;
  const filter = { teacher: teacher._id };

  if (courseAssignment) {
    validateObjectId(courseAssignment, "courseAssignment");
    filter.courseAssignment = courseAssignment;
  }
  if (status) {
    if (!VALID_ASSIGNMENT_STATUSES.includes(status)) {
      return next(
        new ErrorHandler(
          `Status must be one of: ${VALID_ASSIGNMENT_STATUSES.join(", ")}`,
          400,
        ),
      );
    }
    filter.status = status;
  }

  const assignments = await Assignment.find(filter)
    .populate(ASSIGNMENT_POPULATE)
    .sort({ createdAt: -1 });

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { count: assignments.length, assignments },
        "Teacher assignments retrieved successfully",
      ),
    );
});

export const getAssignmentsByCourse = AsyncHandler(async (req, res, next) => {
  const { courseAssignmentId } = req.params;
  validateObjectId(courseAssignmentId, "courseAssignment");

  const courseAssignmentDoc =
    await CourseAssignment.findById(courseAssignmentId);
  if (!courseAssignmentDoc) {
    return next(new ErrorHandler("Course assignment not found", 404));
  }

  const filter = { courseAssignment: courseAssignmentId };

  if (req.user.role === "student") {
    const student = await getActiveStudentProfile(req.user._id);
    await ensureStudentEnrolled(student._id, courseAssignmentId);
    // Students can only view Published assignments
    filter.status = "Published";
  } else if (req.user.role === "teacher") {
    const teacher = await getActiveTeacherProfile(req.user._id);
    const isAssigned =
      String(courseAssignmentDoc.teacher) === String(teacher._id);
    if (!isAssigned && !(await isHodUser(req.user._id))) {
      return next(
        new ErrorHandler(
          "You are not assigned to this course assignment",
          403,
        ),
      );
    }
    if (req.query.status) {
      if (!VALID_ASSIGNMENT_STATUSES.includes(req.query.status)) {
        return next(
          new ErrorHandler(
            `Status must be one of: ${VALID_ASSIGNMENT_STATUSES.join(", ")}`,
            400,
          ),
        );
      }
      filter.status = req.query.status;
    }
  } else if (req.user.role === "admin" || req.user.role === "faculty") {
    if (req.query.status) {
      if (!VALID_ASSIGNMENT_STATUSES.includes(req.query.status)) {
        return next(
          new ErrorHandler(
            `Status must be one of: ${VALID_ASSIGNMENT_STATUSES.join(", ")}`,
            400,
          ),
        );
      }
      filter.status = req.query.status;
    }
  } else {
    return next(
      new ErrorHandler("You are not authorised to view these assignments", 403),
    );
  }

  const assignments = await Assignment.find(filter)
    .populate(ASSIGNMENT_POPULATE)
    .sort({ dueDate: 1, createdAt: -1 });

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { count: assignments.length, assignments },
        "Course assignments retrieved successfully",
      ),
    );
});

export const getAssignmentById = AsyncHandler(async (req, res, next) => {
  const { id } = req.params;
  validateObjectId(id, "assignment");

  const assignment = await getPopulatedAssignment(id);
  if (!assignment) {
    return next(new ErrorHandler("Assignment not found", 404));
  }

  if (req.user.role === "student") {
    if (assignment.status !== "Published") {
      return next(
        new ErrorHandler(
          "Students can only view Published assignments",
          403,
        ),
      );
    }
    const student = await getActiveStudentProfile(req.user._id);
    await ensureStudentEnrolled(
      student._id,
      assignment.courseAssignment._id || assignment.courseAssignment,
    );
  } else if (req.user.role === "teacher") {
    const teacher = await getActiveTeacherProfile(req.user._id);
    const isCreator =
      String(assignment.teacher._id || assignment.teacher) ===
      String(teacher._id);
    if (!isCreator && !(await isHodUser(req.user._id))) {
      return next(
        new ErrorHandler("You are not authorised to view this assignment", 403),
      );
    }
  } else if (req.user.role !== "admin" && req.user.role !== "faculty") {
    return next(
      new ErrorHandler("You are not authorised to view this assignment", 403),
    );
  }

  return res
    .status(200)
    .json(
      new ApiResponse(200, { assignment }, "Assignment retrieved successfully"),
    );
});

export const updateAssignment = AsyncHandler(async (req, res, next) => {
  const { id } = req.params;
  validateObjectId(id, "assignment");

  const assignment = await Assignment.findById(id);
  if (!assignment) {
    return next(new ErrorHandler("Assignment not found", 404));
  }

  const teacher = await getActiveTeacherProfile(req.user._id);
  if (String(assignment.teacher) !== String(teacher._id)) {
    return next(
      new ErrorHandler(
        "Only the creator teacher can update this assignment",
        403,
      ),
    );
  }

  const {
    title,
    description,
    instructions,
    dueDate,
    totalMarks,
    attachments,
    fileUrl,
    status,
  } = req.body;

  if (title !== undefined) {
    if (!String(title).trim()) {
      return next(new ErrorHandler("Assignment title cannot be empty", 400));
    }
    assignment.title = String(title).trim();
  }
  if (description !== undefined) {
    assignment.description = String(description).trim();
  }
  if (instructions !== undefined) {
    assignment.instructions = String(instructions).trim();
  }
  if (dueDate !== undefined) {
    assignment.dueDate = parseFutureDate(dueDate, "dueDate");
  }
  if (totalMarks !== undefined) {
    const parsedMarks = parsePositiveNumber(totalMarks, "totalMarks");
    const higherGraded = await AssignmentSolution.exists({
      assignment: assignment._id,
      marksObtained: { $gt: parsedMarks },
    });
    if (higherGraded) {
      return next(
        new ErrorHandler(
          "Cannot reduce totalMarks below already graded marks",
          400,
        ),
      );
    }
    assignment.totalMarks = parsedMarks;
  }
  if (attachments !== undefined || fileUrl !== undefined) {
    assignment.attachments = normalizeAttachments(attachments, fileUrl);
  }
  if (status !== undefined) {
    if (!VALID_ASSIGNMENT_STATUSES.includes(status)) {
      return next(
        new ErrorHandler(
          `Status must be one of: ${VALID_ASSIGNMENT_STATUSES.join(", ")}`,
          400,
        ),
      );
    }
    assignment.status = status;
  }

  await assignment.save();
  const updatedAssignment = await getPopulatedAssignment(assignment._id);

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { assignment: updatedAssignment },
        "Assignment updated successfully",
      ),
    );
});

export const updateAssignmentStatus = AsyncHandler(async (req, res, next) => {
  const { id } = req.params;
  validateObjectId(id, "assignment");

  const { status } = req.body;
  if (!status || !VALID_ASSIGNMENT_STATUSES.includes(status)) {
    return next(
      new ErrorHandler(
        `Status must be one of: ${VALID_ASSIGNMENT_STATUSES.join(", ")}`,
        400,
      ),
    );
  }

  const assignment = await Assignment.findById(id);
  if (!assignment) {
    return next(new ErrorHandler("Assignment not found", 404));
  }

  const teacher = await getActiveTeacherProfile(req.user._id);
  if (String(assignment.teacher) !== String(teacher._id)) {
    return next(
      new ErrorHandler(
        "Only the creator teacher can change assignment status",
        403,
      ),
    );
  }

  assignment.status = status;
  await assignment.save();

  const updatedAssignment = await getPopulatedAssignment(assignment._id);
  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { assignment: updatedAssignment },
        "Assignment status updated successfully",
      ),
    );
});

export const deleteAssignment = AsyncHandler(async (req, res, next) => {
  const { id } = req.params;
  validateObjectId(id, "assignment");

  const assignment = await Assignment.findById(id);
  if (!assignment) {
    return next(new ErrorHandler("Assignment not found", 404));
  }

  const teacher = await getActiveTeacherProfile(req.user._id);
  if (String(assignment.teacher) !== String(teacher._id)) {
    return next(
      new ErrorHandler(
        "Only the creator teacher can delete this assignment",
        403,
      ),
    );
  }

  await AssignmentSolution.deleteMany({ assignment: assignment._id });
  await assignment.deleteOne();

  return res
    .status(200)
    .json(new ApiResponse(200, null, "Assignment deleted successfully"));
});

// --- Assignment Submission Controllers ---

export const createSubmission = AsyncHandler(async (req, res, next) => {
  const { assignmentId } = req.params;
  validateObjectId(assignmentId, "assignment");

  const assignment = await Assignment.findById(assignmentId);
  if (!assignment) {
    return next(new ErrorHandler("Assignment not found", 404));
  }
  if (assignment.status === "Closed") {
    return next(
      new ErrorHandler("This assignment is closed for submissions", 400),
    );
  }
  if (assignment.status !== "Published") {
    return next(
      new ErrorHandler(
        "Submissions are only allowed for Published assignments",
        400,
      ),
    );
  }

  const student = await getActiveStudentProfile(req.user._id);
  await ensureStudentEnrolled(student._id, assignment.courseAssignment);

  const existingSubmission = await AssignmentSolution.findOne({
    assignment: assignment._id,
    student: student._id,
  });
  if (existingSubmission) {
    return next(
      new ErrorHandler("You have already submitted this assignment", 400),
    );
  }

  const { submissionText, attachments, fileUrl } = req.body;
  const trimmedText = submissionText ? String(submissionText).trim() : "";
  const normalizedAttachments = normalizeAttachments(attachments, fileUrl);

  if (!trimmedText && normalizedAttachments.length === 0) {
    return next(
      new ErrorHandler(
        "Submission text or at least one attachment is required",
        400,
      ),
    );
  }

  const submittedAt = new Date();
  const status =
    submittedAt > new Date(assignment.dueDate) ? "Late" : "Submitted";

  const created = await AssignmentSolution.create({
    assignment: assignment._id,
    student: student._id,
    courseAssignment: assignment.courseAssignment,
    submissionText: trimmedText,
    attachments: normalizedAttachments,
    submittedAt,
    status,
  });

  const submission = await getPopulatedSubmission(created._id);
  return res
    .status(201)
    .json(
      new ApiResponse(
        201,
        { submission },
        "Assignment submitted successfully",
      ),
    );
});

export const getAssignmentSubmissions = AsyncHandler(async (req, res, next) => {
  const { assignmentId } = req.params;
  validateObjectId(assignmentId, "assignment");

  const assignment = await Assignment.findById(assignmentId);
  if (!assignment) {
    return next(new ErrorHandler("Assignment not found", 404));
  }

  const courseAssignmentDoc = await CourseAssignment.findById(
    assignment.courseAssignment,
  );
  if (!courseAssignmentDoc) {
    return next(new ErrorHandler("Course assignment not found", 404));
  }

  await ensureAssignedTeacherForCourse(req.user._id, courseAssignmentDoc);

  const filter = { assignment: assignment._id };
  if (req.query.status) {
    if (!VALID_SUBMISSION_STATUSES.includes(req.query.status)) {
      return next(
        new ErrorHandler(
          `Status must be one of: ${VALID_SUBMISSION_STATUSES.join(", ")}`,
          400,
        ),
      );
    }
    filter.status = req.query.status;
  }

  const submissions = await AssignmentSolution.find(filter)
    .populate(SUBMISSION_POPULATE)
    .sort({ submittedAt: -1 });

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { count: submissions.length, submissions },
        "Assignment submissions retrieved successfully",
      ),
    );
});

export const getMySubmissionForAssignment = AsyncHandler(
  async (req, res, next) => {
    const { assignmentId } = req.params;
    validateObjectId(assignmentId, "assignment");

    const assignment = await Assignment.findById(assignmentId);
    if (!assignment) {
      return next(new ErrorHandler("Assignment not found", 404));
    }

    const student = await getActiveStudentProfile(req.user._id);
    await ensureStudentEnrolled(student._id, assignment.courseAssignment);

    const submission = await AssignmentSolution.findOne({
      assignment: assignment._id,
      student: student._id,
    }).populate(SUBMISSION_POPULATE);

    if (!submission) {
      return next(new ErrorHandler("Submission not found", 404));
    }

    return res
      .status(200)
      .json(
        new ApiResponse(
          200,
          { submission },
          "Submission retrieved successfully",
        ),
      );
  },
);

export const getMySubmissions = AsyncHandler(async (req, res, next) => {
  const student = await getActiveStudentProfile(req.user._id);
  const filter = { student: student._id };

  if (req.query.courseAssignment) {
    validateObjectId(req.query.courseAssignment, "courseAssignment");
    filter.courseAssignment = req.query.courseAssignment;
  }
  if (req.query.status) {
    if (!VALID_SUBMISSION_STATUSES.includes(req.query.status)) {
      return next(
        new ErrorHandler(
          `Status must be one of: ${VALID_SUBMISSION_STATUSES.join(", ")}`,
          400,
        ),
      );
    }
    filter.status = req.query.status;
  }

  const submissions = await AssignmentSolution.find(filter)
    .populate(SUBMISSION_POPULATE)
    .sort({ submittedAt: -1 });

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { count: submissions.length, submissions },
        "Student submissions retrieved successfully",
      ),
    );
});

export const getSubmissionById = AsyncHandler(async (req, res, next) => {
  const { id } = req.params;
  validateObjectId(id, "submission");

  const submission = await getPopulatedSubmission(id);
  if (!submission) {
    return next(new ErrorHandler("Submission not found", 404));
  }

  if (req.user.role === "student") {
    const student = await getActiveStudentProfile(req.user._id);
    if (
      String(submission.student._id || submission.student) !==
      String(student._id)
    ) {
      return next(
        new ErrorHandler("You are not authorised to view this submission", 403),
      );
    }
  } else if (req.user.role === "teacher") {
    const courseAssignmentDoc = await CourseAssignment.findById(
      submission.courseAssignment,
    );
    if (!courseAssignmentDoc) {
      return next(new ErrorHandler("Course assignment not found", 404));
    }
    const teacher = await getActiveTeacherProfile(req.user._id);
    const isAssigned =
      String(courseAssignmentDoc.teacher) === String(teacher._id);
    if (!isAssigned && !(await isHodUser(req.user._id))) {
      return next(
        new ErrorHandler("You are not authorised to view this submission", 403),
      );
    }
  } else if (req.user.role !== "admin" && req.user.role !== "faculty") {
    return next(
      new ErrorHandler("You are not authorised to view this submission", 403),
    );
  }

  return res
    .status(200)
    .json(
      new ApiResponse(200, { submission }, "Submission retrieved successfully"),
    );
});

export const updateSubmission = AsyncHandler(async (req, res, next) => {
  const { id } = req.params;
  validateObjectId(id, "submission");

  const submission = await AssignmentSolution.findById(id);
  if (!submission) {
    return next(new ErrorHandler("Submission not found", 404));
  }

  const student = await getActiveStudentProfile(req.user._id);
  if (String(submission.student) !== String(student._id)) {
    return next(
      new ErrorHandler(
        "You can only update your own assignment submission",
        403,
      ),
    );
  }

  if (submission.status === "Graded") {
    return next(
      new ErrorHandler("Cannot update an already graded submission", 400),
    );
  }

  const assignment = await Assignment.findById(submission.assignment);
  if (!assignment) {
    return next(new ErrorHandler("Assignment not found", 404));
  }
  if (assignment.status === "Closed") {
    return next(
      new ErrorHandler("This assignment is closed for submissions", 400),
    );
  }
  if (assignment.status !== "Published") {
    return next(
      new ErrorHandler(
        "Submissions can only be updated for Published assignments",
        400,
      ),
    );
  }

  await ensureStudentEnrolled(student._id, assignment.courseAssignment);

  const { submissionText, attachments, fileUrl } = req.body;
  if (submissionText !== undefined) {
    submission.submissionText = String(submissionText).trim();
  }
  if (attachments !== undefined || fileUrl !== undefined) {
    submission.attachments = normalizeAttachments(attachments, fileUrl);
  }

  if (
    !submission.submissionText &&
    (!submission.attachments || submission.attachments.length === 0)
  ) {
    return next(
      new ErrorHandler(
        "Submission text or at least one attachment is required",
        400,
      ),
    );
  }

  const submittedAt = new Date();
  submission.submittedAt = submittedAt;
  submission.status =
    submittedAt > new Date(assignment.dueDate) ? "Late" : "Submitted";

  await submission.save();
  const updatedSubmission = await getPopulatedSubmission(submission._id);

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { submission: updatedSubmission },
        "Submission updated successfully",
      ),
    );
});

export const gradeSubmission = AsyncHandler(async (req, res, next) => {
  const { id } = req.params;
  validateObjectId(id, "submission");

  const submission = await AssignmentSolution.findById(id);
  if (!submission) {
    return next(new ErrorHandler("Submission not found", 404));
  }

  const assignment = await Assignment.findById(submission.assignment);
  if (!assignment) {
    return next(new ErrorHandler("Assignment not found", 404));
  }

  const courseAssignmentDoc = await CourseAssignment.findById(
    assignment.courseAssignment,
  );
  if (!courseAssignmentDoc) {
    return next(new ErrorHandler("Course assignment not found", 404));
  }

  await ensureAssignedTeacherForCourse(req.user._id, courseAssignmentDoc);

  const { marksObtained, feedback } = req.body;
  const parsedMarks = Number(marksObtained);
  if (
    marksObtained === undefined ||
    marksObtained === null ||
    marksObtained === "" ||
    !Number.isFinite(parsedMarks)
  ) {
    return next(new ErrorHandler("Valid marksObtained is required", 400));
  }
  if (parsedMarks < 0) {
    return next(
      new ErrorHandler("Marks obtained must be greater than or equal to 0", 400),
    );
  }
  if (parsedMarks > assignment.totalMarks) {
    return next(
      new ErrorHandler(
        `Marks obtained cannot exceed total marks (${assignment.totalMarks})`,
        400,
      ),
    );
  }

  submission.marksObtained = parsedMarks;
  if (feedback !== undefined) {
    submission.feedback = String(feedback).trim();
  }
  submission.gradedBy = req.user._id;
  submission.gradedAt = new Date();
  submission.status = "Graded";

  await submission.save();
  const gradedSubmission = await getPopulatedSubmission(submission._id);

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { submission: gradedSubmission },
        "Submission graded successfully",
      ),
    );
});
