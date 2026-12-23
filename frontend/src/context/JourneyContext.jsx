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
const EVENT_PERSISTENCE_ERROR =
  "Some customer journey activity may not have been saved.";
const JOURNEY_LOAD_ERROR = "Unable to load your saved customer journey.";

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
    idempotencyKey: event.idempotency_key ?? null,
    metadata: {
      ...(event.metadata ?? {}),
      ...(event.category ? { category: event.category } : {}),
    },
  };
}

function mergeEvents(persistedEvents, localEvents) {
  const seen = new Set();

  return [...persistedEvents, ...localEvents].filter((event) => {
    const identity = event.idempotencyKey
      ? `${event.eventType}:${event.idempotencyKey}`
      : `id:${event.id}`;
    if (seen.has(identity)) {
      return false;
    }

    seen.add(identity);
    return true;
  });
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
  const pendingEventRequests = useRef(new Map());
  const inFlightEventRequests = useRef(new Set());

  const persistEventRequest = useCallback(async (requestKey, request) => {
    if (inFlightEventRequests.current.has(requestKey)) {
      return false;
    }

    inFlightEventRequests.current.add(requestKey);
    try {
      await apiRequest("/events", {
        method: "POST",
        body: JSON.stringify(request.payload),
      });
      pendingEventRequests.current.delete(requestKey);
      setEventState((current) => {
        if (
          userId !== request.userId ||
          (current.userId !== null && current.userId !== request.userId)
        ) {
          return current;
        }

        const currentEvents =
          current.userId === request.userId ? current.events : [];
        const hasPendingEvents = [...pendingEventRequests.current.values()].some(
          (pendingRequest) => pendingRequest.userId === request.userId
        );
        return {
          userId: request.userId,
          events: mergeEvents(currentEvents, [request.event]),
          error:
            !hasPendingEvents && current.error === EVENT_PERSISTENCE_ERROR
              ? ""
              : current.error,
        };
      });
      return true;
    } catch (error) {
      console.error("Failed to persist customer journey event:", error);
      setEventState((current) =>
        userId === request.userId &&
        (current.userId === null || current.userId === request.userId)
          ? {
              ...current,
              userId: request.userId,
              error: EVENT_PERSISTENCE_ERROR,
            }
          : current
      );
      return false;
    } finally {
      inFlightEventRequests.current.delete(requestKey);
    }
  }, [userId]);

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
          const persistedEvents = result.data.map(normalizeEvent);
          setEventState((current) => {
            const pendingEvents = [
              ...pendingEventRequests.current.values(),
            ].filter((request) => request.userId === userId);

            return {
              userId,
              events: mergeEvents(
                persistedEvents,
                current.userId === userId ? current.events : []
              ),
              error: pendingEvents.length ? EVENT_PERSISTENCE_ERROR : "",
            };
          });
        }
      })
      .catch((error) => {
        if (error.name !== "AbortError" && active) {
          console.error("Unable to restore the customer journey:", error);
          setEventState((current) => {
            const pendingEvents = [
              ...pendingEventRequests.current.values(),
            ].filter((request) => request.userId === userId);

            return {
              userId,
              events: current.userId === userId ? current.events : [],
              error: pendingEvents.length
                ? EVENT_PERSISTENCE_ERROR
                : JOURNEY_LOAD_ERROR,
            };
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

  const retryJourney = useCallback(async () => {
    if (!userId) {
      return;
    }

    setEventState((current) =>
      current.userId === userId ? { ...current, error: "" } : current
    );
    const pendingEvents = [...pendingEventRequests.current.entries()].filter(
      ([, request]) => request.userId === userId
    );
    await Promise.all(
      pendingEvents.map(([requestKey, request]) =>
        persistEventRequest(requestKey, request)
      )
    );
    setLoadVersion((version) => version + 1);
  }, [persistEventRequest, userId]);

  const recordEvent = useCallback(
    (eventType, eventData = {}, idempotencyKey = null) => {
      if (!user || eventType === "PURCHASE_COMPLETED") {
        return;
      }

      const eventKey = idempotencyKey ?? crypto.randomUUID();
      const requestKey = `${user.id}:${eventKey}`;
      if (eventRequestKeys.current.has(requestKey)) {
        return;
      }
      eventRequestKeys.current.add(requestKey);

      const timestamp = new Date().toISOString();
      const id = `${Date.now()}-${eventSequence.current + 1}`;
      eventSequence.current += 1;

      const event = {
        id,
        eventType,
        timestamp,
        idempotencyKey: eventKey,
        ...eventData,
      };

      const request = {
        userId: user.id,
        event,
        payload: {
          product_id: event.productId ?? null,
          event_type: eventType,
          metadata: { ...(event.metadata ?? {}) },
          idempotency_key: eventKey,
        },
      };
      pendingEventRequests.current.set(requestKey, request);

      void persistEventRequest(requestKey, request);
    },
    [persistEventRequest, user]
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
