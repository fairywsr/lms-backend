import mongoose from "mongoose";
import Department from "./departmentModel.js";
import User from "../auth/authModel.js";
import { AsyncHandler } from "../../utils/asyncHandler.js";
import ApiResponse from "../../utils/apiResponse.js";
import ErrorHandler from "../../utils/apiError.js";

export const createDepartment = AsyncHandler(async (req, res, next) => {
  const { departmentName, departmentCode, description, hod } = req.body;

  if (!departmentName || !departmentCode) {
    return next(
      new ErrorHandler("departmentName and departmentCode are required", 400),
    );
  }

  const normalizedName = departmentName.trim();
  const normalizedCode = departmentCode.trim().toUpperCase();

  const existingDepartment = await Department.findOne({
    $or: [
      { departmentName: normalizedName },
      { departmentCode: normalizedCode },
    ],
  });

  if (existingDepartment) {
    return next(
      new ErrorHandler(
        "Department with this name or code already exists",
        400,
      ),
    );
  }

  if (hod) {
    if (!mongoose.isValidObjectId(hod)) {
      return next(new ErrorHandler("Invalid HOD user ID", 400));
    }
    const hodUser = await User.findById(hod);
    if (!hodUser) {
      return next(new ErrorHandler("HOD user not found", 404));
    }
  }

  const department = await Department.create({
    departmentName: normalizedName,
    departmentCode: normalizedCode,
    description,
    hod: hod || null,
  });

  return res
    .status(201)
    .json(
      new ApiResponse(201, { department }, "Department created successfully"),
    );
});

export const getAllDepartments = AsyncHandler(async (req, res, next) => {
  const departments = await Department.find()
    .populate("hod", "userId email role")
    .sort({ createdAt: -1 });

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { departments },
        "All departments fetched successfully",
      ),
    );
});

export const getSingleDepartment = AsyncHandler(async (req, res, next) => {
  const { id } = req.params;

  if (!mongoose.isValidObjectId(id)) {
    return next(new ErrorHandler("Invalid department ID", 400));
  }

  const department = await Department.findById(id).populate(
    "hod",
    "userId email role",
  );

  if (!department) {
    return next(new ErrorHandler("Department not found", 404));
  }

  return res
    .status(200)
    .json(
      new ApiResponse(200, { department }, "Department fetched successfully"),
    );
});

export const updateDepartment = AsyncHandler(async (req, res, next) => {
  const { id } = req.params;

  if (!mongoose.isValidObjectId(id)) {
    return next(new ErrorHandler("Invalid department ID", 400));
  }

  const updates = {};
  const allowedFields = ["departmentName", "departmentCode", "description"];
  for (const field of allowedFields) {
    if (req.body[field] !== undefined) {
      updates[field] = req.body[field];
    }
  }

  const department = await Department.findByIdAndUpdate(
    id,
    { $set: updates },
    { new: true, runValidators: true },
  ).populate("hod", "userId email role");

  if (!department) {
    return next(new ErrorHandler("Department not found", 404));
  }

  return res
    .status(200)
    .json(
      new ApiResponse(200, { department }, "Department updated successfully"),
    );
});

export const toggleDepartmentStatus = AsyncHandler(async (req, res, next) => {
  const { id } = req.params;

  if (!mongoose.isValidObjectId(id)) {
    return next(new ErrorHandler("Invalid department ID", 400));
  }

  const department = await Department.findById(id);

  if (!department) {
    return next(new ErrorHandler("Department not found", 404));
  }

  if (req.body?.status !== undefined) {
    if (!["Active", "Inactive"].includes(req.body.status)) {
      return next(
        new ErrorHandler("Status must be Active or Inactive", 400),
      );
    }
    department.status = req.body.status;
  } else {
    department.status =
      department.status === "Active" ? "Inactive" : "Active";
  }

  await department.save();

  const message =
    department.status === "Active"
      ? "Department activated successfully"
      : "Department deactivated successfully";

  return res.status(200).json(new ApiResponse(200, { department }, message));
});

export const assignHod = AsyncHandler(async (req, res, next) => {
  const { id } = req.params;
  const { hod } = req.body;

  if (!mongoose.isValidObjectId(id)) {
    return next(new ErrorHandler("Invalid department ID", 400));
  }

  if (!hod || !mongoose.isValidObjectId(hod)) {
    return next(new ErrorHandler("Valid HOD user ID is required", 400));
  }

  const hodUser = await User.findById(hod);
  if (!hodUser) {
    return next(new ErrorHandler("HOD user not found", 404));
  }

  const department = await Department.findByIdAndUpdate(
    id,
    { hod },
    { new: true, runValidators: true },
  ).populate("hod", "userId email role");

  if (!department) {
    return next(new ErrorHandler("Department not found", 404));
  }

  return res
    .status(200)
    .json(new ApiResponse(200, { department }, "HOD assigned successfully"));
});
