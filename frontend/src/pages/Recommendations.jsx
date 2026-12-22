import {
  ArrowUpRight,
  Brain,
  ShoppingBag,
  Sparkles,
  Target,
  TrendingUp,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { apiRequest } from "../lib/api";
import { RecommendationSkeleton } from "../components/loading/Skeletons";
import ScrollReveal from "../components/animations/ScrollReveal";
import StaggerContainer from "../components/animations/StaggerContainer";
import StaggerItem from "../components/animations/StaggerItem";
import AnimatedButton from "../components/animations/AnimatedButton";

const RECOMMENDATION_GROUPS = [
  {
    key: "personalized",
    title: "Personalized for you",
    description: "Ranked from your behavior, purchase history, and product signals.",
    emptyMessage: "Your activity will help personalize this list as you browse.",
  },
  {
    key: "frequently_bought_together",
    title: "Frequently bought together",
    description: "Products that appear alongside items in your completed orders.",
    emptyMessage: "Complete a purchase to discover products bought together.",
  },
  {
    key: "popular",
    title: "Popular products",
    description: "Ranked by completed-order frequency and quantity purchased.",
    emptyMessage: "There are no products available to recommend yet.",
  },
  {
    key: "category_based",
    title: "Based on your interests",
    description: "Unpurchased products from categories you engage with.",
    emptyMessage: "Browse products to build your category preferences.",
  },
];

const PROFILE_MODES = {
  cold_start: "Cold start",
  behavior: "Behavior-based",
  purchase_history: "Purchase history",
};

function formatCurrency(value) {
  return `₹${Number(value).toLocaleString("en-IN", {
    maximumFractionDigits: 2,
  })}`;
}

function getOverviewMessage(profile) {
  if (profile.mode === "purchase_history") {
    return "Your completed orders, product interactions, and category preferences are combined with products customers buy together.";
  }

  if (profile.mode === "behavior") {
    return "Your product views, cart additions, and checkout activity are combined with category interest and purchase popularity.";
  }

  if (profile.popularity_source === "catalog_ratings") {
    return "There is no activity or purchase history yet. Cold-start suggestions use product ratings and review counts until purchase data is available.";
  }

  if (profile.popularity_source === "product_catalog") {
    return "There is no activity or purchase history yet. Showing available products until purchase and interaction data is recorded.";
  }

  return "There is no activity or purchase history yet. Cold-start suggestions use completed-order popularity.";
}

function validateRecommendationResponse(result) {
  const groups = result?.recommendations;
  const groupKeys = RECOMMENDATION_GROUPS.map(({ key }) => key);

  if (
    !groups ||
    groupKeys.some((key) => !Array.isArray(groups[key])) ||
    !result.profile ||
    !Array.isArray(result.profile.preferred_categories)
  ) {
    throw new Error("The recommendations response has an invalid format.");
  }

  return result;
}

function Recommendations() {
  const [recommendationData, setRecommendationData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const requestController = useRef(null);

  const requestRecommendations = useCallback(async (signal) => {
    const result = await apiRequest("/recommendations", { signal });
    return validateRecommendationResponse(result);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    requestController.current = controller;

    requestRecommendations(controller.signal)
      .then((result) => {
        if (active) {
          setRecommendationData(result);
        }
      })
      .catch((requestError) => {
        if (active && requestError.name !== "AbortError") {
          console.error("Failed to load recommendations:", requestError);
          setError(
            "Unable to load recommendations right now. Please try again."
          );
        }
      })
      .finally(() => {
        if (active) {
          requestController.current = null;
          setIsLoading(false);
        }
      });

    return () => {
      active = false;
      requestController.current?.abort();
      requestController.current = null;
    };
  }, [requestRecommendations]);

  const handleRefresh = async () => {
    if (requestController.current) {
      return;
    }

    const controller = new AbortController();
    requestController.current = controller;
    setIsLoading(true);
    setError("");

    try {
      const result = await requestRecommendations(controller.signal);
      setRecommendationData(result);
    } catch (requestError) {
      if (requestError.name !== "AbortError") {
        console.error("Failed to refresh recommendations:", requestError);
        setError("Unable to load recommendations right now. Please try again.");
      }
    } finally {
      if (requestController.current === controller) {
        requestController.current = null;
        setIsLoading(false);
      }
    }
  };

  const recommendations = recommendationData?.recommendations;
  const profile = recommendationData?.profile;

  return (
    <section className="dashboard-content">
      <ScrollReveal className="dashboard-welcome">
        <div>
          <h2>Recommendations</h2>
          <p>
            Product suggestions generated from your activity and real purchase
            data.
          </p>
        </div>

        <AnimatedButton
          type="button"
          className="dashboard-action"
          onClick={() => void handleRefresh()}
          disabled={isLoading}
          aria-busy={isLoading}
        >
          {isLoading ? "Refreshing..." : "Refresh recommendations"}
          <Sparkles size={16} aria-hidden="true" />
        </AnimatedButton>
      </ScrollReveal>

      {isLoading && !recommendationData && <RecommendationSkeleton />}

      {error && (
        <div className="recommendation-error" role="alert">
          <p>{error}</p>
          <AnimatedButton
            type="button"
            className="panel-action"
            onClick={() => void handleRefresh()}
            disabled={isLoading}
          >
            Try again
          </AnimatedButton>
        </div>
      )}

      {profile && recommendations && (
        <>
          <StaggerContainer className="dashboard-stats">
            <RecommendationStat
              Icon={Sparkles}
              label="Personalized products"
              value={recommendations.personalized.length}
              detail="Ranked from your signals"
            />
            <RecommendationStat
              Icon={ShoppingBag}
              label="Purchased products"
              value={profile.purchased_product_count}
              detail="Excluded from suggestions"
            />
            <RecommendationStat
              Icon={TrendingUp}
              label="Behavior signals"
              value={profile.interaction_days}
              detail="Distinct product and event days"
            />
            <RecommendationStat
              Icon={Target}
              label="Preferred categories"
              value={profile.preferred_categories.length}
              detail="Normalized to your strongest interest"
            />
          </StaggerContainer>

          <ScrollReveal className="dashboard-panel recommendation-overview">
            <div className="recommendation-ai-header">
              <div className="recommendation-ai-icon">
                <Brain size={22} aria-hidden="true" />
              </div>

              <div>
                <span className="recommendation-label">
                  BUYFLOW RECOMMENDATIONS
                </span>
                <h3>
                  {PROFILE_MODES[profile.mode] ?? "Data-driven suggestions"}
                </h3>
                <p>{getOverviewMessage(profile)}</p>
              </div>
            </div>

            <div className="recommendation-ai-metrics">
              <div>
                <span>Behavior signals used</span>
                <strong>
                  {Number(profile.interaction_days).toLocaleString("en-IN")}
                </strong>
              </div>
              <div>
                <span>Purchased products</span>
                <strong>
                  {Number(profile.purchased_product_count).toLocaleString(
                    "en-IN"
                  )}
                </strong>
              </div>
              <div>
                <span>Recommendation groups</span>
                <strong>
                  {RECOMMENDATION_GROUPS.length.toLocaleString("en-IN")}
                </strong>
              </div>
            </div>
          </ScrollReveal>

          {RECOMMENDATION_GROUPS.map((group) => {
            const products = recommendations[group.key];

            return (
              <ScrollReveal
                className="dashboard-panel"
                key={group.key}
              >
                <div className="panel-header">
                  <div>
                    <h3>{group.title}</h3>
                    <p>{group.description}</p>
                  </div>

                  {group.key === "personalized" && (
                    <Link to="/products" className="panel-action">
                      Browse products
                      <ArrowUpRight size={15} aria-hidden="true" />
                    </Link>
                  )}
                </div>

                {products.length > 0 ? (
                  <StaggerContainer className="recommendation-products">
                    {products.map((product) => (
                      <RecommendationProduct
                        key={`${group.key}-${product.product_id}`}
                        product={product}
                      />
                    ))}
                  </StaggerContainer>
                ) : (
                  <p className="recommendation-empty">{group.emptyMessage}</p>
                )}
              </ScrollReveal>
            );
          })}

          <StaggerContainer className="dashboard-grid">
            <StaggerItem className="dashboard-panel" hoverLift>
              <div className="panel-header">
                <div>
                  <h3>Your category preferences</h3>
                  <p>Relative interest from your activity and orders</p>
                </div>
              </div>

              {profile.preferred_categories.length > 0 ? (
                <div className="preference-list">
                  {profile.preferred_categories.map(({ category, score }) => {
                    const percentage = Math.round(score * 100);

                    return (
                      <div className="preference-item" key={category}>
                        <div>
                          <span>{category}</span>
                          <strong>{percentage}%</strong>
                        </div>
                        <div
                          className="preference-track"
                          role="meter"
                          aria-label={`${category} relative interest`}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-valuenow={percentage}
                        >
                          <div style={{ width: `${percentage}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="recommendation-empty">
                  Category preferences will appear after you view, add, or buy
                  products.
                </p>
              )}
            </StaggerItem>

            <StaggerItem className="dashboard-panel" hoverLift>
              <div className="panel-header">
                <div>
                  <h3>How recommendations are scored</h3>
                  <p>Each component is normalized before ranking</p>
                </div>
              </div>

              <div className="model-performance">
                <ScoringSignal
                  Icon={TrendingUp}
                  title="Your product preferences"
                  description="Weighted product interactions and completed purchases."
                />
                <ScoringSignal
                  Icon={ShoppingBag}
                  title="Products bought together"
                  description="Co-purchase frequency in completed orders."
                />
                <ScoringSignal
                  Icon={Target}
                  title="Popularity and category interest"
                  description="Order frequency, quantity purchased, and your category preferences."
                />
              </div>
            </StaggerItem>
          </StaggerContainer>
        </>
      )}
    </section>
  );
}

function RecommendationStat({ Icon, label, value, detail }) {
  return (
    <StaggerItem className="stat-card" hoverLift>
      <div className="stat-icon">
        <Icon size={19} aria-hidden="true" />
      </div>
      <div className="stat-content">
        <span>{label}</span>
        <strong>{Number(value).toLocaleString("en-IN")}</strong>
        <small>{detail}</small>
      </div>
    </StaggerItem>
  );
}

function RecommendationProduct({ product }) {
  const [imageFailed, setImageFailed] = useState(false);

  return (
    <StaggerItem as="article" className="recommendation-product" hoverLift>
      <div className="product-placeholder">
        {product.image_url && !imageFailed ? (
          <img
            src={product.image_url}
            alt=""
            loading="lazy"
            onError={() => setImageFailed(true)}
          />
        ) : (
          <ShoppingBag size={26} aria-hidden="true" />
        )}
      </div>

      <div className="recommendation-product-info">
        <div>
          <Link
            to={`/products/${product.product_id}`}
            className="recommendation-product-link"
          >
            {product.product_name}
          </Link>
          <span>
            {product.category} · {formatCurrency(product.price)}
          </span>
        </div>

        <div
          className="recommendation-score"
          aria-label={`Recommendation score ${Math.round(product.score * 100)} percent`}
        >
          <Target size={14} aria-hidden="true" />
          <strong>{Math.round(product.score * 100)}%</strong>
          <span>Score</span>
        </div>
      </div>

      <div className="recommendation-reason">
        <Sparkles size={14} aria-hidden="true" />
        {product.reason}
      </div>
    </StaggerItem>
  );
}

function ScoringSignal({ Icon, title, description }) {
  return (
    <div className="model-performance-item">
      <div className="model-performance-icon">
        <Icon size={17} aria-hidden="true" />
      </div>
      <div>
        <strong>{title}</strong>
        <span>{description}</span>
      </div>
    </div>
  );
}

export default Recommendations;
