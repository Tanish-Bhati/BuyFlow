function SkeletonBlock({ className = "" }) {
  return (
    <span
      className={`skeleton-block${className ? ` ${className}` : ""}`}
      aria-hidden="true"
    />
  );
}

function SkeletonStatCards({ count = 4 }) {
  return (
    <div className="dashboard-stats skeleton-stat-grid">
      {Array.from({ length: count }, (_, index) => (
        <div className="stat-card skeleton-stat-card" key={index}>
          <SkeletonBlock className="skeleton-stat-icon" />
          <div className="skeleton-stat-copy">
            <SkeletonBlock className="skeleton-line skeleton-label" />
            <SkeletonBlock className="skeleton-line skeleton-value" />
            <SkeletonBlock className="skeleton-line skeleton-detail" />
          </div>
        </div>
      ))}
    </div>
  );
}

function ProductSkeletonGrid({ count = 8 }) {
  return (
    <div
      className="products-grid"
      role="status"
      aria-label="Loading products"
      aria-busy="true"
    >
      {Array.from({ length: count }, (_, index) => (
        <article className="product-card skeleton-product-card" key={index}>
          <div className="product-image">
            <SkeletonBlock className="skeleton-product-badge" />
            <SkeletonBlock className="skeleton-product-icon" />
          </div>
          <div className="product-card-content">
            <SkeletonBlock className="skeleton-line skeleton-category" />
            <SkeletonBlock className="skeleton-line skeleton-product-name" />
            <SkeletonBlock className="skeleton-line skeleton-rating" />
            <div className="skeleton-product-bottom">
              <SkeletonBlock className="skeleton-line skeleton-price" />
              <SkeletonBlock className="skeleton-product-action" />
            </div>
          </div>
        </article>
      ))}
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div
      className="dashboard-skeleton"
      role="status"
      aria-label="Loading dashboard activity"
      aria-busy="true"
    >
      <SkeletonStatCards />

      <div className="dashboard-grid">
        <section className="dashboard-panel large-panel">
          <div className="panel-header skeleton-panel-heading">
            <div>
              <SkeletonBlock className="skeleton-line skeleton-heading" />
              <SkeletonBlock className="skeleton-line skeleton-description" />
            </div>
          </div>
          <div className="journey-chart skeleton-journey-chart">
            {Array.from({ length: 4 }, (_, index) => (
              <div className="journey-step skeleton-journey-step" key={index}>
                <SkeletonBlock className="skeleton-line skeleton-journey-label" />
                <SkeletonBlock className="skeleton-line skeleton-journey-value" />
                <SkeletonBlock className="skeleton-line skeleton-journey-bar" />
              </div>
            ))}
          </div>
        </section>

        <section className="dashboard-panel">
          <div className="panel-header skeleton-panel-heading">
            <div>
              <SkeletonBlock className="skeleton-line skeleton-heading" />
              <SkeletonBlock className="skeleton-line skeleton-description" />
            </div>
          </div>
          <div className="skeleton-account-activity">
            <SkeletonBlock className="skeleton-line" />
            <SkeletonBlock className="skeleton-line" />
          </div>
        </section>
      </div>
    </div>
  );
}

