import { Data, Effect, Layer, Option, Queue, Schema } from "effect";
import { type RpcMessage, RpcServer } from "effect/rpc";

import { BackgroundRpcs, contentScriptRpcs, RPC_PORT_NAME } from "@/shared/rpc/contract";

const RpcRequest = Schema.TaggedStruct("Request", {
  id: Schema.Union([Schema.String, Schema.Finite]),
  tag: Schema.String,
  payload: Schema.Json,
  headers: Schema.Array(Schema.mutable(Schema.Tuple([Schema.String, Schema.String]))),
  traceId: Schema.optionalKey(Schema.String),
  spanId: Schema.optionalKey(Schema.String),
  sampled: Schema.optionalKey(Schema.Boolean),
});

const parseRequest = Schema.decodeUnknownOption(RpcRequest);

type PortEvent = Data.TaggedEnum<{
  Request: { readonly clientId: number; readonly request: typeof RpcRequest.Type };
  Disconnect: { readonly clientId: number };
}>;

const PortEvent = Data.taggedEnum<PortEvent>();

export interface RpcPorts {
  readonly events: Queue.Queue<PortEvent>;
  readonly open: ReadonlyMap<number, chrome.runtime.Port>;
  /** Disconnects every caller, now and from here on. For when the server stopped. */
  readonly close: () => void;
}

const isAllowed = ({ sender }: chrome.runtime.Port, tag: string) =>
  sender?.url?.startsWith(chrome.runtime.getURL("")) === true
    ? BackgroundRpcs.requests.has(tag)
    : contentScriptRpcs.has(tag);

/**
 * Starts listening for RPC ports and buffers what arrives until the server runs.
 * A port carries one request. Anything else on it closes the port.
 *
 * Call this at the top level of the background script. Chrome only wakes a
 * service worker for listeners that were added synchronously while it loaded.
 */
export const listenForRpcPorts = (): RpcPorts => {
  const events = Effect.runSync(Queue.unbounded<PortEvent>());
  const open = new Map<number, chrome.runtime.Port>();
  let nextClientId = 0;
  let closed = false;

  // Chrome does not fire `onDisconnect` on the side that disconnects, so both paths end here.
  const forget = (clientId: number) => {
    if (open.delete(clientId)) Queue.offerUnsafe(events, PortEvent.Disconnect({ clientId }));
  };

  chrome.runtime.onConnect.addListener((port) => {
    if (port.name !== RPC_PORT_NAME) return;

    if (closed) {
      port.disconnect();

      return;
    }

    const clientId = nextClientId++;
    let requested = false;
    open.set(clientId, port);
    port.onDisconnect.addListener(() => forget(clientId));
    port.onMessage.addListener((message) => {
      const request = parseRequest(message);

      if (requested || Option.isNone(request) || !isAllowed(port, request.value.tag)) {
        console.warn("Rejected an RPC request from", port.sender?.url);
        port.disconnect();
        forget(clientId);

        return;
      }

      requested = true;
      Queue.offerUnsafe(events, PortEvent.Request({ clientId, request: request.value }));
    });
  });

  return {
    events,
    open,
    close: () => {
      closed = true;

      for (const port of open.values()) port.disconnect();
      open.clear();
    },
  };
};

const layerProtocolPort = ({ events, open }: RpcPorts) =>
  Layer.effect(
    RpcServer.Protocol,
    RpcServer.Protocol.make(
      Effect.fnUntraced(function* (writeRequest) {
        const disconnects = yield* Queue.unbounded<number>();

        const handleEvent = PortEvent.$match({
          Disconnect: ({ clientId }) => Effect.asVoid(Queue.offer(disconnects, clientId)),
          Request: ({ clientId, request }) => writeRequest(clientId, request),
        });

        yield* Queue.take(events).pipe(
          Effect.flatMap((event) =>
            // One bad event must not end the loop, because it serves every caller.
            Effect.catchCause(handleEvent(event), (cause) =>
              Effect.logError("Could not handle an RPC event", cause),
            ),
          ),
          Effect.forever,
          Effect.forkScoped,
        );

        return {
          disconnects,
          send: (clientId: number, response: RpcMessage.FromServerEncoded) =>
            Effect.sync(() => open.get(clientId)?.postMessage(response)),
          end: () => Effect.void,
          clientIds: Effect.sync(() => new Set(open.keys())),
          initialMessage: Effect.succeedNone,
          supportsAck: false,
          supportsTransferables: false,
          supportsSpanPropagation: true,
          supportsNotifications: false,
          codecFor: Schema.toCodecJson,
        };
      }),
    ),
  );

/** Serves `BackgroundRpcs` on the given ports. Needs a layer with the handlers. */
export const layerRpcServer = (ports: RpcPorts) =>
  // By default a handler that dies fails every pending call of its caller, not just its own.
  RpcServer.layer(BackgroundRpcs, { disableFatalDefects: true }).pipe(
    Layer.provide(layerProtocolPort(ports)),
  );
