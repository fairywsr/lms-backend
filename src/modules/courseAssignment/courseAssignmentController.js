import mongoose from "mongoose";
import CourseAssignment from "./courseAssignmentModel.js";
import Teacher from "../teachers/teacherModule.js";
import Course from "../course/courseModel.js";
import Program from "../program/programModel.js";
import Semester from "../semester/semesterModel.js";
import { AsyncHandler } from "../../utils/asyncHandler.js";
import ApiResponse from "../../utils/apiResponse.js";
import ErrorHandler from "../../utils/apiError.js";

const ASSIGNMENT_POPULATE = [
  { path: "teacher", select: "teacherId name email designation status" },
  { path: "course", select: "courseName courseCode creditHours courseType status" },
  { path: "program", select: "programName programCode degreeLevel status" },
  { path: "semester", select: "semesterName semesterNumber status" },
  { path: "assignedBy", select: "userId email role" },
];

const VALID_STATUSES = ["Active", "Completed", "Cancelled"];

const validateEntityExists = async (Model, id, label) => {
  if (!mongoose.isValidObjectId(id)) {
    throw new ErrorHandler(`Invalid ${label} ID`, 400);
  }
  const exists = await Model.exists({ _id: id });
  if (!exists) {
    throw new ErrorHandler(`${label} not found`, 404);
  }
};

export const createCourseAssignment = AsyncHandler(async (req, res, next) => {
  const { teacher, course, program, semester, academicYear, section } =
    req.body || {};

  if (!teacher || !course || !program || !semester || !academicYear) {
    return next(
      new ErrorHandler(
        "teacher, course, program, semester, and academicYear are required",
        400,
      ),
    );
  }

  await Promise.all([
    validateEntityExists(Teacher, teacher, "Teacher"),
    validateEntityExists(Course, course, "Course"),
    validateEntityExists(Program, program, "Program"),
    validateEntityExists(Semester, semester, "Semester"),
  ]);

  const normalizedYear = academicYear.trim();
  const normalizedSection = section ? section.trim().toUpperCase() : "A";

  const existingAssignment = await CourseAssignment.findOne({
    teacher,
    course,
    semester,
    academicYear: normalizedYear,
    section: normalizedSection,
  });

  if (existingAssignment) {
    return next(
      new ErrorHandler(
        "This course is already assigned to the teacher for the selected semester, academic year, and section",
        400,
      ),
    );
  }

  const assignment = await CourseAssignment.create({
    teacher,
    course,
    program,
    semester,
    academicYear: normalizedYear,
    section: normalizedSection,
    assignedBy: req.user._id,
  });

  const populatedAssignment = await CourseAssignment.findById(
    assignment._id,
  ).populate(ASSIGNMENT_POPULATE);

  return res
    .status(201)
    .json(
      new ApiResponse(
        201,
        { assignment: populatedAssignment },
        "Course assigned to teacher successfully",
      ),
    );
});

export const getAllCourseAssignments = AsyncHandler(async (req, res, next) => {
  const { status, teacher, course, program, semester, academicYear, section } =
    req.query;
  const filter = {};

  if (status) filter.status = status;
  if (academicYear) filter.academicYear = academicYear.trim();
  if (section) filter.section = section.trim().toUpperCase();
  if (teacher && mongoose.isValidObjectId(teacher)) filter.teacher = teacher;
  if (course && mongoose.isValidObjectId(course)) filter.course = course;
  if (program && mongoose.isValidObjectId(program)) filter.program = program;
  if (semester && mongoose.isValidObjectId(semester)) filter.semester = semester;

  const assignments = await CourseAssignment.find(filter)
    .populate(ASSIGNMENT_POPULATE)
    .sort({ createdAt: -1 });

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { assignments },
        "All course assignments fetched successfully",
      ),
    );
});

export const getSingleCourseAssignment = AsyncHandler(
  async (req, res, next) => {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return next(new ErrorHandler("Invalid assignment ID", 400));
    }

    const assignment = await CourseAssignment.findById(id).populate(
      ASSIGNMENT_POPULATE,
    );

    if (!assignment) {
      return next(new ErrorHandler("Course assignment not found", 404));
    }

    return res
      .status(200)
      .json(
        new ApiResponse(
          200,
          { assignment },
          "Course assignment fetched successfully",
        ),
      );
  },
);

export const getTeacherAssignments = AsyncHandler(async (req, res, next) => {
  const { teacherId } = req.params;
  const { status, semester, academicYear } = req.query;

  await validateEntityExists(Teacher, teacherId, "Teacher");

  const filter = { teacher: teacherId };
  if (status) filter.status = status;
  if (academicYear) filter.academicYear = academicYear.trim();
  if (semester && mongoose.isValidObjectId(semester)) filter.semester = semester;

  const assignments = await CourseAssignment.find(filter)
    .populate(ASSIGNMENT_POPULATE)
    .sort({ createdAt: -1 });

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { assignments },
        "Teacher course assignments fetched successfully",
      ),
    );
});

