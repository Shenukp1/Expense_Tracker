// The purpose of this file is to render the invite-gated registration form and sign new users in.

import { FormEvent, useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { ApiError } from "../api/client";
import { useAuth } from "../context/AuthContext";

interface LocationState {
  from?: {
    pathname?: string;
  };
}

// Reject `//` protocol-relative paths to prevent open redirects after registration.
const getRedirectTarget = (state: unknown): string => {
  const pathname = (state as LocationState | null)?.from?.pathname;
  if (
    typeof pathname === "string" &&
    pathname.startsWith("/") &&
    !pathname.startsWith("//") &&
    pathname !== "/login" &&
    pathname !== "/register"
  ) {
    return pathname;
  }
  return "/";
};

export const RegisterPage = () => {
  const { user, isLoading, register } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const redirectTarget = getRedirectTarget(location.state);

  if (!isLoading && user) {
    return <Navigate to={redirectTarget} replace />;
  }

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);

    const trimmedUsername = username.trim();
    const trimmedInvite = inviteCode.trim();

    if (!trimmedUsername) {
      setError("Choose a username.");
      return;
    }

    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }

    if (!trimmedInvite) {
      setError("Enter your invite code.");
      return;
    }

    setIsSubmitting(true);
    try {
      await register({
        username: trimmedUsername,
        password,
        inviteCode: trimmedInvite,
      });
      navigate(redirectTarget, { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("Unable to create account right now. Please try again.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-dvh bg-canvas text-text font-sans flex items-center justify-center px-4 py-8 pt-safe pb-safe">
      <div className="w-full max-w-md flex flex-col gap-6">
        <header className="flex flex-col items-center gap-2.5 text-center">
          <div className="flex items-center gap-2.5 pb-2">
            <span
              aria-hidden="true"
              className="w-2.5 h-2.5 rounded-full bg-accent shrink-0"
            />
            <span className="text-sm font-semibold tracking-tight text-text-soft">
              budget tracker
            </span>
          </div>
          <h1 className="text-3xl font-semibold text-text tracking-tight leading-tight">
            Create account.
          </h1>
          <p className="text-xs sm:text-sm text-text-muted">
            Register with your household invite code to get started.
          </p>
        </header>

        <form
          onSubmit={handleSubmit}
          noValidate
          className="bg-surface border border-border rounded-2xl p-6 sm:p-8 flex flex-col gap-5"
        >
          {error && (
            <div
              role="alert"
              className="bg-danger-soft border border-danger-border text-danger rounded-lg px-4 py-3 text-sm"
            >
              {error}
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="register-username"
              className="font-mono text-[11px] font-medium uppercase tracking-wider text-text-muted"
            >
              Username
            </label>
            <input
              id="register-username"
              type="text"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              disabled={isSubmitting}
              placeholder="alex"
              className="w-full text-base sm:text-sm min-h-11 rounded-lg border border-border-strong bg-field px-3.5 py-2.5 text-text placeholder:text-text-faint focus:outline-none focus:border-accent-text focus:ring-2 focus:ring-accent/25 transition-colors disabled:opacity-60"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="register-password"
              className="font-mono text-[11px] font-medium uppercase tracking-wider text-text-muted"
            >
              Password
            </label>
            <input
              id="register-password"
              type="password"
              autoComplete="new-password"
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={isSubmitting}
              placeholder="Enter a password"
              className="w-full text-base sm:text-sm min-h-11 rounded-lg border border-border-strong bg-field px-3.5 py-2.5 text-text placeholder:text-text-faint focus:outline-none focus:border-accent-text focus:ring-2 focus:ring-accent/25 transition-colors disabled:opacity-60"
            />
            <span className="text-xs text-text-muted">
              Minimum 8 characters
            </span>
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="register-invite"
              className="font-mono text-[11px] font-medium uppercase tracking-wider text-text-muted"
            >
              Invite Code
            </label>
            <input
              id="register-invite"
              type="text"
              autoComplete="one-time-code"
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value)}
              disabled={isSubmitting}
              placeholder="Enter invite code"
              className="w-full text-base sm:text-sm min-h-11 rounded-lg border border-border-strong bg-field px-3.5 py-2.5 text-text placeholder:text-text-faint focus:outline-none focus:border-accent-text focus:ring-2 focus:ring-accent/25 transition-colors disabled:opacity-60 font-mono"
            />
          </div>

          <button
            type="submit"
            disabled={isSubmitting || isLoading}
            className="min-h-11 w-full rounded-lg bg-accent hover:bg-accent-hover active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text disabled:opacity-60 disabled:cursor-not-allowed text-accent-fg text-sm font-semibold transition-colors cursor-pointer"
          >
            {isSubmitting ? "Creating account…" : "Create account"}
          </button>

          <p className="text-center text-xs sm:text-sm text-text-muted">
            Already have an account?{" "}
            <Link
              to="/login"
              className="font-medium text-accent-text underline underline-offset-4 hover:text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text rounded-sm"
            >
              Sign in
            </Link>
          </p>
        </form>
      </div>
    </div>
  );
};

export default RegisterPage;
