import { useRef } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Minus,
  Plus,
  ShoppingCart,
  Trash2,
  ShieldCheck,
  Truck,
} from "lucide-react";
import { Link } from "react-router-dom";
import { useCart } from "../context/CartContext";
import { useJourney } from "../context/JourneyContext";
import { CartSkeleton } from "../components/loading/Skeletons";
import { AnimatePresence, m, useReducedMotion } from "framer-motion";
import ScrollReveal from "../components/animations/ScrollReveal";
import AnimatedButton from "../components/animations/AnimatedButton";

function Cart() {
  const shouldReduceMotion = useReducedMotion();
  const {
    cartItems,
    cartError,
    cartLoading,
    increaseQuantity,
    decreaseQuantity,
    removeFromCart,
    subtotal,
    delivery,
    total,
  } = useCart();
  const { trackAddToCart, trackCheckoutStarted } = useJourney();
  const checkoutStarted = useRef(false);

  const handleIncreaseQuantity = async (item) => {
    const saved = await increaseQuantity(item.id);
    if (saved) {
      trackAddToCart(item, 1);
    }
  };

  const handleCheckoutStarted = () => {
    if (checkoutStarted.current) {
      return;
    }
    checkoutStarted.current = true;
    trackCheckoutStarted({ cartItems, subtotal, delivery, total });
  };

  if (cartLoading) {
    return (
      <section className="dashboard-content cart-page">
        <CartSkeleton />
      </section>
    );
  }

  return (
    <section className="dashboard-content cart-page">

      {/* Header */}
      <ScrollReveal className="cart-header">

        <div>
          <span className="cart-eyebrow">
            YOUR SHOPPING CART
          </span>

          <h2>Shopping Cart</h2>

          <p>
            Review your selected products before checkout.
          </p>
        </div>

        <Link
          to="/products"
          className="continue-shopping"
        >
          <ArrowLeft size={15} />
          Continue Shopping
        </Link>

      </ScrollReveal>

      {cartError && <p role="alert">{cartError}</p>}

      {cartItems.length === 0 ? (

        /* Empty Cart */
        <div className="empty-cart">

          <div className="empty-cart-icon">
            <ShoppingCart size={32} />
          </div>

          <h3>Your cart is empty</h3>

          <p>
            You haven't added any products to your cart yet.
          </p>

          <Link
            to="/products"
            className="shop-products-button"
          >
            Explore Products
            <ArrowRight size={15} />
          </Link>

        </div>

      ) : (

        <div className="cart-layout">

          {/* Cart Items */}
          <div className="cart-items-section">

            <div className="cart-items-header">

              <h3>
                Cart Items
              </h3>

              <span>
                {cartItems.length} products
              </span>

            </div>

            <div className="cart-items">

              <AnimatePresence initial={false}>
                {cartItems.map((item) => (

                <m.div
                  initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
                  animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
                  exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
                  transition={{ duration: shouldReduceMotion ? 0.12 : 0.28 }}
                  className="cart-item"
                  key={item.id}
                >

                  {/* Product Image */}
                  <div className="cart-product-image">
                    <ShoppingCart size={27} />
                  </div>

                  {/* Product Info */}
                  <div className="cart-product-info">

                    <span>
                      {item.category}
                    </span>

                    <Link
                      to={`/products/${item.id}`}
                    >
                      {item.name}
                    </Link>

                    <small>
                      In stock · Free delivery available
                    </small>

                  </div>

                  {/* Quantity */}
                  <div className="cart-quantity">

                    <AnimatedButton
                      onClick={() =>
                        decreaseQuantity(item.id)
                      }
                    >
                      <Minus size={13} />
                    </AnimatedButton>

                    <AnimatePresence mode="wait" initial={false}>
                      <m.span
                        key={item.quantity}
                        initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 4 }}
                        animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
                        exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                        transition={{ duration: shouldReduceMotion ? 0.1 : 0.18 }}
                      >
                      {item.quantity}
                      </m.span>
                    </AnimatePresence>

                    <AnimatedButton
                      onClick={() =>
                        void handleIncreaseQuantity(item)
                      }
                    >
                      <Plus size={13} />
                    </AnimatedButton>

                  </div>

                  {/* Price */}
                  <div className="cart-item-price">
                    ₹
                    {(
                      item.price * item.quantity
                    ).toLocaleString("en-IN")}
                  </div>

                  {/* Remove */}
                  <AnimatedButton
                    className="cart-remove"
                    onClick={() =>
                      removeFromCart(item.id)
                    }
                    title="Remove item"
                  >
                    <Trash2 size={16} />
                  </AnimatedButton>

                </m.div>

                ))}
              </AnimatePresence>

            </div>

            {/* Trust Information */}
            <div className="cart-trust">

              <div>
                <ShieldCheck size={18} />

                <span>
                  <strong>
                    Secure checkout
                  </strong>

                  Your payment information is protected.
                </span>
              </div>

              <div>
                <Truck size={18} />

                <span>
                  <strong>
                    Fast delivery
                  </strong>

                  Free delivery on orders above ₹5,000.
                </span>
              </div>

            </div>

          </div>

          {/* Order Summary */}
          <aside className="cart-summary">

            <div className="cart-summary-header">
              <h3>Order Summary</h3>
            </div>

            <div className="summary-row">

              <span>
                Subtotal
              </span>

              <strong>
                ₹{subtotal.toLocaleString("en-IN")}
              </strong>

            </div>

            <div className="summary-row">

              <span>
                Delivery
              </span>

              <strong>
                {delivery === 0
                  ? "FREE"
                  : `₹${delivery}`}
              </strong>

            </div>

            <div className="summary-divider"></div>

            <div className="summary-total">

              <span>
                Total
              </span>

              <AnimatePresence mode="wait" initial={false}>
                <m.strong
                  key={total}
                  initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 4 }}
                  animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
                  exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                  transition={{ duration: shouldReduceMotion ? 0.1 : 0.18 }}
                >
                  ₹{total.toLocaleString("en-IN")}
                </m.strong>
              </AnimatePresence>

            </div>

            <Link
              to="/checkout"
              className="checkout-button"
              onClick={handleCheckoutStarted}
            >
              Proceed to Checkout
              <ArrowRight size={16} />
            </Link>

            <div className="checkout-note">
              Secure payment · Easy returns · Buyer protection
            </div>

          </aside>

        </div>

      )}

    </section>
  );
}

export default Cart;