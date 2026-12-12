import mongoose from "mongoose";
import Admission from "./admissionModel.js";
import User from "../auth/authModel.js";
import Student from "../student/studentModel.js";
import { AsyncHandler } from "../../utils/asyncHandler.js";
import ApiResponse from "../../utils/apiResponse.js";
import ErrorHandler from "../../utils/apiError.js";
import { sendMail } from "../../middlewares/sendMail.js";
import { generateCredentials } from "../../middlewares/generateCredentials.js";
import { deleteFromCloudinary } from "../../middlewares/upload.js";
import {
  approveAdmissionTemplate,
  rejectAdmissionTemplate,
  welcomeAdmissionTemplate,
} from "../../middlewares/emailTemplates.js";

// new admission Api --students
export const newAdmission = AsyncHandler(async (req, res, next) => {
  const cleanupUploadedFile = async () => {
    if (req.uploadedFile?.public_id) {
      await deleteFromCloudinary(req.uploadedFile.public_id).catch(() => {});
    }
  };

  const {
    applicantName,
    applicantEmail,
    applicantCnic,
    matricObtainedMarks,
    matricTotalMarks,
    fscObtainedMarks,
    fscTotalMarks,
    studyProgram,
  } = req.body || {};

  if (!req.uploadedFile) {
    return next(new ErrorHandler("Profile picture is required", 400));
  }

  if (
    !applicantName ||
    !applicantEmail ||
    !applicantCnic ||
    matricObtainedMarks === undefined ||
    matricTotalMarks === undefined ||
    fscObtainedMarks === undefined ||
    fscTotalMarks === undefined ||
    !studyProgram
  ) {
    await cleanupUploadedFile();
    return next(new ErrorHandler("All fields are required", 400));
  }

  const isApplicationAlreadyExist = await Admission.findOne({
    $or: [{ applicantEmail }, { applicantCnic }],
  });

  if (isApplicationAlreadyExist) {
    await cleanupUploadedFile();
    return next(
      new ErrorHandler(`Applicantion is in process please wait`, 400),
    );
  }
  const cleanedCnic = String(applicantCnic).replaceAll("-", "").trim();
  if (!/^\d{13}$/.test(cleanedCnic)) {
    await cleanupUploadedFile();
    return next(new ErrorHandler("CNIC must be exactly 13 digits", 400));
  }

  const matricObtained = Number(matricObtainedMarks);
  const matricTotal = Number(matricTotalMarks);
  const fscObtained = Number(fscObtainedMarks);
  const fscTotal = Number(fscTotalMarks);

  if (
    Number.isNaN(matricObtained) ||
    Number.isNaN(matricTotal) ||
    Number.isNaN(fscObtained) ||
    Number.isNaN(fscTotal) ||
    matricTotal <= 0 ||
    fscTotal <= 0 ||
    matricObtained < 0 ||
    fscObtained < 0 ||
    matricObtained > matricTotal ||
    fscObtained > fscTotal
  ) {
    await cleanupUploadedFile();
    return next(new ErrorHandler("Please provide valid marks", 400));
  }

  const fscPercentage = (fscObtained / fscTotal) * 100;
  const eligibilityStatus = fscPercentage > 60 ? "eligible" : "not_eligible";

  let admission;
  try {
    admission = await Admission.create({
      applicantName,
      applicantEmail,
      applicantCnic: cleanedCnic,
      matricObtainedMarks: matricObtained,
      matricTotalMarks: matricTotal,
      fscObtainedMarks: fscObtained,
      fscTotalMarks: fscTotal,
      studyProgram,
      profilePicture: req.uploadedFile,
      eligibilityStatus,
    });
  } catch (error) {
    await cleanupUploadedFile();
    throw error;
  }

  const { subject, text, html } = welcomeAdmissionTemplate(
    admission.applicantName,
    admission.studyProgram,
  );
  await sendMail({
    to: admission.applicantEmail,
    subject,
    text,
    html,
  });

  const message =
    eligibilityStatus === "eligible"
      ? "Admission application submitted. Applicant is eligible."
      : "Admission application submitted. Applicant is not eligible.";

  return res.status(201).json(
    new ApiResponse(
      201,
      {
        admission,
        fscPercentage: Number(fscPercentage.toFixed(2)),
      },
      message,
    ),
  );
});
// admission status api--students
export const admissionStatus = AsyncHandler(async (req, res, next) => {
  const { id } = req.params;

  if (!mongoose.isValidObjectId(id)) {
    return next(new ErrorHandler("Invalid application ID", 400));
  }

  const admission = await Admission.findById(id);

  if (!admission) {
    return next(new ErrorHandler("Application not found", 404));
  }

  const message =
    admission.eligibilityStatus === "not_eligible"
      ? "You are not eligible"
      : `Application status is ${admission.eligibilityStatus}`;

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { eligibilityStatus: admission.eligibilityStatus },
        message,
      ),
    );
});
// all admission for admin
export const allAdmissions = AsyncHandler(async (req, res, next) => {
  const admissions = await Admission.find().sort({ createdAt: -1 });

  if (admissions.length === 0) {
    return next(new ErrorHandler("Admissions not found", 404));
  }

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { admissions },
        "All admissions fetched successfully",
      ),
    );
});
// admission details api-admin
export const admissionDetails = AsyncHandler(async (req, res, next) => {
  const { id } = req.body;
  const admissionDetail = await Admission.findById(id);

  if (!admissionDetail) {
    return next(new ErrorHandler("application not found", 404));
  }

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { admissionDetail },
        "Application details fetched successfully",
      ),
    );
});

