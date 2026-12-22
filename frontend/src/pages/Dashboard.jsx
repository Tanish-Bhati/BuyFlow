import {
  ArrowUpRight,
  BarChart3,
  CreditCard,
  Eye,
  ShoppingCart,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useJourney } from "../context/JourneyContext";
import { apiRequest } from "../lib/api";
import { DashboardSkeleton } from "../components/loading/Skeletons";
import ScrollReveal from "../components/animations/ScrollReveal";
import StaggerContainer from "../components/animations/StaggerContainer";
import StaggerItem from "../components/animations/StaggerItem";

function Dashboard() {
  const { user } = useAuth();
  const {
    events,
    isLoading: isJourneyLoading,
    journeyError,
    retryJourney,
  } = useJourney();
  const [orders, setOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [ordersError, setOrdersError] = useState("");
  const [ordersRequestVersion, setOrdersRequestVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    apiRequest("/orders", { signal: controller.signal })
      .then((result) => {
        if (!Array.isArray(result.data)) {
          throw new Error("The purchase history response has an invalid format.");
        }
        setOrders(result.data);
      })
      .catch((error) => {
        if (error.name !== "AbortError") {
          console.error("Unable to load dashboard orders:", error);
          setOrdersError("Order totals are temporarily unavailable.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setOrdersLoading(false);
        }
      });

    return () => controller.abort();
  }, [ordersRequestVersion]);

  const retryOrders = () => {
    setOrdersError("");
    setOrdersLoading(true);
    setOrdersRequestVersion((version) => version + 1);
  };

  const orderRevenue = orders.reduce(
    (sum, order) => sum + Number(order.total_amount || 0),
    0
  );
  const metrics = [
    {
      label: "Product Views",
      value: events.filter((event) => event.eventType === "PRODUCT_VIEWED").length,
      detail: "Your tracked product views",
      Icon: Eye,
    },
    {
      label: "Cart Additions",
      value: events.filter((event) => event.eventType === "ADD_TO_CART").length,
      detail: "Your add-to-cart events",
      Icon: ShoppingCart,
    },
    {
      label: "Your Orders",
      value: orders.length,
      detail: "Saved purchase history",
      Icon: CreditCard,
    },
    {
      label: "Order Revenue",
      value: `₹${orderRevenue.toLocaleString("en-IN", {
        maximumFractionDigits: 2,
      })}`,
      detail: "From your completed orders",
      Icon: BarChart3,
    },
  ];
  const isLoading = isJourneyLoading || ordersLoading;

  return (
    <section className="dashboard-content">
      <ScrollReveal className="dashboard-welcome">
        <div>
          <h2>Welcome, {user?.name || "there"}.</h2>
          <p>Here is a summary of your BUYFLOW activity.</p>
        </div>

        <Link to="/analytics" className="dashboard-action">
          View analytics
          <ArrowUpRight size={16} />
        </Link>
      </ScrollReveal>

      {journeyError && (
        <p className="journey-load-error" role="alert">
          {journeyError}{" "}
          <button type="button" onClick={retryJourney} disabled={isLoading}>
            Retry
          </button>
        </p>
      )}
      {ordersError && (
        <p className="journey-load-error" role="alert">
          {ordersError}{" "}
          <button type="button" onClick={retryOrders} disabled={ordersLoading}>
            Retry
          </button>
        </p>
      )}

      {isLoading ? (
        <DashboardSkeleton />
      ) : (
        <>
          <StaggerContainer className="dashboard-stats">
            {metrics.map(({ label, value, detail, Icon }) => (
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

          <StaggerContainer className="dashboard-grid">
            <StaggerItem className="dashboard-panel large-panel" hoverLift>
              <div className="panel-header">
                <div>
                  <h3>Purchase Journey</h3>
                  <p>Your movement across the purchase funnel</p>
                </div>
              </div>

              <div className="journey-chart">
                {[
                  ["Product Views", "PRODUCT_VIEWED"],
                  ["Add to Cart", "ADD_TO_CART"],
                  ["Checkout", "CHECKOUT_STARTED"],
                  ["Purchase", "PURCHASE_COMPLETED"],
                ].map(([label, eventType]) => {
                  const count = events.filter(
                    (event) => event.eventType === eventType
                  ).length;
                  const maximum = Math.max(events.length, 1);

                  return (
                    <div className="journey-step" key={eventType}>
                      <span>{label}</span>
                      <strong>{count.toLocaleString("en-IN")}</strong>
                      <div className="journey-bar">
                        <div
                          style={{
                            width: `${Math.min(100, (count / maximum) * 100)}%`,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </StaggerItem>

            <StaggerItem className="dashboard-panel" hoverLift>
              <div className="panel-header">
                <div>
                  <h3>Account activity</h3>
                  <p>Saved to your account</p>
                </div>
              </div>

              <div className="segment-list">
                <div className="segment-item">
                  <div className="segment-dot" />
                  <div>
                    <strong>Customer events</strong>
                    <span>{events.length} recorded</span>
                  </div>
                </div>
                <div className="segment-item">
                  <div className="segment-dot" />
                  <div>
                    <strong>Purchase history</strong>
                    <span>{orders.length} saved orders</span>
                  </div>
                </div>
              </div>
            </StaggerItem>
          </StaggerContainer>
        </>
      )}
    </section>
  );
}

export default Dashboard;
