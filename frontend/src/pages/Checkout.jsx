import { useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CreditCard,
  LockKeyhole,
  MapPin,
  PackageCheck,
  ShoppingBag,
  Truck,
  UserRound,
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { useCart } from "../context/CartContext";
import { useJourney } from "../context/JourneyContext";
import { apiRequest } from "../lib/api";
import ScrollReveal from "../components/animations/ScrollReveal";
import StaggerContainer from "../components/animations/StaggerContainer";
import StaggerItem from "../components/animations/StaggerItem";
import AnimatedButton from "../components/animations/AnimatedButton";

function Checkout() {
  const { cartItems, subtotal, delivery, total, clearCart } = useCart();
  const { trackPurchaseCompleted } = useJourney();
  const [paymentMethod, setPaymentMethod] = useState("card");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const submissionInProgress = useRef(false);
  const orderIdempotencyKey = useRef(crypto.randomUUID());
  const navigate = useNavigate();

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (submissionInProgress.current) {
      return;
    }

    submissionInProgress.current = true;
    setIsSubmitting(true);
    setSubmitError("");

    try {
      const result = await apiRequest("/orders", {
        method: "POST",
        body: JSON.stringify({
          idempotency_key: orderIdempotencyKey.current,
          items: cartItems.map((item) => ({
            product_id: item.id,
            quantity: item.quantity,
          })),
        }),
      });

      if (
        result.data?.order_id == null ||
        !Number.isSafeInteger(result.data.purchase_event?.id) ||
        result.data.purchase_event.event_type !== "PURCHASE_COMPLETED"
      ) {
        throw new Error("The order service returned an invalid response.");
      }

      const orderDate = new Date();
      const estimatedDeliveryDate = new Date(orderDate);
      estimatedDeliveryDate.setDate(estimatedDeliveryDate.getDate() + 5);
      const order = {
        id: result.data.order_id,
        orderDate: orderDate.toISOString(),
        estimatedDeliveryDate: estimatedDeliveryDate.toISOString(),
        items: cartItems.map((item) => ({ ...item })),
        subtotal: Number(result.data.subtotal),
        delivery: Number(result.data.delivery),
        total: Number(result.data.total_amount),
        paymentMethod,
      };

      trackPurchaseCompleted(result.data.purchase_event);
      clearCart();
      navigate("/order-confirmation", { state: { order } });
    } catch (error) {
      console.error("Failed to place order:", error);
      const errorMessage =
        error instanceof Error ? error.message : "Unable to place your order.";
      setSubmitError(errorMessage === "Failed to fetch"
        ? "Unable to reach the order service. Please try again."
        : errorMessage);
    } finally {
      submissionInProgress.current = false;
      setIsSubmitting(false);
    }
  };

  if (cartItems.length === 0) {
    return (
      <section className="dashboard-content checkout-page">
        <ScrollReveal className="checkout-header">
          <div>
            <span className="cart-eyebrow">SECURE CHECKOUT</span>
            <h2>Checkout</h2>
            <p>Complete your details to place your order.</p>
          </div>
        </ScrollReveal>

        <div className="empty-cart">
          <div className="empty-cart-icon">
            <ShoppingBag size={30} />
          </div>
          <h3>Your cart is empty</h3>
          <p>Add a product before continuing to checkout.</p>
          <Link to="/products" className="shop-products-button">
            Explore Products
            <ArrowRight size={15} />
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section className="dashboard-content checkout-page">
      <ScrollReveal className="checkout-header">
        <div>
          <span className="cart-eyebrow">SECURE CHECKOUT</span>
          <h2>Checkout</h2>
          <p>Provide your details to complete your purchase.</p>
        </div>

        <Link to="/cart" className="continue-shopping">
          <ArrowLeft size={15} />
          Back to cart
        </Link>
      </ScrollReveal>

      <form className="checkout-layout" onSubmit={handleSubmit}>
        <StaggerContainer className="checkout-sections">
          <StaggerItem as="section" className="checkout-card">
            <div className="checkout-section-heading">
              <span className="checkout-section-icon">
                <UserRound size={17} />
              </span>
              <div>
                <span>01</span>
                <h3>Contact Information</h3>
              </div>
            </div>

            <div className="checkout-form-grid">
              <label className="checkout-field checkout-field-full">
                Email address
                <input
                  type="email"
                  name="email"
                  placeholder="you@example.com"
                  autoComplete="email"
                  required
                />
              </label>
              <label className="checkout-field checkout-field-full">
                Phone number
                <input
                  type="tel"
                  name="phone"
                  placeholder="+91 98765 43210"
                  autoComplete="tel"
                  required
                />
              </label>
            </div>
          </StaggerItem>

          <StaggerItem as="section" className="checkout-card">
            <div className="checkout-section-heading">
              <span className="checkout-section-icon">
                <MapPin size={17} />
              </span>
              <div>
                <span>02</span>
                <h3>Delivery Address</h3>
              </div>
            </div>

            <div className="checkout-form-grid">
              <label className="checkout-field checkout-field-full">
                Full name
                <input
                  type="text"
                  name="name"
                  placeholder="Name on delivery"
                  autoComplete="name"
                  required
                />
              </label>
              <label className="checkout-field checkout-field-full">
                Street address
                <input
                  type="text"
                  name="address"
                  placeholder="House number and street"
                  autoComplete="street-address"
                  required
                />
              </label>
              <label className="checkout-field checkout-field-full">
                Apartment, suite, etc. <span>Optional</span>
                <input
                  type="text"
                  name="addressLine2"
                  placeholder="Apartment, floor, landmark"
                  autoComplete="address-line2"
                />
              </label>
              <label className="checkout-field">
                City
                <input
                  type="text"
                  name="city"
                  placeholder="City"
                  autoComplete="address-level2"
                  required
                />
              </label>
              <label className="checkout-field">
                State
                <input
                  type="text"
                  name="state"
                  placeholder="State"
                  autoComplete="address-level1"
                  required
                />
              </label>
              <label className="checkout-field">
                PIN code
                <input
                  type="text"
                  name="postalCode"
                  inputMode="numeric"
                  placeholder="6-digit PIN"
                  autoComplete="postal-code"
                  required
                />
              </label>
              <label className="checkout-field">
                Country
                <select name="country" defaultValue="IN" autoComplete="country">
                  <option value="IN">India</option>
                </select>
              </label>
            </div>
          </StaggerItem>

          <StaggerItem as="section" className="checkout-card">
            <div className="checkout-section-heading">
              <span className="checkout-section-icon">
                <CreditCard size={17} />
              </span>
              <div>
                <span>03</span>
                <h3>Payment Method</h3>
              </div>
            </div>

            <div className="checkout-payment-options">
              <label
                className={`checkout-payment-option ${
                  paymentMethod === "card" ? "selected" : ""
                }`}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  value="card"
                  checked={paymentMethod === "card"}
                  onChange={() => setPaymentMethod("card")}
                />
                <span className="checkout-payment-icon">
                  <CreditCard size={17} />
                </span>
                <span className="checkout-payment-copy">
                  <strong>Credit or debit card</strong>
                  <small>Visa, Mastercard, RuPay</small>
                </span>
                {paymentMethod === "card" && <Check size={16} />}
              </label>

              <label
                className={`checkout-payment-option ${
                  paymentMethod === "upi" ? "selected" : ""
                }`}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  value="upi"
                  checked={paymentMethod === "upi"}
                  onChange={() => setPaymentMethod("upi")}
                />
                <span className="checkout-payment-icon checkout-upi-icon">
                  UPI
                </span>
                <span className="checkout-payment-copy">
                  <strong>UPI</strong>
                  <small>Pay using any UPI app</small>
                </span>
                {paymentMethod === "upi" && <Check size={16} />}
              </label>

              <label
                className={`checkout-payment-option ${
                  paymentMethod === "cod" ? "selected" : ""
                }`}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  value="cod"
                  checked={paymentMethod === "cod"}
                  onChange={() => setPaymentMethod("cod")}
                />
                <span className="checkout-payment-icon">
                  <Truck size={17} />
                </span>
                <span className="checkout-payment-copy">
                  <strong>Cash on delivery</strong>
                  <small>Pay when your order arrives</small>
                </span>
                {paymentMethod === "cod" && <Check size={16} />}
              </label>
            </div>
          </StaggerItem>
        </StaggerContainer>

        <ScrollReveal as="aside" className="checkout-order-card" delay={0.08}>
          <div className="checkout-order-heading">
            <div>
              <span>YOUR PURCHASE</span>
              <h3>Order Summary</h3>
            </div>
            <span className="checkout-item-count">
              {cartItems.reduce((count, item) => count + item.quantity, 0)} items
            </span>
          </div>

          <div className="checkout-order-items">
            {cartItems.map((item) => (
              <div className="checkout-order-item" key={item.id}>
                <div className="checkout-order-product-icon">
                  <ShoppingBag size={17} />
                </div>
                <div className="checkout-order-product">
                  <strong>{item.name}</strong>
                  <span>
                    {item.category} · Qty {item.quantity}
                  </span>
                </div>
                <strong className="checkout-order-price">
                  ₹{(item.price * item.quantity).toLocaleString("en-IN")}
                </strong>
              </div>
            ))}
          </div>

          <div className="checkout-order-totals">
            <div>
              <span>Subtotal</span>
              <strong>₹{subtotal.toLocaleString("en-IN")}</strong>
            </div>
            <div>
              <span>Delivery</span>
              <strong>
                {delivery === 0
                  ? "FREE"
                  : `₹${delivery.toLocaleString("en-IN")}`}
              </strong>
            </div>
            <div className="checkout-order-total">
              <span>Total</span>
              <strong>₹{total.toLocaleString("en-IN")}</strong>
            </div>
          </div>

          {submitError && (
            <p className="checkout-order-notice" role="alert">
              {submitError}
            </p>
          )}

          <AnimatedButton
            className="checkout-place-order"
            type="submit"
            disabled={isSubmitting}
          >
            {isSubmitting ? "Placing Order..." : "Place Order"}
            <ArrowRight size={16} />
          </AnimatedButton>

          <div className="checkout-assurance">
            <LockKeyhole size={15} />
            <span>Secure checkout</span>
            <span className="checkout-assurance-divider" />
            <PackageCheck size={15} />
            <span>Easy returns</span>
          </div>

          <p className="checkout-delivery-note">
            <Truck size={15} />
            Free delivery on orders above ₹5,000
          </p>
        </ScrollReveal>
      </form>
    </section>
  );
}

export default Checkout;