export const updateApplication = AsyncHandler(async (req, res, next) => {
  const { id } = req.params;
  console.log(id);
  if (!id) {
    return next(new ErrorHandler("id not found", 404));
  }
  const application = await Admission.findByIdAndUpdate(
    id,
    { $set: req.body },
    {
      runValidators: true,
      new: true,
    },
  );

  if (!application) {
    return next(new ErrorHandler("application not found", 404));
  }
  console.log(application);

  return res
    .status(200)
    .json(
      new ApiResponse(200, { application }, "Application updated successfully"),
    );
});

export const approveAdmission = AsyncHandler(async (req, res, next) => {
  const { id } = req.params;

  if (!mongoose.isValidObjectId(id)) {
    return next(new ErrorHandler("Invalid application ID", 400));
  }

  const admission = await Admission.findById(id);

  if (!admission) {
    return next(new ErrorHandler("application not found", 404));
  }

  if (admission.eligibilityStatus === "approve") {
    return next(new ErrorHandler("application status already approve", 400));
  }

  const existingUser = await User.findOne({ email: admission.applicantEmail });
  if (existingUser) {
    return next(
      new ErrorHandler("User account already exists for this email", 400),
    );
  }

  const existingStudent = await Student.findOne({ admission: admission._id });
  if (existingStudent) {
    return next(
      new ErrorHandler("Student record already exists for this admission", 400),
    );
  }

  let { userId, password } = generateCredentials();
  while (await User.findOne({ userId })) {
    ({ userId, password } = generateCredentials());
  }

  const user = await User.create({
    userId,
    email: admission.applicantEmail,
    password,
    role: "student",
  });

  let student;
  try {
    student = await Student.create({
      user: user._id,
      admission: admission._id,
      studentId: userId,
      department: req.body?.department || new mongoose.Types.ObjectId(),
      program: req.body?.program || new mongoose.Types.ObjectId(),
      profilePicture: admission.profilePicture || undefined,
    });
  } catch (error) {
    await User.findByIdAndDelete(user._id);
    throw error;
  }

  admission.eligibilityStatus = "approve";
  await admission.save();

  if (admission.eligibilityStatus === "approve") {
    const { subject, text, html } = approveAdmissionTemplate(
      admission.applicantName,
      admission.studyProgram,
      userId,
      password,
    );
    await sendMail({
      to: admission.applicantEmail,
      subject,
      text,
      html,
    });
  }

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { admission, student },
        "status approved successfuly",
      ),
    );
});

export const rejectAdmission = AsyncHandler(async (req, res, next) => {
  const { id } = req.params;

  if (!mongoose.isValidObjectId(id)) {
    return next(new ErrorHandler("Invalid application ID", 400));
  }

  const application = await Admission.findById(id);

  if (!application) {
    return next(new ErrorHandler("Application not found", 404));
  }

  if (application.eligibilityStatus === "reject") {
    return next(new ErrorHandler("Application already rejected", 400));
  }

  application.eligibilityStatus = "reject";
  await application.save();

  if (application.eligibilityStatus === "reject") {
    const { subject, text, html } = rejectAdmissionTemplate(
      application.applicantName,
      application.studyProgram,
    );
    await sendMail({
      to: application.applicantEmail,
      subject,
      text,
      html,
    });
  }

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { application },
        "Application rejected successfully",
      ),
    );
});
