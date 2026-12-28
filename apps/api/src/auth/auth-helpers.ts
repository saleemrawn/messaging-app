interface AuthenticatedRequest {
  user?: Express.User;
}

const getAuthenticatedAccount = (req: AuthenticatedRequest): Express.User => {
  if (!req.user) {
    throw new Error(
      "No authenticated user on request. Is requireAuth applied to this route?",
    );
  }

  return req.user;
};

const getAuthenticatedUserAccountId = (req: AuthenticatedRequest): number =>
  getAuthenticatedAccount(req).id;

export { getAuthenticatedAccount, getAuthenticatedUserAccountId };
