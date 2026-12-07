import mongoose from "mongoose";
import Teacher from "./teacherModule.js";
import User from "../auth/authModel.js";
import Department from "../department/departmentModel.js";
import Faculty from "../faculty/facultyModel.js";
import { AsyncHandler } from "../../utils/asyncHandler.js";
import ApiResponse from "../../utils/apiResponse.js";
import ErrorHandler from "../../utils/apiError.js";
import { sendMail } from "../../middlewares/sendMail.js";
import { generateTeacherCredentials } from "../../middlewares/generateCredentials.js";
import { teacherWelcomeTemplate } from "../../middlewares/emailTemplates.js";
import { deleteFromCloudinary } from "../../middlewares/upload.js";

const TEACHER_POPULATE = [
  { path: "user", select: "userId email role" },
  { path: "department", select: "departmentName departmentCode status" },
  { path: "faculty", select: "facultyName facultyCode isActive" },
];

const VALID_STATUSES = ["Active", "Inactive", "On Leave", "Suspended"];

const cleanupUploadedFile = async (req) => {
  if (req.uploadedFile?.public_id) {
    await deleteFromCloudinary(req.uploadedFile.public_id).catch(() => {});
  }
};

export const createTeacher = AsyncHandler(async (req, res, next) => {
  const {
    name,
    email,
    phone,
    cnic,
    qualification,
    specialization,
    designation,
    department,
    faculty,
    joiningDate,
  } = req.body || {};

  if (!name || !email || !department || !faculty) {
    await cleanupUploadedFile(req);
    return next(
      new ErrorHandler(
        "name, email, department, and faculty are required",
        400,
      ),
    );
  }

  if (
    !mongoose.isValidObjectId(department) ||
    !mongoose.isValidObjectId(faculty)
  ) {
    await cleanupUploadedFile(req);
    return next(new ErrorHandler("Invalid department or faculty ID", 400));
  }

  const normalizedEmail = email.trim().toLowerCase();

  const [departmentDoc, facultyDoc, existingUser, existingTeacher] =
    await Promise.all([
      Department.findById(department),
      Faculty.findById(faculty),
      User.findOne({ email: normalizedEmail }),
      Teacher.findOne({
        $or: [
          { email: normalizedEmail },
          ...(cnic ? [{ cnic: cnic.trim() }] : []),
        ],
      }),
    ]);

  if (!departmentDoc) {
    await cleanupUploadedFile(req);
    return next(new ErrorHandler("Department not found", 404));
  }

  if (!facultyDoc) {
    await cleanupUploadedFile(req);
    return next(new ErrorHandler("Faculty not found", 404));
  }

  if (existingUser || existingTeacher) {
    await cleanupUploadedFile(req);
    return next(
      new ErrorHandler(
        "Teacher or user account already exists with this email or CNIC",
        400,
      ),
    );
  }

  let { userId, teacherId, password } = generateTeacherCredentials();
  while (await User.findOne({ userId })) {
    ({ userId, teacherId, password } = generateTeacherCredentials());
  }

  const user = await User.create({
    userId,
    email: normalizedEmail,
    password,
    role: "teacher",
  });

  let teacher;
  try {
    teacher = await Teacher.create({
      user: user._id,
      teacherId,
      name: name.trim(),
      email: normalizedEmail,
      phone: phone?.trim(),
      cnic: cnic?.trim(),
      qualification: qualification?.trim(),
      specialization: specialization?.trim(),
      designation,
      department,
      faculty,
      joiningDate,
      ...(req.uploadedFile ? { profilePicture: req.uploadedFile } : {}),
    });
  } catch (error) {
    await User.findByIdAndDelete(user._id);
    await cleanupUploadedFile(req);
    throw error;
  }

  const { subject, text, html } = teacherWelcomeTemplate(
    teacher.name,
    departmentDoc.departmentName,
    teacher.teacherId || teacherId,
    password,
  );

  await sendMail({
    to: normalizedEmail,
    subject,
    text,
    html,
  });

  const populatedTeacher = await Teacher.findById(teacher._id).populate(
    TEACHER_POPULATE,
  );

  return res
    .status(201)
    .json(
      new ApiResponse(
        201,
        { teacher: populatedTeacher },
        "Teacher created and credentials sent via email",
      ),
    );
});

export const getAllTeachers = AsyncHandler(async (req, res, next) => {
  const { status, department, faculty, designation, search } = req.query;
  const filter = {};

  if (status) filter.status = status;
  if (designation) filter.designation = designation;
  if (department && mongoose.isValidObjectId(department)) {
    filter.department = department;
  }
  if (faculty && mongoose.isValidObjectId(faculty)) {
    filter.faculty = faculty;
  }
  if (search) {
    const regex = new RegExp(search.trim(), "i");
    filter.$or = [{ name: regex }, { email: regex }, { teacherId: regex }];
  }

  const teachers = await Teacher.find(filter)
    .populate(TEACHER_POPULATE)
    .sort({ createdAt: -1 });

  return res
    .status(200)
    .json(
      new ApiResponse(200, { teachers }, "All teachers fetched successfully"),
    );
});

export const getSingleTeacher = AsyncHandler(async (req, res, next) => {
  const { id } = req.params;

  if (!mongoose.isValidObjectId(id)) {
    return next(new ErrorHandler("Invalid teacher ID", 400));
  }

  const teacher = await Teacher.findById(id).populate(TEACHER_POPULATE);

  if (!teacher) {
    return next(new ErrorHandler("Teacher not found", 404));
  }

  return res
    .status(200)
    .json(new ApiResponse(200, { teacher }, "Teacher fetched successfully"));
});

