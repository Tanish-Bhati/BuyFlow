import { BrowserRouter, Routes, Route } from "react-router-dom";
import Home from "./pages/Home";
import Login from "./pages/Login";
import { AuthProvider } from "./context/AuthContext";
import { CartProvider } from "./context/CartContext";
import { JourneyProvider } from "./context/JourneyContext";
import { useAuth } from "./context/AuthContext";
import PublicLayout from "./layouts/PublicLayout";
import Register from "./pages/Register";
import Dashboard from "./pages/Dashboard";
import CustomerJourney from "./pages/CustomerJourney";
import Analytics from "./pages/Analytics";
import Recommendations from "./pages/Recommendations";
import Profile from "./pages/Profile";
import Products from "./pages/Products";
import ProductDetails from "./pages/ProductDetails";
import DashboardLayout from "./layouts/DashboardLayout";
import Cart from "./pages/Cart";
import Checkout from "./pages/Checkout";
import OrderConfirmation from "./pages/OrderConfirmation";
import ProtectedRoute from "./components/ProtectedRoute";
import AppLoader from "./components/loading/AppLoader";
import RouteLoader from "./components/loading/RouteLoader";
import { LazyMotion, domAnimation } from "framer-motion";

function AppRoutes() {
  const { isLoading } = useAuth();

  return (
    <>
      <AppLoader isLoading={isLoading} />
      <RouteLoader />
      <Routes>
        <Route element={<PublicLayout />}>
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
        </Route>
        <Route element={<ProtectedRoute />}>
          <Route element={<DashboardLayout />}>
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/journey" element={<CustomerJourney />} />
            <Route path="/customer-journey" element={<CustomerJourney />} />
            <Route path="/analytics" element={<Analytics />} />
            <Route path="/recommendations" element={<Recommendations />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/products" element={<Products />} />
            <Route path="/products/:id" element={<ProductDetails />} />
            <Route path="/cart" element={<Cart />} />
            <Route path="/checkout" element={<Checkout />} />
            <Route
              path="/order-confirmation"
              element={<OrderConfirmation />}
            />
          </Route>
        </Route>
      </Routes>
    </>
  );
}

function App() {
  return (
    <AuthProvider>
      <BrowserRouter basename="/BuyFlow">
        <CartProvider>
          <JourneyProvider>
            <LazyMotion features={domAnimation}>
              <AppRoutes />
            </LazyMotion>
          </JourneyProvider>
        </CartProvider>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;