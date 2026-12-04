import ErrorHandler from "../../utils/apiError.js";
import ApiResponse from "../../utils/apiResponse.js";
import { AsyncHandler } from "../../utils/asyncHandler.js";
import Student from "./studentModel.js";

// for student Api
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
