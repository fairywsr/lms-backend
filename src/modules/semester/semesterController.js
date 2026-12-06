import mongoose from "mongoose";
import Semester from "./semesterModel.js";
import Program from "../program/programModel.js";
import { AsyncHandler } from "../../utils/asyncHandler.js";
import ApiResponse from "../../utils/apiResponse.js";
import ErrorHandler from "../../utils/apiError.js";

const VALID_STATUSES = ["Upcoming", "Active", "Completed", "Inactive"];

export const createSemester = AsyncHandler(async (req, res, next) => {
  const { program, semesterNumber, semesterName, startDate, endDate, status } =
    req.body;

  if (!program || semesterNumber === undefined || !semesterName) {
    return next(
      new ErrorHandler(
        "program, semesterNumber, and semesterName are required",
        400,
      ),
    );
  }

  if (!mongoose.isValidObjectId(program)) {
    return next(new ErrorHandler("Invalid program ID", 400));
  }

  const existingProgram = await Program.findById(program);
  if (!existingProgram) {
    return next(new ErrorHandler("Program not found", 404));
  }

  const existingSemester = await Semester.findOne({
    program,
    semesterNumber,
  });

  if (existingSemester) {
    return next(
      new ErrorHandler(
        "Semester with this number already exists for this program",
        400,
      ),
    );
  }

  const semester = await Semester.create({
    program,
    semesterNumber,
    semesterName: semesterName.trim(),
    startDate,
    endDate,
    status,
  });

  return res
    .status(201)
    .json(new ApiResponse(201, { semester }, "Semester created successfully"));
});

export const getAllSemesters = AsyncHandler(async (req, res, next) => {
  const semesters = await Semester.find()
    .populate("program", "programName programCode status")
    .sort({ semesterNumber: 1, createdAt: -1 });

  return res
    .status(200)
    .json(
      new ApiResponse(200, { semesters }, "All semesters fetched successfully"),
    );
});

export const getSingleSemester = AsyncHandler(async (req, res, next) => {
  const { id } = req.params;

  if (!mongoose.isValidObjectId(id)) {
    return next(new ErrorHandler("Invalid semester ID", 400));
  }

  const semester = await Semester.findById(id).populate(
    "program",
    "programName programCode status",
  );

  if (!semester) {
    return next(new ErrorHandler("Semester not found", 404));
  }

  return res
    .status(200)
    .json(new ApiResponse(200, { semester }, "Semester fetched successfully"));
});

export const getProgramSemesters = AsyncHandler(async (req, res, next) => {
  const { programId } = req.params;

  if (!mongoose.isValidObjectId(programId)) {
    return next(new ErrorHandler("Invalid program ID", 400));
  }

  const program = await Program.findById(programId);
  if (!program) {
    return next(new ErrorHandler("Program not found", 404));
  }

  const semesters = await Semester.find({ program: programId })
    .populate("program", "programName programCode status")
    .sort({ semesterNumber: 1 });

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { semesters },
        "Program semesters fetched successfully",
      ),
    );
});

export const updateSemester = AsyncHandler(async (req, res, next) => {
  const { id } = req.params;

  if (!mongoose.isValidObjectId(id)) {
    return next(new ErrorHandler("Invalid semester ID", 400));
  }

  const updates = {};
  const allowedFields = [
    "program",
    "semesterNumber",
    "semesterName",
    "startDate",
    "endDate",
    "status",
  ];

  for (const field of allowedFields) {
    if (req.body[field] !== undefined) {
      updates[field] =
        field === "semesterName" && typeof req.body[field] === "string"
          ? req.body[field].trim()
          : req.body[field];
    }
  }

  if (updates.program !== undefined) {
    if (!mongoose.isValidObjectId(updates.program)) {
      return next(new ErrorHandler("Invalid program ID", 400));
    }
    const existingProgram = await Program.findById(updates.program);
    if (!existingProgram) {
      return next(new ErrorHandler("Program not found", 404));
    }
  }

  const semester = await Semester.findByIdAndUpdate(
    id,
    { $set: updates },
    { new: true, runValidators: true },
  ).populate("program", "programName programCode status");

  if (!semester) {
    return next(new ErrorHandler("Semester not found", 404));
  }

  return res
    .status(200)
    .json(new ApiResponse(200, { semester }, "Semester updated successfully"));
});

export const toggleSemesterStatus = AsyncHandler(async (req, res, next) => {
  const { id } = req.params;

  if (!mongoose.isValidObjectId(id)) {
    return next(new ErrorHandler("Invalid semester ID", 400));
  }

  const semester = await Semester.findById(id);

  if (!semester) {
    return next(new ErrorHandler("Semester not found", 404));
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
    semester.status = req.body.status;
  } else {
    semester.status = semester.status === "Active" ? "Inactive" : "Active";
  }

  await semester.save();

  const message =
    semester.status === "Active"
      ? "Semester activated successfully"
      : "Semester deactivated successfully";

  return res.status(200).json(new ApiResponse(200, { semester }, message));
});
