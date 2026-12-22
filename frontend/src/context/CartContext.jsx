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

const CartContext = createContext(null);

function normalizeCartItem(item) {
  return {
    ...item,
    id: Number(item.id),
    price: Number(item.price),
    rating: Number(item.rating),
    reviews: Number(item.review_count),
    quantity: Number(item.quantity),
  };
}

export function CartProvider({ children }) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [cartState, setCartState] = useState({
    userId: null,
    items: [],
    hydratedUserId: null,
    restoredUserId: null,
    error: "",
  });
  const cartRef = useRef([]);
  const activeUserIdRef = useRef(null);
  const persistenceQueue = useRef(Promise.resolve());
  const stateBelongsToUser = cartState.userId === userId;
  const cartItems = useMemo(
    () => (stateBelongsToUser ? cartState.items : []),
    [cartState.items, stateBelongsToUser]
  );
  const cartError = stateBelongsToUser ? cartState.error : "";
  const cartLoadError = Boolean(
    user &&
      stateBelongsToUser &&
      cartState.hydratedUserId === user.id &&
      cartState.restoredUserId !== user.id
  );
  const cartLoading = Boolean(
    user && (!stateBelongsToUser || cartState.hydratedUserId !== user.id)
  );

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    activeUserIdRef.current = userId;
    cartRef.current = [];

    if (!userId) {
      return () => controller.abort();
    }

    apiRequest("/cart", { signal: controller.signal })
      .then((result) => {
        if (!Array.isArray(result.data)) {
          throw new Error("The cart response has an invalid format.");
        }

        if (active) {
          const restoredItems = result.data.map(normalizeCartItem);
          cartRef.current = restoredItems;
          setCartState({
            userId,
            items: restoredItems,
            hydratedUserId: userId,
            restoredUserId: userId,
            error: "",
          });
        }
      })
      .catch((error) => {
        if (error.name !== "AbortError" && active) {
          console.error("Unable to restore the saved cart:", error);
          setCartState({
            userId,
            items: [],
            hydratedUserId: userId,
            restoredUserId: null,
            error: error.message || "Unable to load your saved cart.",
          });
        }
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [userId]);

  const updateCart = useCallback(
    (updateItems) => {
      const ownerId = user?.id;
      const canUpdate =
        ownerId &&
        cartState.userId === ownerId &&
        cartState.restoredUserId === ownerId;

      if (ownerId && !canUpdate) {
        setCartState((current) =>
          current.userId === ownerId
            ? {
                ...current,
                error:
                  "Your saved cart could not be loaded. Refresh and try again.",
              }
            : current
        );
        return Promise.resolve(false);
      }

      const nextItems = updateItems(cartRef.current);
      cartRef.current = nextItems;

      if (ownerId) {
        setCartState((current) =>
          current.userId === ownerId
            ? { ...current, items: nextItems, error: "" }
            : current
        );
      }

      if (!ownerId) {
        return Promise.resolve(false);
      }

      const savePromise = persistenceQueue.current.then(async () => {
        if (activeUserIdRef.current !== ownerId) {
          return false;
        }

        try {
          await apiRequest("/cart", {
            method: "PUT",
            body: JSON.stringify({
              items: nextItems.map((item) => ({
                product_id: item.id,
                quantity: item.quantity,
              })),
            }),
          });
          return true;
        } catch (error) {
          if (activeUserIdRef.current === ownerId) {
            console.error("Unable to save the cart:", error);
            setCartState((current) =>
              current.userId === ownerId
                ? {
                    ...current,
                    error: error.message || "Unable to save your cart.",
                  }
                : current
            );
          }
          return false;
        }
      });
      persistenceQueue.current = savePromise.then(() => undefined);
      return savePromise;
    },
    [cartState, user]
  );

  const addToCart = useCallback(
    (product, quantity = 1) => {
      return updateCart((items) => {
        const existingItem = items.find((item) => item.id === product.id);

        if (existingItem) {
          return items.map((item) =>
            item.id === product.id
              ? { ...item, quantity: item.quantity + quantity }
              : item
          );
        }

        return [...items, { ...product, quantity }];
      });
    },
    [updateCart]
  );

  const increaseQuantity = useCallback(
    (id) => {
      return updateCart((items) =>
        items.map((item) =>
          item.id === id ? { ...item, quantity: item.quantity + 1 } : item
        )
      );
    },
    [updateCart]
  );

  const decreaseQuantity = useCallback(
    (id) => {
      return updateCart((items) =>
        items
          .map((item) =>
            item.id === id ? { ...item, quantity: item.quantity - 1 } : item
          )
          .filter((item) => item.quantity > 0)
      );
    },
    [updateCart]
  );

  const removeFromCart = useCallback(
    (id) => {
      return updateCart((items) => items.filter((item) => item.id !== id));
    },
    [updateCart]
  );

  const clearCart = useCallback(() => {
    return updateCart(() => []);
  }, [updateCart]);

  const cartCount = cartItems.reduce(
    (total, item) => total + item.quantity,
    0
  );
  const subtotal = cartItems.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0
  );
  const delivery = subtotal === 0 || subtotal >= 5000 ? 0 : 99;
  const total = subtotal + delivery;

  const value = useMemo(
    () => ({
      cartItems,
      cartLoading,
      cartError,
      cartLoadError,
      addToCart,
      increaseQuantity,
      decreaseQuantity,
      removeFromCart,
      clearCart,
      cartCount,
      subtotal,
      delivery,
      total,
    }),
    [
      cartItems,
      cartLoading,
      cartError,
      cartLoadError,
      addToCart,
      increaseQuantity,
      decreaseQuantity,
      removeFromCart,
      clearCart,
      cartCount,
      subtotal,
      delivery,
      total,
    ]
  );

  return (
    <CartContext.Provider value={value}>{children}</CartContext.Provider>
  );
}

// Keep the provider and hook together to make cart access consistent.
// eslint-disable-next-line react-refresh/only-export-components
export function useCart() {
  const context = useContext(CartContext);

  if (!context) {
    throw new Error("useCart must be used within a CartProvider");
  }

  return context;
}
