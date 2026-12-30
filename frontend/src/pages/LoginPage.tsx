// The purpose of this file is to render the sign-in form and redirect users back to their intended route.

import { FormEvent, useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { ApiError } from "../api/client";
import { useAuth } from "../context/AuthContext";

interface LocationState {
  from?: {
    pathname?: string;
  };
}

// Reject `//` protocol-relative paths to prevent open redirects after login.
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

export const LoginPage = () => {
  const { user, isLoading, login } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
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
    if (!trimmedUsername || !password) {
      setError("Enter both your username and password.");
      return;
    }

    setIsSubmitting(true);
    try {
      await login({ username: trimmedUsername, password });
      navigate(redirectTarget, { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("Unable to sign in right now. Please try again.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-dvh bg-cream text-ink font-sans flex items-center justify-center px-4 py-8 pt-safe pb-safe">
      <div className="w-full max-w-md flex flex-col gap-6">
        <header className="flex flex-col items-center gap-1.5 text-center">
          <span className="font-serif italic text-sm text-stone-muted">
            budget tracker
          </span>
          <h1 className="font-serif text-3xl sm:text-4xl text-ink tracking-tight">
            Welcome back.
          </h1>
          <p className="text-xs sm:text-sm text-stone-muted">
            Sign in to view your budgets and cash flow.
          </p>
        </header>

        <form
          onSubmit={handleSubmit}
          noValidate
          className="bg-ivory border border-sand rounded-2xl p-6 sm:p-8 flex flex-col gap-5"
        >
          {error && (
            <div
              role="alert"
              className="bg-terracotta-soft border border-terracotta-border text-terracotta rounded-xl px-4 py-3 text-sm"
            >
              {error}
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="login-username"
              className="text-xs font-medium uppercase tracking-wider text-stone-muted"
            >
              Username
            </label>
            <input
              id="login-username"
              type="text"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              disabled={isSubmitting}
              placeholder="alex"
              className="w-full min-h-11 rounded-xl border border-sand-strong bg-cream/40 px-3.5 py-2.5 text-sm text-ink placeholder:text-stone-faint focus:outline-none focus:border-ink transition-colors disabled:opacity-60"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="login-password"
              className="text-xs font-medium uppercase tracking-wider text-stone-muted"
            >
              Password
            </label>
            <input
              id="login-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={isSubmitting}
              placeholder="Your password"
              className="w-full min-h-11 rounded-xl border border-sand-strong bg-cream/40 px-3.5 py-2.5 text-sm text-ink placeholder:text-stone-faint focus:outline-none focus:border-ink transition-colors disabled:opacity-60"
            />
          </div>

          <button
            type="submit"
            disabled={isSubmitting || isLoading}
            className="min-h-11 w-full rounded-full bg-ink hover:bg-ink-soft disabled:opacity-60 disabled:cursor-not-allowed text-ivory text-sm font-medium transition-colors cursor-pointer"
          >
            {isSubmitting ? "Signing in…" : "Sign in"}
          </button>

          <p className="text-center text-xs sm:text-sm text-stone-muted">
            Need an account?{" "}
            <Link
              to="/register"
              className="font-medium text-ink underline underline-offset-4 hover:text-ink-soft"
            >
              Register
            </Link>
          </p>
        </form>
      </div>
    </div>
  );
};

export default LoginPage;
