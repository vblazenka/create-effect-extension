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
  Message: {
    readonly port: chrome.runtime.Port;
    readonly clientId: number;
    readonly request: Option.Option<typeof RpcRequest.Type>;
  };
  Disconnect: { readonly clientId: number };
}>;

const PortEvent = Data.taggedEnum<PortEvent>();

export interface RpcPorts {
  readonly events: Queue.Queue<PortEvent>;
  readonly open: Map<number, chrome.runtime.Port>;
}

/**
 * Starts listening for RPC ports and buffers what arrives until the server runs.
 *
 * Call this at the top level of the background script. Chrome only wakes a
 * service worker for listeners that were added synchronously while it loaded.
 */
export const listenForRpcPorts = (): RpcPorts => {
  const events = Effect.runSync(Queue.unbounded<PortEvent>());
  const open = new Map<number, chrome.runtime.Port>();
  let nextClientId = 0;

  chrome.runtime.onConnect.addListener((port) => {
    if (port.name !== RPC_PORT_NAME) return;

    const clientId = nextClientId++;
    open.set(clientId, port);
    port.onMessage.addListener((message) => {
      const request = parseRequest(message);
      Queue.offerUnsafe(events, PortEvent.Message({ port, clientId, request }));
    });
    port.onDisconnect.addListener(() => {
      open.delete(clientId);
      Queue.offerUnsafe(events, PortEvent.Disconnect({ clientId }));
    });
  });

  return { events, open };
};

const isAllowed = ({ sender }: chrome.runtime.Port, tag: string) =>
  sender?.url?.startsWith(chrome.runtime.getURL("")) === true
    ? BackgroundRpcs.requests.has(tag)
    : contentScriptRpcs.has(tag);

const reject = (open: RpcPorts["open"], port: chrome.runtime.Port, clientId: number) =>
  Effect.logWarning("Rejected an RPC request from", port.sender?.url).pipe(
    Effect.andThen(
      Effect.sync(() => {
        open.delete(clientId);
        port.disconnect();
      }),
    ),
  );

const layerProtocolPort = ({ events, open }: RpcPorts) =>
  Layer.effect(
    RpcServer.Protocol,
    RpcServer.Protocol.make(
      Effect.fnUntraced(function* (writeRequest) {
        const disconnects = yield* Queue.unbounded<number>();

        const handleEvent = PortEvent.$match({
          Disconnect: ({ clientId }) => Effect.asVoid(Queue.offer(disconnects, clientId)),
          Message: ({ port, clientId, request }) =>
            Option.isSome(request) && isAllowed(port, request.value.tag)
              ? writeRequest(clientId, request.value)
              : reject(open, port, clientId),
        });

        yield* Queue.take(events).pipe(
          Effect.flatMap(handleEvent),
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
  RpcServer.layer(BackgroundRpcs).pipe(Layer.provide(layerProtocolPort(ports)));
