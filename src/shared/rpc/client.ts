import { Cause, Effect, Layer, Predicate, Queue, Schema } from "effect";
import { RpcClient, RpcClientError, type RpcMessage } from "effect/rpc";

import { RPC_PORT_NAME } from "@/shared/rpc/contract";

const connectionError = (message: string, cause?: unknown) =>
  new RpcClientError.RpcClientError({
    reason: new RpcClientError.RpcClientDefect({ message, cause }),
  });

/**
 * Sends one request over its own port and forwards the responses until it exits.
 *
 * One port per request keeps failures separate: if the service worker dies, only
 * the calls it was serving fail, and the next call starts it again. Interrupting
 * the call closes the port, which interrupts the handler in the background.
 */
const exchange = Effect.fnUntraced(function* (
  request: RpcMessage.FromClientEncoded,
  onResponse: (response: RpcMessage.FromServerEncoded) => Effect.Effect<void>,
) {
  const inbox = yield* Queue.unbounded<
    RpcMessage.FromServerEncoded,
    RpcClientError.RpcClientError
  >();

  const port = yield* Effect.acquireRelease(
    Effect.try({
      try: () => {
        const connected = chrome.runtime.connect(undefined, { name: RPC_PORT_NAME });
        connected.onMessage.addListener((response: RpcMessage.FromServerEncoded) => {
          Queue.offerUnsafe(inbox, response);
        });
        connected.onDisconnect.addListener(() => {
          const reason =
            chrome.runtime.lastError?.message ?? "The background closed the connection";

          Queue.failCauseUnsafe(inbox, Cause.fail(connectionError(reason)));
        });

        return connected;
      },
      catch: (cause) => connectionError("Could not reach the background", cause),
    }),
    (connected) => Effect.sync(() => connected.disconnect()),
  );

  yield* Effect.try({
    try: () => port.postMessage(request),
    catch: (cause) => connectionError("Could not send the request", cause),
  });

  let done = false;

  while (!done) {
    const response = yield* Queue.take(inbox);
    yield* onResponse(response);
    done = Predicate.isTagged(response, "Exit") || Predicate.isTagged(response, "Defect");
  }
}, Effect.scoped);

/** Carries RPC calls from any extension context to the background. */
export const layerProtocolPort = Layer.effect(
  RpcClient.Protocol,
  RpcClient.Protocol.make((writeResponse) =>
    Effect.succeed({
      send: (clientId, request) =>
        Predicate.isTagged(request, "Request")
          ? exchange(request, (response) => writeResponse(clientId, response))
          : Effect.void,
      supportsAck: false,
      supportsTransferables: false,
      codecFor: Schema.toCodecJson,
    }),
  ),
);
