import {
  ArrowLeft,
  ArrowRight,
  Minus,
  Plus,
  ShoppingCart,
  Sparkles,
  Star,
  Truck,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useCart } from "../context/CartContext";
import { useJourney } from "../context/JourneyContext";
import { Link, useNavigate, useParams } from "react-router-dom";
import { apiRequest } from "../lib/api";
import { ProductDetailsSkeleton } from "../components/loading/Skeletons";
import ScrollReveal from "../components/animations/ScrollReveal";
import AnimatedButton from "../components/animations/AnimatedButton";

function ProductDetails() {
  const { id } = useParams();
  const { addToCart, cartItems, cartLoading } = useCart();
  const {
    trackProductView,
    trackAddToCart,
    trackCheckoutStarted,
  } = useJourney();
  const [quantity, setQuantity] = useState(1);
  const [requestVersion, setRequestVersion] = useState(0);
  const [productState, setProductState] = useState({
    requestKey: null,
    product: null,
    error: "",
  });
  const requestKey = `${id}:${requestVersion}`;
  const loading = productState.requestKey !== requestKey;
  const product = loading ? null : productState.product;
  const error = loading ? "" : productState.error;
  const [cartAction, setCartAction] = useState("");
  const [cartActionMessage, setCartActionMessage] = useState("");
  const lastViewedProductId = useRef(null);
  const cartActionInProgress = useRef(false);
  const navigate = useNavigate();

  useEffect(() => {
    const controller = new AbortController();

    async function loadProduct() {
      try {
        const result = await apiRequest("/products", {
          signal: controller.signal,
        });

        if (!result.success || !Array.isArray(result.data)) {
          throw new Error("The products response has an invalid format.");
        }

        const productData = result.data.find(
          (item) => item.id === Number(id)
        );

        setProductState({
          requestKey,
          product: productData
            ? {
                ...productData,
                price: Number(productData.price),
                rating: Number(productData.rating),
                reviews: Number(productData.review_count),
                badge:
                  Number(productData.rating) >= 4.8
                    ? "Top Rated"
                  : "In Catalog",
              }
            : null,
          error: "",
        });
      } catch (requestError) {
        if (requestError.name === "AbortError") {
          return;
        }

        console.error("Failed to load product:", requestError);
        setProductState({
          requestKey,
          product: null,
          error: "Unable to load this product right now. Please try again later.",
        });
      }
    }

    loadProduct();

    return () => controller.abort();
  }, [id, requestKey]);

  const retryLoadingProduct = () => {
    setRequestVersion((version) => version + 1);
  };

  useEffect(() => {
    if (product && lastViewedProductId.current !== product.id) {
      lastViewedProductId.current = product.id;
      trackProductView(product, crypto.randomUUID());
    }
  }, [product, trackProductView]);

  const handleCartAction = async (buyNow = false) => {
    if (cartActionInProgress.current || cartLoading) {
      return;
    }

    cartActionInProgress.current = true;
    setCartAction(buyNow ? "buy" : "add");
    setCartActionMessage("");

    try {
      const saved = await addToCart(product, quantity);
      if (!saved) {
        setCartActionMessage(
          "Your saved cart could not be updated. Please try again."
        );
        return;
      }

      trackAddToCart(product, quantity);
      if (!buyNow) {
        setCartActionMessage("Added to your saved cart.");
        return;
      }

      const existingItem = cartItems.find((item) => item.id === product.id);
      const checkoutItems = existingItem
        ? cartItems.map((item) =>
            item.id === product.id
              ? { ...item, quantity: item.quantity + quantity }
              : item
          )
        : [...cartItems, { ...product, quantity }];
      const checkoutSubtotal = checkoutItems.reduce(
        (sum, item) => sum + item.price * item.quantity,
        0
      );
      const checkoutDelivery =
        checkoutSubtotal === 0 || checkoutSubtotal >= 5000 ? 0 : 99;

      trackCheckoutStarted({
        cartItems: checkoutItems,
        subtotal: checkoutSubtotal,
        delivery: checkoutDelivery,
        total: checkoutSubtotal + checkoutDelivery,
      });
      navigate("/checkout");
    } catch (cartError) {
      console.error("Failed to update the cart:", cartError);
      setCartActionMessage(
        "Your saved cart could not be updated. Please try again."
      );
    } finally {
      cartActionInProgress.current = false;
      setCartAction("");
    }
  };

  if (loading) {
    return (
      <section className="dashboard-content product-details-page">
        <ProductDetailsSkeleton />
      </section>
    );
  }

  if (error) {
    return (
      <section className="dashboard-content product-details-page">
        <p role="alert">{error}</p>
        <button
          type="button"
          className="panel-action"
          onClick={retryLoadingProduct}
        >
          Try again
        </button>
        <Link to="/products">
          <ArrowLeft size={16} />
          Back to Products
        </Link>
      </section>
    );
  }

  if (!product) {
    return (
      <section className="dashboard-content">
        <div className="product-not-found">
          <h2>Product not found</h2>

          <p>
            The product you are looking for does not exist.
          </p>

          <Link to="/products">
            <ArrowLeft size={16} />
            Back to Products
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section className="dashboard-content product-details-page">

      {/* Back */}
      <Link to="/products" className="product-back">
        <ArrowLeft size={15} />
        Back to Products
      </Link>

      {/* Product Details */}
      <div className="product-details-container">

        {/* Product Visual */}
        <ScrollReveal className="product-details-visual">

          <span className="product-details-badge">
            <Sparkles size={12} />
            {product.badge}
          </span>

          <div className="product-details-icon">
            <ShoppingCart size={58} />
          </div>

        </ScrollReveal>

        {/* Product Information */}
        <ScrollReveal className="product-details-info" delay={0.08}>

          <span className="product-details-category">
            {product.category}
          </span>

          <h2>{product.name}</h2>

          {/* Rating */}
          <div className="product-details-rating">

            <div>
              <Star size={15} fill="currentColor" />
              <strong>{product.rating}</strong>
            </div>

            <span>
              {product.reviews.toLocaleString()} reviews
            </span>

          </div>

          {/* Price */}
          <div className="product-details-price">
            ₹{product.price.toLocaleString("en-IN")}
          </div>

          <p className="product-details-description">
            {product.description || "No description is available for this product."}
          </p>

          {/* Recommendation information */}
          <div className="product-ai-box">

            <div className="product-ai-icon">
              <Sparkles size={18} />
            </div>

            <div>
              <strong>How BUYFLOW recommendations work</strong>

              <p>
                Recommendations use your saved product views, cart activity,
                and completed orders. No product match score is shown until it
                is calculated from real activity.
              </p>
            </div>

          </div>

          {/* Quantity + Cart */}
          <ScrollReveal className="product-purchase">

            <div className="quantity-selector">

              <AnimatedButton
                type="button"
                aria-label="Decrease quantity"
                onClick={() =>
                  setQuantity((current) => Math.max(1, current - 1))
                }
              >
                <Minus size={14} />
              </AnimatedButton>

              <span>{quantity}</span>

              <AnimatedButton
                type="button"
                aria-label="Increase quantity"
                onClick={() => setQuantity((current) => current + 1)}
              >
                <Plus size={14} />
              </AnimatedButton>

            </div>

            <AnimatedButton
              type="button"
              className="add-cart-button"
              onClick={() => void handleCartAction()}
              disabled={cartLoading || Boolean(cartAction)}
              aria-busy={cartAction === "add"}
            >
              <ShoppingCart size={17} />
              {cartAction === "add"
                ? "Adding..."
                : cartLoading
                  ? "Loading Cart..."
                  : "Add to Cart"}
            </AnimatedButton>

            <AnimatedButton
              type="button"
              className="buy-now-button"
              onClick={() => void handleCartAction(true)}
              disabled={cartLoading || Boolean(cartAction)}
              aria-busy={cartAction === "buy"}
            >
              {cartAction === "buy" ? "Preparing..." : "Buy Now"}
              <ArrowRight size={16} />
            </AnimatedButton>

          </ScrollReveal>

          {cartActionMessage && (
            <p
              className="product-cart-status"
              role={cartActionMessage.startsWith("Added") ? "status" : "alert"}
            >
              {cartActionMessage}
            </p>
          )}

          {/* Delivery */}
          <div className="product-delivery">

            <Truck size={17} />

            <div>
              <strong>Free delivery</strong>
              <span>
                Delivery available across India
              </span>
            </div>

          </div>

        </ScrollReveal>

      </div>

    </section>
  );
}

export default ProductDetails;