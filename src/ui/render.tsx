import { type ReactNode, StrictMode } from "react";
import { createRoot } from "react-dom/client";

import "@/ui/styles.css";

export const render = (page: ReactNode) => {
  const root = document.querySelector("#root");

  if (root === null) throw new Error("The page has no #root element");
  createRoot(root).render(<StrictMode>{page}</StrictMode>);
};
