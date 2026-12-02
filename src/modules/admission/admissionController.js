import Admission from "./admissionModel.js";
import { AsyncHandler } from "../../utils/asyncHandler.js";
import ApiResponse from "../../utils/apiResponse.js";
import ErrorHandler from "../../utils/apiError.js";

export const newAdmission = AsyncHandler(async (req, res, next) => {
  const {
    applicantName,
    applicantEmail,
    applicantCnic,
    matricObtainedMarks,
    matricTotalMarks,
    fscObtainedMarks,
    fscTotalMarks,
    studyProgram,
  } = req.body;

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
    return next(new ErrorHandler("All fields are required", 400));
  }

  const isApplicationAlreadyExist = await Admission.findOne({
    $or: [{ applicantEmail }, { applicantCnic }],
  });

  if (isApplicationAlreadyExist) {
    return next(new ErrorHandler(`Applicantion is in process please wait`));
  }
  const cleanedCnic = String(applicantCnic).replaceAll("-", "").trim();
  if (!/^\d{13}$/.test(cleanedCnic)) {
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
    return next(new ErrorHandler("Please provide valid marks", 400));
  }

  const fscPercentage = (fscObtained / fscTotal) * 100;
  const eligibilityStatus = fscPercentage > 60 ? "eligible" : "not_eligible";

  const admission = await Admission.create({
    applicantName,
    applicantEmail,
    applicantCnic: cleanedCnic,
    matricObtainedMarks: matricObtained,
    matricTotalMarks: matricTotal,
    fscObtainedMarks: fscObtained,
    fscTotalMarks: fscTotal,
    studyProgram,
    eligibilityStatus,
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
