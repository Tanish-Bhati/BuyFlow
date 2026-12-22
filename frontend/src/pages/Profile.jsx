import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import {
  AlertCircle,
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  CreditCard,
  LockKeyhole,
  LogOut,
  Mail,
  MapPin,
  PackageCheck,
  Pencil,
  Phone,
  Plus,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  UserRound,
  X,
} from "lucide-react";
import { AnimatePresence, m, useReducedMotion } from "framer-motion";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";
import { apiRequest } from "../lib/api";
import { SkeletonBlock } from "../components/loading/Skeletons";
import AnimatedButton from "../components/animations/AnimatedButton";
import ScrollReveal from "../components/animations/ScrollReveal";
import StaggerContainer from "../components/animations/StaggerContainer";
import StaggerItem from "../components/animations/StaggerItem";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const INITIAL_PASSWORD_FORM = {
  currentPassword: "",
  newPassword: "",
  confirmNewPassword: "",
};

function formatDate(value) {
  if (!value) {
    return "Not provided";
  }

  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Not provided"
    : date.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
}

function formatCurrency(value) {
  const amount = Number(value);
  return Number.isFinite(amount)
    ? new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 0,
      }).format(amount)
    : "Not available";
}

function getInitials(name) {
  return (
    name
      ?.trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0].toUpperCase())
      .join("") || "U"
  );
}

function getPurchasedQuantity(order) {
  if (!Array.isArray(order.items)) {
    return 0;
  }

  return order.items.reduce(
    (total, item) => total + (Number(item.quantity) || 0),
    0
  );
}

function getStatusLabel(status) {
  return typeof status === "string" && status.trim()
    ? status.trim().replace(/[_-]+/g, " ")
    : "Status unavailable";
}

function requestErrorMessage(error, fallback) {
  return error?.status ? error.message : fallback;
}

