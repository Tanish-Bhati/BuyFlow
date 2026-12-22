import { AnimatePresence, m, useReducedMotion } from "framer-motion";
import { Outlet, useLocation } from "react-router-dom";

function AnimatedPage() {
  const location = useLocation();
  const shouldReduceMotion = useReducedMotion();

  return (
    <AnimatePresence mode="wait" initial={false}>
      <m.div
        className="page-transition"
        key={location.pathname}
        initial={
          shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 10 }
        }
        animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
        exit={{ opacity: 0 }}
        transition={{ duration: shouldReduceMotion ? 0.12 : 0.28 }}
      >
        <Outlet />
      </m.div>
    </AnimatePresence>
  );
}

export default AnimatedPage;