function RecommendationSkeleton() {
  return (
    <div
      className="recommendation-skeleton"
      role="status"
      aria-label="Loading recommendations"
      aria-busy="true"
    >
      <SkeletonStatCards />

      <section className="dashboard-panel skeleton-recommendation-overview">
        <SkeletonBlock className="skeleton-recommendation-mark" />
        <div>
          <SkeletonBlock className="skeleton-line skeleton-label" />
          <SkeletonBlock className="skeleton-line skeleton-heading" />
          <SkeletonBlock className="skeleton-line skeleton-description" />
        </div>
      </section>

      {Array.from({ length: 4 }, (_, groupIndex) => (
        <section
          className="dashboard-panel skeleton-recommendation-group"
          key={groupIndex}
        >
          <div className="skeleton-panel-heading">
            <SkeletonBlock className="skeleton-line skeleton-heading" />
            <SkeletonBlock className="skeleton-line skeleton-description" />
          </div>
          <div className="recommendation-products">
            {Array.from({ length: 3 }, (_, productIndex) => (
              <article
                className="recommendation-product skeleton-recommendation-product"
                key={productIndex}
              >
                <SkeletonBlock className="skeleton-recommendation-image" />
                <SkeletonBlock className="skeleton-line skeleton-product-name" />
                <SkeletonBlock className="skeleton-line skeleton-description" />
              </article>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function AnalyticsSkeleton() {
  return (
    <div
      className="analytics-skeleton"
      role="status"
      aria-label="Loading analytics"
      aria-busy="true"
    >
      <SkeletonStatCards />
      <div className="dashboard-grid analytics-main-grid">
        <section className="dashboard-panel large-panel skeleton-analytics-chart">
          <div className="skeleton-panel-heading">
            <SkeletonBlock className="skeleton-line skeleton-heading" />
            <SkeletonBlock className="skeleton-line skeleton-description" />
          </div>
          <SkeletonBlock className="skeleton-chart-area" />
        </section>
        <section className="dashboard-panel skeleton-analytics-conversion">
          <div className="skeleton-panel-heading">
            <SkeletonBlock className="skeleton-line skeleton-heading" />
            <SkeletonBlock className="skeleton-line skeleton-description" />
          </div>
          <SkeletonBlock className="skeleton-conversion-circle" />
          <SkeletonBlock className="skeleton-line skeleton-description" />
          <SkeletonBlock className="skeleton-line skeleton-description" />
          <SkeletonBlock className="skeleton-line skeleton-description" />
        </section>
      </div>
      <div className="dashboard-grid analytics-lower-grid">
        <section className="dashboard-panel">
          <div className="skeleton-panel-heading">
            <SkeletonBlock className="skeleton-line skeleton-heading" />
            <SkeletonBlock className="skeleton-line skeleton-description" />
          </div>
          <SkeletonBlock className="skeleton-chart-area skeleton-behavior-list" />
        </section>
        <section className="dashboard-panel">
          <div className="skeleton-panel-heading">
            <SkeletonBlock className="skeleton-line skeleton-heading" />
            <SkeletonBlock className="skeleton-line skeleton-description" />
          </div>
          <SkeletonBlock className="skeleton-chart-area skeleton-behavior-list" />
        </section>
      </div>
    </div>
  );
}

function JourneySkeleton() {
  return (
    <div
      className="journey-skeleton"
      role="status"
      aria-label="Loading customer journey"
      aria-busy="true"
    >
      <SkeletonStatCards count={7} />
      <section className="dashboard-panel skeleton-journey-funnel">
        <div className="skeleton-panel-heading">
          <SkeletonBlock className="skeleton-line skeleton-heading" />
          <SkeletonBlock className="skeleton-line skeleton-description" />
        </div>
        {Array.from({ length: 4 }, (_, index) => (
          <div className="skeleton-funnel-stage" key={index}>
            <SkeletonBlock className="skeleton-funnel-icon" />
            <SkeletonBlock className="skeleton-line skeleton-funnel-copy" />
          </div>
        ))}
      </section>
      <div className="dashboard-grid journey-analysis-grid">
        <section className="dashboard-panel">
          <div className="skeleton-panel-heading">
            <SkeletonBlock className="skeleton-line skeleton-heading" />
            <SkeletonBlock className="skeleton-line skeleton-description" />
          </div>
          <SkeletonBlock className="skeleton-chart-area skeleton-behavior-list" />
        </section>
        <section className="dashboard-panel">
          <div className="skeleton-panel-heading">
            <SkeletonBlock className="skeleton-line skeleton-heading" />
            <SkeletonBlock className="skeleton-line skeleton-description" />
          </div>
          <SkeletonBlock className="skeleton-chart-area skeleton-behavior-list" />
        </section>
      </div>
      <section className="dashboard-panel skeleton-recent-activity">
        <div className="skeleton-panel-heading">
          <SkeletonBlock className="skeleton-line skeleton-heading" />
          <SkeletonBlock className="skeleton-line skeleton-description" />
        </div>
        {Array.from({ length: 4 }, (_, index) => (
          <SkeletonBlock className="skeleton-line skeleton-activity-row" key={index} />
        ))}
      </section>
    </div>
  );
}

function CartSkeleton() {
  return (
    <div
      className="cart-skeleton"
      role="status"
      aria-label="Restoring your saved cart"
      aria-busy="true"
    >
      <div className="cart-skeleton-items">
        <SkeletonBlock className="skeleton-line skeleton-heading" />
        {Array.from({ length: 3 }, (_, index) => (
          <div className="cart-skeleton-item" key={index}>
            <SkeletonBlock className="cart-skeleton-image" />
            <div>
              <SkeletonBlock className="skeleton-line skeleton-product-name" />
              <SkeletonBlock className="skeleton-line skeleton-description" />
            </div>
            <SkeletonBlock className="cart-skeleton-quantity" />
          </div>
        ))}
      </div>
      <div className="cart-skeleton-summary">
        <SkeletonBlock className="skeleton-line skeleton-heading" />
        <SkeletonBlock className="skeleton-line skeleton-description" />
        <SkeletonBlock className="skeleton-line skeleton-description" />
        <SkeletonBlock className="skeleton-line skeleton-value" />
        <SkeletonBlock className="cart-skeleton-button" />
      </div>
    </div>
  );
}

function ProductDetailsSkeleton() {
  return (
    <div
      className="product-details-skeleton"
      role="status"
      aria-label="Loading product details"
      aria-busy="true"
    >
      <SkeletonBlock className="product-details-skeleton-visual" />
      <div className="product-details-skeleton-copy">
        <SkeletonBlock className="skeleton-line skeleton-category" />
        <SkeletonBlock className="skeleton-line skeleton-heading" />
        <SkeletonBlock className="skeleton-line skeleton-description" />
        <SkeletonBlock className="skeleton-line skeleton-value" />
        <SkeletonBlock className="skeleton-chart-area product-details-skeleton-description" />
      </div>
    </div>
  );
}

export {
  AnalyticsSkeleton,
  CartSkeleton,
  DashboardSkeleton,
  JourneySkeleton,
  ProductDetailsSkeleton,
  ProductSkeletonGrid,
  RecommendationSkeleton,
  SkeletonBlock,
  SkeletonStatCards,
};
