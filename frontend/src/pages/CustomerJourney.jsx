import {
  Activity,
  BadgeCheck,
  CreditCard,
  Eye,
  ShoppingCart,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { useJourney } from "../context/JourneyContext";
import { JourneySkeleton } from "../components/loading/Skeletons";
import ScrollReveal from "../components/animations/ScrollReveal";
import StaggerContainer from "../components/animations/StaggerContainer";
import StaggerItem from "../components/animations/StaggerItem";

const eventDetails = {
  PRODUCT_VIEWED: {
    label: "Product Viewed",
    status: "Viewed",
    Icon: Eye,
  },
  ADD_TO_CART: {
    label: "Added to Cart",
    status: "Added",
    Icon: ShoppingCart,
  },
  CHECKOUT_STARTED: {
    label: "Checkout Started",
    status: "Started",
    Icon: CreditCard,
  },
  PURCHASE_COMPLETED: {
    label: "Purchase Completed",
    status: "Completed",
    Icon: BadgeCheck,
  },
};

function getEventProducts(event) {
  if (event.productName) {
    return {
      names: event.productName,
      categories: event.metadata?.category || "—",
    };
  }

  const items = event.metadata?.items ?? [];
  const names = items.map((item) => item.productName).filter(Boolean);
  const categories = [
    ...new Set(items.map((item) => item.category).filter(Boolean)),
  ];

  return {
    names: names.length > 0 ? names.join(", ") : "—",
    categories: categories.length > 0 ? categories.join(", ") : "—",
  };
}

function formatTimestamp(timestamp) {
  const date = new Date(timestamp);

  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  return date.toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function getEventCount(events, eventType) {
  return events.filter((event) => event.eventType === eventType).length;
}

function getRate(numerator, denominator) {
  if (denominator === 0) {
    return 0;
  }

  return Math.min(100, Math.max(0, (numerator / denominator) * 100));
}

function formatRate(rate) {
  return `${rate.toFixed(1)}%`;
}

function CustomerJourney() {
  const { events, journeyError, isLoading, retryJourney } = useJourney();
  const recentEvents = [...events].reverse();
  const productViews = getEventCount(events, "PRODUCT_VIEWED");
  const cartAdditions = getEventCount(events, "ADD_TO_CART");
  const checkoutStarted = getEventCount(events, "CHECKOUT_STARTED");
  const purchases = getEventCount(events, "PURCHASE_COMPLETED");

  const purchaseConversionRate = getRate(purchases, productViews);
  const cartDropoffCount = Math.max(cartAdditions - checkoutStarted, 0);
  const cartDropoffRate = getRate(cartDropoffCount, cartAdditions);
  const checkoutDropoffCount = Math.max(checkoutStarted - purchases, 0);
  const checkoutDropoffRate = getRate(
    checkoutDropoffCount,
    checkoutStarted
  );
  const productToCartRate = getRate(cartAdditions, productViews);

  const stats = [
    {
      label: "Total Product Views",
      value: productViews,
      detail: "Recorded product views",
      Icon: Eye,
    },
    {
      label: "Cart Additions",
      value: cartAdditions,
      detail: "Add-to-cart events",
      Icon: ShoppingCart,
    },
    {
      label: "Checkout Started",
      value: checkoutStarted,
      detail: "Checkout sessions started",
      Icon: CreditCard,
    },
    {
      label: "Purchase Completed",
      value: purchases,
      detail: "Completed purchase events",
      Icon: BadgeCheck,
    },
    {
      label: "Purchase Conversion Rate",
      value: formatRate(purchaseConversionRate),
      detail: "Purchases from product views",
      Icon: TrendingUp,
    },
    {
      label: "Cart Drop-off Rate",
      value: formatRate(cartDropoffRate),
      detail: "Cart additions not checked out",
      Icon: TrendingDown,
    },
    {
      label: "Checkout Drop-off Rate",
      value: formatRate(checkoutDropoffRate),
      detail: "Checkouts not completed",
      Icon: TrendingDown,
    },
  ];

  const funnelStages = [
    {
      label: "Product Views",
      count: productViews,
      percentage: productViews === 0 ? 0 : 100,
      Icon: Eye,
    },
    {
      label: "Cart Additions",
      count: cartAdditions,
      percentage: getRate(cartAdditions, productViews),
      Icon: ShoppingCart,
    },
    {
      label: "Checkout Started",
      count: checkoutStarted,
      percentage: getRate(checkoutStarted, productViews),
      Icon: CreditCard,
    },
    {
      label: "Purchase Completed",
      count: purchases,
      percentage: getRate(purchases, productViews),
      Icon: BadgeCheck,
    },
  ];

  return (
    <main className="dashboard-content customer-journey-content">
      <ScrollReveal as="h1">Customer Journey</ScrollReveal>
      {journeyError && (
        <p className="journey-load-error" role="alert">
          {journeyError}{" "}
          <button type="button" onClick={retryJourney} disabled={isLoading}>
            Retry
          </button>
        </p>
      )}

      {isLoading ? (
        <JourneySkeleton />
      ) : (
        <>
      <StaggerContainer className="dashboard-stats">
        {stats.map(({ label, value, detail, Icon }) => (
          <StaggerItem className="stat-card" key={label} hoverLift>
            <div className="stat-icon">
              <Icon size={19} />
            </div>
            <div className="stat-content">
              <span>{label}</span>
              <strong>
                {typeof value === "number"
                  ? value.toLocaleString("en-IN")
                  : value}
              </strong>
              <small>{detail}</small>
            </div>
          </StaggerItem>
        ))}
      </StaggerContainer>

      <ScrollReveal
        as="section"
        className="dashboard-panel journey-funnel-panel"
      >
        <div className="panel-header">
          <div>
            <h3>Purchase Journey Funnel</h3>
            <p>Tracked event counts and share of product views</p>
          </div>
          <span className="journey-event-count">
            {events.length.toLocaleString("en-IN")} events
          </span>
        </div>

        <StaggerContainer className="customer-funnel">
          {funnelStages.map(({ label, count, percentage, Icon }) => (
            <StaggerItem className="funnel-stage" key={label}>
              <div className="funnel-icon">
                <Icon size={18} />
              </div>
              <div className="funnel-info">
                <div className="funnel-title">
                  <strong>{label}</strong>
                  <span>{count.toLocaleString("en-IN")}</span>
                </div>
                <div
                  className="funnel-track"
                  role="progressbar"
                  aria-label={`${label} as a share of product views`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Number(percentage.toFixed(1))}
                >
                  <div
                    className="funnel-fill"
                    style={{ width: `${percentage}%` }}
                  />
                </div>
                <div className="funnel-meta">
                  <span>{formatRate(percentage)} of product views</span>
                </div>
              </div>
            </StaggerItem>
          ))}
        </StaggerContainer>
      </ScrollReveal>

      <ScrollReveal className="dashboard-grid journey-analysis-grid">
        <section className="dashboard-panel">
          <div className="panel-header">
            <div>
              <h3>Journey Insights</h3>
              <p>Conversion performance from tracked events</p>
            </div>
          </div>

          <div className="journey-insights">
            <div className="insight-item">
              <div className="insight-icon">
                <ShoppingCart size={17} />
              </div>
              <div>
                <strong>Product-to-cart conversion</strong>
                <span>
                  {cartAdditions.toLocaleString("en-IN")} of{" "}
                  {productViews.toLocaleString("en-IN")} product views led to
                  cart additions ({formatRate(productToCartRate)}).
                </span>
              </div>
            </div>

            <div className="insight-item">
              <div className="insight-icon">
                <BadgeCheck size={17} />
              </div>
              <div>
                <strong>Purchase conversion</strong>
                <span>
                  {purchases.toLocaleString("en-IN")} purchases from{" "}
                  {productViews.toLocaleString("en-IN")} product views (
                  {formatRate(purchaseConversionRate)}).
                </span>
              </div>
            </div>

            {events.length === 0 && (
              <div className="insight-item">
                <div className="insight-icon">
                  <Activity size={17} />
                </div>
                <div>
                  <strong>Waiting for activity</strong>
                  <span>
                    Funnel insights will update as customer events are tracked.
                  </span>
                </div>
              </div>
            )}
          </div>
        </section>

        <section className="dashboard-panel">
          <div className="panel-header">
            <div>
              <h3>Drop-off Analysis</h3>
              <p>Customers who did not reach the next stage</p>
            </div>
          </div>

          <div className="dropoff-list">
            <div className="dropoff-item">
              <div>
                <strong>Cart Drop-off</strong>
                <span>
                  {cartDropoffCount.toLocaleString("en-IN")} of{" "}
                  {cartAdditions.toLocaleString("en-IN")} cart additions
                </span>
              </div>
              <b>{formatRate(cartDropoffRate)}</b>
            </div>
            <div className="dropoff-item">
              <div>
                <strong>Checkout Drop-off</strong>
                <span>
                  {checkoutDropoffCount.toLocaleString("en-IN")} of{" "}
                  {checkoutStarted.toLocaleString("en-IN")} checkouts
                </span>
              </div>
              <b>{formatRate(checkoutDropoffRate)}</b>
            </div>
          </div>
        </section>
      </ScrollReveal>

      <ScrollReveal
        as="section"
        className="recent-customer-activity"
        aria-labelledby="recent-customer-activity-title"
      >
        <div className="recent-activity-heading">
          <div>
            <span className="recent-activity-eyebrow">
              CUSTOMER INTELLIGENCE
            </span>
            <h2 id="recent-customer-activity-title">
              Recent Customer Activity
            </h2>
            <p>Live interactions recorded across the purchase journey.</p>
          </div>
          <span className="recent-activity-count">
            {events.length} {events.length === 1 ? "event" : "events"}
          </span>
        </div>

        {recentEvents.length === 0 ? (
          <div className="recent-activity-empty">
            <span className="recent-activity-empty-icon">
              <Activity size={21} />
            </span>
            <strong>No customer activity yet</strong>
            <p>Product and purchase interactions will appear here.</p>
          </div>
        ) : (
          <div className="recent-activity-table-wrap">
            <table className="recent-activity-table">
              <thead>
                <tr>
                  <th scope="col">Event Type</th>
                  <th scope="col">Product Name</th>
                  <th scope="col">Category</th>
                  <th scope="col">Timestamp</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <StaggerContainer as="tbody">
                {recentEvents.map((event) => {
                  const details = eventDetails[event.eventType] ?? {
                    label: event.eventType,
                    status: "Recorded",
                    Icon: Activity,
                  };
                  const { names, categories } = getEventProducts(event);
                  const EventIcon = details.Icon;

                  return (
                    <StaggerItem as="tr" key={event.id}>
                      <td>
                        <span className="recent-activity-event">
                          <span className="recent-activity-event-icon">
                            <EventIcon size={16} />
                          </span>
                          <span>{details.label}</span>
                        </span>
                      </td>
                      <td className="recent-activity-product">{names}</td>
                      <td>{categories}</td>
                      <td className="recent-activity-time">
                        {formatTimestamp(event.timestamp)}
                      </td>
                      <td>
                        <span
                          className={`recent-activity-status recent-activity-status-${event.eventType.toLowerCase()}`}
                        >
                          {details.status}
                        </span>
                      </td>
                    </StaggerItem>
                  );
                })}
              </StaggerContainer>
            </table>
          </div>
        )}
      </ScrollReveal>

        </>
      )}
    </main>
  );
}

export default CustomerJourney;