export const getCourseAssignments = AsyncHandler(async (req, res, next) => {
  const { courseId } = req.params;
  const { status, semester, academicYear } = req.query;

  await validateEntityExists(Course, courseId, "Course");

  const filter = { course: courseId };
  if (status) filter.status = status;
  if (academicYear) filter.academicYear = academicYear.trim();
  if (semester && mongoose.isValidObjectId(semester)) filter.semester = semester;

  const assignments = await CourseAssignment.find(filter)
    .populate(ASSIGNMENT_POPULATE)
    .sort({ createdAt: -1 });

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { assignments },
        "Course assigned teachers fetched successfully",
      ),
    );
});

export const getSemesterAssignments = AsyncHandler(async (req, res, next) => {
  const { semesterId } = req.params;
  const { status, academicYear } = req.query;

  await validateEntityExists(Semester, semesterId, "Semester");

  const filter = { semester: semesterId };
  if (status) filter.status = status;
  if (academicYear) filter.academicYear = academicYear.trim();

  const assignments = await CourseAssignment.find(filter)
    .populate(ASSIGNMENT_POPULATE)
    .sort({ createdAt: -1 });

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { assignments },
        "Semester course assignments fetched successfully",
      ),
    );
});

export const updateCourseAssignment = AsyncHandler(async (req, res, next) => {
  const { id } = req.params;

  if (!mongoose.isValidObjectId(id)) {
    return next(new ErrorHandler("Invalid assignment ID", 400));
  }

  const existing = await CourseAssignment.findById(id);
  if (!existing) {
    return next(new ErrorHandler("Course assignment not found", 404));
  }

  const allowedFields = [
    "teacher",
    "course",
    "program",
    "semester",
    "academicYear",
    "section",
  ];
  const updates = {};

  for (const field of allowedFields) {
    if (req.body?.[field] !== undefined) {
      updates[field] = req.body[field];
    }
  }

  const validations = [];
  if (updates.teacher) {
    validations.push(validateEntityExists(Teacher, updates.teacher, "Teacher"));
  }
  if (updates.course) {
    validations.push(validateEntityExists(Course, updates.course, "Course"));
  }
  if (updates.program) {
    validations.push(validateEntityExists(Program, updates.program, "Program"));
  }
  if (updates.semester) {
    validations.push(
      validateEntityExists(Semester, updates.semester, "Semester"),
    );
  }
  if (validations.length > 0) {
    await Promise.all(validations);
  }

  if (updates.academicYear) {
    updates.academicYear = updates.academicYear.trim();
  }
  if (updates.section) {
    updates.section = updates.section.trim().toUpperCase();
  }

  try {
    const assignment = await CourseAssignment.findByIdAndUpdate(
      id,
      { $set: updates },
      { new: true, runValidators: true },
    ).populate(ASSIGNMENT_POPULATE);

    return res
      .status(200)
      .json(
        new ApiResponse(
          200,
          { assignment },
          "Course assignment updated successfully",
        ),
      );
  } catch (error) {
    if (error.code === 11000) {
      return next(
        new ErrorHandler(
          "An identical course assignment already exists for this teacher, course, semester, academic year, and section",
          400,
        ),
      );
    }
    throw error;
  }
});

export const updateCourseAssignmentStatus = AsyncHandler(
  async (req, res, next) => {
    const { id } = req.params;
    const { status } = req.body || {};

    if (!mongoose.isValidObjectId(id)) {
      return next(new ErrorHandler("Invalid assignment ID", 400));
    }

    if (!status || !VALID_STATUSES.includes(status)) {
      return next(
        new ErrorHandler(
          `Status must be one of: ${VALID_STATUSES.join(", ")}`,
          400,
        ),
      );
    }

    const assignment = await CourseAssignment.findByIdAndUpdate(
      id,
      { $set: { status } },
      { new: true, runValidators: true },
    ).populate(ASSIGNMENT_POPULATE);

    if (!assignment) {
      return next(new ErrorHandler("Course assignment not found", 404));
    }

    return res
      .status(200)
      .json(
        new ApiResponse(
          200,
          { assignment },
          "Course assignment status updated successfully",
        ),
      );
  },
);

export const deleteCourseAssignment = AsyncHandler(async (req, res, next) => {
  const { id } = req.params;

  if (!mongoose.isValidObjectId(id)) {
    return next(new ErrorHandler("Invalid assignment ID", 400));
  }

  const assignment = await CourseAssignment.findByIdAndDelete(id);

  if (!assignment) {
    return next(new ErrorHandler("Course assignment not found", 404));
  }

  return res
    .status(200)
    .json(
      new ApiResponse(200, null, "Course assignment deleted successfully"),
    );
});
