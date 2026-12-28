import type { NextFunction, Request, Response } from "express";
import { getAuthenticatedAccount } from "../auth/auth-helpers.ts";
import { HttpError } from "../lib/http-error.ts";

const HTTP_FORBIDDEN = 403;

// Blocks the shared demo account from what would affect every other visitor
// (its profile and password) or let anyone publish files. Goes after
// requireAuth.
const forbidDemo = <Params>(
  req: Request<Params>,
  _res: Response,
  next: NextFunction,
): void => {
  if (getAuthenticatedAccount(req).isDemo) {
    throw new HttpError(HTTP_FORBIDDEN, "This isn't available in the demo");
  }
  next();
};

export { forbidDemo };
