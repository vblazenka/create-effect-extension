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

type StorageChanges = Record<string, { newValue?: Schema.Json }>;

const nextTask = () => new Promise<void>((resolve) => void setTimeout(resolve));

/** Like Chrome, a read takes a while and returns what was stored when it began. */
const makeStorageArea = (state: { readonly failReads: boolean; readonly failWrites: boolean }) => {
  const items = new Map<string, Schema.Json>();
  const onChanged = makeEvent<[StorageChanges]>();

  const api = {
    get: async (key: string) => {
      const found = items.has(key) ? { [key]: items.get(key) } : {};
      await nextTask();

      if (state.failReads) throw new Error("disk error");

      return found;
    },
    set: async (values: Record<string, Schema.Json>) => {
      if (state.failWrites) throw new Error("disk error");

      for (const [key, newValue] of Object.entries(values)) {
        const unchanged = JSON.stringify(items.get(key)) === JSON.stringify(newValue);
        items.set(key, newValue);

        if (!unchanged) onChanged.emit({ [key]: { newValue } });
      }
    },
    remove: async (key: string) => {
      if (items.delete(key)) onChanged.emit({ [key]: {} });
    },
    setAccessLevel: vi.fn<(options: { readonly accessLevel: string }) => Promise<void>>(
      async () => undefined,
    ),
    onChanged,
  };

  return { items, api };
};

/** Installs an in-memory `chrome` with the parts of the API that `src` uses outside the pages. */
export const installFakeChrome = () => {
  const onConnect = makeEvent<[FakePort]>();
  const serverPorts: Array<FakePort> = [];
  const state = { senderUrl: extensionPage, failReads: false, failWrites: false };
  const local = makeStorageArea(state);
  const sync = makeStorageArea(state);

  const connect = (_id: undefined, { name }: { readonly name: string }) => {
    const { client, server } = makePortPair(name, state.senderUrl);
    serverPorts.push(server);
    queueMicrotask(() => (onConnect.size() === 0 ? server.disconnect() : onConnect.emit(server)));

    return client;
  };

  vi.stubGlobal("chrome", {
    runtime: { getURL: (path: string) => EXTENSION_URL + path, connect, onConnect },
    storage: { local: local.api, sync: sync.api },
  });

  return { local, sync, connect, onConnect, serverPorts, state };
};
