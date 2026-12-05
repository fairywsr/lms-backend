import User from "./authModel.js";
import { AsyncHandler } from "../../utils/asyncHandler.js";
import ApiResponse from "../../utils/apiResponse.js";
import ErrorHandler from "../../utils/apiError.js";

const sendTokenResponse = (res, statusCode, user, message) => {
  const token = user.getJWT();
  const userData = user.toObject();
  delete userData.password;

  return res
    .status(statusCode)
    .cookie("token", token, {
      httpOnly: true,
      expires: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    })
    .json(new ApiResponse(statusCode, { user: userData, token }, message));
};

export const loginUser = AsyncHandler(async (req, res, next) => {
  const { userId, password } = req.body;

  if (!userId || !password) {
    return next(
      new ErrorHandler("Please provide userId or email and password", 400),
    );
  }

  const user = await User.findOne({ userId }).select("+password");

  if (!user) {
    return next(new ErrorHandler("Invalid credentials", 401));
  }

  const isPasswordMatch = await user.comparePassword(password);
  if (!isPasswordMatch) {
    return next(new ErrorHandler("Invalid credentials", 401));
  }

  return sendTokenResponse(res, 200, user, "Login successful");
});

export const logoutUser = AsyncHandler(async (req, res, next) => {
  return res
    .status(200)
    .cookie("token", "", {
      httpOnly: true,
      expires: new Date(0),
    })
    .json(new ApiResponse(200, null, "Logged out successfully"));
});

export const myProfile = AsyncHandler(async (req, res, next) => {
  return res
    .status(200)
    .json(new ApiResponse(200, req.user, "Profile fetched successfully"));
});
