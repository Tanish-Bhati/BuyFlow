import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";

function RouteLoader() {
  const location = useLocation();
  const previousKey = useRef(location.key);
  const [progressKey, setProgressKey] = useState(null);

  useEffect(() => {
    if (previousKey.current !== location.key) {
      previousKey.current = location.key;
      setProgressKey(location.key);
    }
  }, [location.key]);

  if (!progressKey) {
    return null;
  }

  return (
    <div className="route-progress" aria-hidden="true">
      <span className="route-progress-line" key={progressKey} />
    </div>
  );
}

export default RouteLoader;
