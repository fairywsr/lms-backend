import mongoose from "mongoose";
import Program from "./programModel.js";
import Department from "../department/departmentModel.js";
import { AsyncHandler } from "../../utils/asyncHandler.js";
import ApiResponse from "../../utils/apiResponse.js";
import ErrorHandler from "../../utils/apiError.js";

export const createProgram = AsyncHandler(async (req, res, next) => {
  const {
    programName,
    programCode,
    department,
    degreeLevel,
    duration,
    totalSemesters,
    description,
  } = req.body;

  if (
    !programName ||
    !programCode ||
    !department ||
    !degreeLevel ||
    duration === undefined ||
    totalSemesters === undefined
  ) {
    return next(
      new ErrorHandler(
        "programName, programCode, department, degreeLevel, duration, and totalSemesters are required",
        400,
      ),
    );
  }

  if (!mongoose.isValidObjectId(department)) {
    return next(new ErrorHandler("Invalid department ID", 400));
  }

  const existingDepartment = await Department.findById(department);
  if (!existingDepartment) {
    return next(new ErrorHandler("Department not found", 404));
  }

  const normalizedName = programName.trim();
  const normalizedCode = programCode.trim().toUpperCase();

  const existingProgram = await Program.findOne({
    programCode: normalizedCode,
  });

  if (existingProgram) {
    return next(
      new ErrorHandler("Program with this code already exists", 400),
    );
  }

  const program = await Program.create({
    programName: normalizedName,
    programCode: normalizedCode,
    department,
    degreeLevel,
    duration,
    totalSemesters,
    description,
  });

  return res
    .status(201)
    .json(new ApiResponse(201, { program }, "Program created successfully"));
});

export const getAllPrograms = AsyncHandler(async (req, res, next) => {
  const programs = await Program.find()
    .populate("department", "departmentName departmentCode status")
    .sort({ createdAt: -1 });

  return res
    .status(200)
    .json(
      new ApiResponse(200, { programs }, "All programs fetched successfully"),
    );
});

export const getSingleProgram = AsyncHandler(async (req, res, next) => {
  const { id } = req.params;

  if (!mongoose.isValidObjectId(id)) {
    return next(new ErrorHandler("Invalid program ID", 400));
  }

  const program = await Program.findById(id).populate(
    "department",
    "departmentName departmentCode status",
  );

  if (!program) {
    return next(new ErrorHandler("Program not found", 404));
  }

  return res
    .status(200)
    .json(new ApiResponse(200, { program }, "Program fetched successfully"));
});

export const getDepartmentPrograms = AsyncHandler(async (req, res, next) => {
  const { departmentId } = req.params;

  if (!mongoose.isValidObjectId(departmentId)) {
    return next(new ErrorHandler("Invalid department ID", 400));
  }

  const department = await Department.findById(departmentId);
  if (!department) {
    return next(new ErrorHandler("Department not found", 404));
  }

  const programs = await Program.find({ department: departmentId })
    .populate("department", "departmentName departmentCode status")
    .sort({ createdAt: -1 });

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { programs },
        "Department programs fetched successfully",
      ),
    );
});

export const updateProgram = AsyncHandler(async (req, res, next) => {
  const { id } = req.params;

  if (!mongoose.isValidObjectId(id)) {
    return next(new ErrorHandler("Invalid program ID", 400));
  }

  const updates = {};
  const allowedFields = [
    "programName",
    "programCode",
    "department",
    "degreeLevel",
    "duration",
    "totalSemesters",
    "description",
  ];

  for (const field of allowedFields) {
    if (req.body[field] !== undefined) {
      updates[field] = req.body[field];
    }
  }

  if (updates.department !== undefined) {
    if (!mongoose.isValidObjectId(updates.department)) {
      return next(new ErrorHandler("Invalid department ID", 400));
    }
    const existingDepartment = await Department.findById(updates.department);
    if (!existingDepartment) {
      return next(new ErrorHandler("Department not found", 404));
    }
  }

  const program = await Program.findByIdAndUpdate(
    id,
    { $set: updates },
    { new: true, runValidators: true },
  ).populate("department", "departmentName departmentCode status");

  if (!program) {
    return next(new ErrorHandler("Program not found", 404));
  }

  return res
    .status(200)
    .json(new ApiResponse(200, { program }, "Program updated successfully"));
});

export const toggleProgramStatus = AsyncHandler(async (req, res, next) => {
  const { id } = req.params;

  if (!mongoose.isValidObjectId(id)) {
    return next(new ErrorHandler("Invalid program ID", 400));
  }

  const program = await Program.findById(id);

  if (!program) {
    return next(new ErrorHandler("Program not found", 404));
  }

  if (req.body?.status !== undefined) {
    if (!["Active", "Inactive"].includes(req.body.status)) {
      return next(
        new ErrorHandler("Status must be Active or Inactive", 400),
      );
    }
    program.status = req.body.status;
  } else {
    program.status = program.status === "Active" ? "Inactive" : "Active";
  }

  await program.save();

  const message =
    program.status === "Active"
      ? "Program activated successfully"
      : "Program deactivated successfully";

  return res.status(200).json(new ApiResponse(200, { program }, message));
});
