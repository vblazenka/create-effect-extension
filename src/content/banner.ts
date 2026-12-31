import { Effect } from "effect";

const styles = `
  :host { all: initial; }
  p {
    position: fixed; inset: auto 16px 16px auto; z-index: 2147483647;
    margin: 0; padding: 10px 14px; border-radius: 8px;
    font: 14px/1.4 system-ui, sans-serif; color: #fff; background: #2563eb;
    box-shadow: 0 4px 16px rgb(0 0 0 / 25%);
  }
  p[hidden] { display: none; }
`;

/** Adds a banner to the page inside a shadow root, and removes it when the scope closes. */
export const makeBanner = Effect.acquireRelease(
  Effect.sync(() => {
    const host = document.createElement("div");
    // Lets Extension.js remove leftovers after a full reload in development.
    host.dataset["extensionRoot"] = "true";
    // Closed, so the page cannot read the text or change it.
    const shadow = host.attachShadow({ mode: "closed" });
    const style = document.createElement("style");
    style.textContent = styles;
    const text = document.createElement("p");
    text.hidden = true;
    shadow.append(style, text);
    document.body.append(host);

    return { host, text };
  }),
  ({ host }) => Effect.sync(() => host.remove()),
).pipe(
  Effect.map(({ text }) => ({
    show: (message: string) =>
      Effect.sync(() => {
        text.textContent = message;
        text.hidden = false;
      }),
    hide: Effect.sync(() => {
      text.hidden = true;
    }),
  })),
);
