import {
  Search,
  ShoppingCart,
  Star,
  ArrowUpRight,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiRequest } from "../lib/api";
import { ProductSkeletonGrid } from "../components/loading/Skeletons";
import ScrollReveal from "../components/animations/ScrollReveal";
import StaggerContainer from "../components/animations/StaggerContainer";
import StaggerItem from "../components/animations/StaggerItem";

function Products() {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [requestVersion, setRequestVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    async function loadProducts() {
      try {
        const result = await apiRequest("/products", {
          signal: controller.signal,
        });

        if (!result.success || !Array.isArray(result.data)) {
          throw new Error("The products response has an invalid format.");
        }

        setProducts(
          result.data.map((product) => ({
            ...product,
            price: Number(product.price),
            rating: Number(product.rating),
            reviews: Number(product.review_count),
            badge: Number(product.rating) >= 4.8 ? "Top Rated" : "In Catalog",
          }))
        );
      } catch (requestError) {
        if (requestError.name === "AbortError") {
          return;
        }

        console.error("Failed to load products:", requestError);
        setError("Unable to load products right now. Please try again later.");
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadProducts();

    return () => controller.abort();
  }, [requestVersion]);

  const retryLoadingProducts = () => {
    setError("");
    setLoading(true);
    setRequestVersion((version) => version + 1);
  };

  return (
    <section className="dashboard-content">

      {/* Header */}
      <ScrollReveal className="products-page-header">

        <div>
          <span className="products-eyebrow">
            PRODUCT CATALOG
          </span>

          <h2>Explore Products</h2>

          <p>
            Discover products based on customer behavior and preferences.
          </p>
        </div>

        <Link to="/cart" className="products-cart-button">
          <ShoppingCart size={17} />
          Cart
        </Link>

      </ScrollReveal>

      {/* Search + Filters */}
      <ScrollReveal className="products-toolbar" delay={0.04}>

        <div className="products-search">
          <Search size={17} />

          <input
            type="text"
            placeholder="Search products..."
          />
        </div>

        <div className="products-filter">
          <SlidersHorizontal size={16} />

          <select>
            <option>All Categories</option>
            <option>Electronics</option>
            <option>Gaming</option>
            <option>Wearables</option>
            <option>Accessories</option>
            <option>Audio</option>
          </select>
        </div>

        <select className="products-sort">
          <option>Recommended</option>
          <option>Price: Low to High</option>
          <option>Price: High to Low</option>
          <option>Top Rated</option>
        </select>

      </ScrollReveal>

      {/* Product Summary */}
      <ScrollReveal className="products-summary" delay={0.04}>
        {loading ? (
          <span>Loading the product catalog</span>
        ) : (
          <span>
            Showing <strong>{products.length}</strong> products
          </span>
        )}

        <span>
          Personalized recommendations enabled
          <Sparkles size={13} />
        </span>
      </ScrollReveal>

      {/* Product Grid */}
      {loading ? (
        <ProductSkeletonGrid />
      ) : error ? (
        <div className="products-load-error" role="alert">
          <p>{error}</p>
          <button
            type="button"
            className="panel-action"
            onClick={retryLoadingProducts}
          >
            Try again
          </button>
        </div>
      ) : products.length === 0 ? (
        <p>No products are currently available.</p>
      ) : (
        <StaggerContainer className="products-grid">
          {products.map((product) => (
            <StaggerItem
              className="product-card"
              key={product.id}
              hoverLift
            >
              {/* Product Image Placeholder */}
              <div className="product-image">
                <div className="product-image-icon">
                  <ShoppingCart size={28} />
                </div>

                <span className="product-badge">
                  <Sparkles size={11} />
                  {product.badge}
                </span>
              </div>

              {/* Product Information */}
              <div className="product-card-content">
                <span className="product-category">
                  {product.category}
                </span>

                <Link
                  to={`/products/${product.id}`}
                  className="product-name"
                >
                  {product.name}
                </Link>

                <div className="product-rating">
                  <div>
                    <Star size={13} fill="currentColor" />
                    <span>{product.rating}</span>
                  </div>

                  <span>
                    ({product.reviews.toLocaleString("en-IN")})
                  </span>
                </div>

                <div className="product-card-bottom">
                  <strong>
                    ₹{product.price.toLocaleString("en-IN")}
                  </strong>

                  <Link
                    to={`/products/${product.id}`}
                    className="product-view-button"
                  >
                    <ArrowUpRight size={15} />
                  </Link>
                </div>
              </div>
            </StaggerItem>
          ))}
        </StaggerContainer>
      )}

    </section>
  );
}

export default Products;