export const getMyTeacherProfile = AsyncHandler(async (req, res, next) => {
  const teacher = await Teacher.findOne({ user: req.user._id }).populate(
    TEACHER_POPULATE,
  );

  if (!teacher) {
    return next(new ErrorHandler("Teacher profile not found", 404));
  }

  return res
    .status(200)
    .json(
      new ApiResponse(200, { teacher }, "Teacher profile fetched successfully"),
    );
});

export const updateTeacher = AsyncHandler(async (req, res, next) => {
  const { id } = req.params;

  if (!mongoose.isValidObjectId(id)) {
    await cleanupUploadedFile(req);
    return next(new ErrorHandler("Invalid teacher ID", 400));
  }

  const teacher = await Teacher.findById(id);
  if (!teacher) {
    await cleanupUploadedFile(req);
    return next(new ErrorHandler("Teacher not found", 404));
  }

  if (
    req.user.role === "teacher" &&
    teacher.user.toString() !== req.user._id.toString()
  ) {
    await cleanupUploadedFile(req);
    return next(
      new ErrorHandler("You can only update your own teacher profile", 403),
    );
  }

  const allowedFields =
    req.user.role === "teacher"
      ? ["name", "phone", "qualification", "specialization"]
      : [
          "name",
          "phone",
          "cnic",
          "qualification",
          "specialization",
          "designation",
          "department",
          "faculty",
          "joiningDate",
        ];

  const updates = {};
  for (const field of allowedFields) {
    if (req.body?.[field] !== undefined) {
      updates[field] = req.body[field];
    }
  }

  if (updates.department) {
    if (!mongoose.isValidObjectId(updates.department)) {
      await cleanupUploadedFile(req);
      return next(new ErrorHandler("Invalid department ID", 400));
    }
    const departmentExists = await Department.exists({
      _id: updates.department,
    });
    if (!departmentExists) {
      await cleanupUploadedFile(req);
      return next(new ErrorHandler("Department not found", 404));
    }
  }

  if (updates.faculty) {
    if (!mongoose.isValidObjectId(updates.faculty)) {
      await cleanupUploadedFile(req);
      return next(new ErrorHandler("Invalid faculty ID", 400));
    }
    const facultyExists = await Faculty.exists({ _id: updates.faculty });
    if (!facultyExists) {
      await cleanupUploadedFile(req);
      return next(new ErrorHandler("Faculty not found", 404));
    }
  }

  const oldPublicId = teacher.profilePicture?.public_id;
  if (req.uploadedFile) {
    updates.profilePicture = req.uploadedFile;
  }

  const updatedTeacher = await Teacher.findByIdAndUpdate(
    id,
    { $set: updates },
    { new: true, runValidators: true },
  ).populate(TEACHER_POPULATE);

  if (req.uploadedFile && oldPublicId) {
    await deleteFromCloudinary(oldPublicId).catch(() => {});
  }

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { teacher: updatedTeacher },
        "Teacher updated successfully",
      ),
    );
});

export const updateTeacherStatus = AsyncHandler(async (req, res, next) => {
  const { id } = req.params;
  const { status } = req.body || {};

  if (!mongoose.isValidObjectId(id)) {
    return next(new ErrorHandler("Invalid teacher ID", 400));
  }

  if (!status || !VALID_STATUSES.includes(status)) {
    return next(
      new ErrorHandler(
        `Status must be one of: ${VALID_STATUSES.join(", ")}`,
        400,
      ),
    );
  }

  const teacher = await Teacher.findByIdAndUpdate(
    id,
    { $set: { status } },
    { new: true, runValidators: true },
  ).populate(TEACHER_POPULATE);

  if (!teacher) {
    return next(new ErrorHandler("Teacher not found", 404));
  }

  return res
    .status(200)
    .json(
      new ApiResponse(200, { teacher }, "Teacher status updated successfully"),
    );
});

export const getTeachersByDepartment = AsyncHandler(async (req, res, next) => {
  const { departmentId } = req.params;

  if (!mongoose.isValidObjectId(departmentId)) {
    return next(new ErrorHandler("Invalid department ID", 400));
  }

  const departmentExists = await Department.exists({ _id: departmentId });
  if (!departmentExists) {
    return next(new ErrorHandler("Department not found", 404));
  }

  const teachers = await Teacher.find({ department: departmentId })
    .populate(TEACHER_POPULATE)
    .sort({ createdAt: -1 });

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { teachers },
        "Department teachers fetched successfully",
      ),
    );
});

export const getTeachersByFaculty = AsyncHandler(async (req, res, next) => {
  const { facultyId } = req.params;

  if (!mongoose.isValidObjectId(facultyId)) {
    return next(new ErrorHandler("Invalid faculty ID", 400));
  }

  const facultyExists = await Faculty.exists({ _id: facultyId });
  if (!facultyExists) {
    return next(new ErrorHandler("Faculty not found", 404));
  }

  const teachers = await Teacher.find({ faculty: facultyId })
    .populate(TEACHER_POPULATE)
    .sort({ createdAt: -1 });

  return res
    .status(200)
    .json(
      new ApiResponse(200, { teachers }, "Faculty teachers fetched successfully"),
    );
});
