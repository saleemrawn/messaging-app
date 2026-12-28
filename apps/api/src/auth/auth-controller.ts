import type { CookieOptions, Request, Response } from "express";
import type { LoginInfo } from "../types/auth-types.ts";
import type { ApiResponse } from "../types/api-types.ts";
import type { CurrentUserResBody } from "../types/user-types.ts";
import {
  getUserByAccountId,
  getUserCredentialsByUsername,
} from "../user/user-repository.ts";
import { getAuthenticatedAccount } from "./auth-helpers.ts";
import { openDemo } from "../demo/demo-sign-in.ts";
import { SESSION_MAX_AGE_MS } from "./session-config.ts";
import {
  assertLoginAllowed,
  recordLoginFailure,
  recordLoginSuccess,
} from "../rate-limit/login-rate-limit.ts";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";

const JWT_SECRET = process.env.JWT_SECRET;
const TOKEN_COOKIE_NAME = "token";
const MS_PER_SECOND = 1000;

// Shared by login and logout: browsers only drop a cookie when it is cleared
// with the same attributes it was set with.
const TOKEN_COOKIE_OPTIONS: CookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
};

// Signs the caller in as the account: sets the cookie, and returns the token
// for clients that send it as a Bearer header instead.
const startSession = (res: Response, userAccountId: number): string => {
  if (!JWT_SECRET) {
    throw new Error("JWT_SECRET environment variable is required");
  }

  const token = jwt.sign({ userAccountId }, JWT_SECRET, {
    expiresIn: SESSION_MAX_AGE_MS / MS_PER_SECOND,
  });
  res.cookie(TOKEN_COOKIE_NAME, token, {
    ...TOKEN_COOKIE_OPTIONS,
    maxAge: SESSION_MAX_AGE_MS,
  });
  return token;
};

const login = async (
  req: Request<object, object, LoginInfo, object>,
  res: Response,
) => {
  const { username, password } = req.body;

  // The body is untrusted, so check the types as well as presence.
  if (
    typeof username !== "string" ||
    typeof password !== "string" ||
    !username ||
    !password
  ) {
    return res
      .status(400)
      .json({ success: false, message: "Username and password are required" });
  }

  // Outside the try below, whose catch would turn the 429 into a 500.
  await assertLoginAllowed(res, username, req.ip);

  try {
    const user = await getUserCredentialsByUsername(username);

    if (!user || !(await bcrypt.compare(password, user.password))) {
      await recordLoginFailure(username, req.ip);
      return res.status(401).json({
        success: false,
        message: "Invalid username or password, please try again!",
      });
    }

    await recordLoginSuccess(username, req.ip);

    const token = startSession(res, user.id);
    res
      .status(200)
      .json({ success: true, message: "Authentication Successful", token });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Internal Server Error" });
  }
};

// Public: signs anyone in to the shared demo account, which has no usable
// password. Clears what earlier visitors left if none can still be signed in.
// 404 until `npm run seed:demo` has created it.
const demoLogin = async (_req: Request, res: Response<ApiResponse<never>>) => {
  const demoAccountId = await openDemo();
  if (demoAccountId === null) {
    res.status(404).json({
      success: false,
      message: "The demo isn't available right now",
    });
    return;
  }

  startSession(res, demoAccountId);
  res.status(200).json({ success: true, message: "Authentication Successful" });
};

const getCurrentUser = async (
  req: Request,
  res: Response<ApiResponse<CurrentUserResBody>>,
) => {
  const { id, isDemo } = getAuthenticatedAccount(req);
  const user = await getUserByAccountId(id);

  if (!user) {
    res.status(404).json({ success: false, message: "User not found" });
    return;
  }

  res.status(200).json({ success: true, data: { ...user, isDemo } });
};

// Public and idempotent so a client with an expired token can still log out.
const logout = (_req: Request, res: Response<ApiResponse<never>>) => {
  res
    .clearCookie(TOKEN_COOKIE_NAME, TOKEN_COOKIE_OPTIONS)
    .status(200)
    .json({ success: true, message: "Logged out" });
};

export { login, demoLogin, logout, getCurrentUser };
