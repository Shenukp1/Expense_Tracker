// The purpose of this file is to manage display currency, categories, CSV tools, password changes, and active sessions.
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import {
  changePassword,
  updateCurrency,
  type CurrencyCode,
} from "../api/auth";
import { ApiError } from "../api/client";
import {
  createCategory,
  deleteCategory,
  listCategories,
  renameCategory,
  type CategoryDto,
} from "../api/settings";
import { CsvImportExportModal } from "../components/CsvImportExportModal";
import { Card } from "../components/ui/Card";
import { useAuth } from "../context/AuthContext";

export const SettingsPage = () => {
  const { user, setUser, logout, logoutAll } = useAuth();
  const navigate = useNavigate();

  const [currencyPending, setCurrencyPending] = useState(false);
  const [currencyNotice, setCurrencyNotice] = useState<string | null>(null);
  const [currencyError, setCurrencyError] = useState<string | null>(null);

  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(
    null,
  );
  const [editingName, setEditingName] = useState("");
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [categoryBusy, setCategoryBusy] = useState(false);

  const [isCsvModalOpen, setIsCsvModalOpen] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordPending, setPasswordPending] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordNotice, setPasswordNotice] = useState<string | null>(null);

  const [pendingAction, setPendingAction] = useState<"logout" | "all" | null>(
    null,
  );
  const [sessionError, setSessionError] = useState<string | null>(null);

  const loadCategories = useCallback(async () => {
    setCategoriesLoading(true);
    setCategoryError(null);
    try {
      const items = await listCategories();
      setCategories(Array.isArray(items) ? items : []);
    } catch (err) {
      setCategoryError(
        err instanceof ApiError
          ? err.message
          : "Unable to load categories right now.",
      );
    } finally {
      setCategoriesLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    const fetchCategories = async () => {
      try {
        const items = await listCategories();
        if (!cancelled) {
          setCategories(Array.isArray(items) ? items : []);
          setCategoryError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setCategoryError(
            err instanceof ApiError
              ? err.message
              : "Unable to load categories right now.",
          );
        }
      } finally {
        if (!cancelled) {
          setCategoriesLoading(false);
        }
      }
    };

    void fetchCategories();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleCurrencyChange = async (nextCurrency: CurrencyCode) => {
    // IMPORTANT_NOTE(shenukp1) Dec 30, 2026:
    // Switching USD/CAD updates display formatting only; stored amounts are never FX-converted.
    if (!user || user.currencyCode === nextCurrency || currencyPending) return;
    setCurrencyError(null);
    setCurrencyNotice(null);
    setCurrencyPending(true);
    try {
      const updated = await updateCurrency(nextCurrency);
      setUser(updated);
      setCurrencyNotice(`Display currency switched to ${updated.currencyCode}.`);
    } catch (err) {
      setCurrencyError(
        err instanceof ApiError
          ? err.message
          : "Unable to update currency right now.",
      );
    } finally {
      setCurrencyPending(false);
    }
  };

  const handleAddCategory = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = newCategoryName.trim();
    if (!trimmed) {
      setCategoryError("Enter a category name.");
      return;
    }

    setCategoryError(null);
    setCategoryBusy(true);
    try {
      const created = await createCategory(trimmed);
      setCategories((prev) =>
        [...prev, created].sort((a, b) => a.name.localeCompare(b.name)),
      );
      setNewCategoryName("");
    } catch (err) {
      setCategoryError(
        err instanceof ApiError
          ? err.message
          : "Unable to create category right now.",
      );
    } finally {
      setCategoryBusy(false);
    }
  };

  const startEditingCategory = (category: CategoryDto) => {
    setEditingCategoryId(category.id);
    setEditingName(category.name);
    setCategoryError(null);
  };

  const handleSaveCategoryRename = async (id: string) => {
    const trimmed = editingName.trim();
    if (!trimmed) {
      setCategoryError("Category name cannot be empty.");
      return;
    }

    setCategoryError(null);
    setCategoryBusy(true);
    try {
      const updated = await renameCategory(id, trimmed);
      setCategories((prev) =>
        prev
          .map((item) => (item.id === id ? updated : item))
          .sort((a, b) => a.name.localeCompare(b.name)),
      );
      setEditingCategoryId(null);
      setEditingName("");
    } catch (err) {
      setCategoryError(
        err instanceof ApiError
          ? err.message
          : "Unable to rename category right now.",
      );
    } finally {
      setCategoryBusy(false);
    }
  };

  const handleDeleteCategory = async (id: string) => {
    setCategoryError(null);
    setCategoryBusy(true);
    try {
      await deleteCategory(id);
      setCategories((prev) => prev.filter((item) => item.id !== id));
      if (editingCategoryId === id) {
        setEditingCategoryId(null);
        setEditingName("");
      }
    } catch (err) {
      setCategoryError(
        err instanceof ApiError
          ? err.message
          : "Unable to delete category right now.",
      );
    } finally {
      setCategoryBusy(false);
    }
  };

  const handlePasswordSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setPasswordError(null);
    setPasswordNotice(null);

    if (!currentPassword || !newPassword) {
      setPasswordError("Enter both your current and new password.");
      return;
    }

    if (newPassword.length < 8) {
      setPasswordError("New password must be at least 8 characters.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordError("New passwords do not match.");
      return;
    }

    setPasswordPending(true);
    try {
      await changePassword({ currentPassword, newPassword });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordNotice("Password updated. Other devices were signed out.");
    } catch (err) {
      setPasswordError(
        err instanceof ApiError
          ? err.message
          : "Unable to update password right now.",
      );
    } finally {
      setPasswordPending(false);
    }
  };

  const handleLogout = async () => {
    setSessionError(null);
    setPendingAction("logout");
    try {
      await logout();
      navigate("/login", { replace: true });
    } catch (err) {
      setSessionError(
        err instanceof ApiError
          ? err.message
          : "Unable to log out right now. Please try again.",
      );
      setPendingAction(null);
    }
  };

  const handleLogoutAll = async () => {
    setSessionError(null);
    setPendingAction("all");
    try {
      await logoutAll();
      navigate("/login", { replace: true });
    } catch (err) {
      setSessionError(
        err instanceof ApiError
          ? err.message
          : "Unable to log out all devices right now. Please try again.",
      );
      setPendingAction(null);
    }
  };

  const isSessionBusy = pendingAction !== null;
  const activeCurrency = user?.currencyCode ?? "USD";

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1.5">
        <h1 className="font-serif text-3xl sm:text-4xl text-ink tracking-tight">
          Settings.
        </h1>
        <p className="text-xs sm:text-sm text-stone-muted">
          Display currency, categories, CSV tools, and account security
        </p>
      </header>

      <main className="flex flex-col gap-4">
        <section className="bg-ivory border border-sand rounded-2xl p-5 sm:p-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-col gap-0.5">
            <span className="uppercase tracking-widest text-[11px] font-medium text-stone-muted">
              Signed in as
            </span>
            <span className="font-serif text-xl text-ink">
              {user?.username ?? "—"}
            </span>
          </div>

          <span className="px-3 py-1 rounded-full bg-cream-subtle border border-sand text-xs font-medium tracking-wider text-ink-soft">
            {activeCurrency}
          </span>
        </section>

        <Card
          title="Display Currency"
          subtitle="Display only — no FX conversion is applied to stored amounts."
        >
          <div className="flex flex-col gap-3">
            <div
              role="group"
              aria-label="Display currency"
              className="inline-flex w-fit rounded-full border border-sand bg-cream-subtle p-1 gap-1"
            >
              {(["USD", "CAD"] as const).map((code) => {
                const selected = activeCurrency === code;
                return (
                  <button
                    key={code}
                    type="button"
                    aria-pressed={selected}
                    disabled={currencyPending}
                    onClick={() => void handleCurrencyChange(code)}
                    className={`min-h-10 px-5 py-2 rounded-full text-sm font-medium transition-colors cursor-pointer disabled:opacity-60 ${
                      selected
                        ? "bg-ink text-ivory"
                        : "text-ink-soft hover:bg-sand/50"
                    }`}
                  >
                    {code}
                  </button>
                );
              })}
            </div>

            {currencyError && (
              <div
                role="alert"
                className="bg-terracotta-soft border border-terracotta-border text-terracotta rounded-xl px-4 py-2.5 text-sm"
              >
                {currencyError}
              </div>
            )}
            {currencyNotice && (
              <div
                role="status"
                className="bg-olive-soft border border-olive-border text-olive rounded-xl px-4 py-2.5 text-sm"
              >
                {currencyNotice}
              </div>
            )}
          </div>
        </Card>

        <Card
          title="Categories"
          subtitle="Deleting a category keeps existing transactions as uncategorized."
        >
          <div className="flex flex-col gap-4">
            <form
              onSubmit={(event) => void handleAddCategory(event)}
              className="flex flex-col sm:flex-row gap-2.5"
            >
              <input
                type="text"
                aria-label="New category name"
                placeholder="Add category (e.g. Pets)"
                value={newCategoryName}
                onChange={(event) => setNewCategoryName(event.target.value)}
                className="flex-1 min-h-11 rounded-xl border border-sand bg-cream-subtle/60 px-3.5 py-2 text-sm text-ink placeholder:text-stone-faint"
              />
              <button
                type="submit"
                disabled={categoryBusy}
                className="min-h-11 px-5 py-2.5 rounded-full bg-ink hover:bg-ink-soft disabled:opacity-60 text-ivory text-sm font-medium transition-colors cursor-pointer"
              >
                Add Category
              </button>
            </form>

            {categoryError && (
              <div
                role="alert"
                className="bg-terracotta-soft border border-terracotta-border text-terracotta rounded-xl px-4 py-2.5 text-sm"
              >
                {categoryError}
              </div>
            )}

            {categoriesLoading ? (
              <p className="text-sm text-stone-muted">Loading categories…</p>
            ) : categories.length === 0 ? (
              <p className="text-sm text-stone-muted">
                No categories yet. Add one above.
              </p>
            ) : (
              <ul className="flex flex-col gap-2">
                {categories.map((category) => {
                  const isEditing = editingCategoryId === category.id;
                  return (
                    <li
                      key={category.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sand bg-cream-subtle/40 px-3.5 py-2.5"
                    >
                      {isEditing ? (
                        <div className="flex flex-wrap items-center gap-2 w-full">
                          <input
                            type="text"
                            aria-label="Rename category"
                            value={editingName}
                            onChange={(event) =>
                              setEditingName(event.target.value)
                            }
                            className="flex-1 min-w-40 min-h-9 rounded-lg border border-sand bg-ivory px-3 py-1.5 text-sm text-ink"
                          />
                          <button
                            type="button"
                            disabled={categoryBusy}
                            onClick={() =>
                              void handleSaveCategoryRename(category.id)
                            }
                            className="min-h-9 px-3.5 py-1.5 rounded-full bg-ink text-ivory text-xs font-medium cursor-pointer"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCategoryId(null);
                              setEditingName("");
                            }}
                            className="min-h-9 px-3.5 py-1.5 rounded-full border border-sand bg-ivory text-ink-soft text-xs font-medium cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <>
                          <span className="text-sm text-ink font-medium">
                            {category.name}
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => startEditingCategory(category)}
                              className="min-h-9 px-3 py-1 rounded-full border border-sand bg-ivory hover:bg-cream-subtle text-ink-soft text-xs font-medium cursor-pointer"
                            >
                              Rename
                            </button>
                            <button
                              type="button"
                              disabled={categoryBusy}
                              onClick={() =>
                                void handleDeleteCategory(category.id)
                              }
                              className="min-h-9 px-3 py-1 rounded-full border border-terracotta-border bg-terracotta-soft text-terracotta text-xs font-medium cursor-pointer"
                            >
                              Delete
                            </button>
                          </div>
                        </>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </Card>

        <Card
          title="CSV Import & Export"
          subtitle="Back up transactions to CSV or import bank statements into existing budget months."
        >
          <button
            type="button"
            onClick={() => setIsCsvModalOpen(true)}
            className="min-h-11 px-5 py-2.5 rounded-full bg-ink hover:bg-ink-soft text-ivory text-sm font-medium transition-colors cursor-pointer"
          >
            Import / Export CSV
          </button>
        </Card>

        <Card
          title="Security"
          subtitle="Update your password or revoke active sessions."
        >
          <div className="flex flex-col gap-5">
            <form
              onSubmit={(event) => void handlePasswordSubmit(event)}
              className="flex flex-col gap-3"
            >
              <label className="flex flex-col gap-1 text-xs font-medium text-ink-soft">
                <span>Current password</span>
                <input
                  type="password"
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(event) => setCurrentPassword(event.target.value)}
                  className="min-h-11 rounded-xl border border-sand bg-cream-subtle/60 px-3.5 py-2 text-sm text-ink"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex flex-col gap-1 text-xs font-medium text-ink-soft">
                  <span>New password</span>
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(event) => setNewPassword(event.target.value)}
                    className="min-h-11 rounded-xl border border-sand bg-cream-subtle/60 px-3.5 py-2 text-sm text-ink"
                  />
                </label>

                <label className="flex flex-col gap-1 text-xs font-medium text-ink-soft">
                  <span>Confirm new password</span>
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    className="min-h-11 rounded-xl border border-sand bg-cream-subtle/60 px-3.5 py-2 text-sm text-ink"
                  />
                </label>
              </div>

              {passwordError && (
                <div
                  role="alert"
                  className="bg-terracotta-soft border border-terracotta-border text-terracotta rounded-xl px-4 py-2.5 text-sm"
                >
                  {passwordError}
                </div>
              )}
              {passwordNotice && (
                <div
                  role="status"
                  className="bg-olive-soft border border-olive-border text-olive rounded-xl px-4 py-2.5 text-sm"
                >
                  {passwordNotice}
                </div>
              )}

              <div>
                <button
                  type="submit"
                  disabled={passwordPending}
                  className="min-h-11 px-5 py-2.5 rounded-full bg-ink hover:bg-ink-soft disabled:opacity-60 text-ivory text-sm font-medium transition-colors cursor-pointer"
                >
                  {passwordPending ? "Updating…" : "Change Password"}
                </button>
              </div>
            </form>

            <div className="pt-4 border-t border-sand flex flex-col gap-3">
              {sessionError && (
                <div
                  role="alert"
                  className="bg-terracotta-soft border border-terracotta-border text-terracotta rounded-xl px-4 py-3 text-sm"
                >
                  {sessionError}
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-3">
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  disabled={isSessionBusy}
                  className="min-h-11 px-5 py-2.5 rounded-full bg-ink hover:bg-ink-soft disabled:opacity-60 disabled:cursor-not-allowed text-ivory text-sm font-medium transition-colors cursor-pointer"
                >
                  {pendingAction === "logout" ? "Logging out…" : "Log Out"}
                </button>

                <button
                  type="button"
                  onClick={() => void handleLogoutAll()}
                  disabled={isSessionBusy}
                  className="min-h-11 px-5 py-2.5 rounded-full bg-terracotta-soft hover:bg-terracotta/15 border border-terracotta-border disabled:opacity-60 disabled:cursor-not-allowed text-terracotta text-sm font-medium transition-colors cursor-pointer"
                >
                  {pendingAction === "all"
                    ? "Logging out…"
                    : "Log Out All Devices"}
                </button>
              </div>
            </div>
          </div>
        </Card>
      </main>

      <CsvImportExportModal
        isOpen={isCsvModalOpen}
        onClose={() => setIsCsvModalOpen(false)}
        currencyCode={activeCurrency}
        onImported={() => void loadCategories()}
      />
    </div>
  );
};

export default SettingsPage;
