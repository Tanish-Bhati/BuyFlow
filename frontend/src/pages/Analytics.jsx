import {
  BadgeCheck,
  CreditCard,
  ShoppingCart,
  UsersRound,
} from "lucide-react";
import { useJourney } from "../context/JourneyContext";
import { AnalyticsSkeleton } from "../components/loading/Skeletons";
import ScrollReveal from "../components/animations/ScrollReveal";
import StaggerContainer from "../components/animations/StaggerContainer";
import StaggerItem from "../components/animations/StaggerItem";

function countEvents(events, eventType) {
  return events.filter((event) => event.eventType === eventType).length;
}

function calculateRate(numerator, denominator) {
  if (denominator === 0) {
    return 0;
  }

  return Math.min(100, Math.max(0, (numerator / denominator) * 100));
}

function formatRate(rate) {
  return `${rate.toFixed(1)}%`;
}

function formatCurrency(amount) {
  return `₹${amount.toLocaleString("en-IN", {
    maximumFractionDigits: 2,
  })}`;
}

function formatCompactCurrency(amount) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(amount);
}

function getRecentWeeklyRevenue(purchases) {
  const currentWeekStart = new Date();
  const daysSinceMonday = (currentWeekStart.getDay() + 6) % 7;
  currentWeekStart.setDate(currentWeekStart.getDate() - daysSinceMonday);
  currentWeekStart.setHours(0, 0, 0, 0);

  return Array.from({ length: 8 }, (_, index) => {
    const weekStart = new Date(currentWeekStart);
    weekStart.setDate(weekStart.getDate() - (7 - index) * 7);
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekEnd.getDate() + 7);

    const revenue = purchases.reduce((sum, purchase) => {
      const timestamp = new Date(purchase.timestamp).getTime();
      const amount = Number(purchase.metadata?.total);

      if (
        timestamp >= weekStart.getTime() &&
        timestamp < weekEnd.getTime() &&
        Number.isFinite(amount)
      ) {
        return sum + amount;
      }

      return sum;
    }, 0);

    return { label: `W${index + 1}`, revenue };
  });
}

