import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useAuth } from "./AuthContext";
import { apiRequest } from "../lib/api";

const JourneyContext = createContext(null);

function getItemsSnapshot(items) {
  return items.map((item) => ({
    productId: item.id,
    productName: item.name,
    category: item.category,
    quantity: item.quantity,
    unitPrice: item.price,
  }));
}

function normalizeEvent(event) {
  return {
    id: event.id,
    eventType: event.event_type,
    timestamp: event.created_at,
    productId: event.product_id,
    productName: event.product_name,
    metadata: {
      ...(event.metadata ?? {}),
      ...(event.category ? { category: event.category } : {}),
    },
  };
}

export function JourneyProvider({ children }) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [eventState, setEventState] = useState({
    userId: null,
    events: [],
    error: "",
  });
  const [loadedUserId, setLoadedUserId] = useState(null);
  const [loadVersion, setLoadVersion] = useState(0);
  const [loadedVersion, setLoadedVersion] = useState(0);
  const events = useMemo(
    () => (userId && eventState.userId === userId ? eventState.events : []),
    [eventState.events, eventState.userId, userId]
  );
  const journeyError =
    userId && eventState.userId === userId ? eventState.error : "";
  const isLoading = Boolean(
    userId && (loadedUserId !== userId || loadedVersion !== loadVersion)
  );
  const eventSequence = useRef(0);
  const eventRequestKeys = useRef(new Set());

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    if (!userId) {
      return () => controller.abort();
    }

    apiRequest("/events", { signal: controller.signal })
      .then((result) => {
        if (!Array.isArray(result.data)) {
          throw new Error("The customer journey response has an invalid format.");
        }

        if (active) {
          setEventState({
            userId,
            events: result.data.map(normalizeEvent),
            error: "",
          });
        }
      })
      .catch((error) => {
        if (error.name !== "AbortError" && active) {
          console.error("Unable to restore the customer journey:", error);
          setEventState({
            userId,
            events: [],
            error: "Unable to load your saved customer journey.",
          });
        }
      })
      .finally(() => {
        if (active) {
          setLoadedUserId(userId);
          setLoadedVersion(loadVersion);
        }
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [loadVersion, userId]);

  const retryJourney = useCallback(() => {
    if (!userId) {
      return;
    }

    setEventState((current) =>
      current.userId === userId ? { ...current, error: "" } : current
    );
    setLoadVersion((version) => version + 1);
  }, [userId]);

  const recordEvent = useCallback(
    (eventType, eventData = {}, idempotencyKey = null) => {
      if (!user || eventType === "PURCHASE_COMPLETED") {
        return;
      }

      const requestKey = idempotencyKey
        ? `${user.id}:${idempotencyKey}`
        : null;
      if (requestKey && eventRequestKeys.current.has(requestKey)) {
        return;
      }
      if (requestKey) {
        eventRequestKeys.current.add(requestKey);
      }

      const timestamp = new Date().toISOString();
      const id = `${Date.now()}-${eventSequence.current + 1}`;
      eventSequence.current += 1;

      const event = {
        id,
        eventType,
        timestamp,
        ...eventData,
      };

      setEventState((current) => ({
        userId: user.id,
        events:
          current.userId === user.id
            ? [...current.events, event]
            : [event],
        error: current.userId === user.id ? current.error : "",
      }));

      const metadata = { ...(event.metadata ?? {}) };

      apiRequest("/events", {
        method: "POST",
        body: JSON.stringify({
          product_id: event.productId ?? null,
          event_type: eventType,
          metadata,
          ...(idempotencyKey ? { idempotency_key: idempotencyKey } : {}),
        }),
      }).catch((error) => {
        console.error("Failed to persist customer journey event:", error);
        setEventState((current) =>
          current.userId === user.id
            ? {
                ...current,
                error: "Some customer journey activity may not have been saved.",
              }
            : current
        );
      });
    },
    [user]
  );

  const trackProductView = useCallback(
    (product, idempotencyKey) => {
      recordEvent("PRODUCT_VIEWED", {
        productId: product.id,
        productName: product.name,
        metadata: {
          category: product.category,
          price: product.price,
        },
      }, idempotencyKey);
    },
    [recordEvent]
  );

  const trackAddToCart = useCallback(
    (product, quantity = 1) => {
      recordEvent("ADD_TO_CART", {
        productId: product.id,
        productName: product.name,
        metadata: {
          category: product.category,
          quantity,
          unitPrice: product.price,
        },
      });
    },
    [recordEvent]
  );

  const trackCheckoutStarted = useCallback(
    ({ cartItems, subtotal, delivery, total }) => {
      const items = getItemsSnapshot(cartItems);
      recordEvent("CHECKOUT_STARTED", {
        productId: items.length === 1 ? items[0].productId : null,
        metadata: {
          items,
          itemCount: cartItems.reduce((count, item) => count + item.quantity, 0),
          subtotal,
          delivery,
          total,
        },
      });
    },
    [recordEvent]
  );

  const trackPurchaseCompleted = useCallback(
    (persistedEvent) => {
      if (
        !user ||
        !Number.isSafeInteger(persistedEvent?.id) ||
        persistedEvent.event_type !== "PURCHASE_COMPLETED"
      ) {
        return;
      }

      const event = normalizeEvent(persistedEvent);
      setEventState((current) => {
        const userEvents =
          current.userId === user.id ? current.events : [];
        if (userEvents.some((existingEvent) => existingEvent.id === event.id)) {
          return current;
        }

        return {
          userId: user.id,
          events: [...userEvents, event],
          error: current.userId === user.id ? current.error : "",
        };
      });
    },
    [user]
  );

  const value = useMemo(
    () => ({
      events,
      isLoading,
      journeyError,
      retryJourney,
      trackProductView,
      trackAddToCart,
      trackCheckoutStarted,
      trackPurchaseCompleted,
    }),
    [
      events,
      isLoading,
      journeyError,
      retryJourney,
      trackProductView,
      trackAddToCart,
      trackCheckoutStarted,
      trackPurchaseCompleted,
    ]
  );

  return (
    <JourneyContext.Provider value={value}>{children}</JourneyContext.Provider>
  );
}

// Keep the provider and hook together to make journey access consistent.
// eslint-disable-next-line react-refresh/only-export-components
export function useJourney() {
  const context = useContext(JourneyContext);

  if (!context) {
    throw new Error("useJourney must be used within a JourneyProvider");
  }

  return context;
}
