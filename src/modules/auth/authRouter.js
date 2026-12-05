import { Router } from "express";
import { loginUser, logoutUser, myProfile } from "./authController.js";
import { isAuthenticatedUser } from "../../utils/auth.js";

const authRouter = Router();
authRouter.post("/login", loginUser);
authRouter.get("/logout", logoutUser);
authRouter.get("/me", isAuthenticatedUser, myProfile);

export default authRouter;
