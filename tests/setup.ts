// The little of a browser the tested modules touch when they load.
const g = globalThis as unknown as Record<string, unknown>;
g.window ??= g;
g.document ??= { documentElement: {} };
