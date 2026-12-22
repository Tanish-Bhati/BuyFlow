import { m, useReducedMotion } from "framer-motion";

function StaggerItem({
  as = "div",
  children,
  className,
  hoverLift = false,
  tapScale = false,
  ...props
}) {
  const MotionElement = m[as];
  const shouldReduceMotion = useReducedMotion();

  return (
    <MotionElement
      className={className}
      variants={
        shouldReduceMotion
          ? {
              hidden: { opacity: 0 },
              visible: { opacity: 1 },
            }
          : {
              hidden: { opacity: 0, y: 14 },
              visible: { opacity: 1, y: 0 },
            }
      }
      transition={{
        duration: shouldReduceMotion ? 0.16 : 0.42,
        ease: [0.22, 1, 0.36, 1],
      }}
      whileHover={
        hoverLift && !shouldReduceMotion ? { y: -4 } : undefined
      }
      whileTap={
        tapScale && !shouldReduceMotion ? { scale: 0.985 } : undefined
      }
      {...props}
    >
      {children}
    </MotionElement>
  );
}

export default StaggerItem;
