# create-effect-extension

Starts a browser extension that is built for coding agents and type-safe end to end. The project tells your agent how to work and checks what it writes.

It uses [Extension.js](https://extension.js.org), [Effect](https://effect.website), React and strict TypeScript, and builds for Chrome, Edge, Firefox and Safari.

```sh
pnpm create effect-extension
```

It asks for a folder, a name and the browsers, then writes a project that is set up for them. To skip the questions, answer them on the command line:

```sh
pnpm create effect-extension my-extension --browsers chrome,firefox --yes
```

`pnpm create effect-extension --help` lists all the options.

The command needs [Node.js](https://nodejs.org) 22.12 or newer and [pnpm](https://pnpm.io/installation).

The [website](https://vblazenka.github.io/create-effect-extension/) shows what you get, and the [repository](https://github.com/vblazenka/create-effect-extension) describes what is in the project.
