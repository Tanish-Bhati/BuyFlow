import { m, useReducedMotion } from "framer-motion";

function ScrollReveal({
  as = "div",
  children,
  className,
  delay = 0,
  duration = 0.55,
  ...props
}) {
  const MotionElement = m[as];
  const shouldReduceMotion = useReducedMotion();

  return (
    <MotionElement
      className={className}
      initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 22 }}
      whileInView={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.14 }}
      transition={{
        duration: shouldReduceMotion ? 0.18 : duration,
        delay,
        ease: [0.22, 1, 0.36, 1],
      }}
      {...props}
    >
      {children}
    </MotionElement>
  );
}

export default ScrollReveal;
