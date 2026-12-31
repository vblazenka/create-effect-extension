# create-effect-extension

Starts a browser extension for Chrome, Edge, Firefox or Safari, built with [Extension.js](https://extension.js.org), [Effect](https://effect.website), React and strict TypeScript.

```sh
pnpm create effect-extension
```

It asks for a folder, a name and the browsers, then writes a project that is set up for them. To skip the questions, answer them on the command line:

```sh
pnpm create effect-extension my-extension --browsers chrome,firefox --yes
```

`pnpm create effect-extension --help` lists all the options.

It needs [Node.js](https://nodejs.org) 22.12 or newer and [pnpm](https://pnpm.io/installation).

The [repository](https://github.com/vblazenka/extensions-boilerplate-effect) describes what is in the project.
