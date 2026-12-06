import mongoose from "mongoose";
import Course from "./courseModel.js";
import Program from "../program/programModel.js";
import Semester from "../semester/semesterModel.js";
import { AsyncHandler } from "../../utils/asyncHandler.js";
import ApiResponse from "../../utils/apiResponse.js";
import ErrorHandler from "../../utils/apiError.js";

const VALID_STATUSES = ["Active", "Inactive"];
const VALID_COURSE_TYPES = ["Core", "Elective"];

const populateCourse = (query) =>
  query
    .populate("program", "programName programCode status")
    .populate("semester", "semesterName semesterNumber status");

const validateProgramAndSemester = async ({ program, semester }) => {
  if (program !== undefined) {
    if (!mongoose.isValidObjectId(program)) {
      throw new ErrorHandler("Invalid program ID", 400);
    }
    const existingProgram = await Program.findById(program);
    if (!existingProgram) {
      throw new ErrorHandler("Program not found", 404);
    }
  }

  if (semester !== undefined) {
    if (!mongoose.isValidObjectId(semester)) {
      throw new ErrorHandler("Invalid semester ID", 400);
    }
    const existingSemester = await Semester.findById(semester);
    if (!existingSemester) {
      throw new ErrorHandler("Semester not found", 404);
    }
  }
};

export const createCourse = AsyncHandler(async (req, res, next) => {
  const {
    courseName,
    courseCode,
    program,
    semester,
    creditHours,
    courseType,
    description,
    status,
  } = req.body;

  if (
    !courseName ||
    !courseCode ||
    !program ||
    !semester ||
    creditHours === undefined
  ) {
    return next(
      new ErrorHandler(
        "courseName, courseCode, program, semester, and creditHours are required",
        400,
      ),
    );
  }

  await validateProgramAndSemester({ program, semester });

  const normalizedCode = courseCode.trim().toUpperCase();
  const existingCourse = await Course.findOne({ courseCode: normalizedCode });
  if (existingCourse) {
    return next(
      new ErrorHandler("Course with this courseCode already exists", 400),
    );
  }

  if (courseType !== undefined && !VALID_COURSE_TYPES.includes(courseType)) {
    return next(
      new ErrorHandler(
        `courseType must be one of: ${VALID_COURSE_TYPES.join(", ")}`,
        400,
      ),
    );
  }

  const course = await Course.create({
    courseName: courseName.trim(),
    courseCode: normalizedCode,
    program,
    semester,
    creditHours,
    courseType,
    description: typeof description === "string" ? description.trim() : undefined,
    status,
  });

  return res
    .status(201)
    .json(new ApiResponse(201, { course }, "Course created successfully"));
});

export const getAllCourses = AsyncHandler(async (req, res, next) => {
  const courses = await populateCourse(Course.find()).sort({
    createdAt: -1,
  });

  return res
    .status(200)
    .json(new ApiResponse(200, { courses }, "All courses fetched successfully"));
});

export const getSingleCourse = AsyncHandler(async (req, res, next) => {
  const { id } = req.params;

  if (!mongoose.isValidObjectId(id)) {
    return next(new ErrorHandler("Invalid course ID", 400));
  }

  const course = await populateCourse(Course.findById(id));

  if (!course) {
    return next(new ErrorHandler("Course not found", 404));
  }

  return res
    .status(200)
    .json(new ApiResponse(200, { course }, "Course fetched successfully"));
});

export const getProgramCourses = AsyncHandler(async (req, res, next) => {
  const { programId } = req.params;

  if (!mongoose.isValidObjectId(programId)) {
    return next(new ErrorHandler("Invalid program ID", 400));
  }

  const program = await Program.findById(programId);
  if (!program) {
    return next(new ErrorHandler("Program not found", 404));
  }

  const courses = await populateCourse(
    Course.find({ program: programId }),
  ).sort({ courseCode: 1 });

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { courses },
        "Program courses fetched successfully",
      ),
    );
});

export const getSemesterCourses = AsyncHandler(async (req, res, next) => {
  const { semesterId } = req.params;

  if (!mongoose.isValidObjectId(semesterId)) {
    return next(new ErrorHandler("Invalid semester ID", 400));
  }

  const semester = await Semester.findById(semesterId);
  if (!semester) {
    return next(new ErrorHandler("Semester not found", 404));
  }

  const courses = await populateCourse(
    Course.find({ semester: semesterId }),
  ).sort({ courseCode: 1 });

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { courses },
        "Semester courses fetched successfully",
      ),
    );
});

export const updateCourse = AsyncHandler(async (req, res, next) => {
  const { id } = req.params;

  if (!mongoose.isValidObjectId(id)) {
    return next(new ErrorHandler("Invalid course ID", 400));
  }

  const updates = {};
  const allowedFields = [
    "courseName",
    "courseCode",
    "program",
    "semester",
    "creditHours",
    "courseType",
    "description",
    "status",
  ];

  for (const field of allowedFields) {
    if (req.body[field] !== undefined) {
      if (field === "courseCode" && typeof req.body[field] === "string") {
        updates[field] = req.body[field].trim().toUpperCase();
      } else if (
        (field === "courseName" || field === "description") &&
        typeof req.body[field] === "string"
      ) {
        updates[field] = req.body[field].trim();
      } else {
        updates[field] = req.body[field];
      }
    }
  }

  await validateProgramAndSemester({
    program: updates.program,
    semester: updates.semester,
  });

  if (updates.courseCode !== undefined) {
    const duplicate = await Course.findOne({
      courseCode: updates.courseCode,
      _id: { $ne: id },
    });
    if (duplicate) {
      return next(
        new ErrorHandler("Course with this courseCode already exists", 400),
      );
    }
  }

  const course = await populateCourse(
    Course.findByIdAndUpdate(
      id,
      { $set: updates },
      { new: true, runValidators: true },
    ),
  );

  if (!course) {
    return next(new ErrorHandler("Course not found", 404));
  }

  return res
    .status(200)
    .json(new ApiResponse(200, { course }, "Course updated successfully"));
});

export const toggleCourseStatus = AsyncHandler(async (req, res, next) => {
  const { id } = req.params;

  if (!mongoose.isValidObjectId(id)) {
    return next(new ErrorHandler("Invalid course ID", 400));
  }

  const course = await Course.findById(id);

  if (!course) {
    return next(new ErrorHandler("Course not found", 404));
  }

  if (req.body?.status !== undefined) {
    if (!VALID_STATUSES.includes(req.body.status)) {
      return next(
        new ErrorHandler(
          `Status must be one of: ${VALID_STATUSES.join(", ")}`,
          400,
        ),
      );
    }
    course.status = req.body.status;
  } else {
    course.status = course.status === "Active" ? "Inactive" : "Active";
  }

  await course.save();

  const message =
    course.status === "Active"
      ? "Course activated successfully"
      : "Course deactivated successfully";

  return res.status(200).json(new ApiResponse(200, { course }, message));
});

export const deleteCourse = AsyncHandler(async (req, res, next) => {
  const { id } = req.params;

  if (!mongoose.isValidObjectId(id)) {
    return next(new ErrorHandler("Invalid course ID", 400));
  }

  const course = await Course.findById(id);

  if (!course) {
    return next(new ErrorHandler("Course not found", 404));
  }

  if (course.status === "Inactive") {
    return res
      .status(200)
      .json(new ApiResponse(200, { course }, "Course is already inactive"));
  }

  course.status = "Inactive";
  await course.save();

  return res
    .status(200)
    .json(new ApiResponse(200, { course }, "Course deleted successfully"));
});
