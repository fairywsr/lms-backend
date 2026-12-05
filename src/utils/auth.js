import jwt from "jsonwebtoken";
import User from "../modules/auth/authModel.js";
import ErrorHandler from "./apiError.js";
import { AsyncHandler } from "./asyncHandler.js";

const getTokenFromRequest = (req) => {
  if (req.cookies?.token) {
    return req.cookies.token;
  }

  if (req.headers?.cookie) {
    const tokenCookie = req.headers.cookie
      .split(";")
      .map((item) => item.trim())
      .find((item) => item.startsWith("token="));

    if (tokenCookie) {
      return decodeURIComponent(tokenCookie.slice("token=".length));
    }
  }

  const authHeader = req.headers?.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    return authHeader.slice(7).trim();
  }

  return null;
};

export const isAuthenticatedUser = AsyncHandler(async (req, res, next) => {
  const token = getTokenFromRequest(req);

  if (!token) {
    return next(new ErrorHandler("Please login", 401));
  }

  const secret = process.env.secretKey || process.env.JWT_SECRET;
  if (!secret) {
    return next(new ErrorHandler("JWT secretKey is not configured", 500));
  }

  const decodedData = jwt.verify(token, secret);
  const user = await User.findById(decodedData.id);

  if (!user) {
    return next(new ErrorHandler("User not found, invalid token", 401));
  }

  req.user = user;
  req.userRole = user.role;
  next();
});

export const authoriseRoles = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return next(new ErrorHandler("Please login", 401));
    }

    if (!roles.includes(req.user.role)) {
      return next(
        new ErrorHandler("You are not authorised to access this role", 403),
      );
    }

    next();
  };
};
