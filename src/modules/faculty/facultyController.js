import mongoose from "mongoose";
import Faculty from "./facultyModel.js";
import User from "../auth/authModel.js";
import { AsyncHandler } from "../../utils/asyncHandler.js";
import ApiResponse from "../../utils/apiResponse.js";
import ErrorHandler from "../../utils/apiError.js";
import { sendMail } from "../../middlewares/sendMail.js";
import { generateFacultyCredentials } from "../../middlewares/generateCredentials.js";
import { facultyWelcomeTemplate } from "../../middlewares/emailTemplates.js";

export const createFaculty = AsyncHandler(async (req, res, next) => {
  const { facultyName, facultyCode, description, email, name } = req.body;

  if (!facultyName || !facultyCode || !email) {
    return next(
      new ErrorHandler("facultyName, facultyCode, and email are required", 400),
    );
  }

  const normalizedCode = facultyCode.trim().toUpperCase();
  const normalizedEmail = email.trim().toLowerCase();

  const existingFaculty = await Faculty.findOne({
    $or: [{ facultyName: facultyName.trim() }, { facultyCode: normalizedCode }],
  });
  if (existingFaculty) {
    return next(
      new ErrorHandler("Faculty with this name or code already exists", 400),
    );
  }

  const existingUser = await User.findOne({ email: normalizedEmail });
  if (existingUser) {
    return next(
      new ErrorHandler("User account already exists for this email", 400),
    );
  }

  let { userId, password } = generateFacultyCredentials();
  while (await User.findOne({ userId })) {
    ({ userId, password } = generateFacultyCredentials());
  }

  const user = await User.create({
    userId,
    email: normalizedEmail,
    password,
    role: "faculty",
  });

  let faculty;
  try {
    faculty = await Faculty.create({
      facultyName: facultyName.trim(),
      facultyCode: normalizedCode,
      description,
      dean: user._id,
    });
  } catch (error) {
    await User.findByIdAndDelete(user._id);
    throw error;
  }

  const { subject, text, html } = facultyWelcomeTemplate(
    name || faculty.facultyName,
    faculty.facultyName,
    userId,
    password,
  );

  await sendMail({
    to: normalizedEmail,
    subject,
    text,
    html,
  });

  return res
    .status(201)
    .json(new ApiResponse(201, { faculty }, "Faculty created successfully"));
});

export const getAllFaculties = AsyncHandler(async (req, res, next) => {
  const faculties = await Faculty.find()
    .populate("dean", "userId email role")
    .sort({ createdAt: -1 });

  return res
    .status(200)
    .json(
      new ApiResponse(200, { faculties }, "All faculties fetched successfully"),
    );
});

export const getSingleFaculty = AsyncHandler(async (req, res, next) => {
  const { id } = req.params;

  if (!mongoose.isValidObjectId(id)) {
    return next(new ErrorHandler("Invalid faculty ID", 400));
  }

  const faculty = await Faculty.findById(id).populate(
    "dean",
    "userId email role",
  );

  if (!faculty) {
    return next(new ErrorHandler("Faculty not found", 404));
  }

  return res
    .status(200)
    .json(new ApiResponse(200, { faculty }, "Faculty fetched successfully"));
});

export const updateFaculty = AsyncHandler(async (req, res, next) => {
  const { id } = req.params;

  if (!mongoose.isValidObjectId(id)) {
    return next(new ErrorHandler("Invalid faculty ID", 400));
  }

  const updates = {};
  const allowedFields = [
    "facultyName",
    "facultyCode",
    "description",
    "dean",
    "isActive",
  ];
  for (const field of allowedFields) {
    if (req.body[field] !== undefined) {
      updates[field] = req.body[field];
    }
  }

  const faculty = await Faculty.findByIdAndUpdate(
    id,
    { $set: updates },
    { new: true, runValidators: true },
  );

  if (!faculty) {
    return next(new ErrorHandler("Faculty not found", 404));
  }

  return res
    .status(200)
    .json(new ApiResponse(200, { faculty }, "Faculty updated successfully"));
});

export const deleteFaculty = AsyncHandler(async (req, res, next) => {
  const { id } = req.params;

  if (!mongoose.isValidObjectId(id)) {
    return next(new ErrorHandler("Invalid faculty ID", 400));
  }

  const faculty = await Faculty.findByIdAndDelete(id);

  if (!faculty) {
    return next(new ErrorHandler("Faculty not found", 404));
  }

  return res
    .status(200)
    .json(new ApiResponse(200, null, "Faculty deleted successfully"));
});

export const toggleFacultyStatus = AsyncHandler(async (req, res, next) => {
  const { id } = req.params;

  if (!mongoose.isValidObjectId(id)) {
    return next(new ErrorHandler("Invalid faculty ID", 400));
  }

  const faculty = await Faculty.findById(id);

  if (!faculty) {
    return next(new ErrorHandler("Faculty not found", 404));
  }

  //   frontend toggle button (API call on toggle)
  faculty.isActive =
    req.body?.isActive !== undefined
      ? Boolean(req.body.isActive)
      : !faculty.isActive;
  await faculty.save();

  const message = faculty.isActive
    ? "Faculty activated successfully"
    : "Faculty deactivated successfully";

  return res.status(200).json(new ApiResponse(200, { faculty }, message));
});
