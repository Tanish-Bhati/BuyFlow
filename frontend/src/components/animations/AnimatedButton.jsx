import { m, useReducedMotion } from "framer-motion";

function AnimatedButton({ children, ...props }) {
  const shouldReduceMotion = useReducedMotion();

  return (
    <m.button
      whileHover={shouldReduceMotion ? undefined : { scale: 1.025 }}
      whileTap={shouldReduceMotion ? undefined : { scale: 0.98 }}
      transition={{ duration: 0.16, ease: "easeOut" }}
      {...props}
    >
      {children}
    </m.button>
  );
}

export default AnimatedButton;