function Profile() {
  const { user, updateProfile, logout } = useAuth();
  const { cartCount, cartLoading, cartError } = useCart();
  const navigate = useNavigate();
  const shouldReduceMotion = useReducedMotion();
  const [orders, setOrders] = useState([]);
  const [ordersError, setOrdersError] = useState("");
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [requestVersion, setRequestVersion] = useState(0);
  const [activeModal, setActiveModal] = useState(null);
  const [profileForm, setProfileForm] = useState({ name: "", email: "" });
  const [passwordForm, setPasswordForm] = useState(INITIAL_PASSWORD_FORM);
  const [modalError, setModalError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    apiRequest("/orders", { signal: controller.signal })
      .then((result) => {
        if (!Array.isArray(result.data)) {
          throw new Error("The purchase history response has an invalid format.");
        }
        setOrders(result.data);
        setOrdersError("");
      })
      .catch((error) => {
        if (error.name !== "AbortError") {
          console.error("Unable to load purchase history:", error);
          setOrdersError("Unable to load your orders. Please try again.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setOrdersLoading(false);
        }
      });

    return () => controller.abort();
  }, [requestVersion]);

  useEffect(() => {
    if (!activeModal) {
      return undefined;
    }

    const handleKeyDown = (event) => {
      if (event.key === "Escape" && !isSaving) {
        setActiveModal(null);
        setModalError("");
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activeModal, isSaving]);

  const completedOrders = orders.filter(
    (order) => String(order.status).toLowerCase() === "completed"
  );
  const purchasedItems = completedOrders.reduce(
    (total, order) => total + getPurchasedQuantity(order),
    0
  );
  const totalSpent = completedOrders.reduce(
    (total, order) => total + (Number(order.total_amount) || 0),
    0
  );

  const openProfileEditor = () => {
    setProfileForm({
      name: user?.name || "",
      email: user?.email || "",
    });
    setModalError("");
    setActiveModal("profile");
  };

  const openPasswordEditor = () => {
    setPasswordForm(INITIAL_PASSWORD_FORM);
    setModalError("");
    setActiveModal("password");
  };

  const closeModal = () => {
    if (!isSaving) {
      setActiveModal(null);
      setModalError("");
    }
  };

  const retryOrders = () => {
    setOrdersError("");
    setOrdersLoading(true);
    setRequestVersion((version) => version + 1);
  };

  const handleProfileSubmit = async (event) => {
    event.preventDefault();
    const name = profileForm.name.trim();
    const email = profileForm.email.trim();

    if (!name || name.length > 100) {
      setModalError("Enter a name of 1 to 100 characters.");
      return;
    }

    if (email.length > 150 || !EMAIL_PATTERN.test(email)) {
      setModalError("Enter a valid email address.");
      return;
    }

    setIsSaving(true);
    setModalError("");

    try {
      await updateProfile({ name, email });
      setNotice("Profile updated successfully.");
      setActiveModal(null);
    } catch (error) {
      setModalError(
        requestErrorMessage(
          error,
          "Unable to update your profile. Check your connection and try again."
        )
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handlePasswordSubmit = async (event) => {
    event.preventDefault();

    if (passwordForm.newPassword !== passwordForm.confirmNewPassword) {
      setModalError("Your new passwords do not match.");
      return;
    }

    if (passwordForm.currentPassword === passwordForm.newPassword) {
      setModalError("Choose a new password different from your current password.");
      return;
    }

    setIsSaving(true);
    setModalError("");

    try {
      await apiRequest("/auth/password", {
        method: "PATCH",
        body: JSON.stringify({
          currentPassword: passwordForm.currentPassword,
          newPassword: passwordForm.newPassword,
        }),
      });
      setPasswordForm(INITIAL_PASSWORD_FORM);
      setNotice("Password updated successfully.");
      setActiveModal(null);
    } catch (error) {
      setModalError(
        requestErrorMessage(
          error,
          "Unable to update your password. Check your connection and try again."
        )
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleSignOut = async () => {
    setIsSigningOut(true);
    let logoutNotice;

    try {
      await logout();
    } catch {
      logoutNotice =
        "Could not confirm sign-out with the server. Your browser was signed out, but the session may return if you reload.";
    } finally {
      setIsSigningOut(false);
      navigate("/login", {
        replace: true,
        state: logoutNotice ? { logoutNotice } : undefined,
      });
    }
  };

  const stats = [
    {
      label: "Total orders",
      value: ordersLoading ? null : ordersError ? "—" : orders.length,
      detail: "Orders on your account",
      icon: ShoppingBag,
      loading: ordersLoading,
    },
    {
      label: "Items purchased",
      value: ordersLoading ? null : ordersError ? "—" : purchasedItems,
      detail: "From completed orders",
      icon: PackageCheck,
      loading: ordersLoading,
    },
    {
      label: "Items in cart",
      value: cartLoading ? null : cartError ? "—" : cartCount,
      detail: cartError ? "Cart could not be loaded" : "Saved in your cart",
      icon: ShoppingCart,
      loading: cartLoading,
    },
    {
      label: "Total spent",
      value:
        ordersLoading || ordersError
          ? ordersLoading
            ? null
            : "—"
          : formatCurrency(totalSpent),
      detail: "Completed orders",
      icon: CreditCard,
      loading: ordersLoading,
    },
  ];

  const profileFields = [
    { label: "Full name", value: user?.name || "Not provided", icon: UserRound },
    { label: "Email address", value: user?.email || "Not provided", icon: Mail },
    { label: "Phone number", value: "Not provided", icon: Phone },
    { label: "Date of birth", value: "Not provided", icon: CalendarDays },
    { label: "Gender", value: "Not provided", icon: UserRound },
  ];

  return (
    <main className="dashboard-content profile-page">
      <ScrollReveal className="profile-page-heading">
        <div>
          <span className="profile-eyebrow">ACCOUNT CENTER</span>
          <h1>My profile</h1>
          <p>Manage your personal information, orders, and account security.</p>
        </div>
        <div className="profile-member-since">
          <CalendarDays size={16} aria-hidden="true" />
          <span>Member since {formatDate(user?.created_at)}</span>
        </div>
      </ScrollReveal>

      <AnimatePresence initial={false}>
        {notice && (
          <m.div
            className="profile-notice"
            role="status"
            initial={{ opacity: 0, y: shouldReduceMotion ? 0 : -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: shouldReduceMotion ? 0.12 : 0.2 }}
          >
            <CheckCircle2 size={17} aria-hidden="true" />
            {notice}
          </m.div>
        )}
      </AnimatePresence>

      <ScrollReveal className="profile-hero-card">
        <div className="profile-avatar" aria-hidden="true">
          {getInitials(user?.name)}
        </div>
        <div className="profile-hero-copy">
          <span className="profile-hero-label">BUYFLOW ACCOUNT</span>
          <h2>{user?.name || "Your account"}</h2>
          <p>
            <Mail size={15} aria-hidden="true" />
            {user?.email || "Email not provided"}
          </p>
        </div>
        <AnimatedButton
          type="button"
          className="profile-button profile-button-primary"
          onClick={openProfileEditor}
        >
          <Pencil size={15} aria-hidden="true" />
          Edit profile
        </AnimatedButton>
      </ScrollReveal>

      <StaggerContainer
        className="profile-stat-grid"
        aria-label="Account statistics"
        aria-busy={ordersLoading || cartLoading}
      >
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <StaggerItem
              as="article"
              className="profile-stat-card"
              hoverLift
              key={stat.label}
            >
              <span className="profile-stat-icon">
                <Icon size={18} aria-hidden="true" />
              </span>
              <span className="profile-stat-copy">
                <span className="profile-stat-label">{stat.label}</span>
                <strong className="profile-stat-value">
                  {stat.loading ? (
                    <SkeletonBlock className="profile-stat-skeleton" />
                  ) : (
                    stat.value
                  )}
                </strong>
                <span className="profile-stat-detail">{stat.detail}</span>
              </span>
            </StaggerItem>
          );
        })}
      </StaggerContainer>

      <div className="profile-section-grid">
        <ScrollReveal
          as="section"
          className="profile-card"
          aria-labelledby="profile-information-heading"
        >
          <header className="profile-card-heading">
            <div>
              <span className="profile-eyebrow">YOUR DETAILS</span>
              <h2 id="profile-information-heading">Personal information</h2>
              <p>Details currently associated with your BUYFLOW account.</p>
            </div>
            <span className="profile-card-icon">
              <UserRound size={18} aria-hidden="true" />
            </span>
          </header>
          <dl className="profile-information-grid">
            {profileFields.map(({ label, value, icon: Icon }) => (
              <div className="profile-information-item" key={label}>
                <span className="profile-information-icon">
                  <Icon size={16} aria-hidden="true" />
                </span>
                <div>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              </div>
            ))}
          </dl>
        </ScrollReveal>

        <ScrollReveal
          as="section"
          className="profile-card profile-orders-card"
          aria-labelledby="profile-orders-heading"
        >
          <header className="profile-card-heading">
            <div>
              <span className="profile-eyebrow">PURCHASE HISTORY</span>
              <h2 id="profile-orders-heading">Order activity</h2>
              <p>Your recent purchases and order totals.</p>
            </div>
            <span className="profile-card-icon">
              <ShoppingBag size={18} aria-hidden="true" />
            </span>
          </header>

          {ordersLoading ? (
            <div
              className="profile-order-skeleton"
              role="status"
              aria-label="Loading order activity"
              aria-busy="true"
            >
              {[0, 1, 2].map((item) => (
                <SkeletonBlock
                  className="profile-order-skeleton-row"
                  key={item}
                />
              ))}
            </div>
          ) : ordersError ? (
            <div className="profile-inline-error" role="alert">
              <AlertCircle size={17} aria-hidden="true" />
              <p>{ordersError}</p>
              <AnimatedButton
                type="button"
                className="profile-text-button"
                onClick={retryOrders}
              >
                Try again
              </AnimatedButton>
            </div>
          ) : orders.length === 0 ? (
            <div className="profile-empty-state profile-empty-orders">
              <span className="profile-empty-icon">
                <ShoppingBag size={20} aria-hidden="true" />
              </span>
              <div>
                <h3>No orders yet</h3>
                <p>Your BUYFLOW purchases will appear here.</p>
              </div>
            </div>
          ) : (
            <>
              <div className="profile-order-summary">
                <div>
                  <span>Total orders</span>
                  <strong>{orders.length}</strong>
                </div>
                <div>
                  <span>Completed</span>
                  <strong>{completedOrders.length}</strong>
                </div>
              </div>
              <ul className="profile-order-list">
                {orders.slice(0, 4).map((order) => {
                  const status = getStatusLabel(order.status);
                  const itemCount = getPurchasedQuantity(order);
                  return (
                    <li className="profile-order-row" key={order.id}>
                      <span className="profile-order-icon">
                        <PackageCheck size={17} aria-hidden="true" />
                      </span>
                      <span className="profile-order-copy">
                        <strong>Order #{order.id}</strong>
                        <span>
                          {formatDate(order.created_at)}
                          {" · "}
                          {itemCount} {itemCount === 1 ? "item" : "items"}
                        </span>
                      </span>
                      <span className="profile-order-total">
                        <strong>{formatCurrency(order.total_amount)}</strong>
                        <span
                          className={`profile-order-status profile-order-status-${status
                            .toLowerCase()
                            .replace(/[^a-z0-9]+/g, "-")}`}
                        >
                          {status}
                        </span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </ScrollReveal>
      </div>

      <div className="profile-section-grid profile-secondary-grid">
        <ScrollReveal
          as="section"
          className="profile-card"
          aria-labelledby="profile-address-heading"
        >
          <header className="profile-card-heading">
            <div>
              <span className="profile-eyebrow">DELIVERY</span>
              <h2 id="profile-address-heading">Saved addresses</h2>
              <p>Addresses are not currently stored for your account.</p>
            </div>
            <span className="profile-card-icon">
              <MapPin size={18} aria-hidden="true" />
            </span>
          </header>
          <div className="profile-empty-state">
            <span className="profile-empty-icon">
              <MapPin size={20} aria-hidden="true" />
            </span>
            <div>
              <h3>No saved addresses yet</h3>
              <p>
                Address saving is not available yet, so no address information
                is shown here.
              </p>
            </div>
            <AnimatedButton
              type="button"
              className="profile-button profile-button-secondary"
              disabled
              title="Saved address support is not available yet"
            >
              <Plus size={16} aria-hidden="true" />
              Add address
            </AnimatedButton>
          </div>
        </ScrollReveal>

        <ScrollReveal
          as="section"
          className="profile-card"
          aria-labelledby="profile-security-heading"
        >
          <header className="profile-card-heading">
            <div>
              <span className="profile-eyebrow">ACCOUNT PROTECTION</span>
              <h2 id="profile-security-heading">Security</h2>
              <p>Keep your account credentials up to date.</p>
            </div>
            <span className="profile-card-icon">
              <ShieldCheck size={18} aria-hidden="true" />
            </span>
          </header>
          <div className="profile-security-row">
            <span className="profile-security-icon">
              <LockKeyhole size={17} aria-hidden="true" />
            </span>
            <span className="profile-security-copy">
              <strong>Password</strong>
              <span aria-label="Password hidden">••••••••</span>
            </span>
            <AnimatedButton
              type="button"
              className="profile-text-button"
              onClick={openPasswordEditor}
            >
              Change
              <ChevronRight size={15} aria-hidden="true" />
            </AnimatedButton>
          </div>
        </ScrollReveal>
      </div>

      <ScrollReveal
        as="section"
        className="profile-card profile-account-actions"
        aria-labelledby="profile-actions-heading"
      >
        <div>
          <span className="profile-eyebrow">SESSION</span>
          <h2 id="profile-actions-heading">Account actions</h2>
          <p>Sign out of your BUYFLOW account on this device.</p>
        </div>
        <AnimatedButton
          type="button"
          className="profile-button profile-button-secondary"
          onClick={handleSignOut}
          disabled={isSigningOut}
          aria-busy={isSigningOut}
        >
          <LogOut size={16} aria-hidden="true" />
          {isSigningOut ? "Signing out..." : "Sign out"}
          <ArrowUpRight size={14} aria-hidden="true" />
        </AnimatedButton>
      </ScrollReveal>

      {createPortal(
        <AnimatePresence>
          {activeModal && (
            <m.div
              className="profile-modal-overlay"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: shouldReduceMotion ? 0.12 : 0.2 }}
              onMouseDown={(event) => {
                if (event.target === event.currentTarget) {
                  closeModal();
                }
              }}
            >
              <m.section
                className="profile-modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby="profile-modal-title"
                initial={{
                  opacity: 0,
                  y: shouldReduceMotion ? 0 : 12,
                  scale: shouldReduceMotion ? 1 : 0.985,
                }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{
                  opacity: 0,
                  y: shouldReduceMotion ? 0 : 8,
                  scale: shouldReduceMotion ? 1 : 0.99,
                }}
                transition={{ duration: shouldReduceMotion ? 0.12 : 0.22 }}
              >
                <header className="profile-modal-heading">
                  <div>
                    <span className="profile-eyebrow">
                      {activeModal === "profile"
                        ? "ACCOUNT DETAILS"
                        : "ACCOUNT SECURITY"}
                    </span>
                    <h2 id="profile-modal-title">
                      {activeModal === "profile"
                        ? "Edit profile"
                        : "Change password"}
                    </h2>
                    <p>
                      {activeModal === "profile"
                        ? "Update the name and email on your account."
                        : "Confirm your current password before choosing a new one."}
                    </p>
                  </div>
                  <AnimatedButton
                    type="button"
                    className="profile-modal-close"
                    onClick={closeModal}
                    disabled={isSaving}
                    aria-label="Close dialog"
                  >
                    <X size={18} aria-hidden="true" />
                  </AnimatedButton>
                </header>

                {activeModal === "profile" ? (
                  <form
                    className="profile-form"
                    onSubmit={handleProfileSubmit}
                    aria-busy={isSaving}
                  >
                    <div className="profile-form-field">
                      <label htmlFor="profile-name">Full name</label>
                      <input
                        id="profile-name"
                        name="name"
                        type="text"
                        autoComplete="name"
                        maxLength={100}
                        required
                        autoFocus
                        value={profileForm.name}
                        onChange={(event) =>
                          setProfileForm((current) => ({
                            ...current,
                            name: event.target.value,
                          }))
                        }
                      />
                    </div>
                    <div className="profile-form-field">
                      <label htmlFor="profile-email">Email address</label>
                      <input
                        id="profile-email"
                        name="email"
                        type="email"
                        autoComplete="email"
                        maxLength={150}
                        required
                        value={profileForm.email}
                        onChange={(event) =>
                          setProfileForm((current) => ({
                            ...current,
                            email: event.target.value,
                          }))
                        }
                      />
                    </div>
                    {modalError && (
                      <p className="profile-modal-error" role="alert">
                        <AlertCircle size={16} aria-hidden="true" />
                        {modalError}
                      </p>
                    )}
                    <div className="profile-modal-actions">
                      <AnimatedButton
                        type="button"
                        className="profile-button profile-button-secondary"
                        onClick={closeModal}
                        disabled={isSaving}
                      >
                        Cancel
                      </AnimatedButton>
                      <AnimatedButton
                        type="submit"
                        className="profile-button profile-button-primary"
                        disabled={isSaving}
                      >
                        {isSaving ? "Saving..." : "Save changes"}
                      </AnimatedButton>
                    </div>
                  </form>
                ) : (
                  <form
                    className="profile-form"
                    onSubmit={handlePasswordSubmit}
                    aria-busy={isSaving}
                  >
                    <div className="profile-form-field">
                      <label htmlFor="current-password">Current password</label>
                      <input
                        id="current-password"
                        name="currentPassword"
                        type="password"
                        autoComplete="current-password"
                        required
                        autoFocus
                        value={passwordForm.currentPassword}
                        onChange={(event) =>
                          setPasswordForm((current) => ({
                            ...current,
                            currentPassword: event.target.value,
                          }))
                        }
                      />
                    </div>
                    <div className="profile-form-field">
                      <label htmlFor="new-password">New password</label>
                      <input
                        id="new-password"
                        name="newPassword"
                        type="password"
                        autoComplete="new-password"
                        minLength={8}
                        maxLength={72}
                        required
                        value={passwordForm.newPassword}
                        onChange={(event) =>
                          setPasswordForm((current) => ({
                            ...current,
                            newPassword: event.target.value,
                          }))
                        }
                      />
                      <small>
                        Use 8 or more characters, including a letter and a
                        number.
                      </small>
                    </div>
                    <div className="profile-form-field">
                      <label htmlFor="confirm-new-password">
                        Confirm new password
                      </label>
                      <input
                        id="confirm-new-password"
                        name="confirmNewPassword"
                        type="password"
                        autoComplete="new-password"
                        minLength={8}
                        maxLength={72}
                        required
                        value={passwordForm.confirmNewPassword}
                        onChange={(event) =>
                          setPasswordForm((current) => ({
                            ...current,
                            confirmNewPassword: event.target.value,
                          }))
                        }
                      />
                    </div>
                    {modalError && (
                      <p className="profile-modal-error" role="alert">
                        <AlertCircle size={16} aria-hidden="true" />
                        {modalError}
                      </p>
                    )}
                    <div className="profile-modal-actions">
                      <AnimatedButton
                        type="button"
                        className="profile-button profile-button-secondary"
                        onClick={closeModal}
                        disabled={isSaving}
                      >
                        Cancel
                      </AnimatedButton>
                      <AnimatedButton
                        type="submit"
                        className="profile-button profile-button-primary"
                        disabled={isSaving}
                      >
                        {isSaving ? "Updating..." : "Update password"}
                      </AnimatedButton>
                    </div>
                  </form>
                )}
              </m.section>
            </m.div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </main>
  );
}

export default Profile;
