import ErrorHandler from "../../utils/apiError.js";
import ApiResponse from "../../utils/apiResponse.js";
import { AsyncHandler } from "../../utils/asyncHandler.js";
import Student from "./studentModel.js";

//Api for student -getProfile
export const studentProfile = AsyncHandler(async (req, res, next) => {
  const { id } = req.params;

  if (!id) {
    return next(new ErrorHandler("Id not Found", 404));
  }

  const studentDetails = await Student.findOne({ studentId: id }).select(
    "-_id -admission -user",
  );
  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        studentDetails,
        "Student profile fetched successfully",
      ),
    );
});

// Api for admin -allStudents
export const allStudents = AsyncHandler(async (req, res, next) => {
  const [students] = await Student.find();

  if (students.length === 0) {
    return next(new ErrorHandler("students not found", 404));
  }

  return res
    .status(200)
    .json(new ApiResponse(200, students, "all students fetched successfully"));
});

// Api for admin -studentDetail
export const studentDetail = AsyncHandler(async (req, res, next) => {
  const { id } = req.params;
  console.log(id);
  if (!id) {
    return next(new ErrorHandler("invalid Id", 404));
  }

  const studentDetails = await Student.findById(id);

  if (!studentDetails) {
    return next(new ErrorHandler("student data not found", 404));
  }
  console.log(studentDetails);
  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        studentDetails,
        "student details fetched successfully",
      ),
    );
});

// Api for student -updateProfile
export const updateProfile = AsyncHandler(async (req, res, next) => {
  const { id } = req.params;

  if (!id) {
    return next(ErrorHandler("Id not found", 404));
  }
  const studentDetails = await Student.findByIdAndUpdate(id, req.body, {
    runValidators: true,
    new: true,
  });
  return res
    .status(200)
    .json(
      new ApiResponse(200, { studentDetails }, "student updated successfully"),
    );
});

// Api for Admin change student status
export const updateStudentStatus = AsyncHandler(async (req, res, next) => {
  const { id } = req.params;
  const { status } = req.body;
  const student = await Student.findByIdAndUpdate(id);
  if (!student) {
    return next(new ErrorHandler("student not found", 404));
  }

  student.status = status;
  await student.save();

  return res
    .status(200)
    .json(new ApiResponse(200, student, "student status updated sucessfully"));
});

// Api for Admin change student department
export const updateStudentDepartment = AsyncHandler(async (req, res, next) => {
  const { id } = req.params;
  const { department } = req.body;
  const student = await Student.findByIdAndUpdate(id);
  if (!student) {
    return next(new ErrorHandler("student not found", 404));
  }

  student.department = department;
  await student.save();

  return res
    .status(200)
    .json(
      new ApiResponse(200, student, "student department change sucessfully"),
    );
});

// Api for Admin change student program
export const updateStudentProgram = AsyncHandler(async (req, res, next) => {
  const { id } = req.params;
  const { program } = req.body;
  const student = await Student.findByIdAndUpdate(id);
  if (!student) {
    return next(new ErrorHandler("student not found", 404));
  }

  student.program = program;
  await student.save();

  return res
    .status(200)
    .json(new ApiResponse(200, student, "student program change sucessfully"));
});

// Api for Admin delete student record
export const deleteStudentRecord = AsyncHandler(async (req, res, next) => {
  const { id } = req.params;

  if (!id) {
    return next(new ErrorHandler("Id not found", 404));
  }

  const studentRecord = await Student.findByIdAndDelete(id);

  return res
    .status(200)
    .json(new ApiResponse(200, studentRecord, "student deleted successfully"));
});

// GET	/students/:id/academic-record	View academic history
