import { m, useReducedMotion } from "framer-motion";

function StaggerContainer({
  as = "div",
  children,
  className,
  delayChildren = 0.04,
  staggerChildren = 0.075,
  ...props
}) {
  const MotionElement = m[as];
  const shouldReduceMotion = useReducedMotion();

  return (
    <MotionElement
      className={className}
      variants={{
        hidden: {},
        visible: {
          transition: {
            delayChildren: shouldReduceMotion ? 0 : delayChildren,
            staggerChildren: shouldReduceMotion ? 0 : staggerChildren,
          },
        },
      }}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount: 0.1 }}
      {...props}
    >
      {children}
    </MotionElement>
  );
}

export default StaggerContainer;
