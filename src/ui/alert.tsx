import type { ReactNode } from "react";

/** An error message that screen readers announce when it appears. */
export const Alert = ({ id, children }: { readonly id?: string; readonly children: ReactNode }) => (
  <p id={id} className="error" role="alert">
    {children}
  </p>
);
