interface User {
  id: number;
  username: string;
  firstName: string;
  lastName: string;
  email: string;
  // Relative to the API base; null shows initials.
  avatarUrl: string | null;
  // The shared demo account, which can't change its profile or send images.
  // Only sent for the current user.
  isDemo?: boolean;
}

interface LoginCredentials {
  username: string;
  password: string;
}

interface SignupDetails extends LoginCredentials {
  firstName: string;
  lastName: string;
  email: string;
}

// Which form the /login page shows.
type AuthMode = "signup" | "login";

// Router navigation state for /login, e.g. to open on the login form after logout.
interface LoginPageState {
  mode: AuthMode;
}

export type { User, LoginCredentials, SignupDetails, AuthMode, LoginPageState };
