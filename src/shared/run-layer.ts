import { Cause, Effect, Exit, Layer } from "effect";

/** Runs a layer until the returned function is called. Logs the cause if it fails. */
export const runLayer = <E>(layer: Layer.Layer<never, E>): (() => void) => {
  const interrupt = Effect.runCallback(Layer.launch(layer), {
    onExit: (exit) => {
      if (Exit.isFailure(exit) && !Cause.hasInterruptsOnly(exit.cause)) {
        console.error(Cause.pretty(exit.cause));
      }
    },
  });

  return () => interrupt();
};
