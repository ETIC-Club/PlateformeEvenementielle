import { useEffect, useState } from "react";

/** `value`, mis à jour seulement après `delay` ms sans changement (recherche pendant la frappe). */
export function useDebouncedValue<T>(value: T, delay = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}
