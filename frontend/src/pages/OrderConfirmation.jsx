import {
  ArrowRight,
  CalendarDays,
  Check,
  LayoutDashboard,
  PackageCheck,
  ShoppingBag,
  Truck,
} from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import ScrollReveal from "../components/animations/ScrollReveal";

const dateFormatter = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

const paymentLabels = {
  card: "Credit or debit card",
  upi: "UPI",
  cod: "Cash on delivery",
};

function OrderConfirmation() {
  const { state } = useLocation();
  const order = state?.order;

  if (!order) {
    return (
      <section className="dashboard-content order-confirmation-page">
        <ScrollReveal className="order-confirmation-card order-missing-card">
          <div className="order-success-mark">
            <PackageCheck size={27} />
          </div>
          <h2>Order details unavailable</h2>
          <p>
            This confirmation may have expired. Check your cart or continue
            shopping to place an order.
          </p>
          <div className="order-confirmation-actions">
            <Link to="/products" className="order-primary-button">
              Continue Shopping
              <ArrowRight size={16} />
            </Link>
            <Link to="/dashboard" className="order-secondary-button">
              <LayoutDashboard size={16} />
              View Dashboard
            </Link>
          </div>
        </ScrollReveal>
      </section>
    );
  }

  return (
    <section className="dashboard-content order-confirmation-page">
      <ScrollReveal className="order-confirmation-card">
        <header className="order-success-header">
          <div className="order-success-mark">
            <Check size={30} strokeWidth={2.5} />
          </div>
          <span className="cart-eyebrow">ORDER CONFIRMED</span>
          <h2>Order Placed Successfully</h2>
          <p>
            Thank you for shopping with BUYFLOW. Your order is now being
            prepared.
          </p>
        </header>

        <div className="order-confirmation-meta">
          <div>
            <span>ORDER ID</span>
            <strong>{order.id}</strong>
          </div>
          <div>
            <span>ORDER DATE</span>
            <strong>{dateFormatter.format(new Date(order.orderDate))}</strong>
          </div>
          <div>
            <span>ESTIMATED DELIVERY</span>
            <strong>
              {dateFormatter.format(new Date(order.estimatedDeliveryDate))}
            </strong>
          </div>
        </div>

        <div className="order-confirmation-content">
          <section className="order-products-section">
            <div className="order-confirmation-section-heading">
              <div>
                <span>YOUR PURCHASE</span>
                <h3>Items in this order</h3>
              </div>
              <span className="checkout-item-count">
                {order.items.reduce((count, item) => count + item.quantity, 0)}{" "}
                items
              </span>
            </div>

            <div className="order-confirmation-items">
              {order.items.map((item) => (
                <div className="order-confirmation-item" key={item.id}>
                  <div className="order-confirmation-product-icon">
                    <ShoppingBag size={19} />
                  </div>
                  <div className="order-confirmation-product">
                    <strong>{item.name}</strong>
                    <span>
                      {item.category} · Quantity {item.quantity}
                    </span>
                  </div>
                  <strong className="order-confirmation-price">
                    ₹{(item.price * item.quantity).toLocaleString("en-IN")}
                  </strong>
                </div>
              ))}
            </div>
          </section>

          <aside className="order-confirmation-summary">
            <h3>Payment Summary</h3>
            <div>
              <span>Subtotal</span>
              <strong>₹{order.subtotal.toLocaleString("en-IN")}</strong>
            </div>
            <div>
              <span>Delivery</span>
              <strong>
                {order.delivery === 0
                  ? "FREE"
                  : `₹${order.delivery.toLocaleString("en-IN")}`}
              </strong>
            </div>
            <div>
              <span>Payment method</span>
              <strong>{paymentLabels[order.paymentMethod]}</strong>
            </div>
            <div className="order-confirmation-total">
              <span>Total paid</span>
              <strong>₹{order.total.toLocaleString("en-IN")}</strong>
            </div>
          </aside>
        </div>

        <div className="order-delivery-banner">
          <span className="order-delivery-icon">
            <Truck size={18} />
          </span>
          <span>
            <strong>Your order is on its way</strong>
            <small>
              Estimated delivery by{" "}
              {dateFormatter.format(new Date(order.estimatedDeliveryDate))}
            </small>
          </span>
          <CalendarDays size={17} />
        </div>

        <div className="order-confirmation-actions">
          <Link to="/products" className="order-primary-button">
            Continue Shopping
            <ArrowRight size={16} />
          </Link>
          <Link to="/dashboard" className="order-secondary-button">
            <LayoutDashboard size={16} />
            View Dashboard
          </Link>
        </div>
      </ScrollReveal>
    </section>
  );
}

export default OrderConfirmation;
