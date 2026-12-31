import type { Schema } from "effect";
import { vi } from "vitest";

const EXTENSION_URL = "chrome-extension://test/";
export const extensionPage = `${EXTENSION_URL}action/index.html`;
export const webPage = "https://example.com/";

const makeEvent = <Args extends ReadonlyArray<object | Schema.Json | undefined>>() => {
  const listeners = new Set<(...args: Args) => void>();

  return {
    addListener: (listener: (...args: Args) => void) => void listeners.add(listener),
    removeListener: (listener: (...args: Args) => void) => void listeners.delete(listener),
    emit: (...args: Args) => {
      for (const listener of listeners) listener(...args);
    },
    size: () => listeners.size,
  };
};

const makePort = (name: string, senderUrl?: string) => ({
  name,
  sender: senderUrl === undefined ? undefined : { url: senderUrl },
  onMessage: makeEvent<[Schema.Json]>(),
  onDisconnect: makeEvent<[]>(),
  postMessage: (_message: Schema.Json): void => undefined,
  disconnect: (): void => undefined,
});

type FakePort = ReturnType<typeof makePort>;

/** Two connected ports. Like Chrome, delivery is async, JSON only, and `disconnect` tells the other end. */
const makePortPair = (name: string, senderUrl: string) => {
  const client = makePort(name);
  const server = makePort(name, senderUrl);
  let open = true;

  const link = (from: FakePort, to: FakePort) => {
    from.postMessage = (message) => {
      if (!open) throw new Error("Attempting to use a disconnected port object");
      const json = JSON.stringify(message);
      queueMicrotask(() => to.onMessage.emit(JSON.parse(json)));
    };

    from.disconnect = () => {
      if (!open) return;
      open = false;
      queueMicrotask(() => to.onDisconnect.emit());
    };
  };

  link(client, server);
  link(server, client);

  return { client, server };
};

/** Installs an in-memory `chrome` with the parts of the API that `src/shared` uses. */
export const installFakeChrome = () => {
  const items = new Map<string, Schema.Json>();
  const onChanged = makeEvent<[Record<string, { newValue?: Schema.Json }>]>();
  const onConnect = makeEvent<[FakePort]>();
  const serverPorts: Array<FakePort> = [];
  const state = { senderUrl: extensionPage, failReads: false };

  vi.stubGlobal("chrome", {
    runtime: {
      getURL: (path: string) => EXTENSION_URL + path,
      connect: (_id: undefined, { name }: { readonly name: string }) => {
        const { client, server } = makePortPair(name, state.senderUrl);
        serverPorts.push(server);
        queueMicrotask(() => onConnect.emit(server));

        return client;
      },
      onConnect,
    },
    storage: {
      local: {
        get: async (key: string) => {
          if (state.failReads) throw new Error("disk error");

          return items.has(key) ? { [key]: items.get(key) } : {};
        },
        set: async (values: Record<string, Schema.Json>) => {
          for (const [key, newValue] of Object.entries(values)) {
            items.set(key, newValue);
            onChanged.emit({ [key]: { newValue } });
          }
        },
        onChanged,
      },
    },
  });

  return { items, onChanged, serverPorts, state };
};