function Analytics() {
  const { events, journeyError, isLoading, retryJourney } = useJourney();
  const productViews = countEvents(events, "PRODUCT_VIEWED");
  const addToCart = countEvents(events, "ADD_TO_CART");
  const checkoutStarted = countEvents(events, "CHECKOUT_STARTED");
  const purchases = events.filter(
    (event) => event.eventType === "PURCHASE_COMPLETED"
  );
  const purchaseCount = purchases.length;
  const purchaseConversionRate = calculateRate(purchaseCount, productViews);
  const cartConversionRate = calculateRate(checkoutStarted, addToCart);
  const checkoutConversionRate = calculateRate(
    purchaseCount,
    checkoutStarted
  );
  const cartAbandonmentRate = calculateRate(
    Math.max(addToCart - checkoutStarted, 0),
    addToCart
  );
  const checkoutAbandonmentRate = calculateRate(
    Math.max(checkoutStarted - purchaseCount, 0),
    checkoutStarted
  );
  const totalRevenue = purchases.reduce((sum, purchase) => {
    const amount = Number(purchase.metadata?.total);
    return Number.isFinite(amount) ? sum + amount : sum;
  }, 0);
  const averageOrderValue =
    purchaseCount === 0 ? 0 : totalRevenue / purchaseCount;
  const weeklyRevenue = getRecentWeeklyRevenue(purchases);
  const chartMaximum = Math.max(
    ...weeklyRevenue.map((week) => week.revenue),
    0
  );
  const revenueAxis = [
    chartMaximum,
    (chartMaximum * 2) / 3,
    chartMaximum / 3,
    0,
  ];

  return (
    <section className="dashboard-content analytics-content">

      {/* Header */}
      <div className="dashboard-welcome analytics-welcome">
        <div className="analytics-title-group">
          <span className="analytics-eyebrow">Performance overview</span>
          <h2>Customer Analytics</h2>
          <p>
            Understand customer behavior, conversion performance, and revenue.
          </p>
        </div>
        <select className="journey-filter">
          <option>Last 30 days</option>
          <option>Last 7 days</option>
          <option>Last 90 days</option>
        </select>
      </div>

      {journeyError && (
        <p className="journey-load-error" role="alert">
          {journeyError}{" "}
          <button type="button" onClick={retryJourney} disabled={isLoading}>
            Retry
          </button>
        </p>
      )}

      {isLoading ? (
        <AnalyticsSkeleton />
      ) : (
        <>
      {/* Analytics Stats */}
      <StaggerContainer className="dashboard-stats analytics-stats">
        <StaggerItem className="stat-card analytics-stat-card" hoverLift>
          <div className="stat-icon analytics-stat-icon">
            <CreditCard size={19} />
          </div>
          <div className="stat-content">
            <span>Total Revenue</span>
            <strong>{formatCurrency(totalRevenue)}</strong>
            <div className="analytics-stat-meta">
              <small>From completed purchases</small>
              <span
                className="analytics-stat-trend"
                aria-label="Trend data unavailable"
                title="Trend data unavailable"
              >
                —
              </span>
            </div>
          </div>
        </StaggerItem>

        <StaggerItem className="stat-card analytics-stat-card" hoverLift>
          <div className="stat-icon analytics-stat-icon">
            <BadgeCheck size={19} />
          </div>
          <div className="stat-content">
            <span>Conversion Rate</span>
            <strong>{formatRate(purchaseConversionRate)}</strong>
            <div className="analytics-stat-meta">
              <small>Purchases / product views</small>
              <span
                className="analytics-stat-trend"
                aria-label="Trend data unavailable"
                title="Trend data unavailable"
              >
                —
              </span>
            </div>
          </div>
        </StaggerItem>

        <StaggerItem className="stat-card analytics-stat-card" hoverLift>
          <div className="stat-icon analytics-stat-icon">
            <ShoppingCart size={19} />
          </div>
          <div className="stat-content">
            <span>Average Order Value</span>
            <strong>{formatCurrency(averageOrderValue)}</strong>
            <div className="analytics-stat-meta">
              <small>Per completed purchase</small>
              <span
                className="analytics-stat-trend"
                aria-label="Trend data unavailable"
                title="Trend data unavailable"
              >
                —
              </span>
            </div>
          </div>
        </StaggerItem>

        <StaggerItem className="stat-card analytics-stat-card" hoverLift>
          <div className="stat-icon analytics-stat-icon">
            <UsersRound size={19} />
          </div>
          <div className="stat-content">
            <span>Active Customers</span>
            <strong>—</strong>
            <div className="analytics-stat-meta">
              <small>Customer IDs are not tracked</small>
              <span
                className="analytics-stat-trend"
                aria-label="Trend data unavailable"
                title="Trend data unavailable"
              >
                —
              </span>
            </div>
          </div>
        </StaggerItem>
      </StaggerContainer>

      {/* Revenue & Conversion */}
      <ScrollReveal className="dashboard-grid analytics-main-grid">

        {/* Revenue Chart */}
        <div className="dashboard-panel large-panel analytics-revenue-panel">

          <div className="panel-header analytics-panel-header">
            <div>
              <span className="analytics-panel-eyebrow">Revenue</span>
              <h3>Revenue Performance</h3>
              <p>
                {formatCurrency(totalRevenue)} total revenue ·{" "}
                {formatCurrency(averageOrderValue)} average order value
              </p>
            </div>
          </div>

          <div className="analytics-chart">

            <div className="chart-y-axis analytics-chart-y-axis">
              {revenueAxis.map((tick, index) => (
                <span key={index}>{formatCompactCurrency(tick)}</span>
              ))}
            </div>

            <div className="chart-area analytics-chart-area">

              <div className="chart-grid-line analytics-chart-grid-line"></div>
              <div className="chart-grid-line analytics-chart-grid-line"></div>
              <div className="chart-grid-line analytics-chart-grid-line"></div>
              <div className="chart-grid-line analytics-chart-grid-line"></div>

              <div className="revenue-bars">

                {weeklyRevenue.map((week) => (
                  <div className="revenue-bar-group" key={week.label}>
                    <div
                      className="revenue-bar"
                      style={{
                        height: `${
                          chartMaximum === 0
                            ? 0
                            : (week.revenue / chartMaximum) * 100
                        }%`,
                      }}
                      title={`${week.label}: ${formatCurrency(week.revenue)}`}
                    />
                    <span>{week.label}</span>
                  </div>
                ))}
              </div>

            </div>

          </div>

        </div>

        {/* Conversion */}
        <div className="dashboard-panel analytics-conversion-panel">

          <div className="panel-header analytics-panel-header">
            <div>
              <span className="analytics-panel-eyebrow">Conversion</span>
              <h3>Purchase Conversion Rate</h3>
              <p>Purchases as a share of tracked product views</p>
            </div>
          </div>

          <div className="conversion-summary">
            <strong>{formatRate(purchaseConversionRate)}</strong>
            <span className="conversion-positive">
              Based on {purchaseCount.toLocaleString("en-IN")} purchases
            </span>
          </div>

          <div className="conversion-visual">

            <div
              className="conversion-circle analytics-conversion-circle"
              style={{ "--conversion-progress": `${purchaseConversionRate}%` }}
            >
              <div>
                <strong>{formatRate(purchaseConversionRate)}</strong>
                <span>Conversion</span>
              </div>
            </div>

          </div>

          <div className="conversion-details analytics-conversion-details">

            <div>
              <span>Product Views</span>
              <strong>{productViews.toLocaleString("en-IN")}</strong>
            </div>
            <div>
              <span>Add to Cart</span>
              <strong>{addToCart.toLocaleString("en-IN")}</strong>
            </div>
            <div>
              <span>Checkout Started</span>
              <strong>{checkoutStarted.toLocaleString("en-IN")}</strong>
            </div>
            <div>
              <span>Purchases</span>
              <strong>{purchaseCount.toLocaleString("en-IN")}</strong>
            </div>

          </div>

        </div>

      </ScrollReveal>

      {/* Customer Behavior */}
      <ScrollReveal className="dashboard-grid analytics-lower-grid">

        <div className="dashboard-panel analytics-behavior-panel">

          <div className="panel-header analytics-panel-header">
            <div>
              <span className="analytics-panel-eyebrow">Engagement</span>
              <h3>Customer Behavior</h3>
              <p>Key engagement metrics</p>
            </div>
          </div>

          <div className="behavior-list">

            <div className="behavior-item analytics-behavior-item analytics-behavior-item-muted">
              <div>
                <strong>Average Session</strong>
                <span>Session duration is not tracked</span>
              </div>

              <b>—</b>
            </div>

            <div className="behavior-item analytics-behavior-item analytics-behavior-item-muted">
              <div>
                <strong>Pages per Session</strong>
                <span>Session identifiers are not tracked</span>
              </div>

              <b>—</b>
            </div>

            <div className="behavior-item analytics-behavior-item">
              <div>
                <strong>Cart Conversion Rate</strong>
                <span>Cart additions that proceeded to checkout</span>
                <div className="analytics-behavior-meter" aria-hidden="true">
                  <span style={{ width: `${cartConversionRate}%` }} />
                </div>
              </div>

              <b>{formatRate(cartConversionRate)}</b>
            </div>

            <div className="behavior-item analytics-behavior-item">
              <div>
                <strong>Checkout Conversion Rate</strong>
                <span>Checkouts completed as purchases</span>
                <div className="analytics-behavior-meter" aria-hidden="true">
                  <span style={{ width: `${checkoutConversionRate}%` }} />
                </div>
              </div>

              <b>{formatRate(checkoutConversionRate)}</b>
            </div>

            <div className="behavior-item analytics-behavior-item">
              <div>
                <strong>Cart Abandonment Rate</strong>
                <span>Cart additions that did not start checkout</span>
                <div className="analytics-behavior-meter" aria-hidden="true">
                  <span style={{ width: `${cartAbandonmentRate}%` }} />
                </div>
              </div>

              <b>{formatRate(cartAbandonmentRate)}</b>
            </div>

            <div className="behavior-item analytics-behavior-item">
              <div>
                <strong>Checkout Abandonment Rate</strong>
                <span>Checkouts that did not complete a purchase</span>
                <div className="analytics-behavior-meter" aria-hidden="true">
                  <span style={{ width: `${checkoutAbandonmentRate}%` }} />
                </div>
              </div>

              <b>{formatRate(checkoutAbandonmentRate)}</b>
            </div>

            <div className="behavior-item analytics-behavior-item analytics-behavior-item-muted">
              <div>
                <strong>Repeat Purchase</strong>
                <span>Customer identity is not tracked</span>
              </div>

              <b>—</b>
            </div>

          </div>

        </div>

        {/* Device Analytics */}
        <div className="dashboard-panel analytics-sources-panel">

          <div className="panel-header analytics-panel-header">
            <div>
              <span className="analytics-panel-eyebrow">Acquisition</span>
              <h3>Customer Sources</h3>
              <p>Where your customers come from</p>
            </div>
          </div>

          <div className="source-list">

            <div className="source-item">
              <div className="source-label">
                <span>Organic Search</span>
                <strong>38%</strong>
              </div>

              <div className="source-track">
                <div style={{ width: "38%" }}></div>
              </div>
            </div>

            <div className="source-item">
              <div className="source-label">
                <span>Direct</span>
                <strong>26%</strong>
              </div>

              <div className="source-track">
                <div style={{ width: "26%" }}></div>
              </div>
            </div>

            <div className="source-item">
              <div className="source-label">
                <span>Social Media</span>
                <strong>21%</strong>
              </div>

              <div className="source-track">
                <div style={{ width: "21%" }}></div>
              </div>
            </div>

            <div className="source-item">
              <div className="source-label">
                <span>Referral</span>
                <strong>15%</strong>
              </div>

              <div className="source-track">
                <div style={{ width: "15%" }}></div>
              </div>
            </div>

          </div>

        </div>

      </ScrollReveal>

        </>
      )}
    </section>
  );
}

export default Analytics;